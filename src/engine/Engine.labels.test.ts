import { describe, it, expect } from 'vitest';
import { Engine } from './Engine';
import {
  createDefaultProject,
  type Project,
  type SequenceEntry,
} from '../shared/types';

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

describe('channel / bank labels', () => {
  it('sets, clears, and undoes a channel label', () => {
    const { engine } = makeEngine();
    engine.loadProject(projectWithSequence([]));

    engine.setChannelLabel(0, 'Front R');
    expect(engine.getProject().channelLabels).toEqual({ 0: 'Front R' });

    engine.setBankLabel(2, 'バック列');
    expect(engine.getProject().bankLabels).toEqual({ 2: 'バック列' });

    engine.setChannelLabel(0, ''); // 空で削除
    expect(engine.getProject().channelLabels).toEqual({});

    engine.undo(); // 削除を取り消す
    expect(engine.getProject().channelLabels).toEqual({ 0: 'Front R' });
  });

  it('is blocked in show mode', () => {
    const { engine } = makeEngine();
    engine.loadProject(projectWithSequence([]));
    engine.setMode('show');
    engine.setChannelLabel(0, 'nope');
    expect(engine.getProject().channelLabels).toBeUndefined();
  });
});
