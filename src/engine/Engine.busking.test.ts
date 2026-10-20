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

describe('busking / release (§6.1/6.2)', () => {
  it('a touched fader busks and overrides the cue in show mode (can go below)', () => {
    const { engine } = makeEngine();
    engine.loadProject(projectWithSequence([cueEntry(cue('c1', { 0: 200 }))]));
    engine.loadShow('show1');
    engine.setMode('show'); // busking-on-touch は Show モードの挙動
    engine.go();
    engine.tick(0);
    expect(engine.getOutput()[0]).toBe(200);

    engine.setFader(0, 50); // busking, below cue
    engine.tick(0);
    expect(engine.getOutput()[0]).toBe(50);
  });

  it('releaseCapture returns the channel to the cue value', () => {
    const { engine } = makeEngine();
    engine.loadProject(projectWithSequence([cueEntry(cue('c1', { 0: 200 }))]));
    engine.loadShow('show1');
    engine.setMode('show');
    engine.go();
    engine.setFader(0, 50);
    engine.tick(0);
    expect(engine.getOutput()[0]).toBe(50);

    engine.releaseCapture([0]);
    engine.tick(0);
    expect(engine.getOutput()[0]).toBe(200); // back to cue (faderLive ignored)
  });

  it('GO releases busking for channels the new cue specifies (§6.2)', () => {
    const { engine } = makeEngine();
    engine.loadProject(
      projectWithSequence([cueEntry(cue('c0', { 0: 100 })), cueEntry(cue('c1', { 0: 200 }))]),
    );
    engine.loadShow('show1');
    engine.setMode('show');
    engine.go();
    engine.setFader(0, 50);
    engine.tick(0);
    expect(engine.getOutput()[0]).toBe(50);

    engine.go(); // cue1 includes ch0 -> busking released
    engine.tick(0);
    expect(engine.getOutput()[0]).toBe(200);
  });
});
