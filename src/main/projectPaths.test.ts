import path from 'node:path';
import { describe, it, expect } from 'vitest';
import { createDefaultProject, type Project, type Show } from '../shared/types';
import { resolveProjectAudioPaths, toPortableProject } from './projectPaths';

/** 実行プラットフォームの絶対パスを基準に最小 Project を組む。 */
function projectWithAudio(filePath: string | undefined): Project {
  const show: Show = { id: 's1', name: 'Act 1', sequence: [] };
  if (filePath) show.audio = { filePath };
  const p = createDefaultProject();
  p.shows = [show];
  return p;
}

const projectDir = path.resolve('proj', 'songs');

describe('toPortableProject', () => {
  it.each([
    path.resolve(projectDir, '..', 'elsewhere', 'b.mp3'),
    path.join(`${projectDir}-backup`, 'b.mp3'),
  ])('配下でない絶対パス %s は絶対のまま維持する', abs => {
    const out = toPortableProject(projectWithAudio(abs), projectDir);
    expect(out.shows[0].audio?.filePath).toBe(abs);
  });

  it('音声未設定でも Project の内容を保持する', () => {
    const p = projectWithAudio(undefined);
    const out = toPortableProject(p, projectDir);
    expect(out).toEqual(p);
  });
});

describe('resolveProjectAudioPaths', () => {
  it('相対パスを projectDir 基準で絶対化する', () => {
    const p = projectWithAudio('audio/a.mp3');
    resolveProjectAudioPaths(p, projectDir);
    expect(p.shows[0].audio?.filePath).toBe(path.join(projectDir, 'audio', 'a.mp3'));
  });

  it('絶対パスはそのまま', () => {
    const abs = path.join(projectDir, 'audio', 'a.mp3');
    const p = projectWithAudio(abs);
    resolveProjectAudioPaths(p, projectDir);
    expect(p.shows[0].audio?.filePath).toBe(abs);
  });

  it('絶対化してもミキサー設定（volume/muted/solo/outputDeviceId）を保持する', () => {
    const p = projectWithAudio('audio/a.mp3');
    p.shows[0].audio = {
      ...p.shows[0].audio!,
      volume: 0.5,
      muted: true,
      solo: true,
      outputDeviceId: 'dev-1',
    };
    resolveProjectAudioPaths(p, projectDir);
    expect(p.shows[0].audio).toEqual({
      filePath: path.join(projectDir, 'audio', 'a.mp3'),
      volume: 0.5,
      muted: true,
      solo: true,
      outputDeviceId: 'dev-1',
    });
  });
});

describe('相対 ⇄ 絶対 の往復', () => {
  it('相対化と移動先での絶対化で音声設定を保持し、ライブ Project は変更しない', () => {
    const abs = path.join(projectDir, 'audio', 'a.mp3');
    const project = projectWithAudio(abs);
    project.shows[0].audio = { filePath: abs, volume: 0.5, muted: true, solo: true, outputDeviceId: 'dev-1' };
    const original = structuredClone(project);
    const portable = toPortableProject(project, projectDir);
    expect(portable.shows[0].audio).toEqual({ ...original.shows[0].audio, filePath: 'audio/a.mp3' });
    const relocatedDir = path.resolve('relocated', 'songs');
    resolveProjectAudioPaths(portable, relocatedDir);
    expect(portable.shows[0].audio).toEqual({ ...original.shows[0].audio, filePath: path.join(relocatedDir, 'audio', 'a.mp3') });
    expect(project).toEqual(original);
  });
});

/** 追加トラックに1クリップを持つ Show を組む。 */
function projectWithClip(filePath: string): Project {
  const show: Show = {
    id: 's1',
    name: 'Act 1',
    sequence: [],
    timeline: {
      points: [],
      audioTracks: [
        { id: 't1', clips: [{ id: 'c1', filePath, startMs: 0, durationMs: 1000 }], volume: 1, muted: false, solo: false },
      ],
    },
  };
  const p = createDefaultProject();
  p.shows = [show];
  return p;
}

describe('追加トラックのクリップパス', () => {
  it('配下の絶対パスを相対化し、resolve で絶対へ戻す', () => {
    const abs = path.join(projectDir, 'clips', 'c.wav');
    const portable = toPortableProject(projectWithClip(abs), projectDir);
    expect(portable.shows[0].timeline?.audioTracks?.[0].clips[0].filePath).toBe('clips/c.wav');
    resolveProjectAudioPaths(portable, projectDir);
    expect(portable.shows[0].timeline?.audioTracks?.[0].clips[0].filePath).toBe(abs);
  });

  it('クリップ書き換え時もライブ Project を変更しない', () => {
    const abs = path.join(projectDir, 'clips', 'c.wav');
    const p = projectWithClip(abs);
    const original = structuredClone(p);
    const out = toPortableProject(p, projectDir);
    resolveProjectAudioPaths(out, path.resolve('relocated'));
    expect(p).toEqual(original);
    expect(out.shows[0].timeline?.audioTracks?.[0].clips[0]).toEqual({
      ...original.shows[0].timeline!.audioTracks![0].clips[0],
      filePath: path.resolve('relocated', 'clips', 'c.wav'),
    });
  });
});
