import { describe, expect, it } from 'vitest';
import { addDays, addMonths, isValidDate, monthOf, periodOf, shownMonth, todayInSeoul, weekOf, type PeriodRule } from './dates';
import { isHoliday } from './holidays';

const RULE: PeriodRule = { payDay: 25, adjust: 'previousBusinessDay' };

describe('월급날 기간', () => {
  it('평일이면 25일에 시작한다', () => {
    expect(periodOf('2027-01', RULE).start).toBe('2027-01-25');
  });

  it('공휴일과 주말이면 직전 평일로 당긴다', () => {
    expect(periodOf('2026-12', RULE).start).toBe('2026-12-24'); // 금요일 성탄절
    expect(periodOf('2027-04', RULE).start).toBe('2027-04-23'); // 일요일
    expect(periodOf('2027-09', RULE).start).toBe('2027-09-24'); // 토요일
    expect(periodOf('2026-09', RULE).start).toBe('2026-09-23'); // 추석 연휴 24~26일
    expect(periodOf('2031-01', RULE).start).toBe('2031-01-21'); // 토요일 + 설 연휴 22~24일
  });

  it('모든 날짜는 정확히 한 달에 속하고 기간은 끊기지 않는다', () => {
    const rules: PeriodRule[] = [RULE, { payDay: 1, adjust: 'previousBusinessDay' }, { payDay: 31, adjust: 'none' }];
    for (const rule of rules) {
      for (let m = '2026-01'; m < '2041-01'; m = addMonths(m, 1)) {
        const p = periodOf(m, rule);
        expect(monthOf(p.start, rule)).toBe(m);
        expect(monthOf(p.end, rule)).toBe(m);
        expect(addDays(p.end, 1)).toBe(periodOf(addMonths(m, 1), rule).start);
      }
    }
  });
});

describe('공휴일', () => {
  it('대체공휴일', () => {
    expect(isHoliday('2027-02-09')).toBe(true); // 설날(일) 연휴 6~8일
    expect(isHoliday('2027-08-16')).toBe(true); // 광복절(일)
    expect(isHoliday('2027-12-27')).toBe(true); // 성탄절(토)
    expect(isHoliday('2028-10-05')).toBe(true); // 추석과 개천절이 겹침
    expect(isHoliday('2028-10-06')).toBe(false);
    expect(isHoliday('2027-06-07')).toBe(false); // 현충일은 대체공휴일 없음
  });
});

describe('날짜 도구', () => {
  it('서울 기준 오늘', () => {
    expect(todayInSeoul(new Date('2026-12-24T14:59:59Z'))).toBe('2026-12-24');
    expect(todayInSeoul(new Date('2026-12-24T15:00:00Z'))).toBe('2026-12-25');
  });

  it('화면에는 날이 더 많은 달로 부른다', () => {
    for (const month of ['2026-12', '2027-01', '2027-02', '2027-09', '2031-01']) {
      const { start, days } = periodOf(month, RULE);
      const count: Record<string, number> = {};
      for (let i = 0; i < days; i++) {
        const m = addDays(start, i).slice(0, 7);
        count[m] = (count[m] ?? 0) + 1;
      }
      const most = Object.keys(count).sort((a, b) => count[b] - count[a])[0];
      expect(shownMonth(month, RULE)).toBe(most);
    }
    expect(shownMonth('2026-12', { payDay: 1, adjust: 'none' })).toBe('2026-12');
  });

  it('한 주는 일요일부터 토요일까지', () => {
    const week = { start: '2026-12-20', end: '2026-12-26' };
    expect(weekOf('2026-12-20')).toEqual(week);
    expect(weekOf('2026-12-26')).toEqual(week);
    expect(weekOf('2026-12-27').start).toBe('2026-12-27');
  });

  it('없는 날짜를 거른다', () => {
    expect(isValidDate('2027-02-29')).toBe(false);
    expect(isValidDate('2028-02-29')).toBe(true);
    expect(isValidDate('2027-1-1')).toBe(false);
  });
});
