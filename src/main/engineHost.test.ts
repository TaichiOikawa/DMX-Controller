import fs from 'node:fs/promises';
import path from 'node:path';
import os from 'node:os';
import { beforeEach, afterEach, it, expect, vi } from 'vitest';
import { Cmd } from '../shared/ipc';
import { createDefaultProject } from '../shared/types';
import { deserializeProject, serializeProject } from '../shared/persistence';
import { EngineHost } from './engineHost';

const { handlers, confirm, directory } = vi.hoisted(() => ({
  handlers: new Map<string, (...args: unknown[]) => unknown>(),
  confirm: vi.fn(() => 0),
  directory: { path: '' },
}));

vi.mock('electron', () => {
  const register = handlers.set.bind(handlers);
  return {
    ipcMain: { on: register, handle: register },
    app: { getPath: () => directory.path },
    dialog: {
      showMessageBoxSync: confirm,
      showOpenDialog: async () => ({ filePaths: [directory.path] }),
    },
  };
});
vi.mock('node:dgram', () => ({
  default: { createSocket: () => ({ bind: vi.fn(), on: vi.fn(), close: vi.fn() }) },
}));

const send = (cmd: string, ...args: unknown[]) => handlers.get(cmd)!({}, ...args);
let host: EngineHost;
let file: string;
beforeEach(async () => {
  directory.path = await fs.mkdtemp(path.join(os.tmpdir(), 'dmx-test-'));
  file = path.join(directory.path, 'live.dmxproj');
  const p = createDefaultProject();
  p.shows = [{ id: 's', name: 'A',
    sequence: [{ kind: 'cue', cue: { id: 'a', values: { 0: 50 }, fadeInMs: 0 } }],
    timeline: { points: [], audioTracks: [{
      id: 't', volume: 1, muted: false, solo: false,
      clips: [{ id: 'c', filePath: 'old/sound.wav', startMs: 30000, durationMs: 90000 }],
    }] },
  }];
  await fs.writeFile(file, serializeProject(p));
  host = new EngineHost();
  host.registerIpc();
  expect((await host.loadProjectFromPath(file)).ok).toBe(true);
});

afterEach(async () => {
  vi.restoreAllMocks();
  confirm.mockClear();
  await host.stop();
  await fs.rm(directory.path, { recursive: true, force: true });
});

it('keeps intervening edits dirty and preserves the original on failed replacement', async () => {
  send(Cmd.renameShow, 's', 'B');
  const saving = host.saveActiveForClose();
  send(Cmd.renameShow, 's', 'C');
  expect((await saving).ok).toBe(true);
  expect(host.isDirty()).toBe(true);
  const saved = await fs.readFile(file, 'utf8');
  expect(deserializeProject(saved).shows[0].name).toBe('B');
  vi.spyOn(fs, 'rename').mockRejectedValueOnce(new Error('disk error'));
  expect((await host.saveActiveForClose()).ok).toBe(false);
  expect(await fs.readFile(file, 'utf8')).toBe(saved);
  expect(await fs.readdir(directory.path)).toEqual(['live.dmxproj']);
});

it('checks immediate edits on New, Open and close and ignores New in SHOW', async () => {
  send(Cmd.loadShow, 's');
  send(Cmd.go);
  send(Cmd.setFader, { ch: 0, value: 180 });
  expect(host.isDirty()).toBe(true);
  send(Cmd.newProject);
  expect((await host.loadProjectFromPath(file)).ok).toBe(false);
  send(Cmd.setMode, 'show');
  send(Cmd.newProject);
  expect(confirm).toHaveBeenCalledTimes(2);
  expect(host.isDirty()).toBe(true);
  expect((await host.saveActiveForClose()).path).toBe(file);
});

it('relinks only the missing clip and preserves its timing', async () => {
  expect(await send(Cmd.checkMissingFiles)).toMatchObject([{ showId: 's', clipId: 'c' }]);
  const audio = path.join(directory.path, 'sound.wav');
  await fs.writeFile(audio, '');
  expect(await send(Cmd.relinkAudioFromFolder)).toEqual({ ok: true, resolved: 1 });
  expect(await send(Cmd.checkMissingFiles)).toEqual([]);
  await host.saveActiveForClose();
  const project = deserializeProject(await fs.readFile(file, 'utf8'));
  expect(project.shows[0].timeline?.audioTracks?.[0].clips[0]).toEqual({
    id: 'c', filePath: 'sound.wav', startMs: 30000, durationMs: 90000,
  });
});

it('does not mark a replacement document saved when an old save finishes', async () => {
  send(Cmd.renameShow, 's', 'B');
  const saving = host.saveActiveForClose();
  confirm.mockReturnValueOnce(1);
  send(Cmd.newProject);
  expect((await saving).ok).toBe(false);
  expect(send(Cmd.getProject)).toEqual(createDefaultProject());
  expect(host.isDirty()).toBe(false);
});

it('offers a newer backup as an unsaved document without replacing the original', async () => {
  const backup = createDefaultProject();
  backup.name = 'Recovered';
  await fs.utimes(file, 1, 1);
  await fs.writeFile(file + '.bak', serializeProject(backup));
  confirm.mockReturnValueOnce(1);
  expect((await host.loadProjectFromPath(file)).ok).toBe(true);
  expect(host.isDirty()).toBe(true);
  expect(send(Cmd.getProject)).toMatchObject({ name: 'Recovered' });
  expect(deserializeProject(await fs.readFile(file, 'utf8')).shows[0].name).toBe('A');
});

it('serializes overwrites so the latest snapshot wins', async () => {
  send(Cmd.renameShow, 's', 'B');
  const first = host.saveActiveForClose();
  send(Cmd.renameShow, 's', 'C');
  const second = host.saveActiveForClose();
  await Promise.all([first, second]);
  expect(deserializeProject(await fs.readFile(file, 'utf8')).shows[0].name).toBe('C');
  expect(host.isDirty()).toBe(false);
});
