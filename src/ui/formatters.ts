import { dayStartMs, dayOfWeekISO } from '../domain/dateUtils';

const SHORT = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];
const FULL = ['Понедельник', 'Вторник', 'Среда', 'Четверг', 'Пятница', 'Суббота', 'Воскресенье'];
export const WEEKDAY_SHORT = SHORT;

export function formatDateRuLong(date: string): string {
  return new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'long' }).format(dayStartMs(date));
}
export function weekdayRuShort(date: string): string {
  return SHORT[dayOfWeekISO(date) - 1].toLowerCase();
}
export function weekdayRuFull(date: string): string {
  return FULL[dayOfWeekISO(date) - 1];
}
export function formatNumberRu(n: number): string {
  return Number(n.toFixed(4)).toLocaleString('ru-RU').replace(/[  ]/g, ' ');
}
