import { useState } from 'react';
import { usePlanner } from '../state/context';

export function RestoreDialog({ restoreInfo, resultText, onClose, onResult }: {
  restoreInfo: { itemCount: number } | null;
  resultText: string;
  onClose: () => void;
  onResult: (text: string) => void;
}) {
  const { store } = usePlanner();
  const [confirmReplace, setConfirmReplace] = useState(false);
  const [busy, setBusy] = useState(false);

  if (!restoreInfo) return null;

  return (
    <div className="modal-backdrop">
      <div className="modal card-body" role="dialog" aria-modal="true" aria-label="Восстановление из бэкапа">
        <h3 style={{ marginTop: 0 }}>Восстановление из резервной копии</h3>
        <p>В бэкапе живых задач и целей: {restoreInfo.itemCount}. Что сделать?</p>
        <ul className="muted" style={{ fontSize: 13, paddingLeft: 20 }}>
          <li><strong>Объединить</strong> — безопасно: записи объединяются, ничего лишнее не удаляется, работает и без Диска.</li>
          <li><strong>Полная замена</strong> — оставить только то, что в бэкапе (требует подключения к Яндекс.Диску; остальные записи помечаются удалёнными и на других устройствах).</li>
        </ul>
        {resultText && <div style={{ fontSize: 13, margin: '8px 0', color: 'var(--accent)' }}>{resultText}</div>}
        <div className="g-actions">
          <button type="button" className="btn primary sm" disabled={busy} onClick={async () => {
            setBusy(true);
            const r = await store.confirmRestore('merge');
            setBusy(false);
            onResult(r.message);
            if (r.ok) onClose();
          }}>Объединить с текущими</button>
          {!confirmReplace ? (
            <button type="button" className="btn sm" disabled={busy} onClick={() => setConfirmReplace(true)}>Полная замена (стереть остальное)</button>
          ) : (
            <button type="button" className="btn danger sm" disabled={busy} onClick={async () => {
              setBusy(true);
              const r = await store.confirmRestore('replace');
              setBusy(false);
              onResult(r.message);
              if (r.ok) onClose();
            }}>Подтвердить: удалить на Диске всё, чего нет в бэкапе</button>
          )}
          <button type="button" className="btn sm" disabled={busy} onClick={() => { store.cancelRestore(); onClose(); }}>Отмена</button>
        </div>
      </div>
    </div>
  );
}
