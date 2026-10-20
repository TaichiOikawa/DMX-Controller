import { describe, it, expect } from 'vitest';
import { Engine } from './Engine';
import {
  createDefaultProject,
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

describe('undo / redo', () => {
  it('reverts and reapplies an addCue', () => {
    const { engine } = makeEngine();
    engine.loadProject(projectWithSequence([]));
    engine.loadShow('show1');
    expect(engine.getState().canUndo).toBe(false);

    engine.addCue('show1');
    expect(engine.getProject().shows[0].sequence).toHaveLength(1);
    expect(engine.getState().canUndo).toBe(true);

    engine.undo();
    expect(engine.getProject().shows[0].sequence).toHaveLength(0);
    expect(engine.getState().canRedo).toBe(true);

    engine.redo();
    expect(engine.getProject().shows[0].sequence).toHaveLength(1);
  });

  it('reverts a cue rename', () => {
    const { engine } = makeEngine();
    engine.loadProject(projectWithSequence([cueEntry(cue('c1', { 0: 50 }))]));
    engine.updateCue('c1', { name: 'before' });
    engine.updateCue('c1', { name: 'after' });

    engine.undo();
    const entry = engine.getProject().shows[0].sequence[0];
    if (entry.kind === 'cue') expect(entry.cue.name).toBe('before');
  });

  it('is blocked in show mode', () => {
    const { engine } = makeEngine();
    engine.loadProject(projectWithSequence([]));
    engine.addCue('show1');
    engine.setMode('show');
    engine.undo();
    expect(engine.getProject().shows[0].sequence).toHaveLength(1); // 変化なし
  });

  it('clears history when a project is loaded', () => {
    const { engine } = makeEngine();
    engine.loadProject(projectWithSequence([]));
    engine.addCue('show1');
    expect(engine.getState().canUndo).toBe(true);

    engine.loadProject(projectWithSequence([]));
    expect(engine.getState().canUndo).toBe(false);
  });
});
