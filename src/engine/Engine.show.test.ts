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

describe('renameShow', () => {
  it('renames a show, falls back to a default for blank, and undoes', () => {
    const { engine } = makeEngine();
    engine.loadProject(projectWithSequence([]));
    expect(engine.getProject().shows[0].name).toBe('Show 1');

    engine.renameShow('show1', '本番A');
    expect(engine.getProject().shows[0].name).toBe('本番A');

    engine.renameShow('show1', '   '); // 空 -> 既定名へ
    expect(engine.getProject().shows[0].name).toBe('Show 1');

    engine.undo(); // 既定名化を取り消す
    expect(engine.getProject().shows[0].name).toBe('本番A');
  });

  it('is blocked in show mode', () => {
    const { engine } = makeEngine();
    engine.loadProject(projectWithSequence([]));
    engine.setMode('show');
    engine.renameShow('show1', 'nope');
    expect(engine.getProject().shows[0].name).toBe('Show 1');
  });
});
