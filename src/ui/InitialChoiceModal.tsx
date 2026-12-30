import { useState } from 'react';
import { usePlanner } from '../state/context';

export function InitialChoiceModal() {
  const { state, store } = usePlanner();
  const [confirmKeep, setConfirmKeep] = useState(false);
  if (state.sync.state !== 'needsChoice') return null;

  return (
    <div className="modal-backdrop">
      <div className="modal card-body" role="dialog" aria-modal="true" aria-label="Выбор способа первой синхронизации">
        <h3 style={{ marginTop: 0 }}>Данные есть и на Диске, и на устройстве</h3>
        <p className="muted" style={{ fontSize: 14 }}>{state.sync.message}</p>
        <div className="g-actions" style={{ marginTop: 16 }}>
          <button type="button" className="btn primary" onClick={() => { void store.resolveInitialChoice('merge'); }}>
            Объединить данные (рекомендуется)
          </button>
          {!confirmKeep ? (
            <button type="button" className="btn" onClick={() => setConfirmKeep(true)}>Оставить только данные этого устройства</button>
          ) : (
            <>
              <p style={{ color: 'var(--err)', fontSize: 13, width: '100%' }}>
                Записи с Диска, которых нет на этом устройстве, будут помечены как удалённые на всех устройствах. Вы уверены?
              </p>
              <button type="button" className="btn danger" onClick={() => { void store.resolveInitialChoice('keepDevice'); }}>
                Подтвердить перезапись Диска
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
