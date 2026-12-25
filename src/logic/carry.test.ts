import { describe, expect, it } from 'vitest';
import { mergeData } from '../sync/merge';
import { monthlyHistory, summarizeMonth, type AppData } from './budget';
import { applyCarry, carriedInto, pendingCarry, undoCarry } from './carry';
import { createSampleData } from './sampleData';
import { parseAppData } from './validate';

// 1월은 2027-01-25 ~ 02-24. 자동 항목만 있으면 1,054,500원이 남는다.
const PAYDAY = '2027-02-25';
const LEFT = 1_054_500;
const spend = (data: AppData, date: string, categoryId: string, amount: number): AppData => ({
  ...data,
  expenses: [...data.expenses, { id: `${date}-${categoryId}`, date, categoryId, amount }],
});
const reserveOf = (data: AppData, month: string) =>
  summarizeMonth(data, month, PAYDAY).categories.find((c) => c.category.budget === 'remainder')!.budget;

describe('지난달 남은 돈 묻기', () => {
  it('월급날부터 고를 때까지 묻는다', () => {
    const data = createSampleData();
    expect(pendingCarry(data, '2027-02-24')).toBeNull();
    expect(pendingCarry(data, PAYDAY)).toEqual({ month: '2027-01', amount: LEFT });
    expect(pendingCarry(data, '2027-03-20')).toEqual({ month: '2027-01', amount: LEFT });
    for (const choice of ['savings', 'reserve', 'keep'] as const) {
      expect(pendingCarry(applyCarry(data, '2027-01', choice, LEFT), PAYDAY)).toBeNull();
    }
  });

  it('자동 항목을 반영하기 전인 달은 묻지 않는다', () => {
    expect(summarizeMonth(createSampleData(), '2026-12', '2027-01-25').remaining).toBeGreaterThan(0);
    expect(pendingCarry(createSampleData(), '2027-01-25')).toBeNull();
  });

  it('남은 돈이 없거나 넘겨 썼으면 묻지 않는다', () => {
    expect(pendingCarry(spend(createSampleData(), '2027-02-01', 'food', LEFT), PAYDAY)).toBeNull();
    expect(pendingCarry(spend(createSampleData(), '2027-02-01', 'food', LEFT + 1), PAYDAY)).toBeNull();
  });
});

describe('남은 돈 넘기기', () => {
  it('예비비로 넘기면 새 달 예비비만 늘고 지난달은 그대로다', () => {
    const before = createSampleData();
    const data = applyCarry(before, '2027-01', 'reserve', 150_000);
    expect(reserveOf(data, '2027-02')).toBe(reserveOf(before, '2027-02') + 150_000);
    expect(summarizeMonth(data, '2027-01', PAYDAY)).toEqual(summarizeMonth(before, '2027-01', PAYDAY));
    expect(carriedInto(data, '2027-02')).toMatchObject({ date: PAYDAY, source: '1월 남은 돈', amount: 150_000 });
    expect(carriedInto(data, '2027-03')).toBeUndefined();
  });

  it('저축으로 넘기면 누적 저축이 그만큼 늘고 새 달 남은 돈은 그대로다', () => {
    const before = createSampleData();
    const data = applyCarry(before, '2027-01', 'savings', 150_000);
    const [a, b] = [monthlyHistory(before, PAYDAY)[0], monthlyHistory(data, PAYDAY)[0]];
    expect(b.cumulativeSaved).toBe(a.cumulativeSaved + 150_000);
    expect(b.remaining).toBe(a.remaining);
  });

  it('안 쓴 예비비는 다음 달에 이어서 남은 돈으로 계산된다', () => {
    const data = applyCarry(createSampleData(), '2027-01', 'reserve', 150_000);
    expect(pendingCarry(data, '2027-03-25')).toEqual({ month: '2027-02', amount: LEFT + 150_000 });
  });

  it('두 번 넘기지 않고, 되돌리면 처음과 같다', () => {
    const data = createSampleData();
    for (const choice of ['savings', 'reserve', 'keep'] as const) {
      const once = applyCarry(data, '2027-01', choice, 150_000);
      if (choice !== 'keep') expect(applyCarry(once, '2027-01', 'reserve', 150_000)).toEqual(once);
      expect(undoCarry(once, '2027-01')).toEqual(data);
    }
  });
});

describe('저장과 동기화', () => {
  it('저장했다가 읽어도 고른 것이 남는다', () => {
    for (const choice of ['reserve', 'keep'] as const) {
      const data = applyCarry(createSampleData(), '2027-01', choice, 150_000);
      expect(parseAppData(JSON.parse(JSON.stringify(data)))).toEqual(data);
    }
    expect(() => parseAppData({ ...createSampleData(), carryKept: { '2027-13': true } })).toThrow();
  });

  it('두 기기에서 따로 골라도 한 번만 더한다', () => {
    const base = createSampleData();
    const merged = mergeData(
      base,
      applyCarry(base, '2027-01', 'reserve', 150_000),
      applyCarry(base, '2027-01', 'savings', 150_000),
    );
    expect(merged.incomes).toHaveLength(1);
    const kept = mergeData(base, applyCarry(base, '2027-01', 'keep', 0), applyCarry(base, '2027-02', 'keep', 0));
    expect(kept.carryKept).toEqual({ '2027-01': true, '2027-02': true });
  });
});
