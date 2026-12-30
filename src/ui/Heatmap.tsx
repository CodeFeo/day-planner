const COLORS = ['#EDF1F6', '#DBEAFE', '#93C5FD', '#3B82F6', '#1D4ED8'];

export function Heatmap({ cells }: { cells: { date: string; percent: number; level: 0 | 1 | 2 | 3 | 4 }[] }) {
  return (
    <div>
      <div className="hm">
        {cells.map((c) => (
          <i key={c.date} style={{ background: COLORS[c.level] }} title={`${c.date}: ${c.percent}%`} />
        ))}
      </div>
      <div className="mono muted" style={{ display: 'flex', justifyContent: 'space-between', padding: '0 16px 14px', fontSize: 10 }}>
        <span>меньше</span><span>больше</span>
      </div>
    </div>
  );
}
