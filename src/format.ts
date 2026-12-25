import { shownMonth, weekday, type PeriodRule } from './logic/dates';

const number = new Intl.NumberFormat('ko-KR');

export const comma = (n: number) => number.format(n);
export const won = (n: number) => `${comma(n)}원`;

/** 달력 칸과 눈금처럼 좁은 곳에 쓰는 금액. 10만 원부터 만 단위로 줄인다. */
export const shortAmount = (n: number) =>
  n < 100_000 ? comma(n) : `${comma(Number((n / 10_000).toFixed(n < 1_000_000 ? 1 : 0)))}만`;

/** '1월' */
export const monthName = (month: string, rule: PeriodRule) => `${Number(shownMonth(month, rule).slice(5))}월`;
/** '2027년 1월' */
export const monthLabel = (month: string, rule: PeriodRule) =>
  `${Number(shownMonth(month, rule).slice(0, 4))}년 ${monthName(month, rule)}`;
export const dayLabel = (date: string) => `${Number(date.slice(5, 7))}월 ${Number(date.slice(8))}일`;
export const shortDay = (date: string) => `${Number(date.slice(5, 7))}/${Number(date.slice(8))}`;
export const dayWithWeekday = (date: string) => `${dayLabel(date)} (${'일월화수목금토'[weekday(date)]})`;
