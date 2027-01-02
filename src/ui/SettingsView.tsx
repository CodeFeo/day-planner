import { useState, useRef } from 'react';
import { usePlanner } from '../state/context';
import { STORAGE_KEYS } from '../storage/localStore';
import { buildAuthUrl } from '../sync/tokenParser';
import { RestoreDialog } from './RestoreDialog';

function readSavedClientId(): string {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEYS.auth);
    if (!raw) return '';
    const o = JSON.parse(raw);
    return typeof o?.clientId === 'string' ? o.clientId : '';
  } catch {
    return '';
  }
}

function readSavedToken(): string {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEYS.auth);
    if (!raw) return '';
    const o = JSON.parse(raw);
    return typeof o?.token === 'string' ? o.token : '';
  } catch {
    return '';
  }
}

function readFileText(file: File): Promise<string> {
  if (typeof file.text === 'function') return file.text();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(reader.error);
    reader.readAsText(file);
  });
}

export function SettingsView() {
  const { state, store } = usePlanner();
  const [clientId, setClientId] = useState(readSavedClientId);
  const [tokenInput, setTokenInput] = useState('');
  const [showToken, setShowToken] = useState(false);
  const [notice, setNotice] = useState('');
  const [verifying, setVerifying] = useState(false);
  const [resultText, setResultText] = useState('');
  const [restoreInfo, setRestoreInfo] = useState<{ itemCount: number } | null>(null);
  const [confirmCorrupt, setConfirmCorrupt] = useState(false);
  const [relayDraft, setRelayDraft] = useState(state.relayUrl);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  async function onSaveAndVerify() {
    if (tokenInput.trim()) {
      store.saveAuth(clientId, tokenInput);
      setTokenInput('');
    } else if (clientId.trim() && clientId.trim() !== readSavedClientId()) {
      const existingToken = readSavedToken();
      if (existingToken) store.saveAuth(clientId, existingToken);
    }
    setVerifying(true);
    const r = await store.verifyConnection();
    setNotice(r.message);
    setVerifying(false);
  }

  function downloadBackup() {
    const blob = new Blob([store.exportJson()], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `dayplanner-backup-${state.today}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  async function onFileChosen(file: File | undefined) {
    if (!file) return;
    try {
      const text = await readFileText(file);
      const p = store.prepareRestore(text);
      if (p.ok) {
        setResultText('');
        setRestoreInfo({ itemCount: p.itemCount });
      } else {
        setRestoreInfo(null);
        setResultText(p.error);
      }
    } catch {
      setRestoreInfo(null);
      setResultText('Не удалось прочитать выбранный файл. Повторите попытку или выберите другой файл.');
    } finally {
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  }

  const facts = state.facts;
  const activeReminders = facts ? facts.reminders.filter((r) => r.enabled).length : 0;

  return (
    <div className="page-pad">
      <div className="d-big" style={{ fontSize: 24 }}>Настройки</div>

      <section className="card">
        <div className="card-h">Подключение Яндекс.Диска</div>
        <div className="card-body">
          <ol className="muted" style={{ fontSize: 13, paddingLeft: 20, marginTop: 0, lineHeight: 1.55 }}>
            <li>Откройте <strong>oauth.yandex.ru</strong> в браузере и войдите в свой Яндекс-аккаунт.</li>
            <li>Нажмите «Создать приложение» и введите название, например «ДЕНЬ планировщик» (из него Яндекс назовёт папку на Диске).</li>
            <li>В разделе прав/доступов «Яндекс.Диск» отметьте <strong>только «Доступ к папке приложения на Яндекс.Диске»</strong> (<code>cloud_api:disk.app_folder</code>). Доступ ко всему Диску включать не нужно.</li>
            <li>В поле redirect URI укажите <code>https://oauth.yandex.ru/verification_code</code>, сохраните приложение.</li>
            <li>Скопируйте <strong>Client ID</strong> и вставьте в поле ниже. Затем нажмите «Получить токен в Яндексе», скопируйте показанный токен и вставьте в поле «Токен».</li>
          </ol>
          <div style={{ fontSize: 12, color: 'var(--accent)', marginBottom: 12 }}>
            Важно: один и тот же Client ID (и логин Яндекса) должен быть указан на ПК, на телефоне и в приложении «Тренировки» — иначе они попадут в разные папки.
          </div>
          <div className="field">
            <label>Client ID</label>
            <input aria-label="Client ID Яндекса" value={clientId} onChange={(e) => setClientId(e.target.value)} placeholder="Например, 1a2b3c4d..." autoComplete="off" />
          </div>
          <div className="field">
            <label>Токен Яндекс.Диска {readSavedToken() ? '(токен уже сохранён на этом устройстве — оставьте пустым, если не меняете)' : ''}</label>
            <div className="form-row">
              <input
                type={showToken ? 'text' : 'password'}
                aria-label="Токен Яндекс.Диска"
                value={tokenInput}
                onChange={(e) => setTokenInput(e.target.value)}
                placeholder="Вставьте токен или ссылку с access_token=..."
                autoComplete="off"
              />
              <button type="button" className="btn sm fit" onClick={() => setShowToken((v) => !v)}>{showToken ? 'Скрыть' : 'Показать'}</button>
            </div>
          </div>
          <div className="g-actions">
            {clientId.trim() ? (
              <a className="btn sm" href={buildAuthUrl(clientId)} target="_blank" rel="noopener noreferrer">Получить токен в Яндексе ↗</a>
            ) : (
              <button type="button" className="btn sm" disabled title="Сначала введите Client ID">Получить токен в Яндексе</button>
            )}
            <button type="button" className="btn sm primary" disabled={verifying} onClick={() => { void onSaveAndVerify(); }}>Сохранить и проверить</button>
            <button type="button" className="btn sm" onClick={() => { store.clearAuth(); setNotice('Токен удалён с этого устройства.'); }}>Удалить токен с устройства</button>
          </div>
          {notice && <div style={{ marginTop: 12, fontSize: 13 }} role="status">{notice}</div>}
        </div>
      </section>

      <section className="card">
        <div className="card-h">Синхронизация</div>
        <div className="card-body">
          <p style={{ marginTop: 0, fontSize: 14 }} data-testid="sync-status-text">{state.sync.message}</p>
          <p className="muted" style={{ fontSize: 12 }}>
            {state.sync.lastSyncedAt ? `Последняя подтверждённая синхронизация: ${new Date(state.sync.lastSyncedAt).toLocaleTimeString('ru-RU', { hour: '2-digit', minute: '2-digit' })}` : 'Подтверждённой синхронизации пока не было.'}
          </p>
          <div className="g-actions">
            <button type="button" className="btn sm" onClick={() => { void store.syncNow(); }}>Синхронизировать сейчас</button>
            {state.sync.remoteCorrupted && (
              !confirmCorrupt ? (
                <button type="button" className="btn danger sm" onClick={() => setConfirmCorrupt(true)}>Перезаписать повреждённый файл данными устройства</button>
              ) : (
                <button type="button" className="btn danger sm" onClick={() => { void store.forceUploadLocal(); setConfirmCorrupt(false); }}>Подтвердить перезапись (локальная копия уже сохранена)</button>
              )
            )}
          </div>
          <details style={{ marginTop: 14 }}>
            <summary className="muted" style={{ cursor: 'pointer', fontSize: 13 }}>Прокси записи (обычно не нужен)</summary>
            <div style={{ marginTop: 8 }}>
              <p className="muted" style={{ fontSize: 12 }}>Оставьте пустым, если приложение синхронизируется напрямую. Адрес заполняется только если при стоп-тесте браузер заблокировал прямую запись на Яндекс.Диск.</p>
              <div className="form-row">
                <input aria-label="URL прокси записи" value={relayDraft} onChange={(e) => setRelayDraft(e.target.value)} placeholder="https://...workers.dev/relay" />
                <button type="button" className="btn sm fit" onClick={() => { store.setRelayUrl(relayDraft); setNotice('Адрес прокси сохранён. Он применяется к новым запросам после перезагрузки страницы.'); }}>Сохранить адрес прокси</button>
              </div>
            </div>
          </details>
        </div>
      </section>

      <section className="card">
        <div className="card-h">Резервная копия</div>
        <div className="card-body">
          <p className="muted" style={{ fontSize: 12, marginTop: 0 }}>В файл сохраняются только задачи и цели (без токена Яндекса).</p>
          <div className="g-actions">
            <button type="button" className="btn sm" onClick={downloadBackup}>Скачать JSON на устройство</button>
            <label className="btn sm" style={{ cursor: 'pointer' }}>
              Выбрать файл бэкапа
              <input
                ref={fileInputRef}
                type="file"
                accept=".json,application/json"
                aria-label="Файл бэкапа"
                style={{ position: 'absolute', width: 1, height: 1, opacity: 0 }}
                onChange={(e) => { void onFileChosen(e.target.files?.[0]); }}
              />
            </label>
          </div>
          {resultText && !restoreInfo && <div style={{ marginTop: 10, fontSize: 13, color: 'var(--err)' }}>{resultText}</div>}
        </div>
      </section>

      <section className="card">
        <div className="card-h">Тренировки (интеграция с приложением)</div>
        <div className="card-body">
          <p style={{ marginTop: 0, fontSize: 14 }}>
            {facts
              ? `Сводка получена · включённых напоминаний: ${activeReminders} · тренировок в сводке: ${facts.recentWorkouts.length}`
              : 'Сводка от приложения «Тренировки» пока не поступала — планировщик работает и без неё.'}
          </p>
          <p className="muted" style={{ fontSize: 12 }}>
            Как включить: в приложении «Тренировки» на телефоне откройте Настройки → «Планировщик дня», введите тот же Client ID и токен Яндекса и включите переключатель «Отправлять сводку». Приложение само отправляет сводку после тренировок и изменении напоминаний.
          </p>
          <button type="button" className="btn sm" onClick={() => { void store.refreshFacts(); }}>Обновить данные тренировок</button>
        </div>
      </section>

      <section className="card">
        <div className="card-h">Garmin (статистика с часов)</div>
        <div className="card-body">
          <p style={{ marginTop: 0, fontSize: 14 }}>
            {state.garminFacts
              ? `Файл Garmin прочитан · дней в сводке: ${Object.keys(state.garminFacts.days).length}${state.garminFacts.exportedAt ? ` · выгружено с ПК: ${new Date(state.garminFacts.exportedAt).toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}` : ''}`
              : 'Сводка Garmin пока не поступала — планировщик работает и без неё.'}
          </p>
          <p className="muted" style={{ fontSize: 12 }}>
            Данные читает скрипт garmin-sync на ПК и пишет в закрытый файл garmin-facts.json на Яндекс.Диске. Планировщик только читает этот файл и никогда его не перезаписывает.
          </p>
          <div className="g-actions">
            <button type="button" className="btn sm" onClick={() => { void store.refreshGarminFacts(); }}>Обновить данные Garmin</button>
            <button type="button" className="btn sm" aria-pressed={state.garminVisible} onClick={() => store.setGarminVisible(!state.garminVisible)}>
              Блок Garmin на экране дня: {state.garminVisible ? 'показан' : 'скрыт'}
            </button>
          </div>
        </div>
      </section>

      {restoreInfo && (
        <RestoreDialog restoreInfo={restoreInfo} resultText={resultText} onResult={setResultText} onClose={() => setRestoreInfo(null)} />
      )}
    </div>
  );
}
