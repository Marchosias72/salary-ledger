import { describe, expect, it } from 'vitest';
import { budgetLimit, budgetsOf, changePlan, monthlyHistory, netIncome, planFor, setBudget, summarizeMonth, type AppData, type IncomeUse } from './budget';
import { addDays, periodOf } from './dates';
import { createSampleData as createInitialData } from './sampleData';
import { parseAppData } from './validate';

const TODAY = '2026-12-25';

const RECORDS: [string, string, number][] = [
  ['2026-12-24', 'food', 9_000],
  ['2027-01-02', 'rent', 380_000],
  ['2027-01-03', 'food', 8_500],
  ['2027-01-05', 'food', 12_000],
  ['2027-01-10', 'utilities', 45_000],
  ['2027-01-31', 'leisure', 250_000],
  ['2027-02-01', 'food', 999],
];

const withRecords = (data: AppData, records: [string, string, number][]): AppData => ({
  ...data,
  expenses: records.map(([date, categoryId, amount], i) => ({ id: String(i), date, categoryId, amount })),
});

const find = (s: ReturnType<typeof summarizeMonth>, id: string) =>
  s.categories.find((c) => c.category.id === id)!;

describe('예산', () => {
  const plan = planFor(createInitialData(), '2027-01');

  it('실수령액, 구독료, 예비비', () => {
    expect(netIncome(plan.income)).toBe(1_800_000);
    expect(budgetsOf(plan).subscriptions).toBe(15_500);
    expect(budgetsOf(plan).reserve).toBe(281_050);
  });

  it('예산이 월급을 넘으면 경고한다', () => {
    const data = changePlan(createInitialData(), '2026-12', (p) => ({
      ...p,
      categories: p.categories.map((c) => (c.id === 'food' ? { ...c, budget: 700_000 } : c)),
    }));
    const s = summarizeMonth(data, '2027-01', TODAY);
    expect(find(s, 'reserve').budget).toBe(-18_950);
    expect(s.overBudget).toBe(true);
    expect(summarizeMonth(createInitialData(), '2027-01', TODAY).overBudget).toBe(false);
  });
});

describe('1일 시작', () => {
  const base: AppData = { ...createInitialData(), period: { payDay: 1, adjust: 'none' } };

  it('지출 기록이 없을 때', () => {
    const s = summarizeMonth(base, '2027-01', TODAY);
    expect(s).toMatchObject({
      livingLeft: 623_450,
      foodLeft: 400_000,
      dailyAllowance: 12_900,
      weeklyLimit: 90_300,
      spent: 445_500,
      saved: 300_000,
    });
  });

  it('기록이 있을 때', () => {
    const s = summarizeMonth(withRecords(base, RECORDS), '2027-01', TODAY);
    expect(find(s, 'rent')).toMatchObject({ spent: 380_000, overridden: true });
    expect(find(s, 'food').spent).toBe(20_500);
    expect(find(s, 'leisure')).toMatchObject({ left: -26_550, status: '초과' });
    expect(find(s, 'utilities').status).toBe('주의');
    expect(s).toMatchObject({
      livingLeft: 352_950,
      foodLeft: 379_500,
      dailyAllowance: 12_200,
      weekSpent: 9_000,
      spent: 741_000,
    });
  });
});

