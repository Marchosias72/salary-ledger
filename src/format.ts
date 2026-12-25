import { weekday } from './logic/dates';

const number = new Intl.NumberFormat('ko-KR');

export const comma = (n: number) => number.format(n);
export const won = (n: number) => `${comma(n)}원`;

export const monthLabel = (month: string) => `${Number(month.slice(0, 4))}년 ${Number(month.slice(5))}월`;
export const dayLabel = (date: string) => `${Number(date.slice(5, 7))}월 ${Number(date.slice(8))}일`;
export const dayWithWeekday = (date: string) => `${dayLabel(date)} (${'일월화수목금토'[weekday(date)]})`;
