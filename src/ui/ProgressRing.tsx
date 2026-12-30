export function ProgressRing({ percent, total, done }: { percent: number; total: number; done: number }) {
  const r = 46;
  const circ = 2 * Math.PI * r;
  const offset = circ * (1 - Math.min(100, Math.max(0, percent)) / 100);
  const left = total - done;
  const plural = left % 10 === 1 && left % 100 !== 11 ? 'пункт' : (left % 10 >= 2 && left % 10 <= 4 && (left % 100 < 12 || left % 100 > 14) ? 'пункта' : 'пунктов');
  const caption = total === 0 ? 'Пунктов плана: 0' : left === 0 ? 'Всё выполнено' : `Осталось ${left} ${plural}`;
  return (
    <div className="ring-box" style={{ justifyContent: 'center' }}>
      <svg width="110" height="110" viewBox="0 0 110 110" role="img" aria-label={`Прогресс дня ${percent}%`}>
        <circle cx="55" cy="55" r={r} fill="none" stroke="#EDF1F7" strokeWidth="9" />
        <circle cx="55" cy="55" r={r} fill="none" stroke="#1D4ED8" strokeWidth="9" strokeLinecap="round"
          strokeDasharray={circ} strokeDashoffset={offset} transform="rotate(-90 55 55)" />
        <text x="55" y="61" textAnchor="middle" className="ring-pct">{percent}%</text>
      </svg>
      <div>
        <div className="mono" style={{ fontSize: 11, color: 'var(--muted)' }}>{done} из {total}</div>
        <div style={{ fontSize: 16, fontWeight: 700, marginTop: 4 }}>{caption}</div>
      </div>
    </div>
  );
}
