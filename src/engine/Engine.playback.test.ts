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

function groupEntry(id: string, cues: Cue[], loop = false): SequenceEntry {
  return { kind: 'group', group: { id, name: id, cues, loop } };
}

describe('master-sequence GO', () => {
  it('walks cues in order on each GO', () => {
    const { engine } = makeEngine();
    engine.loadProject(
      projectWithSequence([
        cueEntry(cue('1', { 0: 10 })),
        cueEntry(cue('2', { 0: 20 })),
        cueEntry(cue('3', { 0: 30 })),
      ]),
    );
    engine.loadShow('show1');

    engine.go();
    engine.tick(0);
    expect(engine.getOutput()[0]).toBe(10);
    engine.go();
    engine.tick(0);
    expect(engine.getOutput()[0]).toBe(20);
    engine.go();
    engine.tick(0);
    expect(engine.getOutput()[0]).toBe(30);
    engine.go(); // 末尾 no-op
    engine.tick(0);
    expect(engine.getOutput()[0]).toBe(30);
  });

  it('steps into a group, through its children, then exits', () => {
    const { engine } = makeEngine();
    engine.loadProject(
      projectWithSequence([
        cueEntry(cue('1', { 0: 10 })),
        groupEntry('g', [cue('4a', { 0: 40 }), cue('4b', { 0: 41 })]),
        cueEntry(cue('5', { 0: 50 })),
      ]),
    );
    engine.loadShow('show1');

    engine.go(); // CUE1
    engine.tick(0);
    expect(engine.getOutput()[0]).toBe(10);

    engine.go(); // GROUP child 4a
    engine.tick(0);
    expect(engine.getOutput()[0]).toBe(40);
    expect(engine.getState().playback).toMatchObject({ mainIndex: 1, subIndex: 0 });

    engine.go(); // GROUP child 4b
    engine.tick(0);
    expect(engine.getOutput()[0]).toBe(41);
    expect(engine.getState().playback).toMatchObject({ mainIndex: 1, subIndex: 1 });

    engine.go(); // exit to CUE5
    engine.tick(0);
    expect(engine.getOutput()[0]).toBe(50);
    expect(engine.getState().playback).toMatchObject({ mainIndex: 2, subIndex: 0 });
  });

  it('exits a loop-group on GO (loop itself runs via auto-advance)', () => {
    const { engine } = makeEngine();
    engine.loadProject(
      projectWithSequence([
        groupEntry('g', [cue('a', { 0: 10 }), cue('b', { 0: 20 })], true),
        cueEntry(cue('5', { 0: 50 })),
      ]),
    );
    engine.loadShow('show1');

    engine.go(); // a
    engine.tick(0);
    expect(engine.getOutput()[0]).toBe(10);
    engine.go(); // GO はループを抜けて CUE5 へ（子先頭へは戻らない）
    engine.tick(0);
    expect(engine.getOutput()[0]).toBe(50);
    expect(engine.getState().playback).toMatchObject({ mainIndex: 1, subIndex: 0 });
  });

  it('goTo jumps to an arbitrary position (loop exit / cueing)', () => {
    const { engine } = makeEngine();
    engine.loadProject(
      projectWithSequence([
        groupEntry('g', [cue('a', { 0: 10 })], true),
        cueEntry(cue('5', { 0: 50 })),
      ]),
    );
    engine.loadShow('show1');
    engine.go(); // into group
    engine.tick(0);
    expect(engine.getOutput()[0]).toBe(10);

    engine.goTo(1, 0); // jump out to CUE5
    engine.tick(0);
    expect(engine.getOutput()[0]).toBe(50);
  });

  it('crossfades over fadeInMs', () => {
    const { engine, clock } = makeEngine();
    engine.loadProject(projectWithSequence([cueEntry(cue('1', { 0: 200 }, 100))]));
    engine.loadShow('show1');
    clock.now = 0;
    engine.go();
    engine.tick(50);
    expect(engine.getOutput()[0]).toBe(100);
    engine.tick(100);
    expect(engine.getOutput()[0]).toBe(200);
  });

  it('clears fadeOutMs back to In via null patch', () => {
    const { engine } = makeEngine();
    engine.loadProject(projectWithSequence([cueEntry(cue('1', { 0: 200 }, 100))]));
    const get = () => {
      const e = engine.getProject().shows[0].sequence[0];
      return e.kind === 'cue' ? e.cue : null;
    };
    engine.updateCue('1', { fadeOutMs: 0 }); // 明示 0（＝即アウト）
    expect(get()?.fadeOutMs).toBe(0);
    engine.updateCue('1', { fadeOutMs: null }); // 解除 → In と同じへ
    expect(get()?.fadeOutMs).toBeUndefined();
  });

  it('fades down over fadeInMs once fadeOutMs is cleared', () => {
    const { engine, clock } = makeEngine();
    engine.loadProject(
      projectWithSequence([
        cueEntry(cue('1', { 0: 200 }, 0)), // 即アップ
        cueEntry(cue('2', { 0: 0 }, 100)), // In=100ms（Out 未設定 → In と同じ）
      ]),
    );
    engine.updateCue('2', { fadeOutMs: 0 }); // 即アウトに固定（バグ再現）
    engine.loadShow('show1');
    clock.now = 0;
    engine.go(); // CUE1: 0ch=200
    engine.tick(0);
    expect(engine.getOutput()[0]).toBe(200);

    engine.go(); // CUE2 へ：Out=0 なので即下げ
    engine.tick(0);
    expect(engine.getOutput()[0]).toBe(0);

    // Out を解除 → In(100ms) で下降するはず。CUE1 に戻ってから再度 CUE2 へ。
    engine.updateCue('2', { fadeOutMs: null });
    engine.goBack(); // CUE1 へ戻す
    clock.now = 1000;
    engine.tick(1000);
    expect(engine.getOutput()[0]).toBe(200);

    clock.now = 1000;
    engine.go(); // 再び CUE2 へ
    engine.tick(1050); // 50ms 経過 = 50%
    expect(engine.getOutput()[0]).toBe(100);
    engine.tick(1100); // 100ms 経過 = 完了
    expect(engine.getOutput()[0]).toBe(0);
  });

  it('tracks unspecified channels across the walk', () => {
    const { engine } = makeEngine();
    engine.loadProject(
      projectWithSequence([cueEntry(cue('1', { 0: 255 })), cueEntry(cue('2', { 1: 128 }))]),
    );
    engine.loadShow('show1');
    engine.go();
    engine.tick(0);
    engine.go();
    engine.tick(0);
    expect(engine.getOutput()[0]).toBe(255); // tracked
    expect(engine.getOutput()[1]).toBe(128);
  });
});

