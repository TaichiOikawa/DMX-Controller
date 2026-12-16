import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, expect, it, vi } from 'vitest';
import { Engine } from '../engine/Engine';
import { createDefaultProject } from '../shared/types';
import { FaderBank } from './components/FaderBank';
import { useDmxStore } from './store';

// 静的レンダーには、サーバー用の初期値ではなくテスト中のクライアント状態を渡す。
vi.mock('./store', async (importOriginal) => {
  const source = await importOriginal<typeof import('./store')>();
  const store = source.useDmxStore;
  const selectCurrent = (selector: (state: ReturnType<typeof store.getState>) => unknown) =>
    selector(store.getState());
  return { ...source, useDmxStore: Object.assign(selectCurrent, store) };
});

afterEach(() => {
  vi.unstubAllGlobals();
  useDmxStore.setState(useDmxStore.getInitialState(), true);
});

it('applies changes from the RGB picker and preserves the latest local drag until acknowledged', () => {
  const setFader = vi.fn<(ch: number, value: number, requestId: number) => void>();
  vi.stubGlobal('window', { dmx: { setFader } });
  const store = useDmxStore.getState();
  const engine = new Engine({ send: () => {} });
  store.applyFaderChanges([engine.setFader(0, 110)!]);
  expect(useDmxStore.getState().faders.slice(0, 2)).toEqual([110, 0]);

  store.setFader(0, 120);
  store.setFader(0, 140);
  const older = setFader.mock.calls[0][2];
  const latest = setFader.mock.calls[1][2];
  store.applyFaderChanges([{ ch: 0, value: 120, busking: false, requestId: older }]);
  store.applyFaderChanges([{ ch: 0, value: 130, busking: false }]);
  expect(useDmxStore.getState().faders[0]).toBe(140);

  store.applyFaderChanges([{ ch: 0, value: 140, busking: false, requestId: latest }]);
  store.applyFaderChanges([{ ch: 0, value: 150, busking: false }]);
  expect(useDmxStore.getState().faders[0]).toBe(150);
});

it('shows EDIT override controls alongside CUE editing under an active Action', () => {
  const engine = new Engine({ send: () => {}, nowFn: () => 0 });
  const project = createDefaultProject();
  project.shows = [{
    id: 'show',
    name: 'Show',
    sequence: [{ kind: 'cue', cue: { id: 'cue', fadeInMs: 0, values: { 0: 120 } } }],
  }];
  project.actions = [{
    id: 'action',
    name: 'Action',
    steps: [{ values: { 0: 180 }, fadeInMs: 0, holdMs: 0 }],
  }];
  engine.loadProject(project);
  engine.loadShow('show');
  engine.go();
  engine.setMode('show');
  engine.setFader(0, 40);
  engine.setMode('edit');
  engine.tick(0);
  expect(engine.getOutput()[0]).toBe(40);
  engine.actionDown('action');

  const store = useDmxStore.getState();
  useDmxStore.setState({ project, fadersCollapsed: false });
  store.setEngineState(engine.getState());
  store.syncFadersToCue({ 0: 120 });
  const markup = renderToStaticMarkup(createElement(FaderBank));
  expect(markup).toContain('Action 出力中 · 手動上書き中');
  expect(markup).toContain('title="CUE から削除" aria-label="CH1 CUE から削除"');
  expect(markup).toContain('aria-label="CH1 手動上書きを解除"');
  expect(markup).toContain('RELEASE 全');

  const releaseCapture = vi.fn((channels: number[]) => store.applyFaderChanges(engine.releaseCapture(channels)));
  vi.stubGlobal('window', { dmx: { releaseCapture } });
  store.releaseChannel(0);
  expect(releaseCapture).toHaveBeenCalledWith([0]);
  expect(useDmxStore.getState().busking[0]).toBe(false);
  expect(useDmxStore.getState().faders[0]).toBe(120);
  engine.tick(0);
  expect(engine.getOutput()[0]).toBe(180);
  engine.actionDown('action');
  engine.tick(0);
  expect(engine.getOutput()[0]).toBe(120);
});
