import { describe, it, expect, afterEach, vi } from 'vitest';
import { RemoteServer } from './remoteServer';
import { createDefaultStageLayout } from '../shared/types';

let server: RemoteServer | null = null;
const readers = new Set<ReadableStreamDefaultReader<Uint8Array>>();

afterEach(async () => {
  await Promise.all([...readers].map(reader => reader.cancel().catch(() => {})));
  readers.clear();
  await server?.close();
  server = null;
  vi.restoreAllMocks();
});

/** エフェメラルポート（0）で listen し、接続先 URL と PIN を返す。 */
async function startServer(): Promise<{ base: string; pin: string }> {
  const srv = new RemoteServer();
  server = srv;
  await srv.configure({ enabled: true, port: 0, pin: '1234' });
  const info = srv.getInfo();
  expect(info.enabled).toBe(true);
  expect(info.port).toBeGreaterThan(0); // 実際に割り当てられたポートが報告される
  return { base: `http://127.0.0.1:${info.port}`, pin: info.pin };
}

function auth(base: string, pin: string): Promise<Response> {
  return fetch(`${base}/api/auth`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ pin }),
    signal: AbortSignal.timeout(2000),
  });
}

async function subscribe(url: string) {
  const response = await fetch(url, { signal: AbortSignal.timeout(2000) });
  expect(response.status).toBe(200);
  const reader = response.body!.getReader();
  readers.add(reader);
  return reader;
}

// SSE messages may be split or combined into arbitrary HTTP chunks.
async function readUntil(reader: ReadableStreamDefaultReader<Uint8Array>, message: string) {
  const decoder = new TextDecoder();
  let received = '';
  while (!received.includes(message)) {
    const { value, done } = await reader.read();
    if (done) throw new Error(`SSE ended before ${message}`);
    received += decoder.decode(value, { stream: true });
  }
  return received;
}

