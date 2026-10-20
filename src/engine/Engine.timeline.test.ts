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

describe('Timeline auto-GO (§5.5, internal timecode)', () => {
  it('fires GO when the playhead crosses points', () => {
    const { engine } = makeEngine();
    const p = projectWithSequence([cueEntry(cue('c0', { 0: 10 })), cueEntry(cue('c1', { 0: 20 }))]);
    p.shows[0].timeline = {
      points: [
        { id: 'p1', timecodeMs: 1000, type: 'go' },
        { id: 'p2', timecodeMs: 2000, type: 'go' },
      ],
    };
    engine.loadProject(p);
    engine.loadShow('show1');

    engine.reportAudioPlayhead(500);
    engine.tick(0);
    expect(engine.getOutput()[0]).toBe(0); // not started

    engine.reportAudioPlayhead(1000); // cross point 0 -> GO -> cue0
    engine.tick(0);
    expect(engine.getOutput()[0]).toBe(10);

    engine.reportAudioPlayhead(2500); // cross point 1 -> GO -> cue1
    engine.tick(0);
    expect(engine.getOutput()[0]).toBe(20);
  });

  it('jumps to a linked cue (goTo) instead of sequential GO', () => {
    const { engine } = makeEngine();
    const p = projectWithSequence([
      cueEntry(cue('c0', { 0: 10 })),
      cueEntry(cue('c1', { 0: 20 })),
      cueEntry(cue('c2', { 0: 30 })),
    ]);
    // 1点目で c2 へ直接頭出し（順送りなら c0 のはず）。
    p.shows[0].timeline = { points: [{ id: 'p1', timecodeMs: 1000, type: 'go', cueId: 'c2' }] };
    engine.loadProject(p);
    engine.loadShow('show1');

    engine.reportAudioPlayhead(1000); // cross -> goTo c2
    engine.tick(0);
    expect(engine.getOutput()[0]).toBe(30);
    expect(engine.getState().playback?.mainIndex).toBe(2);
  });

  it('falls back to sequential GO when the linked cue was deleted', () => {
    const { engine } = makeEngine();
    const p = projectWithSequence([cueEntry(cue('c0', { 0: 10 }))]);
    p.shows[0].timeline = { points: [{ id: 'p1', timecodeMs: 1000, type: 'go', cueId: 'missing' }] };
    engine.loadProject(p);
    engine.loadShow('show1');

    engine.reportAudioPlayhead(1000); // cueId 不在 -> 順送り go() -> c0
    engine.tick(0);
    expect(engine.getOutput()[0]).toBe(10);
  });

  it('setTimelinePointCue links and unlinks a point', () => {
    const { engine } = makeEngine();
    const p = projectWithSequence([cueEntry(cue('c0', { 0: 10 }))]);
    p.shows[0].timeline = { points: [{ id: 'p1', timecodeMs: 1000, type: 'go' }] };
    engine.loadProject(p);

    engine.setTimelinePointCue('show1', 'p1', 'c0');
    expect(engine.getProject().shows[0].timeline!.points[0].cueId).toBe('c0');

    engine.setTimelinePointCue('show1', 'p1', undefined);
    expect(engine.getProject().shows[0].timeline!.points[0].cueId).toBeUndefined();
  });

  it('updateTimelinePoint moves a point and keeps points sorted', () => {
    const { engine } = makeEngine();
    const p = projectWithSequence([cueEntry(cue('c0', { 0: 10 }))]);
    p.shows[0].timeline = {
      points: [
        { id: 'p1', timecodeMs: 1000, type: 'go' },
        { id: 'p2', timecodeMs: 2000, type: 'go' },
      ],
    };
    engine.loadProject(p);

    // 先頭(1000)を 3000 へ移動 -> 並べ替えで [2000, 3000] になる。
    engine.updateTimelinePoint('show1', 'p1', 3000);
    const pts = engine.getProject().shows[0].timeline!.points;
    expect(pts.map((x) => x.timecodeMs)).toEqual([2000, 3000]);
    expect(pts.map((x) => x.id)).toEqual(['p2', 'p1']); // 並べ替え後も id で追える
  });

  it('seek backward does not re-fire', () => {
    const { engine } = makeEngine();
    const p = projectWithSequence([cueEntry(cue('c0', { 0: 10 }))]);
    p.shows[0].timeline = { points: [{ id: 'p1', timecodeMs: 1000, type: 'go' }] };
    engine.loadProject(p);
    engine.loadShow('show1');

    engine.reportAudioPlayhead(1500); // fires once -> cue0
    engine.tick(0);
    expect(engine.getOutput()[0]).toBe(10);

    engine.timelineSeek(0); // reset baseline
    engine.reportAudioPlayhead(500); // 1000 not crossed (500 < 1000)
    // mainIndex stays 0; no extra GO (would be no-op at end anyway)
    expect(engine.getState().playback?.mainIndex).toBe(0);
  });
});
