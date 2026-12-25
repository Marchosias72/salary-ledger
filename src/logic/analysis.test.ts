import { describe, expect, it } from 'vitest';
import { calendarWeeks, categoryShares, spendingTrend } from './analysis';
import { summarizeMonth, type AppData } from './budget';
import { periodOf } from './dates';
import { createSampleData } from './sampleData';

const RULE = createSampleData().period;
const data = (records: [string, string, number][]): AppData => ({
  ...createSampleData(),
  expenses: records.map(([date, categoryId, amount], i) => ({ id: String(i), date, categoryId, amount })),
});

describe('달력', () => {
  it('월급날부터 다음 월급날 전날까지를 일요일 시작으로 나눈다', () => {
    const weeks = calendarWeeks(periodOf('2026-12', RULE)); // 12-24(목) ~ 01-24(일)
    expect(weeks).toHaveLength(6);
    expect(weeks[0]).toEqual([null, null, null, null, '2026-12-24', '2026-12-25', '2026-12-26']);
    expect(weeks[5]).toEqual(['2027-01-24', null, null, null, null, null, null]);
  });

  it('모든 달에서 기간의 날짜가 빠짐없이 한 번씩 나온다', () => {
    for (const month of ['2027-01', '2027-02', '2027-04', '2027-09', '2028-02']) {
      const period = periodOf(month, RULE);
      const days = calendarWeeks(period).flat().filter(Boolean);
      expect(new Set(days).size).toBe(period.days);
      expect(days).toHaveLength(period.days);
    }
  });
});

describe('지난달과 비교', () => {
  // 1월: 01-25 ~ 02-24, 2월: 02-25 ~ 03-24
  const records: [string, string, number][] = [
    ['2027-01-25', 'food', 10_000],
    ['2027-01-27', 'fuel', 5_000],
    ['2027-02-20', 'food', 100_000],
    ['2027-01-26', 'rent', 390_000],
    ['2027-01-26', 'savings', 50_000],
    ['2027-02-25', 'food', 3_000],
    ['2027-02-27', 'leisure', 20_000],
    ['2027-03-10', 'food', 70_000],
  ];

  it('같은 날수까지만 비교하고 자동 항목과 저축은 뺀다', () => {
    const trend = spendingTrend(data(records), '2027-02', '2027-02-27');
    expect(trend.current).toEqual([3_000, 3_000, 23_000]);
    expect(trend.previous!.slice(0, 3)).toEqual([10_000, 10_000, 15_000]);
    expect(trend.previous).toHaveLength(31);
    expect(trend).toMatchObject({ difference: 8_000, complete: false });
  });

  it('끝난 달은 전체끼리 비교한다', () => {
    const trend = spendingTrend(data(records), '2027-02', '2027-04-01');
    expect(trend.current).toHaveLength(28);
    expect(trend).toMatchObject({ difference: 93_000 - 115_000, complete: true });
    // 마지막 날에는 아직 끝나지 않았으므로 같은 날수까지 비교한다.
    expect(spendingTrend(data(records), '2027-02', '2027-03-24').complete).toBe(false);
  });

  it('전달 기록이 없거나 아직 오지 않은 달이면 비교하지 않는다', () => {
    expect(spendingTrend(data(records), '2027-01', '2027-02-01')).toMatchObject({ previous: null, difference: null });
    expect(spendingTrend(data(records), '2027-03', '2027-03-01')).toMatchObject({ current: [], difference: null });
  });
});

describe('항목별 비율', () => {
  it('많이 쓴 순서이고 합계는 첫 화면의 쓴 돈과 같다', () => {
    const d = data([
      ['2027-02-01', 'food', 30_000],
      ['2027-02-02', 'food', 50_000],
      ['2027-02-02', 'savings', 900_000],
    ]);
    const { total, rows } = categoryShares(d, '2027-01', '2027-02-10');
    expect(rows.map((r) => [r.category.id, r.spent, r.estimated])).toEqual([
      ['rent', 400_000, true],
      ['food', 80_000, false],
      ['internet', 30_000, true],
      ['subscriptions', 15_500, true],
    ]);
    expect(total).toBe(summarizeMonth(d, '2027-01', '2027-02-10').spent);
    expect(rows.reduce((s, r) => s + r.share, 0)).toBeCloseTo(1);
    expect(rows[1].expenses.map((e) => e.amount)).toEqual([50_000, 30_000]);
  });

  it('쓴 돈이 없으면 비어 있다', () => {
    expect(categoryShares(data([]), '2026-12', '2026-12-25')).toEqual({ total: 0, rows: [] });
  });
});
