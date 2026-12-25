import { isHoliday } from './holidays';

/** 날짜는 모두 'YYYY-MM-DD', 달은 'YYYY-MM' 문자열이다. 문자열 비교가 곧 날짜 비교다. */

export type PeriodRule = {
  /** 한 달이 시작하는 날. 그 달에 없는 날짜면 말일로 본다. */
  payDay: number;
  /** 'previousBusinessDay'면 주말·공휴일일 때 직전 평일로 당긴다. */
  adjust: 'none' | 'previousBusinessDay';
};

export type Period = { start: string; end: string; days: number };

const DAY_MS = 86_400_000;
const pad = (n: number) => String(n).padStart(2, '0');
const toMs = (date: string) => Date.parse(`${date}T00:00:00Z`);
const fromMs = (ms: number) => new Date(ms).toISOString().slice(0, 10);

export const addDays = (date: string, n: number) => fromMs(toMs(date) + n * DAY_MS);
export const daysBetween = (from: string, to: string) => Math.round((toMs(to) - toMs(from)) / DAY_MS);
/** 0 = 일요일 … 6 = 토요일 */
export const weekday = (date: string) => new Date(toMs(date)).getUTCDay();

export function isValidDate(date: unknown): date is string {
  if (typeof date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  const ms = toMs(date);
  return !Number.isNaN(ms) && fromMs(ms) === date;
}

export const isValidMonth = (month: unknown): month is string =>
  typeof month === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(month);

export function addMonths(month: string, n: number): string {
  const [y, m] = month.split('-').map(Number);
  const total = y * 12 + (m - 1) + n;
  return `${String(Math.floor(total / 12)).padStart(4, '0')}-${pad((total % 12) + 1)}`;
}

const seoul = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Seoul',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

export function todayInSeoul(now: Date = new Date()): string {
  const p = Object.fromEntries(seoul.formatToParts(now).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}`;
}

function periodStart(month: string, rule: PeriodRule): string {
  const lastDay = Number(addDays(`${addMonths(month, 1)}-01`, -1).slice(8));
  let date = `${month}-${pad(Math.min(rule.payDay, lastDay))}`;
  if (rule.adjust === 'previousBusinessDay') {
    while (weekday(date) === 0 || weekday(date) === 6 || isHoliday(date)) date = addDays(date, -1);
  }
  return date;
}

/** `month`의 월급날부터 다음 월급날 전날까지 */
export function periodOf(month: string, rule: PeriodRule): Period {
  const start = periodStart(month, rule);
  const next = periodStart(addMonths(month, 1), rule);
  return { start, end: addDays(next, -1), days: daysBetween(start, next) };
}

/** 날짜가 속한 달 */
export function monthOf(date: string, rule: PeriodRule): string {
  // 당겨진 시작일은 달력상 전달로 넘어갈 수도 있어 다음 달부터 거꾸로 찾는다.
  let month = addMonths(date.slice(0, 7), 1);
  while (periodStart(month, rule) > date) month = addMonths(month, -1);
  return month;
}

/**
 * 화면에 부르는 달. 저장된 달은 월급을 받은 달이지만, 월급날이 하순이면 날이 더 많은 다음 달로 부른다.
 * 예: '2026-12'(12-24 ~ 01-24)는 2027년 1월. 저장된 기록은 그대로 두고 이름만 바꾼다.
 */
export const shownMonth = (month: string, rule: PeriodRule) => (rule.payDay > 15 ? addMonths(month, 1) : month);

/** 날짜가 속한 일요일~토요일. 달력과 주간 식비가 함께 쓴다. */
export function weekOf(date: string): { start: string; end: string } {
  const start = addDays(date, -weekday(date));
  return { start, end: addDays(start, 6) };
}
