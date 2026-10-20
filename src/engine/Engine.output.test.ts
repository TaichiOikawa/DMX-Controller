import { describe, it, expect, vi } from 'vitest';
import { Engine } from './Engine';
import { defaultArtnetSettings } from '../shared/types';

/** Art-Net は既定で無効なので、送出パケットを見るテストでは明示的に有効化する。 */
const artnetOn = () => ({ ...defaultArtnetSettings(), enabled: true });

describe('Engine output', () => {
  it('reflects setFader into the composed output on tick', () => {
    const sent: Buffer[] = [];
    const engine = new Engine({ send: (p) => sent.push(p), artnet: artnetOn() });

    engine.setFader(0, 255);
    engine.setFader(1, 100);
    engine.tick(0);

    const out = engine.getOutput();
    expect(out[0]).toBe(255);
    expect(out[1]).toBe(100);
    expect(out[2]).toBe(0);

    // 送出された ArtDMX のデータ部に反映されている。
    expect(sent).toHaveLength(1);
    expect(sent[0].readUInt8(18 + 0)).toBe(255);
    expect(sent[0].readUInt8(18 + 1)).toBe(100);
  });

  it('clamps fader values to 0-255 and ignores out-of-range channels', () => {
    const engine = new Engine({ send: () => {} });
    engine.setFader(0, 999);
    engine.setFader(1, -50);
    engine.setFader(999, 200); // 範囲外 ch は無視
    engine.tick(0);
    const out = engine.getOutput();
    expect(out[0]).toBe(255);
    expect(out[1]).toBe(0);
  });

  it('increments the ArtDMX sequence each tick, skipping 0', () => {
    const sent: Buffer[] = [];
    const engine = new Engine({ send: (p) => sent.push(p), artnet: artnetOn() });
    for (let i = 0; i < 257; i++) engine.tick(i);
    expect(sent.map(packet => packet.readUInt8(12))).toEqual([
      ...Array.from({ length: 255 }, (_, i) => i + 1), 1, 2,
    ]);
  });

  it('notifies frame listeners on each tick', () => {
    const engine = new Engine({ send: () => {} });
    const cb = vi.fn();
    engine.onFrame(cb);
    engine.setFader(5, 42);
    engine.tick(0);
    expect(cb).toHaveBeenCalledTimes(1);
    const frame = cb.mock.calls[0][0] as number[];
    expect(frame[5]).toBe(42);
  });

  it('scales output by the grand master and zeroes on blackout', () => {
    const engine = new Engine({ send: () => {} });
    engine.setFader(0, 200);

    engine.setMasterLevel(128); // ~50%
    engine.tick(0);
    expect(engine.getOutput()[0]).toBe(Math.round(200 * (128 / 255)));

    engine.setBlackout(true);
    engine.tick(1);
    expect(engine.getOutput()[0]).toBe(0);

    engine.setBlackout(false);
    engine.setMasterLevel(255);
    engine.tick(2);
    expect(engine.getOutput()[0]).toBe(200); // 全データは保持されている
  });

  it('measures the output rate over a 1s window', () => {
    const engine = new Engine({ send: () => {} });
    // 25ms 間隔で 1 秒ぶんのティックを供給。
    for (let t = 0; t <= 1000; t += 25) engine.tick(t);
    const state = engine.getState();
    // 直近 1 秒に入るティック数（おおよそ 40）。
    expect(state.measuredHz).toBeGreaterThanOrEqual(39);
    expect(state.measuredHz).toBeLessThanOrEqual(41);
  });

  it.each([false, true])('sends the same final master/blackout output to physical DMX with Art-Net enabled=%s', enabled => {
    const packets: Buffer[] = [];
    const frames: number[][] = [];
    const engine = new Engine({
      send: packet => packets.push(packet),
      sendDmx: frame => frames.push([...frame]),
      artnet: { ...artnetOn(), enabled },
    });
    engine.setFader(0, 200);
    engine.setFader(511, 255);
    engine.setMasterLevel(128);
    engine.tick(0);
    engine.setBlackout(true);
    engine.tick(25);
    engine.setBlackout(false);
    engine.setMasterLevel(255);
    engine.tick(50);

    const expected = Array<number>(512).fill(0);
    expected[0] = 100;
    expected[511] = 128;
    expect(frames[0]).toEqual(expected);
    expect(frames[1]).toEqual(Array(512).fill(0));
    expected[0] = 200;
    expected[511] = 255;
    expect(frames[2]).toEqual(expected);
    expect(packets).toHaveLength(enabled ? 3 : 0);
    if (enabled) expect(packets.map(packet => [...packet.subarray(18)])).toEqual(frames);
  });

  it('unsubscribes a frame listener without disrupting the other listener', () => {
    const engine = new Engine({ send: () => {} });
    const removed = vi.fn();
    const remaining = vi.fn();
    const unsubscribe = engine.onFrame(removed);
    engine.onFrame(remaining);
    engine.tick(0);
    unsubscribe();
    unsubscribe();
    engine.tick(25);
    expect(removed).toHaveBeenCalledTimes(1);
    expect(remaining).toHaveBeenCalledTimes(2);
  });
});
