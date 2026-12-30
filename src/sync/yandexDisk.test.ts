import { describe, it, expect, vi } from 'vitest';
import { createDiskClient, DiskApiError, FetchLike } from './yandexDisk';

const noSleep = async () => {};
function jsonResp(body: unknown, status = 200): Response {
  return new Response(body === undefined ? null : JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}
const authHeader = (init?: RequestInit) => new Headers(init?.headers).get('Authorization');

describe('yandexDisk client', () => {
  it('verifyToken ходит только в resources?path=app:/ с Authorization и без ретраев на 401', async () => {
    const fetchMock = vi.fn(async () => jsonResp({ error: 'UnauthorizedError' }, 401));
    const client = createDiskClient({ token: 'my-token', fetchImpl: fetchMock as unknown as FetchLike, sleep: noSleep });
    await expect(client.verifyToken()).rejects.toBeInstanceOf(DiskApiError);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toContain('https://cloud-api.yandex.net/v1/disk/resources?');
    expect(url).toContain('path=app%3A%2F');
    expect(authHeader(init)).toBe('OAuth my-token');
  });

  it('verifyToken различает 403 квоты и 403 прав', async () => {
    const q = createDiskClient({ token: 't', fetchImpl: async () => jsonResp({ error: 'DiskQuotaExceededError' }, 403), sleep: noSleep });
    await expect(q.verifyToken()).rejects.toMatchObject({ kind: 'quota' });
    const f = createDiskClient({ token: 't', fetchImpl: async () => jsonResp({ error: 'ForbiddenError' }, 403), sleep: noSleep });
    await expect(f.verifyToken()).rejects.toMatchObject({ kind: 'forbidden' });
  });

  it('readFileJson скачивает по href без Authorization и подтверждает 404 повторами', async () => {
    const calls: { url: string; init?: RequestInit }[] = [];
    const fetchMock: FetchLike = async (input, init) => {
      calls.push({ url: input, init });
      if (input.includes('/v1/disk/resources/download')) return jsonResp({ href: 'https://downloader.disk.yandex.ru/dl/123' });
      return new Response('{"schemaVersion":1}', { status: 200 });
    };
    const client = createDiskClient({ token: 'tok', fetchImpl: fetchMock, sleep: noSleep });
    const res = await client.readFileJson('app:/planner-data.json');
    expect(res.exists).toBe(true);
    expect(res.data).toEqual({ schemaVersion: 1 });
    const dl = calls[1];
    expect(dl.url).toBe('https://downloader.disk.yandex.ru/dl/123');
    expect(authHeader(dl.init)).toBeNull();

    let downloadHits = 0;
    const missingFetch: FetchLike = async (input) => {
      if (input.includes('/v1/disk/resources/download')) downloadHits++;
      return jsonResp({ message: 'not found' }, 404);
    };
    const c2 = createDiskClient({ token: 'tok', fetchImpl: missingFetch, sleep: noSleep });
    const missing = await c2.readFileJson('app:/planner-data.json');
    expect(missing.exists).toBe(false);
    expect(downloadHits).toBe(3);
  });

  it('readFileJson переживает одиночный временный 404, когда метаданные говорят, что файл есть', async () => {
    let downloads = 0;
    const fetchMock: FetchLike = async (url) => {
      if (url.includes('/v1/disk/resources/download')) {
        downloads++;
        if (downloads === 1) return jsonResp({ message: 'temp 404' }, 404);
        return jsonResp({ href: 'https://downloader.disk.yandex.ru/ok' });
      }
      if (url.includes('/resources?')) return jsonResp({ path: 'disk:/Приложения/X/planner-data.json', type: 'file' });
      return new Response('{"ok":true}', { status: 200 });
    };
    const client = createDiskClient({ token: 't', fetchImpl: fetchMock, sleep: noSleep });
    const r = await client.readFileJson('app:/planner-data.json');
    expect(r.exists).toBe(true);
    expect(r.data).toEqual({ ok: true });
    expect(downloads).toBe(2);
  });

  it('readFileJson бросает ошибку, а не возвращает exists:false, когда метаданные говорят, что файл есть, но download стабильно 404', async () => {
    let downloads = 0;
    let putCalls = 0;
    const fetchMock: FetchLike = async (url, init) => {
      if ((init?.method ?? 'GET').toUpperCase() === 'PUT') putCalls++;
      if (url.includes('/v1/disk/resources/download')) {
        downloads++;
        return jsonResp({ message: 'stable 404' }, 404);
      }
      if (url.includes('/resources?')) return jsonResp({ path: 'disk:/x/planner-data.json', type: 'file' });
      return jsonResp({ message: 'not found' }, 404);
    };
    const client = createDiskClient({ token: 't', fetchImpl: fetchMock, sleep: noSleep });
    await expect(client.readFileJson('app:/planner-data.json')).rejects.toBeInstanceOf(DiskApiError);
    expect(downloads).toBe(3);
    expect(putCalls).toBe(0);
  });

  it('writeFileJson: upload -> PUT без Authorization -> опрос operation до success -> перечитывание и confirm', async () => {
    let opPolls = 0;
    let downloads = 0;
    const calls: { url: string; method: string; hasAuth: boolean; body?: string }[] = [];
    const fetchMock: FetchLike = async (url, init) => {
      const method = (init?.method ?? 'GET').toUpperCase();
      calls.push({ url, method, hasAuth: authHeader(init) !== null, body: typeof init?.body === 'string' ? init.body : undefined });
      if (url.includes('/resources/upload')) return jsonResp({ href: 'https://uploader.test/up/1', operation_id: 'op1' });
      if (url === 'https://uploader.test/up/1' && method === 'PUT') return jsonResp({}, 202);
      if (url.includes('/operations/')) {
        opPolls++;
        return jsonResp({ status: opPolls < 2 ? 'in-progress' : 'success' });
      }
      if (url.includes('/resources/download')) {
        downloads++;
        return jsonResp({ href: `https://downloader.disk.yandex.ru/dl/${downloads}` });
      }
      return new Response('{"ok":1}', { status: 200 });
    };
    const client = createDiskClient({ token: 'secret-token', fetchImpl: fetchMock, sleep: noSleep });
    const putRes = await client.writeFileJson('app:/planner-data.json', { ok: 1 });
    expect(putRes.confirmed).toBe(true);
    expect(putRes.remoteData).toEqual({ ok: 1 });
    expect(opPolls).toBe(2);
    const putCall = calls.find((c) => c.method === 'PUT')!;
    expect(putCall.hasAuth).toBe(false);
    expect(putCall.body).toBe('{"ok":1}');
  });

  it('writeFileJson при постоянном несовпадении confirm делает 5 попыток и возвращает confirmed:false', async () => {
    let checks = 0;
    const fetchMock: FetchLike = async (url, init) => {
      const method = (init?.method ?? 'GET').toUpperCase();
      if (url.includes('/resources/upload')) return jsonResp({ href: 'https://uploader.test/up/2' });
      if (method === 'PUT') return jsonResp({}, 201);
      if (url.includes('/resources/download')) return jsonResp({ href: 'https://downloader.disk.yandex.ru/x' });
      checks++;
      return new Response('{"old":true}', { status: 200 });
    };
    const client = createDiskClient({ token: 't', fetchImpl: fetchMock, sleep: noSleep });
    const res = await client.writeFileJson('app:/planner-data.json', { fresh: true }, { confirm: () => false });
    expect(res.confirmed).toBe(false);
    expect(checks).toBe(5);
  });

  it('writeFileJson с relayUrl шлёт тело через POST relayUrl, а не PUT напрямую на uploader', async () => {
    const urls: string[] = [];
    let relayBody: unknown = null;
    const fetchMock: FetchLike = async (url, init) => {
      urls.push(`${init?.method ?? 'GET'} ${url}`);
      if (url === 'https://relay.workers.dev/relay') {
        relayBody = JSON.parse(String(init?.body));
        return jsonResp({ status: 201 });
      }
      if (url.includes('/resources/upload')) return jsonResp({ href: 'https://uploader.test/relay-target' });
      if (url.includes('/resources/download')) return jsonResp({ href: 'https://downloader.disk.yandex.ru/r' });
      return new Response('{"v":1}', { status: 200 });
    };
    const client = createDiskClient({ token: 't', fetchImpl: fetchMock, relayUrl: 'https://relay.workers.dev/relay', sleep: noSleep });
    const res = await client.writeFileJson('app:/planner-data.json', { v: 1 });
    expect(res.confirmed).toBe(true);
    expect(relayBody).toEqual({ href: 'https://uploader.test/relay-target', body: '{"v":1}' });
    expect(urls.some((u) => u.startsWith('PUT https://uploader.test'))).toBe(false);
  });

  it('ретраит временные 503 при чтении метаданных (до 3 попыток)', async () => {
    let n = 0;
    const fetchMock: FetchLike = async () => {
      n++;
      if (n < 3) return jsonResp({ message: 'try later' }, 503);
      return jsonResp({ path: 'disk:/Приложения/Test', type: 'dir' });
    };
    const client = createDiskClient({ token: 't', fetchImpl: fetchMock, sleep: noSleep });
    const meta = await client.getMetadata('app:/');
    expect(meta.exists).toBe(true);
    expect(n).toBe(3);
  });
});
