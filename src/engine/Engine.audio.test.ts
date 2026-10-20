import { describe, it, expect } from 'vitest';
import { Engine } from './Engine';
import { AUDIO_TRACK_COUNT, createDefaultProject, type Project, type SequenceEntry } from '../shared/types';

function projectWithShow(): Project {
  const p = createDefaultProject();
  p.shows = [{ id: 'show1', name: 'Show 1', sequence: [] }];
  return p;
}

function makeEngine() {
  const engine = new Engine({ send: () => {}, nowFn: () => 0 });
  engine.loadProject(projectWithShow());
  engine.loadShow('show1');
  return engine;
}

function tracks(engine: Engine) {
  return engine.getProject().shows[0].timeline?.audioTracks ?? [];
}

describe('追加オーディオトラック / クリップ', () => {
  it('最初のクリップ追加で固定本数のトラックを生成し、開始位置順に並べる', () => {
    const engine = makeEngine();
    engine.addAudioClip('show1', 0, '/a.wav', 2000, 1000);
    engine.addAudioClip('show1', 0, '/b.wav', 500, 1000);

    const t = tracks(engine);
    expect(t).toHaveLength(AUDIO_TRACK_COUNT);
    expect(t[0].clips.map((c) => c.filePath)).toEqual(['/b.wav', '/a.wav']);
    expect(t[0].clips[0].startMs).toBe(500);
    expect(t[0].clips[1].durationMs).toBe(1000);
  });

  it('クリップ追加は負の開始位置を 0 へクランプする', () => {
    const engine = makeEngine();
    engine.addAudioClip('show1', 1, '/a.wav', -100, 500);
    expect(tracks(engine)[1].clips[0].startMs).toBe(0);
  });

  it('moveAudioClip は開始位置を更新して再ソートする', () => {
    const engine = makeEngine();
    engine.addAudioClip('show1', 0, '/a.wav', 0, 1000);
    engine.addAudioClip('show1', 0, '/b.wav', 2000, 1000);
    const aId = tracks(engine)[0].clips.find((c) => c.filePath === '/a.wav')!.id;

    engine.moveAudioClip('show1', 0, aId, 5000);
    const order = tracks(engine)[0].clips.map((c) => c.filePath);
    expect(order).toEqual(['/b.wav', '/a.wav']);
  });

  it('removeAudioClip は対象クリップを削除する', () => {
    const engine = makeEngine();
    engine.addAudioClip('show1', 0, '/a.wav', 0, 1000);
    const id = tracks(engine)[0].clips[0].id;
    engine.removeAudioClip('show1', 0, id);
    expect(tracks(engine)[0].clips).toHaveLength(0);
  });

  it('clearAudioTrack はトラックの全クリップを削除する', () => {
    const engine = makeEngine();
    engine.addAudioClip('show1', 0, '/a.wav', 0, 1000);
    engine.addAudioClip('show1', 0, '/b.wav', 2000, 1000);
    engine.clearAudioTrack('show1', 0);
    expect(tracks(engine)[0].clips).toHaveLength(0);
  });

  it('setAudioTrackProps は音量(0..1クランプ)/ミュート/ソロを反映し、トラックを生成する', () => {
    const engine = makeEngine();
    engine.setAudioTrackProps('show1', 2, { volume: 1.5, muted: true, solo: true });
    const t = tracks(engine)[2];
    expect(t.volume).toBe(1);
    expect(t.muted).toBe(true);
    expect(t.solo).toBe(true);
  });

  it('SHOW モードではクリップ編集を無視する（ミキサー操作は許可）', () => {
    const engine = makeEngine();
    engine.setMode('show');
    engine.addAudioClip('show1', 0, '/a.wav', 0, 1000);
    expect(tracks(engine).every((t) => t.clips.length === 0)).toBe(true);

    // 音量/ミュート/ソロは SHOW 中でも反映される。
    engine.setAudioTrackProps('show1', 0, { volume: 0.5 });
    expect(tracks(engine)[0].volume).toBe(0.5);
  });
});

describe('メイン音声のミキサー操作', () => {
  it('setMainAudioProps は音量(0..1クランプ)/ミュート/ソロを反映する', () => {
    const engine = makeEngine();
    engine.setShowAudio('show1', '/main.wav');
    engine.setMainAudioProps('show1', { volume: 2, muted: true, solo: true });
    const audio = engine.getProject().shows[0].audio!;
    expect(audio.volume).toBe(1);
    expect(audio.muted).toBe(true);
    expect(audio.solo).toBe(true);
  });

  it('音声未設定なら setMainAudioProps は無視する', () => {
    const engine = makeEngine();
    engine.setMainAudioProps('show1', { volume: 0.5 });
    expect(engine.getProject().shows[0].audio).toBeUndefined();
  });

  it('setShowAudio はファイル変更時も音量/ミュート/ソロを保持する', () => {
    const engine = makeEngine();
    engine.setShowAudio('show1', '/a.wav');
    engine.setMainAudioProps('show1', { volume: 0.3, muted: true });
    engine.setShowAudio('show1', '/b.wav');
    const audio = engine.getProject().shows[0].audio!;
    expect(audio.filePath).toBe('/b.wav');
    expect(audio.volume).toBe(0.3);
    expect(audio.muted).toBe(true);
  });
});

describe('出力デバイス（outputDeviceId）', () => {
  it('setAudioTrackProps で deviceId を設定・空文字で既定へ戻す', () => {
    const engine = makeEngine();
    engine.setAudioTrackProps('show1', 0, { outputDeviceId: 'dev-A' });
    expect(tracks(engine)[0].outputDeviceId).toBe('dev-A');
    engine.setAudioTrackProps('show1', 0, { outputDeviceId: '' });
    expect(tracks(engine)[0].outputDeviceId).toBeUndefined();
  });

  it('setMainAudioProps で deviceId を設定・null で既定へ戻す', () => {
    const engine = makeEngine();
    engine.setShowAudio('show1', '/main.wav');
    engine.setMainAudioProps('show1', { outputDeviceId: 'dev-B' });
    expect(engine.getProject().shows[0].audio!.outputDeviceId).toBe('dev-B');
    engine.setMainAudioProps('show1', { outputDeviceId: null });
    expect(engine.getProject().shows[0].audio!.outputDeviceId).toBeUndefined();
  });
});

describe('Show audio file editing', () => {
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
});
