const pad2 = (n: number) => String(n).padStart(2, '0');

export function formatLocalDate(ms: number): string {
  const d = new Date(ms);
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

export function isValidDateStr(s: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const [y, m, d] = s.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d;
}

function parts(date: string): [number, number, number] {
  const [y, m, d] = date.split('-').map(Number);
  return [y, m, d];
}

export function dayStartMs(date: string): number {
  const [y, m, d] = parts(date);
  return new Date(y, m - 1, d, 0, 0, 0, 0).getTime();
}

export function addDays(date: string, days: number): string {
  const [y, m, d] = parts(date);
  return formatLocalDate(new Date(y, m - 1, d + days, 12, 0, 0, 0).getTime());
}

export function dayOfWeekISO(date: string): number {
  const [y, m, d] = parts(date);
  return ((new Date(y, m - 1, d, 12).getDay() + 6) % 7) + 1;
}

export function mondayOfWeek(date: string): string {
  return addDays(date, -(dayOfWeekISO(date) - 1));
}

export function formatTimeHM(hour: number, minute: number): string {
  return `${pad2(hour)}:${pad2(minute)}`;
}
