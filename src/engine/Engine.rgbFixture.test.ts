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

describe('RGB fixtures', () => {
  it('adds, updates, deletes, and undoes fixtures', () => {
    const { engine } = makeEngine();
    engine.loadProject(projectWithSequence([]));

    engine.addFixture({ name: 'Par L', r: 0, g: 1, b: 2 });
    const fixtures = engine.getProject().fixtures;
    expect(fixtures).toHaveLength(1);
    expect(fixtures?.[0]).toMatchObject({ name: 'Par L', r: 0, g: 1, b: 2 });
    const id = fixtures![0].id;

    engine.updateFixture(id, { g: 5, name: 'Par R' });
    expect(engine.getProject().fixtures?.[0]).toMatchObject({ name: 'Par R', r: 0, g: 5, b: 2 });

    engine.deleteFixture(id);
    expect(engine.getProject().fixtures).toBeUndefined();

    engine.undo(); // 削除を取り消す
    expect(engine.getProject().fixtures).toHaveLength(1);
  });

  it('is blocked in show mode', () => {
    const { engine } = makeEngine();
    engine.loadProject(projectWithSequence([]));
    engine.setMode('show');
    engine.addFixture({ r: 0, g: 1, b: 2 });
    expect(engine.getProject().fixtures).toBeUndefined();
  });
});
