import { planFor, summarizeMonth, type AppData, type Category, type Expense } from './budget';
import { addDays, addMonths, daysBetween, periodOf, weekOf, type Period } from './dates';

const inPeriod = (period: Period) => (e: Expense) => e.date >= period.start && e.date <= period.end;

export const totalOf = (items: { amount: number }[]) => items.reduce((sum, e) => sum + e.amount, 0);

/** 월요일부터 시작하는 주 단위 달력. 기간 밖의 날은 null */
export function calendarWeeks(period: Period): (string | null)[][] {
  const weeks: (string | null)[][] = [];
  for (let monday = weekOf(period.start).start; monday <= period.end; monday = addDays(monday, 7)) {
    weeks.push(
      Array.from({ length: 7 }, (_, i) => addDays(monday, i)).map((d) =>
        d >= period.start && d <= period.end ? d : null,
      ),
    );
  }
  return weeks;
}

export type Trend = {
  /** 기간의 첫날부터 하루씩 쌓은 금액. 이번 달이면 오늘까지만 있다. */
  current: number[];
  /** 전달 전체. 전달에 직접 적은 지출이 없으면 null */
  previous: number[] | null;
  /** 끝난 달이라 두 달 전체를 비교했는지. 아니면 같은 날수까지 비교했다. */
  complete: boolean;
  /** 전달과의 차이. 양수면 더 썼다. */
  difference: number | null;
};

/** 날짜가 있는 지출만 비교한다. 매달 같은 자동 항목과 저축은 뺀다. */
function dailyRecords(data: AppData, month: string): { period: Period; expenses: Expense[] } {
  const period = periodOf(month, data.period);
  const ids = new Set(
    planFor(data, month)
      .categories.filter((c) => c.mode === 'manual' && !c.isSavings)
      .map((c) => c.id),
  );
  return { period, expenses: data.expenses.filter(inPeriod(period)).filter((e) => ids.has(e.categoryId)) };
}

function cumulative(expenses: Expense[], start: string, days: number): number[] {
  const totals = new Array<number>(days).fill(0);
  for (const e of expenses) {
    const i = daysBetween(start, e.date);
    if (i < days) totals[i] += e.amount;
  }
  let sum = 0;
  return totals.map((t) => (sum += t));
}

export function spendingTrend(data: AppData, month: string, today: string): Trend {
  const now = dailyRecords(data, month);
  const before = dailyRecords(data, addMonths(month, -1));
  const lastDay = today < now.period.end ? today : now.period.end;
  const days = Math.max(0, daysBetween(now.period.start, lastDay) + 1);
  const current = cumulative(now.expenses, now.period.start, days);
  const previous =
    before.expenses.length > 0 ? cumulative(before.expenses, before.period.start, before.period.days) : null;

  const complete = today > now.period.end;
  let difference: number | null = null;
  if (previous && days > 0) {
    const until = complete ? previous.length : Math.min(days, previous.length);
    difference = current[days - 1] - previous[until - 1];
  }
  return { current, previous, complete, difference };
}

export type Share = {
  category: Category;
  spent: number;
  /** 이달 쓴 돈에서 차지하는 비율, 0~1 */
  share: number;
  /** 기록 없이 예산 금액으로 계산한 자동 항목 */
  estimated: boolean;
  expenses: Expense[];
};

/** 저축을 뺀 항목을 많이 쓴 순서로. 합계는 첫 화면의 '쓴 돈'과 같다. */
export function categoryShares(data: AppData, month: string, today: string): { total: number; rows: Share[] } {
  const summary = summarizeMonth(data, month, today);
  const records = data.expenses.filter(inPeriod(summary.period));
  const rows = summary.categories
    .filter((c) => !c.category.isSavings && c.spent > 0)
    .map(({ category, spent }) => {
      const expenses = records
        .filter((e) => e.categoryId === category.id)
        .sort((a, b) => b.amount - a.amount || b.date.localeCompare(a.date));
      return { category, spent, share: spent / summary.spent, estimated: expenses.length === 0, expenses };
    })
    .sort((a, b) => b.spent - a.spent);
  return { total: summary.spent, rows };
}
