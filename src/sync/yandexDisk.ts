export type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;
export type DiskErrorKind = 'unauthorized' | 'forbidden' | 'quota' | 'notFound' | 'network' | 'timeout' | 'http' | 'invalidData';

export class DiskApiError extends Error {
  constructor(public status: number, message: string, public kind: DiskErrorKind, public code?: string) {
    super(message);
    this.name = 'DiskApiError';
  }
}

export interface DiskMetadata { exists: boolean; md5?: string; modified?: string; }
export interface ReadFileResult { exists: boolean; data: unknown | null; }
export interface WriteResult { confirmed: boolean; remoteData: unknown | null; }
export interface DiskClient {
  verifyToken(): Promise<void>;
  getMetadata(path: string): Promise<DiskMetadata>;
  readFileJson(path: string): Promise<ReadFileResult>;
  writeFileJson(path: string, data: unknown, opts?: { confirm?: (remoteData: unknown) => boolean }): Promise<WriteResult>;
}

const API = 'https://cloud-api.yandex.net';
const encPath = (p: string) => encodeURIComponent(p);
const defaultSleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));
const realFetch: FetchLike = (input, init) => fetch(input, init);

export function createDiskClient(opts: {
  token: string; fetchImpl?: FetchLike; relayUrl?: string; sleep?: (ms: number) => Promise<void>; timeoutMs?: number;
}): DiskClient {
  const fetchImpl = opts.fetchImpl ?? realFetch;
  const sleep = opts.sleep ?? defaultSleep;
  const timeoutMs = opts.timeoutMs ?? 20_000;

  function mapApiError(status: number, body: Record<string, unknown> | null, onHref: boolean): DiskApiError {
    const code = typeof body?.error === 'string' ? body.error : undefined;
    const descRaw = body?.description ?? body?.message;
    const desc = typeof descRaw === 'string' ? descRaw : '';
    if (!onHref) {
      if (status === 401) return new DiskApiError(401, 'Токен недействителен или истёк. Получите новый токен в Яндексе.', 'unauthorized', code);
      if (status === 403) {
        if (code && code.toLowerCase().includes('quota')) {
          return new DiskApiError(status, 'На Яндекс.Диске недостаточно свободного места.', 'quota', code);
        }
        return new DiskApiError(403, 'Нет доступа к папке приложения. Проверьте право «Доступ к папке приложения» у OAuth-приложения и тот же Client ID.', 'forbidden', code);
      }
    }
    if (status === 404) return new DiskApiError(404, 'Файл не найден на Диске (404)', 'notFound', code);
    if (status === 507) return new DiskApiError(507, 'На Яндекс.Диске недостаточно свободного места.', 'quota', code);
    return new DiskApiError(status, `Ошибка Яндекс.Диска (HTTP ${status})${desc ? ': ' + desc : ''}`, 'http', code);
  }

  function isRetryable(e: unknown): boolean {
    if (e instanceof DiskApiError) {
      return e.kind === 'network' || e.kind === 'timeout' || e.status === 429 || e.status === 423 || e.status >= 500;
    }
    return true;
  }

  async function withRetry<T>(fn: () => Promise<T>): Promise<T> {
    const delays = [2000, 5000];
    let attempt = 0;
    for (;;) {
      try {
        return await fn();
      } catch (e) {
        if (attempt >= delays.length || !isRetryable(e)) throw e;
        await sleep(delays[attempt]);
        attempt++;
      }
    }
  }

  async function rawApiFetch(url: string, init: RequestInit = {}): Promise<Response> {
    const headers = new Headers(init.headers ?? {});
    headers.set('Authorization', `OAuth ${opts.token}`);
    try {
      return await fetchImpl(url, { ...init, headers, signal: init.signal ?? AbortSignal.timeout(timeoutMs) });
    } catch (e: unknown) {
      const name = e instanceof Error ? e.name : '';
      if (name === 'TimeoutError' || name === 'AbortError') throw new DiskApiError(0, 'Превышено время ожидания ответа Яндекс.Диска.', 'timeout');
      throw new DiskApiError(0, 'Нет связи с Яндекс.Диском (проверьте интернет).', 'network');
    }
  }

  async function apiJson(url: string, init: RequestInit = {}): Promise<Record<string, unknown>> {
    return withRetry(async () => {
      const resp = await rawApiFetch(url, init);
      if (!resp.ok) {
        let body: Record<string, unknown> | null = null;
        try { body = await resp.json() as Record<string, unknown>; } catch { body = null; }
        throw mapApiError(resp.status, body, false);
      }
      try {
        return (await resp.json()) as Record<string, unknown>;
      } catch {
        throw new DiskApiError(resp.status, 'Некорректный ответ от Яндекс.Диска (не JSON).', 'http');
      }
    });
  }

  async function getMetadata(path: string): Promise<DiskMetadata> {
    try {
      const json = await apiJson(`${API}/v1/disk/resources?path=${encPath(path)}&fields=path,md5,modified`);
      return { exists: true, md5: typeof json.md5 === 'string' ? json.md5 : undefined, modified: typeof json.modified === 'string' ? json.modified : undefined };
    } catch (e) {
      if (e instanceof DiskApiError && e.status === 404) return { exists: false };
      throw e;
    }
  }

  async function downloadHref(path: string): Promise<string> {
    const json = await apiJson(`${API}/v1/disk/resources/download?path=${encPath(path)}`);
    if (typeof json.href !== 'string' || !json.href) throw new DiskApiError(500, 'Диск не вернул ссылку на скачивание.', 'http');
    return json.href;
  }

  async function fetchJsonByHref(href: string): Promise<unknown> {
    return withRetry(async () => {
      let resp: Response;
      try {
        resp = await fetchImpl(href, {
          method: 'GET',
          referrerPolicy: 'no-referrer',
          credentials: 'omit',
          signal: AbortSignal.timeout(timeoutMs)
        });
      } catch (e: unknown) {
        const name = e instanceof Error ? e.name : '';
        if (name === 'TimeoutError' || name === 'AbortError') throw new DiskApiError(0, 'Таймаут скачивания файла с Яндекс.Диска.', 'timeout');
        throw new DiskApiError(0, 'Не удалось скачать файл с Яндекс.Диска (сеть).', 'network');
      }
      if (!resp.ok) throw mapApiError(resp.status, null, true);
      const text = await resp.text();
      try {
        return JSON.parse(text) as unknown;
      } catch {
        throw new DiskApiError(200, 'Файл на Диске не является корректным JSON.', 'invalidData');
      }
    });
  }

  async function readFileJson(path: string): Promise<ReadFileResult> {
    let lastMetaExisted = false;
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const href = await downloadHref(path);
        const data = await fetchJsonByHref(href);
        return { exists: true, data };
      } catch (e) {
        if (e instanceof DiskApiError && e.status === 404 && e.kind === 'notFound') {
          const meta = await getMetadata(path);
          lastMetaExisted = meta.exists;
          if (attempt < 2) {
            await sleep(1500);
            continue;
          }
          if (!lastMetaExisted) return { exists: false, data: null };
          throw new DiskApiError(503, 'Диск сообщает, что файл существует, но скачивание временно недоступно. Повторим позже — запись отменена для защиты данных.', 'http');
        }
        throw e;
      }
    }
    throw new DiskApiError(503, 'Диск сообщает, что файл существует, но скачивание временно недоступно. Повторим позже — запись отменена для защиты данных.', 'http');
  }

  async function putToUploader(href: string, bodyText: string): Promise<{ status: number; body: Record<string, unknown> | null }> {
    if (opts.relayUrl) {
      return withRetry(async () => {
        let resp: Response;
        try {
          resp = await fetchImpl(opts.relayUrl!, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ href, body: bodyText }),
            signal: AbortSignal.timeout(40_000)
          });
        } catch (e: unknown) {
          const name = e instanceof Error ? e.name : '';
          if (name === 'TimeoutError' || name === 'AbortError') throw new DiskApiError(0, 'Таймаут обращения к прокси записи.', 'timeout');
          throw new DiskApiError(0, 'Не удалось связаться с прокси записи.', 'network');
        }
        if (!resp.ok) throw new DiskApiError(resp.status, `Прокси записи недоступен (HTTP ${resp.status})`, 'http');
        const b = (await resp.json()) as Record<string, unknown>;
        const st = Number(b?.status ?? 0);
        if (st !== 200 && st !== 201 && st !== 202) {
          throw new DiskApiError(st || 500, `Сервер загрузки отклонил запись (HTTP ${st})`, 'http');
        }
        return { status: st, body: b };
      });
    }
    return withRetry(async () => {
      let resp: Response;
      try {
        resp = await fetchImpl(href, {
          method: 'PUT',
          referrerPolicy: 'no-referrer',
          headers: { 'Content-Type': 'text/plain;charset=UTF-8' },
          body: bodyText,
          signal: AbortSignal.timeout(40_000)
        });
      } catch (e: unknown) {
        const name = e instanceof Error ? e.name : '';
        if (name === 'TimeoutError' || name === 'AbortError') throw new DiskApiError(0, 'Таймаут загрузки файла на Диск.', 'timeout');
        throw new DiskApiError(0, 'Не удалось записать файл на Яндекс.Диск (сеть/CORS).', 'network');
      }
      if (resp.status !== 200 && resp.status !== 201 && resp.status !== 202) {
        throw mapApiError(resp.status, null, true);
      }
      let body: Record<string, unknown> | null = null;
      try { body = (await resp.json()) as Record<string, unknown>; } catch { body = null; }
      return { status: resp.status, body };
    });
  }

  function extractOperationId(uploadJson: Record<string, unknown>, putBody: Record<string, unknown> | null): string | null {
    if (typeof uploadJson.operation_id === 'string' && uploadJson.operation_id) return uploadJson.operation_id;
    if (typeof putBody?.operation_id === 'string' && putBody.operation_id) return putBody.operation_id;
    if (typeof putBody?.href === 'string' && putBody.href.includes('/operations/')) {
      const parts = putBody.href.split('/');
      return parts[parts.length - 1] || null;
    }
    return null;
  }

  async function waitForOperation(opId: string): Promise<boolean> {
    for (let i = 0; i < 20; i++) {
      try {
        const json = await apiJson(`${API}/v1/disk/operations/${encodeURIComponent(opId)}?fields=status,message`);
        if (json.status === 'success') return true;
        if (json.status === 'failed') throw new DiskApiError(200, 'Яндекс.Диск сообщил о сбое операции записи файла.', 'http');
      } catch (e) {
        if (e instanceof DiskApiError && e.status === 401) throw e;
        if (e instanceof DiskApiError && e.status === 200 && e.message.includes('сбое операции')) throw e;
      }
      await sleep(1500);
    }
    return false;
  }

  async function writeFileJson(
    path: string, data: unknown, wopts?: { confirm?: (remoteData: unknown) => boolean }
  ): Promise<WriteResult> {
    const bodyText = JSON.stringify(data);
    const uploadJson = await apiJson(`${API}/v1/disk/resources/upload?path=${encPath(path)}&overwrite=true`);
    if (typeof uploadJson.href !== 'string') throw new DiskApiError(500, 'Диск не вернул адрес загрузки.', 'http');
    const putRes = await putToUploader(uploadJson.href, bodyText);
    const opId = extractOperationId(uploadJson, putRes.status === 202 ? putRes.body : null);
    if (opId) await waitForOperation(opId);

    let lastData: unknown | null = null;
    for (let attempt = 0; attempt < 5; attempt++) {
      await sleep(attempt === 0 ? 1500 : 2000);
      try {
        const back = await readFileJson(path);
        if (back.exists) {
          lastData = back.data;
          let ok = true;
          if (wopts?.confirm) {
            try { ok = Boolean(wopts.confirm(back.data)); } catch { ok = false; }
          }
          if (ok) return { confirmed: true, remoteData: back.data };
        }
      } catch (e) {
        if (e instanceof DiskApiError && e.kind === 'invalidData') {
          lastData = null;
        } else {
          throw e;
        }
      }
    }
    return { confirmed: false, remoteData: lastData };
  }

  return {
    async verifyToken(): Promise<void> {
      await apiJson(`${API}/v1/disk/resources?path=app%3A%2F&fields=path,type`);
    },
    getMetadata,
    readFileJson,
    writeFileJson
  };
}