describe('월급날(25일) 시작', () => {
  it('기간 밖의 기록은 세지 않는다', () => {
    const s = summarizeMonth(withRecords(createInitialData(), RECORDS), '2027-01', TODAY);
    expect(s.period).toEqual({ start: '2027-01-25', end: '2027-02-24', days: 31 });
    expect(find(s, 'food').spent).toBe(999);
    expect(find(s, 'leisure').spent).toBe(250_000);
    expect(find(s, 'rent')).toMatchObject({ spent: 400_000, status: '자동 반영', overridden: false });
    expect(s.position).toBe('future');
  });

  it('이번 달은 이번 주에 남은 식비를 오늘부터 토요일까지로 나눈다', () => {
    const data = createInitialData();
    // 12월은 12-24 ~ 01-24, 32일
    expect(summarizeMonth(data, '2026-12', TODAY)).toMatchObject({
      position: 'current',
      daysLeft: 31,
      week: { start: '2026-12-24', end: '2026-12-26', days: 3, limit: 37_500, adjusted: 0, left: 37_500, daysLeft: 2, capped: false },
      dailyAllowance: 18_700,
      weeklyLimit: 87_500,
    });
    expect(summarizeMonth(data, '2026-12', '2027-01-24').daysLeft).toBe(1);
  });

  it('지난달은 하루 쓸 수 있는 식비가 없다', () => {
    const s = summarizeMonth(createInitialData(), '2026-11', TODAY);
    expect(s).toMatchObject({ position: 'past', daysLeft: null, dailyAllowance: null });
  });

  it('식비를 넘기면 생활·여가비가 남아도 하루 쓸 수 있는 식비는 0원이다', () => {
    const s = summarizeMonth(withRecords(createInitialData(), [[TODAY, 'food', 700_000]]), '2026-12', TODAY);
    expect(s.livingLeft).toBe(-76_550);
    expect(s.foodLeft).toBe(-300_000);
    expect(s.dailyAllowance).toBe(0);
  });

  it('시작 월 전에는 자동 항목을 반영하지 않는다', () => {
    expect(summarizeMonth(createInitialData(), '2026-12', TODAY)).toMatchObject({ spent: 0, saved: 0 });
  });

  it('이번 주 식비는 달이 바뀌면 이달에 속한 날만 세고 다른 항목은 세지 않는다', () => {
    const data = withRecords(createInitialData(), [
      ['2026-12-23', 'food', 1],
      ['2026-12-24', 'food', 10],
      ['2026-12-24', 'leisure', 100],
      ['2026-12-26', 'food', 1_000],
      ['2026-12-26', 'fuel', 5_000],
      ['2026-12-27', 'food', 10_000],
    ]);
    expect(summarizeMonth(data, '2026-12', TODAY).weekSpent).toBe(1_010);
  });
});

describe('생활·여가비 + 예비비', () => {
  it('두 항목을 합치고, 한쪽이 넘으면 다른 쪽에서 메운다', () => {
    // 생활·여가비 223,450 / 예비비 281,050
    const data = withRecords(createInitialData(), [
      [TODAY, 'leisure', 250_000],
      [TODAY, 'reserve', 10_000],
      [TODAY, 'food', 99_000],
    ]);
    const { flexible } = summarizeMonth(data, '2026-12', TODAY);
    expect(flexible).toMatchObject({ budget: 504_500, spent: 260_000, left: 244_500 });
    expect(flexible.parts.map((p) => [p.category.id, p.left])).toEqual([
      ['leisure', -26_550],
      ['reserve', 271_050],
    ]);
  });
});

