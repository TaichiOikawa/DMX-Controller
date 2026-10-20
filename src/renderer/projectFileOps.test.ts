import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { MissingFile } from '../shared/ipc';
import { fileNewProject, fileOpenPendingProject, fileOpenProject } from './projectFileOps';

const state = vi.hoisted(() => ({ dirty: false, setMissingFiles: vi.fn() }));
vi.mock('./store', () => ({ useDmxStore: { getState: () => state } }));

const confirm = vi.fn();
const alert = vi.fn();
const dmx = {
  newProject: vi.fn(),
  loadProject: vi.fn(),
  consumePendingOpenFile: vi.fn(),
  loadProjectFromPath: vi.fn(),
};

beforeEach(() => {
  vi.resetAllMocks();
  state.dirty = false;
  confirm.mockReturnValue(true);
  dmx.loadProject.mockResolvedValue({ ok: true });
  dmx.loadProjectFromPath.mockResolvedValue({ ok: true });
  dmx.consumePendingOpenFile.mockResolvedValue('/shows/act1.dmxproj');
  vi.stubGlobal('window', { confirm, dmx });
  vi.stubGlobal('alert', alert);
});

afterEach(() => vi.unstubAllGlobals());

describe('Project replacement and unsaved changes', () => {
  const operations = [
    { name: 'new project', run: fileNewProject, command: dmx.newProject },
    { name: 'open dialog', run: fileOpenProject, command: dmx.loadProject },
    { name: 'OS file association', run: fileOpenPendingProject, command: dmx.loadProjectFromPath },
  ];

  it.each(operations)('does not replace unsaved work when $name is cancelled', async ({ run, command }) => {
    state.dirty = true;
    confirm.mockReturnValue(false);
    await run();
    expect(confirm).toHaveBeenCalledTimes(1);
    expect(command).not.toHaveBeenCalled();
    expect(state.setMissingFiles).not.toHaveBeenCalled();
    expect(alert).not.toHaveBeenCalled();
  });

  it.each(operations)('proceeds with $name after the user accepts discarding changes', async ({ run, command }) => {
    state.dirty = true;
    await run();
    expect(confirm).toHaveBeenCalledTimes(1);
    expect(command).toHaveBeenCalledTimes(1);
  });

  it('opens an OS-provided path without prompting when there are no unsaved changes', async () => {
    await fileOpenPendingProject();
    expect(dmx.loadProjectFromPath).toHaveBeenCalledExactlyOnceWith('/shows/act1.dmxproj');
    expect(confirm).not.toHaveBeenCalled();
  });

  it('does not prompt or load when the OS has no pending path', async () => {
    state.dirty = true;
    dmx.consumePendingOpenFile.mockResolvedValue(null);
    await fileOpenPendingProject();
    expect(confirm).not.toHaveBeenCalled();
    expect(dmx.loadProjectFromPath).not.toHaveBeenCalled();
  });

  it.each([
    { name: 'open dialog', run: fileOpenProject, command: dmx.loadProject },
    { name: 'OS file association', run: fileOpenPendingProject, command: dmx.loadProjectFromPath },
  ])('reports load errors and opens audio relinking only after a successful $name load', async ({ run, command }) => {
    const missing: MissingFile[] = [{ showId: 's1', showName: 'Act 1', filePath: '/audio/missing.wav' }];
    command.mockResolvedValue({ ok: false, error: 'broken project', missingFiles: missing });
    await run();
    expect(alert).toHaveBeenCalledExactlyOnceWith('読込に失敗しました: broken project');
    expect(state.setMissingFiles).not.toHaveBeenCalled();
    command.mockResolvedValue({ ok: false, missingFiles: missing });
    await run();
    expect(state.setMissingFiles).not.toHaveBeenCalled();
    command.mockResolvedValue({ ok: true, missingFiles: missing });
    await run();
    expect(state.setMissingFiles).toHaveBeenCalledExactlyOnceWith(missing);
  });
});
