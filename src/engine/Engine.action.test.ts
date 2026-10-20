import { describe, it, expect } from 'vitest';
import { Engine } from './Engine';
import {
  createDefaultProject,
  type ActionButton,
  type Cue,
  type Project,
  type SequenceEntry,
} from '../shared/types';

function cue(id: string, values: Record<number, number>, fadeInMs = 0): Cue {
  return { id, values, fadeInMs };
}

const cueEntry = (c: Cue): SequenceEntry => ({ kind: 'cue', cue: c });

function projectWithSequence(sequence: SequenceEntry[]): Project {
  const p = createDefaultProject();
  p.shows = [{ id: 'show1', name: 'Show 1', sequence }];
  return p;
}

function makeEngine() {
  const clock = { now: 0 };
  const engine = new Engine({ send: () => {}, nowFn: () => clock.now });
  return { engine, clock };
}

function actionButton(values: Record<number, number>): ActionButton {
  return { id: 'act', name: 'A', steps: [{ values, fadeInMs: 0, holdMs: 1000 }] };
}

describe('Action 発火（look を programmer へ取り込んで保持）', () => {
  it('actionDown は look をフェーダーへ確定し、解除されず保持される（オーバーライドではない）', () => {
    const { engine } = makeEngine();
    const p = projectWithSequence([]);
    p.actions = [actionButton({ 0: 255 })];
    engine.loadProject(p);
    engine.actionDown('act');
    engine.tick(0);
    expect(engine.getOutput()[0]).toBe(255);
    expect(engine.getProject().faders[0]).toBe(255);

    engine.tick(1000); // 時間が経っても解除されず保持される。
    expect(engine.getOutput()[0]).toBe(255);
  });

  it('SHOW モードでは busking で CUE を上書きして保持する', () => {
    const { engine } = makeEngine();
    const p = projectWithSequence([cueEntry(cue('c1', { 0: 100 }))]);
    p.actions = [actionButton({ 0: 255 })];
    engine.loadProject(p);
    engine.loadShow('show1');
    engine.setMode('show');
    engine.go();
    engine.tick(0);
    expect(engine.getOutput()[0]).toBe(100); // cue

    engine.actionDown('act');
    engine.tick(0);
    expect(engine.getOutput()[0]).toBe(255); // フェーダー(busking)が cue を上書きして保持
    expect(engine.getState().busking[0]).toBe(true);

    engine.tick(1000);
    expect(engine.getOutput()[0]).toBe(255); // 保持し続ける
  });

  it('actionDown with fadeMs fades the look in over time (no show)', () => {
    const { engine, clock } = makeEngine();
    const p = projectWithSequence([]);
    p.actions = [actionButton({ 0: 200 })];
    engine.loadProject(p);
    clock.now = 0;
    engine.actionDown('act', 1000); // 0 -> 200 over 1000ms
    engine.tick(0);
    expect(engine.getOutput()[0]).toBe(0); // 起点（現在出力）

    clock.now = 500;
    engine.tick(500);
    expect(engine.getOutput()[0]).toBe(100); // 中間

    clock.now = 1000;
    engine.tick(1000);
    expect(engine.getOutput()[0]).toBe(200); // 完了して保持
    clock.now = 2000;
    engine.tick(2000);
    expect(engine.getOutput()[0]).toBe(200);
  });

  it('fade crossfades from the current cue value in SHOW (busking)', () => {
    const { engine, clock } = makeEngine();
    const p = projectWithSequence([cueEntry(cue('c1', { 0: 100 }))]);
    p.actions = [actionButton({ 0: 200 })];
    engine.loadProject(p);
    engine.loadShow('show1');
    engine.setMode('show');
    engine.go();
    engine.tick(0);
    expect(engine.getOutput()[0]).toBe(100); // cue

    clock.now = 0;
    engine.actionDown('act', 1000);
    engine.tick(0);
    expect(engine.getOutput()[0]).toBe(100); // 現在の cue 値を起点に開始（段差なし）

    clock.now = 500;
    engine.tick(500);
    expect(engine.getOutput()[0]).toBe(150); // 100 -> 200 の中間

    clock.now = 1000;
    engine.tick(1000);
    expect(engine.getOutput()[0]).toBe(200);
    expect(engine.getState().busking[0]).toBe(true);
  });

  it('空 look の Action を発火しても進行中の faderFade を破棄しない', () => {
    const { engine, clock } = makeEngine();
    const p = projectWithSequence([]);
    p.actions = [
      actionButton({ 0: 200 }),
      { id: 'empty', name: 'E', steps: [{ values: {}, fadeInMs: 0, holdMs: 1000 }] },
    ];
    engine.loadProject(p);
    clock.now = 0;
    engine.actionDown('act', 1000); // 0 -> 200 over 1000ms
    clock.now = 500;
    engine.tick(500);
    expect(engine.getOutput()[0]).toBe(100); // フェード中間

    engine.actionDown('empty'); // 空 look: no-op（フェードを巻き込まない）
    clock.now = 750;
    engine.tick(750);
    expect(engine.getOutput()[0]).toBe(150); // フェードは継続

    clock.now = 1000;
    engine.tick(1000);
    expect(engine.getOutput()[0]).toBe(200); // 完了
  });
});