describe('이번 주 식비', () => {
  const on = (today: string, records: [string, string, number][]) => {
    const { week, dailyAllowance } = summarizeMonth(withRecords(createInitialData(), records), '2026-12', today);
    return [week!.left, week!.daysLeft, week!.capped, dailyAllowance];
  };

  // 주간 한도 87,500. 첫 주(12-24~12-26)는 3일치 37,500
  it('이번 주에 쓴 만큼 줄고 일요일에 남은 식비를 나눈 한도로 새로 시작한다', () => {
    const records: [string, string, number][] = [['2026-12-24', 'food', 30_000], ['2026-12-25', 'leisure', 50_000]];
    expect(on('2026-12-25', records)).toEqual([7_500, 2, false, 3_700]);
    expect(on('2026-12-26', records)).toEqual([7_500, 1, false, 7_500]);
    expect(on('2026-12-27', records)).toEqual([89_300, 7, false, 12_700]);
  });

  it('한도를 넘으면 넘긴 금액을 보여주고 하루 금액은 0원이다', () => {
    expect(on('2026-12-25', [['2026-12-24', 'food', 100_000]])).toEqual([-62_500, 2, false, 0]);
  });

  it('마지막 주는 이달이 끝나는 날까지만 센다', () => {
    // 이달은 01-24(일)에 끝나고 25일부터는 1월 식비로 계산한다.
    const { week } = summarizeMonth(
      withRecords(createInitialData(), [['2027-01-10', 'food', 387_500]]),
      '2026-12',
      '2027-01-24',
    );
    expect(week).toMatchObject({ start: '2027-01-24', end: '2027-01-24', days: 1, limit: 12_500, daysLeft: 1 });
    const next = summarizeMonth(withRecords(createInitialData(), [['2027-01-24', 'food', 9_000]]), '2027-01', '2027-01-25');
    expect(next).toMatchObject({ weekSpent: 0, week: { start: '2027-01-25', end: '2027-01-30', days: 6 } });
  });

  it('앞에서 남거나 넘긴 금액을 이달 남은 날에 고르게 나눈다', () => {
    const second = (firstWeek: number) =>
      summarizeMonth(withRecords(createInitialData(), [['2026-12-24', 'food', firstWeek]]), '2026-12', '2026-12-29').week;
    // 첫 주 3일치는 37,500. 남은 29일 중 7일 몫
    expect(second(37_500)).toMatchObject({ limit: 87_500, adjusted: 0 });
    expect(second(0)).toMatchObject({ limit: 96_600, adjusted: 9_100 });
    expect(second(77_500)).toMatchObject({ limit: 77_800, adjusted: -9_700 });
  });

  it('이번 주에 쓴 돈은 이번 주 한도를 바꾸지 않는다', () => {
    const limit = (records: [string, string, number][]) =>
      summarizeMonth(withRecords(createInitialData(), records), '2026-12', '2026-12-29').week!.limit;
    expect(limit([['2026-12-28', 'food', 80_000]])).toBe(limit([]));
  });

  it('매주 한도만큼 쓰면 이달 식비를 넘기지 않고 다 쓴다', () => {
    for (const month of ['2026-12', '2027-01', '2027-02', '2027-04', '2027-09']) {
      const { start, end } = periodOf(month, createInitialData().period);
      const records: [string, string, number][] = [];
      for (let day = start; day <= end; ) {
        const week = summarizeMonth(withRecords(createInitialData(), records), month, day).week!;
        records.push([day, 'food', week.limit]);
        day = addDays(week.end, 1);
      }
      const total = records.reduce((sum, [, , amount]) => sum + amount, 0);
      expect(total).toBeLessThanOrEqual(400_000);
      expect(total).toBeGreaterThanOrEqual(399_950);
    }
  });

  it('이달 남은 식비보다 많이 쓸 수 있다고 하지 않는다', () => {
    // 남은 21,000원을 01-17~01-24 8일로 나눈 7일 몫
    expect(on('2027-01-17', [['2027-01-10', 'food', 379_000]])).toEqual([18_400, 7, false, 2_600]);
    expect(on('2027-01-17', [['2027-01-10', 'food', 450_000]])).toEqual([0, 7, false, 0]);
    // 다음 주 날짜로 미리 적은 지출이 있을 때
    expect(on('2027-01-17', [['2027-01-10', 'food', 379_000], ['2027-01-24', 'food', 10_000]])).toEqual([
      11_000, 7, true, 1_500,
    ]);
  });
});

describe('상태 경계', () => {
  const status = (amount: number) =>
    find(summarizeMonth(withRecords(createInitialData(), [[TODAY, 'utilities', amount]]), '2026-12', TODAY), 'utilities')
      .status;

  it('80%부터 주의, 예산을 넘어야 초과', () => {
    expect(status(39_999)).toBe('여유');
    expect(status(40_000)).toBe('주의');
    expect(status(50_000)).toBe('주의');
    expect(status(50_001)).toBe('초과');
  });
});

describe('지난달 기록 보존', () => {
  const setGross = (data: AppData, month: string, gross: number) =>
    changePlan(data, month, (p) => ({ ...p, income: { ...p.income, gross } }));

  it('변경은 이번 달부터 적용되고 지난달은 그대로다', () => {
    let data = setGross(createInitialData(), '2027-02', 2_500_000);
    data = setGross(data, '2027-04', 1_000_000);
    const gross = (m: string) => planFor(data, m).income.gross;
    expect(['2027-01', '2027-02', '2027-03', '2027-04', '2027-05'].map(gross)).toEqual([
      2_000_000, 2_500_000, 2_500_000, 1_000_000, 1_000_000,
    ]);
  });

  it('첫 변경도 그 전 달에는 영향을 주지 않는다', () => {
    const data = setGross(createInitialData(), '2026-12', 2_500_000);
    expect(planFor(data, '2026-11').income.gross).toBe(2_000_000);
    expect(planFor(data, '2027-01').income.gross).toBe(2_500_000);
  });
});

