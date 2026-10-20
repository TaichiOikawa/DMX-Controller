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

describe('authoring', () => {
  it('adds an empty cue to the master list and fader edits write into it', () => {
    const { engine } = makeEngine();
    engine.loadProject(projectWithSequence([]));
    engine.loadShow('show1');
    engine.addCue('show1'); // 空 CUE 追加 + 自動選択
    engine.setFader(0, 255);
    engine.setFader(3, 128);

    const seq = engine.getProject().shows[0].sequence;
    expect(seq).toHaveLength(1);
    expect(seq[0].kind).toBe('cue');
    if (seq[0].kind === 'cue') expect(seq[0].cue.values).toEqual({ 0: 255, 3: 128 });
  });

  it('adds an empty cue into a target group and edits write into it', () => {
    const { engine } = makeEngine();
    engine.loadProject(projectWithSequence([groupEntry('g', [])]));
    engine.loadShow('show1');
    engine.addCue('show1', { targetGroupId: 'g' }); // 子 CUE を追加 + 自動選択
    engine.setFader(5, 99);

    const entry = engine.getProject().shows[0].sequence[0];
    expect(entry.kind).toBe('group');
    if (entry.kind === 'group') {
      expect(entry.group.cues).toHaveLength(1);
      expect(entry.group.cues[0].values).toEqual({ 5: 99 });
    }
  });

  it('authors a cue then plays it back end-to-end', () => {
    const { engine } = makeEngine();
    engine.loadProject(projectWithSequence([]));
    engine.loadShow('show1');
    engine.addCue('show1', { fadeInMs: 0 });
    engine.setFader(7, 99); // 選択中 CUE へ書き込み
    engine.deselectCue(); // 頭出しし直すため選択解除
    engine.setFader(7, 0); // 未選択 → ライブのみ（CUE 値は不変）
    engine.go();
    engine.tick(0);
    expect(engine.getOutput()[7]).toBe(99); // CUE 値で再生（faderLive は無視）
  });

  it('addGroupEntry then setGroupLoop', () => {
    const { engine } = makeEngine();
    engine.loadProject(projectWithSequence([]));
    engine.addGroupEntry('show1', 'Chase');
    const entry = engine.getProject().shows[0].sequence[0];
    expect(entry.kind).toBe('group');
    if (entry.kind === 'group') {
      engine.setGroupLoop(entry.group.id, true);
      const after = engine.getProject().shows[0].sequence[0];
      if (after.kind === 'group') expect(after.group.loop).toBe(true);
    }
  });

  it('inserts an empty cue at a given index and edits write into it', () => {
    const { engine } = makeEngine();
    engine.loadProject(
      projectWithSequence([cueEntry(cue('a', { 0: 1 })), cueEntry(cue('b', { 0: 2 }))]),
    );
    engine.loadShow('show1');
    engine.addCue('show1', { atIndex: 1 }); // [a, new, b]、new を自動選択
    engine.setFader(0, 50);
    const seq = engine.getProject().shows[0].sequence;
    expect(seq).toHaveLength(3);
    if (seq[0].kind === 'cue' && seq[1].kind === 'cue' && seq[2].kind === 'cue') {
      expect(seq[0].cue.id).toBe('a');
      expect(seq[1].cue.values).toEqual({ 0: 50 }); // 挿入 CUE へ書き込み
      expect(seq[2].cue.id).toBe('b'); // 既存は後ろへ
    }
  });

  it('duplicateEntry clones a cue with a new id right after it', () => {
    const { engine } = makeEngine();
    engine.loadProject(projectWithSequence([cueEntry(cue('a', { 0: 50 }))]));
    engine.updateCue('a', { name: 'orig' });
    engine.duplicateEntry('show1', 'a');
    const seq = engine.getProject().shows[0].sequence;
    expect(seq).toHaveLength(2);
    if (seq[0].kind === 'cue' && seq[1].kind === 'cue') {
      expect(seq[1].cue.id).not.toBe('a');
      expect(seq[1].cue.name).toBe('orig');
      expect(seq[1].cue.values).toEqual({ 0: 50 });
    }
  });

  it('deleteEntry removes a master entry and updates the footprint', () => {
    const { engine } = makeEngine();
    engine.loadProject(projectWithSequence([cueEntry(cue('c1', { 0: 50 }))]));
    engine.loadShow('show1');
    engine.deleteEntry('show1', 'c1');
    expect(engine.getProject().shows[0].sequence).toHaveLength(0);
    engine.setFader(0, 77);
    engine.tick(0);
    expect(engine.getOutput()[0]).toBe(77); // footprint cleared -> fader passes
  });

  it('deleteShow removes a show from the project', () => {
    const { engine } = makeEngine();
    const p = projectWithSequence([]);
    p.shows.push({ id: 'show2', name: 'Show 2', sequence: [] });
    engine.loadProject(p);
    engine.deleteShow('show1');
    const shows = engine.getProject().shows;
    expect(shows).toHaveLength(1);
    expect(shows[0].id).toBe('show2');
  });

  it('deleteShow unloads the show first when it is active', () => {
    const { engine } = makeEngine();
    engine.loadProject(projectWithSequence([]));
    engine.loadShow('show1');
    expect(engine.getState().activeShowId).toBe('show1');
    engine.deleteShow('show1');
    expect(engine.getProject().shows).toHaveLength(0);
    expect(engine.getState().activeShowId).toBeNull();
  });

  it('deleteShow can be undone', () => {
    const { engine } = makeEngine();
    engine.loadProject(projectWithSequence([]));
    engine.deleteShow('show1');
    expect(engine.getProject().shows).toHaveLength(0);
    engine.undo();
    expect(engine.getProject().shows).toHaveLength(1);
    expect(engine.getProject().shows[0].id).toBe('show1');
  });
});

describe('CUE authoring selection', () => {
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
