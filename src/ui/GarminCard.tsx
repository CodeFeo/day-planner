import { GarminActivity, GarminDay } from '../domain/model';
import { usePlanner } from '../state/context';
import { formatNumberRu } from './formatters';

const KIND_LABEL: Record<string, string> = {
  running: 'БЕГ', walking: 'ХОДЬБА', cycling: 'ВЕЛО', swimming: 'ПЛАВАНИЕ', strength: 'СИЛА', other: 'СПОРТ'
};

export function formatDurationShort(sec: number): string {
  const totalMin = Math.floor(sec / 60);
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  if (h > 0) return `${h} ч ${m} мин`;
  return `${totalMin} мин`;
}

function formatPace(durationSec: number, distanceMeters: number): string {
  if (distanceMeters < 50 || durationSec <= 0) return '';
  const secPerKm = durationSec / (distanceMeters / 1000);
  const mins = Math.floor(secPerKm / 60);
  const secs = Math.round(secPerKm - mins * 60);
  const sNorm = String(secs === 60 ? 0 : secs).padStart(2, '0');
  const mNorm = secs === 60 ? mins + 1 : mins;
  return `${mNorm}:${sNorm}/км`;
}

export function activitySummaryParts(a: GarminActivity): string[] {
  const parts: string[] = [];
  if (a.distanceMeters > 0) parts.push(`${formatNumberRu(Math.round((a.distanceMeters / 1000) * 10) / 10)} км`);
  parts.push(formatDurationShort(a.durationSec));
  if (a.kind === 'running' || a.kind === 'walking') {
    const pace = formatPace(a.durationSec, a.distanceMeters);
    if (pace) parts.push(pace);
  } else if (a.kind === 'cycling' && a.distanceMeters > 0 && a.durationSec > 0) {
    const kmh = (a.distanceMeters / 1000) / (a.durationSec / 3600);
    parts.push(`${formatNumberRu(Math.round(kmh * 10) / 10)} км/ч`);
  }
  return parts;
}

export function activitySummaryText(a: GarminActivity): string {
  return activitySummaryParts(a).join(' · ');
}

function exportedLabel(iso: string): string {
  if (!iso) return 'время неизвестно';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'время неизвестно';
  return d.toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
}

export function GarminTiles({ day }: { day: GarminDay }) {
  const showSteps = day.steps != null || day.stepGoal != null;
  const stepsPct = day.stepGoal && day.stepGoal > 0 ? Math.min(100, Math.round((100 * (day.steps ?? 0)) / day.stepGoal)) : 0;
  const anyMetric = showSteps || (day.sleepSeconds != null && day.sleepSeconds > 0) || day.restingHeartRate != null
    || day.bodyBatteryHigh != null || day.bodyBatteryLow != null || day.avgStress != null || day.trainingReadiness != null;
  if (!anyMetric) return <div className="w-sub">За этот день числовые метрики пока не переданы.</div>;

  return (
    <div className="g-grid">
      {showSteps && (
        <div className="g-tile" data-testid="garmin-tile-steps">
          <b>{formatNumberRu(day.steps ?? 0)}</b>
          {day.stepGoal && day.stepGoal > 0 ? (
            <>
              <div className="g-steps-bar"><i style={{ width: `${stepsPct}%` }} /></div>
              <span>шагов · цель {formatNumberRu(day.stepGoal)}</span>
            </>
          ) : (
            <span>шагов за день</span>
          )}
        </div>
      )}
      {day.sleepSeconds != null && day.sleepSeconds > 0 && (
        <div className="g-tile" data-testid="garmin-tile-sleep">
          <b>{formatDurationShort(day.sleepSeconds)}</b>
          <span>сон{day.sleepScore != null ? ` · оценка ${day.sleepScore}` : ''}</span>
        </div>
      )}
      {day.restingHeartRate != null && (
        <div className="g-tile">
          <b>{day.restingHeartRate}</b>
          <span>пульс покоя, уд/мин</span>
        </div>
      )}
      {(day.bodyBatteryHigh != null || day.bodyBatteryLow != null) && (
        <div className="g-tile" data-testid="garmin-tile-bb">
          <b>{day.bodyBatteryHigh ?? '—'} / {day.bodyBatteryLow ?? '—'}</b>
          <span>Body Battery макс/мин</span>
        </div>
      )}
      {day.avgStress != null && (
        <div className="g-tile">
          <b>{day.avgStress}</b>
          <span>средний стресс</span>
        </div>
      )}
      {day.trainingReadiness != null && (
        <div className="g-tile">
          <b>{day.trainingReadiness}</b>
          <span>готовность из 100</span>
        </div>
      )}
    </div>
  );
}

export function GarminCard({ date }: { date: string }) {
  const { state, store } = usePlanner();
  if (!state.garminVisible) return null;

  const gf = state.garminFacts;
  const day = gf?.days[date] ?? null;
  const timeLabel = gf ? exportedLabel(gf.exportedAt) : '';

  return (
    <section className="workout garmin" aria-label="Garmin дня">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        <div className="w-tag" style={{ color: '#0E7490' }}>Интеграция · Garmin</div>
        {gf && <span className="muted" style={{ fontSize: 11 }}>выгружено {timeLabel}</span>}
      </div>
      {!gf ? (
        <>
          <div className="w-title">Статистика с часов</div>
          <div className="w-sub" style={{ marginBottom: 10 }}>
            Сводка Garmin пока не поступила — планировщик работает и без неё. Данные появятся здесь после выгрузки скрипта с ПК на Яндекс.Диск.
          </div>
          <button type="button" className="btn sm" onClick={() => { void store.refreshGarminFacts(); }}>Обновить данные Garmin</button>
        </>
      ) : !day ? (
        <>
          <div className="w-title">Нет данных за этот день</div>
          <div className="w-sub" style={{ marginBottom: 10 }}>За выбранную дату в файле Garmin нет записей (в файле последние 60 дней от последней выгрузки на ПК).</div>
          <button type="button" className="btn sm" onClick={() => { void store.refreshGarminFacts(); }}>Обновить данные Garmin</button>
        </>
      ) : (
        <>
          <GarminTiles day={day} />
          {day.activities.length > 0 && (
            <div className="act-list" aria-label="Активности Garmin за день">
              {day.activities.map((a) => {
                const hm = a.startTimeLocal.length >= 16 ? a.startTimeLocal.slice(11, 16) : '';
                return (
                  <div key={a.id} className="act-row">
                    <span className="act-kind">{KIND_LABEL[a.kind] ?? 'СПОРТ'}</span>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <strong style={{ overflowWrap: 'anywhere' }}>{a.title}</strong>
                      <div className="muted" style={{ fontSize: 12, marginTop: 2 }}>
                        {hm && <span style={{ whiteSpace: 'nowrap' }}>{hm} · </span>}
                        {activitySummaryParts(a).map((p, idx) => (
                          <span key={idx} style={{ whiteSpace: 'nowrap' }}>{idx > 0 ? ' · ' : ''}{p}</span>
                        ))}
                      </div>
                    </div>
                    {a.avgHeartRate != null && <span className="mono muted" style={{ fontSize: 12, flexShrink: 0 }}>{a.avgHeartRate} уд/м</span>}
                  </div>
                );
              })}
            </div>
          )}
          <div style={{ marginTop: 10 }}>
            <button type="button" className="btn sm" onClick={() => { void store.refreshGarminFacts(); }}>Обновить данные Garmin</button>
          </div>
        </>
      )}
    </section>
  );
}