describe('Action authoring (global / overwrite)', () => {
  it('addAction creates an empty, selected Action; faders then write its look (no show)', () => {
    const { engine } = makeEngine();
    engine.loadProject(projectWithSequence([])); // 未 loadShow（解放中）
    engine.addAction('A1');
    const id = engine.getProject().actions[0].id;
    expect(engine.getProject().actions[0].steps[0].values).toEqual({}); // 空 look
    expect(engine.getState().editingActionId).toBe(id); // 追加と同時に編集対象へ

    // CUE 編集と同じく、フェーダー操作が選択中 Action の look へ書き込まれる。
    engine.setFader(0, 100);
    engine.setFader(5, 200);
    expect(engine.getProject().actions[0].steps[0].values).toEqual({ 0: 100, 5: 200 });

    // 一度 look に入った ch は 0 にしても look に残る（明示的な消灯としてキャプチャ）。
    engine.setFader(0, 0);
    expect(engine.getProject().actions[0].steps[0].values).toEqual({ 0: 0, 5: 200 });

    // 未タッチ（0 のまま）の ch は look に足さない。
    engine.setFader(9, 0);
    expect(engine.getProject().actions[0].steps[0].values).toEqual({ 0: 0, 5: 200 });
  });

  it('selecting a cue deselects the editing Action (faders go back to the cue)', () => {
    const { engine } = makeEngine();
    engine.loadProject(projectWithSequence([cueEntry(cue('c1', { 0: 10 }))]));
    engine.loadShow('show1');
    engine.addAction('A1');
    expect(engine.getState().editingActionId).not.toBeNull();
    engine.goTo(0, 0); // CUE 選択
    expect(engine.getState().editingActionId).toBeNull();

    // フェーダーは Action ではなく CUE へ書き込まれる。
    engine.setFader(3, 77);
    expect(engine.getProject().actions[0].steps[0].values).toEqual({}); // Action は不変
    const entry = engine.getProject().shows[0].sequence[0];
    if (entry.kind === 'cue') expect(entry.cue.values[3]).toBe(77);
  });

  it('deleting the editing Action clears the selection', () => {
    const { engine } = makeEngine();
    engine.loadProject(projectWithSequence([]));
    engine.addAction('A1');
    const id = engine.getProject().actions[0].id;
    engine.deleteAction(id);
    expect(engine.getState().editingActionId).toBeNull();
  });

  it('captureAction loads the look into faders + busking (show loaded) and deselects the cue', () => {
    const { engine } = makeEngine();
    const p = projectWithSequence([cueEntry(cue('c1', { 0: 100 }))]);
    p.actions = [actionButton({ 5: 200 })];
    engine.loadProject(p);
    engine.loadShow('show1');
    engine.goTo(0, 0); // CUE 選択
    engine.captureAction('act');
    expect(engine.getState().playback?.mainIndex).toBe(-1); // CUE 選択解除
    expect(engine.getProject().faders[5]).toBe(200); // programmer へ取り込み
    expect(engine.getState().busking[5]).toBe(true); // busking で保持
  });

  it('captureAction without a show writes faders only (no busking)', () => {
    const { engine } = makeEngine();
    const p = projectWithSequence([]);
    p.actions = [actionButton({ 3: 150 })];
    engine.loadProject(p);
    engine.captureAction('act');
    expect(engine.getProject().faders[3]).toBe(150);
    expect(engine.getState().busking[3]).toBe(false);
  });

  it('captureAction with fade shows the look fading in from 0, even while editing that action', () => {
    const { engine, clock } = makeEngine();
    const p = projectWithSequence([]);
    p.actions = [actionButton({})];
    engine.loadProject(p);
    // EDIT: 編集対象に選び、フェーダーで look を作り込む（faderLive が look 値になる）。
    engine.selectActionForEdit('act');
    engine.setFader(0, 200);

    // フェードボタン相当（2s）。from===to で即時にならず 0 から立ち上がること。
    clock.now = 0;
    engine.captureAction('act', 2000);
    engine.tick(0);
    expect(engine.getOutput()[0]).toBe(0); // 黒から開始
    clock.now = 1000;
    engine.tick(1000);
    expect(engine.getOutput()[0]).toBe(100); // 2s の中間
    clock.now = 2000;
    engine.tick(2000);
    expect(engine.getOutput()[0]).toBe(200); // 到達
  });

  it('overwriteAction re-captures faders into step 0, even in SHOW mode', () => {
    const { engine } = makeEngine();
    const p = projectWithSequence([]);
    p.actions = [actionButton({ 0: 50 })];
    engine.loadProject(p);
    engine.loadShow('show1');
    engine.setMode('show'); // SHOW 中でも上書きできる
    engine.setFader(3, 200);
    engine.overwriteAction('act');
    expect(engine.getProject().actions[0].steps[0].values).toEqual({ 3: 200 });
  });

  it('overwriteAction creates step 0 for an action with no steps', () => {
    const { engine } = makeEngine();
    const p = projectWithSequence([]);
    p.actions = [{ id: 'act', name: 'A', steps: [] }];
    engine.loadProject(p);
    engine.setFader(1, 80);
    engine.overwriteAction('act');
    expect(engine.getProject().actions[0].steps).toHaveLength(1);
    expect(engine.getProject().actions[0].steps[0].values).toEqual({ 1: 80 });
  });
});