describe('fader vs show composition (§6)', () => {
  it('touching a show-controlled ch captures and overrides; uncontrolled ch shows the fader', () => {
    const { engine } = makeEngine();
    engine.loadProject(projectWithSequence([cueEntry(cue('1', { 0: 50 }))]));
    engine.loadShow('show1');
    engine.go();
    engine.setFader(0, 200); // captures -> overrides cue (§6.1)
    engine.setFader(10, 200); // uncontrolled -> fader passes (layer 4)
    engine.tick(0);
    expect(engine.getOutput()[0]).toBe(200);
    expect(engine.getOutput()[10]).toBe(200);
  });

  it('before any GO, the fader passes through even for footprint channels', () => {
    const { engine } = makeEngine();
    engine.loadProject(projectWithSequence([cueEntry(cue('1', { 0: 50 }))]));
    engine.loadShow('show1');
    engine.setFader(0, 123);
    engine.tick(0);
    expect(engine.getOutput()[0]).toBe(123);
  });
});

describe('holdFade', () => {
  it('freezes the running fade at its current value', () => {
    const { engine, clock } = makeEngine();
    engine.loadProject(projectWithSequence([cueEntry(cue('c1', { 0: 200 }, 1000))]));
    engine.loadShow('show1');

    clock.now = 0;
    engine.go(); // 0 -> 200 over 1000ms
    engine.tick(0);
    clock.now = 500;
    engine.tick(500);
    expect(engine.getOutput()[0]).toBe(100); // halfway

    engine.holdFade();
    clock.now = 2000;
    engine.tick(2000);
    expect(engine.getOutput()[0]).toBe(100); // held, did not complete to 200
    expect(engine.getState().playback?.fading).toBe(false);
  });
});

