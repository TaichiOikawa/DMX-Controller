import { afterEach, expect, it, vi } from 'vitest';
import { Engine } from '../engine/Engine';
import { createDefaultProject } from '../shared/types';
import { useDmxStore } from './store';

afterEach(() => vi.unstubAllGlobals());

it('reschedules late, moved and rerouted clips, then resets transport on Show change', async () => {
  const nodes: { start: ReturnType<typeof vi.fn>; stop: ReturnType<typeof vi.fn> }[] = [];
  const contexts: FakeContext[] = [];
  class FakeContext {
    currentTime = 0;
    destination = {};
    constructor() { contexts.push(this); }
    createGain() { return { gain: { value: 1 }, connect: vi.fn(), disconnect: vi.fn() }; }
    createChannelSplitter() { return this.createGain(); }
    createAnalyser() { return { fftSize: 0 }; }
    createBufferSource() {
      const node = { start: vi.fn(), stop: vi.fn(), connect: vi.fn(), disconnect: vi.fn() };
      nodes.push(node);
      return node;
    }
    async decodeAudioData() { return { duration: 90 }; }
    async setSinkId(id: string) { if (id === 'missing') throw new Error('unavailable'); }
    async close() {}
    async resume() {}
  }
  vi.stubGlobal('AudioContext', FakeContext);
  vi.stubGlobal('requestAnimationFrame', () => 1);
  vi.stubGlobal('cancelAnimationFrame', vi.fn());
  vi.stubGlobal('window', {
    requestIdleCallback: vi.fn(),
    dmx: { readAudioFile: async () => ({ ok: true, data: new ArrayBuffer(1) }), reportAudioLevels: vi.fn() },
  });
  const engine = new Engine({ send: vi.fn() });
  const store = useDmxStore.getState();
  const p = createDefaultProject();
  const clip = { id: 'c', filePath: 'sound.wav', startMs: 30000, durationMs: 90000 };
  const track = { id: 'track', volume: 1, solo: false, muted: false, clips: [clip] };
  p.shows = [
    { id: 'a', name: 'A', sequence: [], timeline: { points: [], audioTracks: [track] } },
    { id: 'b', name: 'B', sequence: [], timeline: { points: [{ id: 'pt', type: 'go', timecodeMs: 100000 }] } },
  ];
  engine.loadProject(p);
  store.setProject(structuredClone(p));
  engine.loadShow('a');
  store.setEngineState(engine.getState());
  expect(useDmxStore.getState().transport.durationMs).toBe(120000);
  store.transportPlay();
  expect(nodes).toHaveLength(0);
  await vi.waitFor(() => expect(nodes).toHaveLength(1));
  expect(nodes[0].start).toHaveBeenCalledWith(30, 0);
  contexts[0].currentTime = 10;
  Object.assign(track, { outputDeviceId: 'usb' });
  store.setProject(structuredClone(p));
  expect(nodes[0].stop).toHaveBeenCalledOnce();
  expect(nodes[1].start).toHaveBeenCalledWith(20, 0);
  clip.startMs = 40000;
  store.setProject(structuredClone(p));
  expect(nodes[2].start).toHaveBeenCalledWith(30, 0);
  track.clips = [];
  store.setProject(structuredClone(p));
  expect(nodes[2].stop).toHaveBeenCalledOnce();
  Object.assign(track, { outputDeviceId: 'missing' });
  store.setProject(structuredClone(p));
  await vi.waitFor(() => expect(useDmxStore.getState().sinkErrors.missing).toContain('unavailable'));
  engine.loadShow('b');
  store.setEngineState(engine.getState());
  expect(useDmxStore.getState().transport).toEqual({ playing: false, playheadMs: 0, durationMs: 110000 });
});