describe('RemoteServer 認証', () => {
  it('3D プレビューは認証後に初期状態と更新を受信し、再接続時にも最新状態を受信する', async () => {
    const { base, pin } = await startServer();
    expect((await fetch(`${base}/api/visualizer/events`)).status).toBe(401);
    const { token } = await (await auth(base, pin)).json() as { token: string };
    const stage = createDefaultStageLayout();
    server!.updatePreviewStage(stage);
    server!.updatePreviewFrame([10, 20, 30]);
    const reader = await subscribe(`${base}/api/visualizer/events?token=${token}`);
    const received = await readUntil(reader, 'event: frame\ndata: [10,20,30]\n\n');
    expect(received).toContain(`event: stage\ndata: ${JSON.stringify(stage)}`);
    expect(received).toContain('event: frame\ndata: [10,20,30]');
    server!.updatePreviewFrame([0, 0, 0]);
    expect(await readUntil(reader, 'event: frame\ndata: [0,0,0]\n\n')).toContain('event: frame\ndata: [0,0,0]');
    await reader.cancel();
    const nextReader = await subscribe(`${base}/api/visualizer/events?token=${token}`);
    expect(await readUntil(nextReader, 'event: frame\ndata: [0,0,0]\n\n')).toContain('event: frame\ndata: [0,0,0]');
    await nextReader.cancel();
  });

  it('正しい PIN でトークンを発行し、そのトークンで ping が 200 になる', async () => {
    const { base, pin } = await startServer();
    const res = await auth(base, pin);
    expect(res.status).toBe(200);
    const { token } = (await res.json()) as { token: string };
    expect(token).toBeTruthy();

    expect((await fetch(`${base}/api/ping?token=${token}`)).status).toBe(200);
    expect((await fetch(`${base}/api/ping?token=bad`)).status).toBe(401);
    expect((await fetch(`${base}/api/ping`)).status).toBe(401);
  });

  it('PIN 連続失敗でクールダウンに入り、正しい PIN でも 429 になる（総当たり対策）', async () => {
    const { base, pin } = await startServer();
    for (let i = 0; i < 5; i++) {
      expect((await auth(base, '0000')).status).toBe(401);
    }
    // ロック中は正しい PIN でも拒否される。
    expect((await auth(base, pin)).status).toBe(429);
  });

  it('認証前のコマンド・イベント購読は 401 になり、コマンドを転送しない', async () => {
    const { base } = await startServer();
    const forward = vi.fn();
    server!.setCommandForwarder(forward);
    const cmd = await fetch(`${base}/api/command`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'go' }),
    });
    expect(cmd.status).toBe(401);
    expect(forward).not.toHaveBeenCalled();
    expect((await fetch(`${base}/api/events`)).status).toBe(401);
    expect((await fetch(`${base}/api/visualizer/events`)).status).toBe(401);
  });

  it('クールダウン終了時に認証を再開し、成功後は失敗回数をリセットする', async () => {
    const { base, pin } = await startServer();
    let now = Date.now();
    vi.spyOn(Date, 'now').mockImplementation(() => now);
    for (let i = 0; i < 5; i++) expect((await auth(base, '0000')).status).toBe(401);
    now += 29_999;
    expect((await auth(base, pin)).status).toBe(429);
    now += 1;
    expect((await auth(base, pin)).status).toBe(200);
    for (let i = 0; i < 4; i++) expect((await auth(base, '0000')).status).toBe(401);
    expect((await auth(base, pin)).status).toBe(200);
    expect((await auth(base, '0000')).status).toBe(401);
    expect((await auth(base, pin)).status).toBe(200);
  });

  it('トークンの12時間の有効期限を使用時に延長し、期限ちょうどで失効する', async () => {
    const { base, pin } = await startServer();
    let now = Date.now();
    vi.spyOn(Date, 'now').mockImplementation(() => now);
    const { token } = await (await auth(base, pin)).json() as { token: string };
    const ttl = 12 * 60 * 60 * 1000;
    now += ttl - 1;
    expect((await fetch(`${base}/api/ping`, { headers: { 'x-token': token } })).status).toBe(200);
    now += ttl - 1;
    expect((await fetch(`${base}/api/ping?token=${token}`)).status).toBe(200);
    now += ttl;
    expect((await fetch(`${base}/api/ping?token=${token}`)).status).toBe(401);
  });

  it('33件目のトークン発行で最古のトークンだけを失効させる', async () => {
    const { base, pin } = await startServer();
    const tokens: string[] = [];
    for (let i = 0; i < 33; i++) {
      const { token } = await (await auth(base, pin)).json() as { token: string };
      tokens.push(token);
    }
    expect(new Set(tokens).size).toBe(33);
    expect((await fetch(`${base}/api/ping?token=${tokens[0]}`)).status).toBe(401);
    for (const token of tokens.slice(1)) {
      expect((await fetch(`${base}/api/ping?token=${token}`)).status).toBe(200);
    }
  });

  it('認証済みのコマンドを転送し、不正JSONや型が不正な値は転送しない', async () => {
    const { base, pin } = await startServer();
    const { token } = await (await auth(base, pin)).json() as { token: string };
    const forward = vi.fn();
    server!.setCommandForwarder(forward);
    const post = (body: string) => fetch(`${base}/api/command`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'x-token': token }, body,
      signal: AbortSignal.timeout(2000),
    });
    expect((await post(JSON.stringify({ action: 'actionDown', id: 'a1', value: 100, fade: true, extra: 'ignored' }))).status).toBe(204);
    expect(forward).toHaveBeenLastCalledWith({ action: 'actionDown', id: 'a1', value: 100, fade: true });
    forward.mockClear();
    for (const body of ['{broken', 'null', '{}', '{"action":42}']) {
      expect((await post(body)).status).toBe(204);
    }
    expect(forward).not.toHaveBeenCalled();
    expect((await post('{"action":"go","id":42,"value":"100","fade":"true"}')).status).toBe(204);
    expect(forward).toHaveBeenCalledExactlyOnceWith({ action: 'go' });
  });

  it('無効化して再起動したサーバーは以前のトークンを受け付けない', async () => {
    const { base, pin } = await startServer();
    const { token } = await (await auth(base, pin)).json() as { token: string };
    await server!.setEnabled(false);
    expect(server!.getInfo().enabled).toBe(false);
    await server!.configure({ enabled: true, port: 0, pin });
    const restartedBase = `http://127.0.0.1:${server!.getInfo().port}`;
    expect((await fetch(`${restartedBase}/api/ping?token=${token}`)).status).toBe(401);
    expect((await auth(restartedBase, pin)).status).toBe(200);
  });
});