describe('예산 조절', () => {
  const plan = planFor(createInitialData(), '2027-01');
  // 저축 300,000 / 생활·여가비 223,450 / 예비비 281,050
  const after = (id: string, value: number, linked = true) => budgetsOf(setBudget(plan, id, value, linked));

  it('저축을 줄이면 생활·여가비가 그만큼 늘고 예비비는 그대로다', () => {
    expect(after('savings', 250_000)).toMatchObject({ savings: 250_000, leisure: 273_450, reserve: 281_050 });
    expect(after('savings', 350_000)).toMatchObject({ savings: 350_000, leisure: 173_450, reserve: 281_050 });
  });

  it('생활·여가비로 모자라는 저축은 예비비에서 뺀다', () => {
    expect(after('savings', 600_000)).toMatchObject({ savings: 600_000, leisure: 0, reserve: 204_500 });
  });

  it('생활·여가비를 바꾸면 저축이 반대로 바뀐다', () => {
    expect(after('leisure', 200_000)).toMatchObject({ leisure: 200_000, savings: 323_450, reserve: 281_050 });
    expect(after('leisure', 273_450)).toMatchObject({ leisure: 273_450, savings: 250_000, reserve: 281_050 });
    expect(after('leisure', 600_000)).toMatchObject({ leisure: 600_000, savings: 0, reserve: 204_500 });
    expect(budgetLimit(plan, 'leisure')).toBe(804_500);
  });

  it('저축이 0원이어도 예비비가 남아 있으면 생활·여가비를 올릴 수 있다', () => {
    const noSavings = setBudget(plan, 'savings', 0, false);
    const reserve = budgetsOf(noSavings).reserve;
    const limit = budgetLimit(noSavings, 'leisure');
    expect(limit).toBe(223_450 + reserve);
    expect(budgetsOf(setBudget(noSavings, 'leisure', limit))).toMatchObject({ savings: 0, reserve: 0 });
  });

  it('연동을 끄면 둘 다 예비비와 맞물린다', () => {
    expect(after('leisure', 200_000, false)).toMatchObject({ leisure: 200_000, savings: 300_000, reserve: 304_500 });
    expect(after('savings', 350_000, false)).toMatchObject({ savings: 350_000, leisure: 223_450, reserve: 231_050 });
    expect(budgetLimit(plan, 'savings', false)).toBe(581_050);
  });

  it('다른 항목은 예비비와 맞물린다', () => {
    expect(after('food', 450_000)).toMatchObject({ food: 450_000, leisure: 223_450, savings: 300_000, reserve: 231_050 });
  });

  it('계산으로 정하는 항목은 바꾸지 않는다', () => {
    expect(setBudget(plan, 'reserve', 1)).toBe(plan);
    expect(setBudget(plan, 'subscriptions', 1)).toBe(plan);
  });

  it('최대 금액까지 올려도 월급을 넘지 않는다', () => {
    expect(budgetLimit(plan, 'savings')).toBe(804_500);
    expect(after('savings', budgetLimit(plan, 'savings'))).toMatchObject({ leisure: 0, reserve: 0 });
    expect(budgetLimit(plan, 'food')).toBe(681_050);
    expect(after('food', budgetLimit(plan, 'food')).reserve).toBe(0);
    const over = setBudget(plan, 'food', 900_000);
    expect(budgetLimit(over, 'rent')).toBe(400_000);
  });
});

