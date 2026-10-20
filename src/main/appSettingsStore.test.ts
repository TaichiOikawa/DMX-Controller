import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createDefaultAppSettings, deserializeAppSettings, serializeAppSettings } from '../shared/appSettings';
import { AppSettingsStore } from './appSettingsStore';

// The store is tested against real temporary files without starting Electron.
vi.mock('electron', () => ({ app: { getPath: () => { throw new Error('Pass a test file path'); } } }));

let directory: string;
let filePath: string;

beforeEach(() => {
  vi.useFakeTimers();
  directory = fs.mkdtempSync(path.join(os.tmpdir(), 'dmx-settings-'));
  filePath = path.join(directory, 'nested', 'settings.json');
});

afterEach(() => {
  vi.clearAllTimers();
  vi.useRealTimers();
  vi.restoreAllMocks();
  fs.rmSync(directory, { recursive: true, force: true });
});

function savedSettings() {
  return deserializeAppSettings(fs.readFileSync(filePath, 'utf-8'));
}

describe('AppSettingsStore', () => {
  it('starts safely without a file and does not create one until settings change', () => {
    const store = new AppSettingsStore(filePath);
    expect(store.isFirstRun()).toBe(true);
    expect(store.get()).toEqual(createDefaultAppSettings());
    store.flush();
    expect(fs.existsSync(filePath)).toBe(false);
  });

  it.each(['valid', 'broken'] as const)('does not allow first-run migration over an existing %s settings file', kind => {
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    const settings = createDefaultAppSettings();
    settings.remote.pin = '0421';
    fs.writeFileSync(filePath, kind === 'valid' ? serializeAppSettings(settings) : '{broken');
    const store = new AppSettingsStore(filePath);
    expect(store.isFirstRun()).toBe(false);
    expect(store.get()).toEqual(kind === 'valid' ? settings : createDefaultAppSettings());
  });

  it('debounces consecutive changes and persists the latest settings from all sections', () => {
    const store = new AppSettingsStore(filePath);
    const write = vi.spyOn(fs, 'writeFileSync');
    store.setRemote({ pin: '0421' });
    vi.advanceTimersByTime(399);
    expect(fs.existsSync(filePath)).toBe(false);
    store.setRemote({ enabled: true });
    store.setArtnet({ ...store.getArtnet(), targetIp: '192.168.0.20' });
    store.setOpenDmx({ enabled: true, portPath: 'COM7', kind: 'pico' });
    vi.advanceTimersByTime(399);
    expect(write).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(write).toHaveBeenCalledTimes(1);
    expect(savedSettings()).toEqual(store.get());
    expect(new AppSettingsStore(filePath).get()).toEqual(store.get());
  });

  it('flushes pending changes immediately and cancels the delayed duplicate write', () => {
    const store = new AppSettingsStore(filePath);
    const write = vi.spyOn(fs, 'writeFileSync');
    store.setRemote({ pin: '0007' });
    store.flush();
    expect(savedSettings().remote.pin).toBe('0007');
    store.flush();
    vi.advanceTimersByTime(1000);
    expect(write).toHaveBeenCalledTimes(1);
    store.setRemote({ enabled: true });
    store.flush();
    expect(write).toHaveBeenCalledTimes(2);
    expect(savedSettings().remote).toMatchObject({ pin: '0007', enabled: true });
  });

  it('keeps caller mutations out of memory and persisted settings', () => {
    const store = new AppSettingsStore(filePath);
    const artnet = { ...store.getArtnet(), targetIp: '192.168.0.20' };
    const openDmx = { enabled: true, portPath: 'COM7', kind: 'pico' as const };
    const remote = { pin: '0421' };
    store.setArtnet(artnet);
    store.setOpenDmx(openDmx);
    store.setRemote(remote);
    const expected = store.get();
    artnet.targetIp = 'mutated';
    openDmx.portPath = 'mutated';
    remote.pin = '9999';
    store.get().artnet.enabled = true;
    store.getArtnet().targetIp = 'mutated';
    store.getOpenDmx().portPath = 'mutated';
    store.getRemote().pin = '9999';
    store.flush();
    expect(store.get()).toEqual(expected);
    expect(savedSettings()).toEqual(expected);
  });
});