describe('GROUP auto-follow (Delay)', () => {
  function child(id: string, v: number, followMs?: number): Cue {
    const c: Cue = { id, values: { 0: v }, fadeInMs: 0 };
    if (followMs !== undefined) c.followMs = followMs;
    return c;
  }
  function groupEntry(id: string, cues: Cue[], loop = false): SequenceEntry {
    return { kind: 'group', group: { id, name: id, cues, loop } };
  }

  it('auto-advances through group children by followMs in show mode', () => {
    const { engine, clock } = makeEngine();
    engine.loadProject(
      projectWithSequence([
        groupEntry('g', [child('c1', 10, 1000), child('c2', 20, 1000), child('c3', 30)]),
      ]),
    );
    engine.loadShow('show1');
    engine.setMode('show');
    clock.now = 0;
    engine.go(); // GROUP に入る -> c1 (sub 0)
    engine.tick(0);
    expect(engine.getState().playback?.subIndex).toBe(0);
    expect(engine.getOutput()[0]).toBe(10);

    clock.now = 1000;
    engine.tick(1000); // c1 の followMs 経過 -> c2 へ自動送り
    expect(engine.getState().playback?.subIndex).toBe(1);
    expect(engine.getOutput()[0]).toBe(20);

    clock.now = 2000;
    engine.tick(2000); // c2 -> c3
    expect(engine.getState().playback?.subIndex).toBe(2);
    expect(engine.getOutput()[0]).toBe(30);

    clock.now = 9000;
    engine.tick(9000); // c3 は followMs 無し -> 末尾で停止
    expect(engine.getState().playback?.subIndex).toBe(2);
  });

  it('does not auto-advance in edit mode', () => {
    const { engine, clock } = makeEngine();
    engine.loadProject(projectWithSequence([groupEntry('g', [child('c1', 10, 500), child('c2', 20)])]));
    engine.loadShow('show1'); // 既定 edit モード
    clock.now = 0;
    engine.go();
    engine.tick(0);
    clock.now = 2000;
    engine.tick(2000);
    expect(engine.getState().playback?.subIndex).toBe(0); // 進まない
  });

  it('loops back to the first child at the end when loop is on', () => {
    const { engine, clock } = makeEngine();
    engine.loadProject(
      projectWithSequence([groupEntry('g', [child('c1', 10, 1000), child('c2', 20, 1000)], true)]),
    );
    engine.loadShow('show1');
    engine.setMode('show');
    clock.now = 0;
    engine.go();
    engine.tick(0);

    clock.now = 1000;
    engine.tick(1000); // c1 -> c2
    expect(engine.getState().playback?.subIndex).toBe(1);

    clock.now = 2000;
    engine.tick(2000); // c2 末尾 & loop -> c1 へ戻る
    expect(engine.getState().playback?.subIndex).toBe(0);
    expect(engine.getOutput()[0]).toBe(10);
  });

  it('updateCue sets and clears followMs', () => {
    const { engine } = makeEngine();
    engine.loadProject(projectWithSequence([groupEntry('g', [child('c1', 10)])]));
    engine.updateCue('c1', { followMs: 1500 });
    let g = engine.getProject().shows[0].sequence[0];
    if (g.kind === 'group') expect(g.group.cues[0].followMs).toBe(1500);

    engine.updateCue('c1', { followMs: null }); // OFF
    g = engine.getProject().shows[0].sequence[0];
    if (g.kind === 'group') expect(g.group.cues[0].followMs).toBeUndefined();
  });
});

describe('deselectCue', () => {
  it('returns the playhead to un-started and drops show output', () => {
    const { engine } = makeEngine();
    engine.loadProject(projectWithSequence([cueEntry(cue('c1', { 0: 200 }))]));
    engine.loadShow('show1');
    engine.go();
    engine.tick(0);
    expect(engine.getOutput()[0]).toBe(200);
    expect(engine.getState().playback?.mainIndex).toBe(0);

    engine.deselectCue();
    engine.tick(0);
    expect(engine.getState().playback?.mainIndex).toBe(-1); // 未 GO へ
    expect(engine.getOutput()[0]).toBe(0); // show 層は非アクティブ
  });
});

describe('engine state snapshot', () => {
  it('reports the single playhead position', () => {
    const { engine } = makeEngine();
    engine.loadProject(
      projectWithSequence([cueEntry(cue('1', { 0: 1 })), cueEntry(cue('2', { 0: 2 }))]),
    );
    engine.loadShow('show1');
    engine.go();
    const st = engine.getState();
    expect(st.activeShowId).toBe('show1');
    expect(st.playback).toMatchObject({ mainIndex: 0, subIndex: 0, entryCount: 2 });
  });

  it('clears playback on unloadShow', () => {
    const { engine } = makeEngine();
    engine.loadProject(projectWithSequence([cueEntry(cue('1', { 0: 1 }))]));
    engine.loadShow('show1');
    engine.unloadShow();
    expect(engine.getState().playback).toBeNull();
    expect(engine.getState().activeShowId).toBeNull();
  });
});