describe('추가 수입', () => {
  const income = (date: string, amount: number, use: IncomeUse = 'reserve') => ({
    id: date + use,
    date,
    source: '용돈',
    use,
    amount,
  });
  // 1월: 01-25 ~ 02-24
  const data: AppData = {
    ...createInitialData(),
    incomes: [income('2027-01-24', 7), income('2027-01-25', 50_000), income('2027-02-24', 30_000), income('2027-02-25', 9)],
  };
  const before = summarizeMonth(createInitialData(), '2027-01', '2027-02-01');
  const after = summarizeMonth(data, '2027-01', '2027-02-01');

  it('식비에 더하면 하루 쓸 수 있는 식비와 주간 한도가 는다', () => {
    const s = summarizeMonth(
      { ...createInitialData(), incomes: [income('2027-01-30', 62_000, 'living')] },
      '2027-01',
      TODAY,
    );
    expect(s).toMatchObject({ foodLeft: 462_000, livingLeft: 685_450, dailyAllowance: 14_900, weeklyLimit: 104_300 });
    expect(find(s, 'reserve').budget).toBe(find(before, 'reserve').budget);
    expect(s.remaining).toBe(before.remaining + 62_000);
  });

  it('생활·여가비에 더하면 그 예산만 늘고 식비 한도는 그대로다', () => {
    const withLeisure = { ...createInitialData(), incomes: [income('2027-01-30', 60_000, 'leisure')] };
    const s = summarizeMonth(withLeisure, '2027-01', '2027-02-01');
    expect(find(s, 'leisure').budget).toBe(find(before, 'leisure').budget + 60_000);
    expect(find(s, 'reserve').budget).toBe(find(before, 'reserve').budget);
    expect(s).toMatchObject({ foodLeft: before.foodLeft, week: before.week, dailyAllowance: before.dailyAllowance });
    expect(s.flexible.left).toBe(before.flexible.left + 60_000);
    expect(s).toMatchObject({ extraIncome: 60_000, remaining: before.remaining + 60_000 });
    expect(parseAppData(JSON.parse(JSON.stringify(withLeisure)))).toEqual(withLeisure);
  });

  it('저축에 더하면 바로 저축한 것으로 세고 남은 돈은 그대로다', () => {
    const withSavings = { ...createInitialData(), incomes: [income('2027-01-30', 500_000, 'savings')] };
    const s = summarizeMonth(withSavings, '2027-01', '2027-02-01');
    expect(s.saved).toBe(800_000);
    expect(s.remaining).toBe(before.remaining);
    expect(s.spent).toBe(before.spent);
    expect(find(s, 'savings')).toMatchObject({ budget: 800_000, left: 0, status: '자동 반영', overridden: false });
    expect(monthlyHistory(withSavings, '2027-02-01')[0].cumulativeSaved).toBe(800_000);
    // 이번 달 저축을 직접 적었어도 함께 센다.
    const both = { ...withSavings, expenses: [{ id: 'e', date: '2027-01-31', categoryId: 'savings', amount: 100_000 }] };
    expect(summarizeMonth(both, '2027-01', '2027-02-01').saved).toBe(600_000);
  });

  it('예비비에 더하면 생활비 한도는 그대로 둔다', () => {
    expect(after.extraIncome).toBe(80_000);
    expect(find(after, 'reserve').budget).toBe(find(before, 'reserve').budget + 80_000);
    expect(after.remaining).toBe(before.remaining + 80_000);
    expect(after.net).toBe(before.net);
    expect(after).toMatchObject({
      livingLeft: before.livingLeft,
      dailyAllowance: before.dailyAllowance,
      weeklyLimit: before.weeklyLimit,
      spent: before.spent,
    });
  });

  it('부족한 예산을 추가 수입으로 메우면 그 달은 경고하지 않는다', () => {
    const over = changePlan(data, '2026-12', (p) => ({ ...p, income: { gross: 1_650_000, taxRate: 0.1 } }));
    expect(find(summarizeMonth(over, '2027-01', TODAY), 'reserve').budget).toBe(46_050);
    expect(summarizeMonth(over, '2027-01', TODAY).overBudget).toBe(false);
    expect(summarizeMonth(over, '2027-03', TODAY).overBudget).toBe(true);
  });

  it('수입만 있는 달도 월별 기록에 나온다', () => {
    const rows = monthlyHistory({ ...createInitialData(), incomes: [income('2026-10-30', 1_000)] }, TODAY);
    expect(rows.map((r) => [r.month, r.extraIncome])).toEqual([
      ['2026-12', 0],
      ['2026-11', 0],
      ['2026-10', 1_000],
    ]);
  });
});

describe('월별 기록', () => {
  it('저축을 누적하고 최근 달을 먼저 보여준다', () => {
    const data = withRecords(createInitialData(), [
      ['2026-12-26', 'food', 9_000],
      ['2027-02-26', 'savings', 100_000],
    ]);
    const rows = monthlyHistory(data, '2027-03-02');
    expect(rows.map((r) => [r.month, r.spent, r.saved, r.remaining, r.cumulativeSaved])).toEqual([
      ['2027-02', 445_500, 100_000, 1_254_500, 400_000],
      ['2027-01', 445_500, 300_000, 1_054_500, 300_000],
      ['2026-12', 9_000, 0, 1_791_000, 0],
    ]);
  });

  it('시작 월 전이면 이번 달만 나온다', () => {
    expect(monthlyHistory(createInitialData(), TODAY).map((r) => r.month)).toEqual(['2026-12']);
  });
});
