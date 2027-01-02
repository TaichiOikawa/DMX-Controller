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

  it('addCue inserts an empty cue and selects it; edits write into it (incl zeros)', () => {
    const { engine } = makeEngine();
    engine.loadProject(projectWithSequence([]));
    engine.loadShow('show1');
    engine.addCue('show1'); // 空 CUE を追加 + 自動選択
    const empty = engine.getProject().shows[0].sequence[0];
    expect(empty.kind).toBe('cue');
    if (empty.kind === 'cue') expect(empty.cue.values).toEqual({});
    expect(engine.getState().playback?.mainIndex).toBe(0); // 自動選択された

    // EDIT × CUE 選択中: フェーダー操作が選択 CUE へリアルタイム書き込み。
    engine.setFader(5, 0);
    engine.setFader(6, 100);
    const entry = engine.getProject().shows[0].sequence[0];
    if (entry.kind === 'cue') expect(entry.cue.values).toEqual({ 5: 0, 6: 100 });
  });
});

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

describe('updateCue name / lyrics', () => {
  it('updateCue sets name and lyrics on the cue', () => {
    const { engine } = makeEngine();
    engine.loadProject(projectWithSequence([cueEntry(cue('c1', { 0: 200 }))]));
    engine.updateCue('c1', { name: 'サビ赤', lyrics: '君の名を呼ぶ' });
    const entry = engine.getProject().shows[0].sequence[0];
    expect(entry.kind).toBe('cue');
    if (entry.kind === 'cue') {
      expect(entry.cue.name).toBe('サビ赤');
      expect(entry.cue.lyrics).toBe('君の名を呼ぶ');
    }
  });
});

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

describe('deleteCueChannel', () => {
  it('removes a channel from the current cue and drops it live; undo restores', () => {
    const { engine } = makeEngine();
    engine.loadProject(projectWithSequence([cueEntry(cue('c1', { 0: 200, 1: 100 }))]));
    engine.loadShow('show1');
    engine.go(); // current = c1
    engine.tick(0);
    expect(engine.getOutput()[0]).toBe(200);

    engine.deleteCueChannel('c1', 0);
    engine.tick(0);
    const entry = engine.getProject().shows[0].sequence[0];
    if (entry.kind === 'cue') expect(entry.cue.values).toEqual({ 1: 100 });
    expect(engine.getOutput()[0]).toBe(0); // 削除 ch は 0 へフォールバック
    expect(engine.getOutput()[1]).toBe(100); // 他 ch は不変

    engine.undo();
    const e2 = engine.getProject().shows[0].sequence[0];
    if (e2.kind === 'cue') expect(e2.cue.values).toEqual({ 0: 200, 1: 100 });
  });

  it('is a no-op for an absent channel and blocked in show mode', () => {
    const { engine } = makeEngine();
    engine.loadProject(projectWithSequence([cueEntry(cue('c1', { 0: 200 }))]));
    engine.deleteCueChannel('c1', 5); // 存在しない ch -> 何もしない
    expect(engine.getState().canUndo).toBe(false);

    engine.setMode('show');
    engine.deleteCueChannel('c1', 0); // show モードは編集不可
    const entry = engine.getProject().shows[0].sequence[0];
    if (entry.kind === 'cue') expect(entry.cue.values).toEqual({ 0: 200 });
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

function actionButton(values: Record<number, number>): ActionButton {
  return { id: 'act', name: 'A', steps: [{ values, fadeInMs: 0, holdMs: 1000 }] };
}

describe.each(['edit', 'show'] as const)('Action の一時上書き (%s)', (mode) => {
  it('toggles an Action without changing the underlying fader values', () => {
    const { engine } = makeEngine();
    const p = projectWithSequence([]);
    p.actions = [actionButton({ 0: 255 })];
    p.faders[0] = 30;
    engine.loadProject(p);
    engine.setMode(mode);
    engine.actionDown('act');
    engine.tick(0);
    expect(engine.getOutput()[0]).toBe(255);
    expect(engine.getProject().faders[0]).toBe(30);
    expect(engine.getState().activeActionId).toBe('act');

    engine.tick(1000); // 時間が経っても解除されず保持される。
    expect(engine.getOutput()[0]).toBe(255);
    engine.actionDown('act');
    engine.tick(1000);
    expect(engine.getOutput()[0]).toBe(30);
    expect(engine.getState().activeActionId).toBeNull();
  });

  it('holds its values across GO and releases the previous Action when switching', () => {
    const { engine } = makeEngine();
    const p = projectWithSequence([
      cueEntry(cue('c1', { 0: 100, 1: 70 })),
      cueEntry(cue('c2', { 0: 120, 1: 90 })),
    ]);
    p.actions = [actionButton({ 0: 255 }), { ...actionButton({ 1: 0 }), id: 'other' }];
    engine.loadProject(p);
    engine.loadShow('show1');
    engine.setMode(mode);
    engine.go();
    engine.tick(0);
    expect(engine.getOutput()[0]).toBe(100); // cue

    engine.actionDown('act');
    engine.tick(0);
    expect(engine.getOutput().slice(0, 2)).toEqual([255, 70]);
    expect(engine.getState().busking[0]).toBe(false);

    engine.go();
    engine.tick(1000);
    expect(engine.getOutput().slice(0, 2)).toEqual([255, 90]);

    engine.actionDown('other');
    engine.tick(1000);
    expect(engine.getOutput().slice(0, 2)).toEqual([120, 0]);
    expect(engine.getState().activeActionId).toBe('other');

    engine.releaseCapture();
    engine.tick(1000);
    expect(engine.getOutput().slice(0, 2)).toEqual([120, 90]);
    expect(engine.getState().activeActionId).toBeNull();
  });

  it('actionDown with fadeMs fades the look in over time (no show)', () => {
    const { engine, clock } = makeEngine();
    const p = projectWithSequence([]);
    p.actions = [actionButton({ 0: 200 })];
    engine.loadProject(p);
    engine.setMode(mode);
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

  it('fades from the current cue value', () => {
    const { engine, clock } = makeEngine();
    const p = projectWithSequence([cueEntry(cue('c1', { 0: 100 }))]);
    p.actions = [actionButton({ 0: 200 })];
    engine.loadProject(p);
    engine.loadShow('show1');
    engine.setMode(mode);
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
    expect(engine.getState().activeActionId).toBe('act');
  });

  it('cancels a running Action fade when switching to another Action', () => {
    const { engine, clock } = makeEngine();
    const p = projectWithSequence([]);
    p.actions = [
      actionButton({ 0: 200 }),
      { ...actionButton({ 0: 240, 1: 160 }), id: 'other' },
    ];
    engine.loadProject(p);
    engine.setMode(mode);
    clock.now = 0;
    engine.actionDown('act', 1000); // 0 -> 200 over 1000ms
    clock.now = 500;
    engine.tick(500);
    expect(engine.getOutput()[0]).toBe(100); // フェード中間

    engine.actionDown('other', 500);
    clock.now = 750;
    engine.tick(750);
    expect(engine.getOutput().slice(0, 2)).toEqual([170, 80]);

    engine.actionDown('other', 500);
    clock.now = 1000;
    engine.tick(1000);
    expect(engine.getOutput().slice(0, 2)).toEqual([85, 40]);
    engine.tick(1250);
    expect(engine.getOutput().slice(0, 2)).toEqual([0, 0]);
    expect(engine.getState().activeActionId).toBeNull();
  });

  it('interrupts A to B with C at half master and ignores empty Actions', () => {
    const { engine, clock } = makeEngine();
    const p = projectWithSequence([]);
    p.actions = [actionButton({ 0: 200 }), { ...actionButton({ 1: 200 }), id: 'B' },
      { ...actionButton({ 2: 200 }), id: 'C' }, { ...actionButton({}), id: 'empty' }];
    engine.loadProject(p);
    engine.setMode(mode);
    engine.setMasterLevel(128);
    clock.now = 0;
    engine.actionDown('act');
    engine.actionDown('B', 1000);
    engine.tick(0);
    expect(engine.getOutput().slice(0, 3)).toEqual([100, 0, 0]);
    clock.now = 500;
    engine.actionDown('empty', 1000);
    expect(engine.getState().activeActionId).toBe('B');
    engine.actionDown('C', 1000);
    expect(engine.getState().actionChannels).toEqual([0, 1, 2]);
    engine.tick(500);
    expect(engine.getOutput().slice(0, 3)).toEqual([50, 50, 0]);
    engine.tick(1000);
    expect(engine.getOutput().slice(0, 3)).toEqual([25, 25, 50]);
    engine.tick(1500);
    expect(engine.getState().actionChannels).toEqual([2]);
    expect(engine.getOutput().slice(0, 3)).toEqual([0, 0, 100]);
  });

  it('releases toward the running cue each frame and relinquishes the channel', () => {
    const { engine, clock } = makeEngine();
    const p = projectWithSequence([cueEntry(cue('first', { 0: 0 })),
      cueEntry(cue('next', { 0: 200 }, 2000))]);
    p.actions = [actionButton({ 0: 0 })];
    engine.loadProject(p);
    engine.loadShow('show1');
    engine.setMode(mode);
    clock.now = 0;
    engine.go();
    engine.tick(0);
    engine.actionDown('act');
    engine.go();
    engine.actionDown('act', 1000);
    engine.tick(0);
    expect(engine.getOutput()[0]).toBe(0);
    engine.tick(500);
    expect(engine.getState().actionChannels).toEqual([0]);
    expect(engine.getOutput()[0]).toBe(25);
    engine.tick(1000);
    expect(engine.getOutput()[0]).toBe(100);
    engine.tick(2000);
    expect(engine.getState().actionChannels).toEqual([]);
    expect(engine.getOutput()[0]).toBe(200);
  });
});

describe('Action authoring (global / overwrite)', () => {
  it('keeps the editing selection when toggling an Action', () => {
    const { engine } = makeEngine();
    const p = projectWithSequence([]);
    p.actions = [actionButton({ 0: 200 })];
    engine.loadProject(p);
    engine.selectActionForEdit('act');

    engine.actionDown('act');
    expect(engine.getState().editingActionId).toBe('act');
    engine.actionDown('act');
    expect(engine.getState().editingActionId).toBe('act');
  });

  it('keeps an active Action across mode changes and clears it when deleted', () => {
    const { engine } = makeEngine();
    const p = projectWithSequence([]);
    p.actions = [actionButton({ 0: 200 })];
    p.faders[0] = 30;
    engine.loadProject(p);
    engine.actionDown('act');

    engine.setMode('show');
    expect(engine.getState().activeActionId).toBe('act');
    engine.setMode('edit');
    engine.tick(0);
    expect(engine.getOutput()[0]).toBe(200);

    engine.deleteAction('act');
    engine.tick(0);
    expect(engine.getState().activeActionId).toBeNull();
    expect(engine.getOutput()[0]).toBe(30);
  });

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

  it.each(['GO', 'row'])('%s selects the cue for fader editing', (command) => {
    const { engine } = makeEngine();
    engine.loadProject(projectWithSequence([cueEntry(cue('c1', { 0: 10 }))]));
    engine.loadShow('show1');
    engine.addAction('A1');
    expect(engine.getState().editingActionId).not.toBeNull();
    engine.goBack(); // No previous cue while editing an Action.
    expect(engine.getState().editingActionId).not.toBeNull();
    if (command === 'GO') engine.go();
    else engine.goTo(0, 0);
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

  it('setShowAudio / clearShowAudio set and remove the audio path', () => {
    const { engine } = makeEngine();
    engine.loadProject(projectWithSequence([]));

    engine.setShowAudio('show1', '/abs/path/song.mp3');
    expect(engine.getProject().shows[0].audio?.filePath).toBe('/abs/path/song.mp3');

    engine.clearShowAudio('show1');
    expect(engine.getProject().shows[0].audio).toBeUndefined();
  });

  it('setShowAudio keeps mixer props and is undoable; SHOW モードでも再リンクできる', () => {
    const { engine } = makeEngine();
    const p = projectWithSequence([]);
    p.shows[0].audio = { filePath: '/old/song.mp3', volume: 0.5, muted: true, solo: false };
    engine.loadProject(p);
    engine.setMode('show'); // 本番中の欠損再リンクを想定（editable ゲートなし）

    engine.setShowAudio('show1', '/new/song.mp3');
    expect(engine.getProject().shows[0].audio).toMatchObject({
      filePath: '/new/song.mp3',
      volume: 0.5,
      muted: true,
    });

    engine.setMode('edit');
    engine.undo();
    expect(engine.getProject().shows[0].audio?.filePath).toBe('/old/song.mp3');
  });

  it('clearShowAudio は SHOW モードでは無効・EDIT では Undo で復元できる', () => {
    const { engine } = makeEngine();
    const p = projectWithSequence([]);
    p.shows[0].audio = { filePath: '/abs/song.mp3', volume: 0.8 };
    engine.loadProject(p);

    engine.setMode('show');
    engine.clearShowAudio('show1'); // ブロックされる
    expect(engine.getProject().shows[0].audio?.filePath).toBe('/abs/song.mp3');

    engine.setMode('edit');
    engine.clearShowAudio('show1');
    expect(engine.getProject().shows[0].audio).toBeUndefined();

    engine.undo();
    expect(engine.getProject().shows[0].audio).toMatchObject({
      filePath: '/abs/song.mp3',
      volume: 0.8,
    });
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

describe('Project and live output isolation', () => {
  it('holds the frame on unload but replaces it on project change', () => {
    const { engine } = makeEngine();
    engine.loadProject(projectWithSequence([cueEntry(cue('a', { 0: 200 }))]));
    engine.loadShow('show1');
    engine.go();
    engine.tick(0);
    engine.unloadShow();
    engine.tick(1);
    expect(engine.getOutput()[0]).toBe(200);
    engine.loadShow('show1');
    engine.go();
    const next = createDefaultProject();
    next.faders[0] = 12;
    engine.loadProject(next);
    engine.tick(2);
    expect(engine.getProject().faders[0]).toBe(12);
    expect(engine.getOutput()[0]).toBe(12);
  });

  it.each([0, 500])('restores output after edits during a %i ms fade', fade => {
    const { engine } = makeEngine();
    engine.loadProject(projectWithSequence([cueEntry(cue('a', { 0: 50 }, fade))]));
    engine.loadShow('show1');
    engine.go();
    engine.tick(100);
    engine.setFader(0, 200);
    engine.undo();
    engine.tick(101);
    expect(engine.getOutput()[0]).toBe(50);
    expect(engine.getProject().faders[0]).toBe(0);
    engine.redo();
    engine.tick(102);
    expect(engine.getOutput()[0]).toBe(200);
  });

  it('preserves the selected ID across delete and move, then deselects on removal', () => {
    const { engine } = makeEngine();
    const b = cue('b', { 0: 20 });
    engine.loadProject(projectWithSequence([cue('a', { 0: 10 }), b, cue('c', { 0: 30 })].map(cueEntry)));
    engine.loadShow('show1');
    engine.goTo(1, 0);
    engine.deleteEntry('show1', 'a');
    expect(engine.getState().playback?.mainIndex).toBe(0);
    engine.moveEntry('show1', 'b', 1);
    expect(engine.getState().playback?.mainIndex).toBe(1);
    engine.tick(0);
    expect(engine.getOutput()[0]).toBe(20);
    engine.setFader(0, 44);
    expect(b.values[0]).toBe(44);
    engine.deleteEntry('show1', 'b');
    expect(engine.getState().playback?.mainIndex).toBe(-1);
  });

  it('keeps SHOW edits temporary and rejects empty action captures and New', () => {
    const { engine } = makeEngine();
    const project = projectWithSequence([cueEntry(cue('a', { 0: 120 }))]);
    project.actions = [actionButton({ 1: 180 })];
    engine.loadProject(project);
    engine.loadShow('show1');
    engine.go();
    const before = JSON.stringify(project);
    engine.setMode('show');
    expect(engine.newProject()).toBe(false);
    expect(engine.getState().liveFaderCount).toBe(0);
    engine.overwriteAction('act');
    engine.setFader(0, 91);
    expect(engine.getState().liveFaderCount).toBe(1);
    expect(JSON.stringify(engine.getProject())).toBe(before);
  });

  it('fires zero once after Stop or Show change and ignores stale positions', () => {
    const { engine } = makeEngine();
    const p = projectWithSequence([cueEntry(cue('a', {})), cueEntry(cue('b', {}))]);
    p.shows[0].timeline = { points: [{ id: 'pt', timecodeMs: 0, type: 'go' }] };
    engine.loadProject(p);
    engine.loadShow('show1');
    engine.reportAudioPlayhead(31000, 'old');
    expect(engine.getState().playback?.mainIndex).toBe(-1);
    engine.reportAudioPlayhead(25);
    engine.timelineSeek(0);
    engine.reportAudioPlayhead(25);
    expect(engine.getState().playback?.mainIndex).toBe(0);
    engine.timelineStop();
    engine.reportAudioPlayhead(25);
    expect(engine.getState().playback?.mainIndex).toBe(1);
  });
});
