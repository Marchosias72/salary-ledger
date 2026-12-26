import { addDays, addMonths, daysBetween, monthOf, periodOf, weekOf, type Period, type PeriodRule } from './dates';

export type Expense = {
  id: string;
  date: string; // YYYY-MM-DD
  categoryId: string;
  amount: number; // 정수, 원
  memo?: string;
};

/** 추가 수입을 더할 곳. 'living'은 식비에 더한다. (저장된 기록과 맞추려고 이름은 그대로 둔다) */
export type IncomeUse = 'reserve' | 'living' | 'leisure' | 'savings';

/** 월급 외에 실제로 받은 돈 */
export type Income = {
  id: string;
  date: string;
  source: string;
  use: IncomeUse;
  amount: number;
  memo?: string;
};

export const INCOME_SOURCES = ['용돈', '성과급', '환급금', '기타'];

export type Entry = { kind: 'expense'; item: Expense } | { kind: 'income'; item: Income };

export type Category = {
  id: string;
  name: string;
  /** 숫자, 또는 구독료 합계 / 다른 항목을 뺀 나머지 */
  budget: number | 'subscriptionsTotal' | 'remainder';
  mode: 'auto' | 'manual';
  isLiving?: boolean;
  isSavings?: boolean;
};

export type Subscription = { id: string; name: string; amount: number };

/** 한 시점의 월급·예산·구독 설정 */
export type Plan = {
  income: { gross: number; taxRate: number };
  categories: Category[];
  subscriptions: Subscription[];
};

export type AppData = {
  /** 수입을 모르는 1 버전 앱이 파일을 덮어써 수입을 지우지 않도록 2로 올렸다. */
  version: 2;
  period: PeriodRule;
  /** 자동 항목을 반영하기 시작하는 달 */
  startMonth: string;
  /** 설정이 바뀐 달 → 그 달부터 적용되는 설정 */
  plans: Record<string, Plan>;
  expenses: Expense[];
  incomes: Income[];
  /** 남은 돈을 넘기지 않고 그대로 두기로 한 달 */
  carryKept?: Record<string, true>;
};

export type Status = '초과' | '자동 반영' | '주의' | '여유';

export type CategorySummary = {
  category: Category;
  budget: number;
  spent: number;
  left: number;
  status: Status;
  /** 자동 항목인데 직접 적은 기록이 예산 금액을 대신한 경우 */
  overridden: boolean;
};

export type MonthSummary = {
  month: string;
  period: Period;
  position: 'past' | 'current' | 'future';
  /** 월급 실수령액 */
  net: number;
  /** 월급 외 수입의 합계 */
  extraIncome: number;
  /** 월급 외 수입을 더한 곳별 금액 */
  extra: Record<IncomeUse, number>;
  categories: CategorySummary[];
  overBudget: boolean;
  livingBudget: number;
  livingSpent: number;
  livingLeft: number;
  /** 그 달에 남은 식비 */
  foodLeft: number;
  /** 지난달이면 null */
  daysLeft: number | null;
  /**
   * 하루 쓸 수 있는 식비. 이번 달은 이번 주에 남은 식비를 토요일(이달이 먼저 끝나면 그날)까지 나눈 금액,
   * 앞으로 올 달은 식비 예산을 그 달 일수로 나눈 금액, 지난달은 null
   */
  dailyAllowance: number | null;
  /** 7일이 모두 그 달에 속하는 주의 식비 한도 */
  weeklyLimit: number;
  /** 이번 주에 쓴 식비. 월급날 전의 날은 지난달 식비라서 세지 않는다. */
  weekSpent: number;
  /**
   * 이번 달을 볼 때만 있다. start~end는 이번 주에서 이달에 속한 날이다.
   * limit은 지난주까지 쓰고 남은 이달 식비를 남은 날에 고르게 나눈 이번 주 몫이고,
   * adjusted는 그래서 원래 한도보다 늘거나(양수) 준(음수) 금액이다.
   * capped면 이달 남은 식비가 한도보다 적어 그 금액에 맞춘 것
   */
  week: {
    start: string;
    end: string;
    days: number;
    limit: number;
    adjusted: number;
    left: number;
    daysLeft: number;
    capped: boolean;
  } | null;
  /** 생활·여가비와 예비비를 합친 금액. 식비 말고 자유롭게 쓸 수 있는 돈 */
  flexible: { budget: number; spent: number; left: number; parts: CategorySummary[] };
  spent: number;
  saved: number;
  /** 실수령액 + 추가 수입 − 쓴 돈 − 저축 */
  remaining: number;
};

export const FOOD_ID = 'food';
export const LEISURE_ID = 'leisure';

const sum = (numbers: number[]) => numbers.reduce((a, b) => a + b, 0);

export const netIncome = ({ gross, taxRate }: Plan['income']) => gross - Math.round(gross * taxRate);

export const subscriptionsTotal = (plan: Plan) => sum(plan.subscriptions.map((s) => s.amount));

export function budgetsOf(plan: Plan): Record<string, number> {
  const budgets: Record<string, number> = {};
  for (const c of plan.categories) {
    if (c.budget === 'subscriptionsTotal') budgets[c.id] = subscriptionsTotal(plan);
    else if (c.budget !== 'remainder') budgets[c.id] = c.budget;
  }
  const rest = netIncome(plan.income) - sum(Object.values(budgets));
  for (const c of plan.categories) if (c.budget === 'remainder') budgets[c.id] = rest;
  return budgets;
}

/** 서로 반대로 움직이는 짝: 저축 ↔ 생활·여가비 */
export function linkedPair(plan: Plan): [savings: Category, leisure: Category] | null {
  const savings = plan.categories.find((c) => c.isSavings && typeof c.budget === 'number');
  const leisure = plan.categories.find((c) => c.id === LEISURE_ID && typeof c.budget === 'number');
  return savings && leisure ? [savings, leisure] : null;
}

function partnerOf(plan: Plan, id: string): Category | undefined {
  const pair = linkedPair(plan);
  return pair?.some((c) => c.id === id) ? pair.find((c) => c.id !== id) : undefined;
}

/**
 * 한 항목의 예산을 바꾼다. linked면 저축과 생활·여가비 중 하나를 바꿀 때 다른 하나가 그만큼 반대로 바뀐다.
 * 그 밖의 항목, 그리고 짝을 0원까지 줄여도 모자란 금액은 예비비(나머지)가 받는다.
 */
export function setBudget(plan: Plan, id: string, value: number, linked = true): Plan {
  const target = plan.categories.find((c) => c.id === id);
  if (!target || typeof target.budget !== 'number') return plan;
  const difference = value - target.budget;
  const partner = linked ? partnerOf(plan, id) : undefined;
  return {
    ...plan,
    categories: plan.categories.map((c) => {
      if (c.id === id) return { ...c, budget: value };
      if (c.id === partner?.id) return { ...c, budget: Math.max(0, (c.budget as number) - difference) };
      return c;
    }),
  };
}

/** 예산 합계가 월급을 넘지 않게 올릴 수 있는 최대 금액 */
export function budgetLimit(plan: Plan, id: string, linked = true): number {
  const budgets = budgetsOf(plan);
  const reserve = plan.categories.find((c) => c.budget === 'remainder');
  const partner = linked ? partnerOf(plan, id) : undefined;
  // 짝을 0원까지 줄인 다음에는 예비비에서 가져온다. (setBudget과 같은 순서)
  const spare = reserve ? Math.max(0, budgets[reserve.id]) : Infinity;
  return budgets[id] + (partner ? budgets[partner.id] : 0) + spare;
}

/** 그 달에 적용되는 설정: 그 달 또는 그 이전에 마지막으로 바뀐 설정 */
export function planFor(data: AppData, month: string): Plan {
  const keys = Object.keys(data.plans).sort();
  return data.plans[keys.filter((k) => k <= month).pop() ?? keys[0]];
}

/** 설정을 이번 달부터 바꾼다. 지난달에 적용된 설정은 그대로 남는다. */
export function changePlan(data: AppData, currentMonth: string, change: (plan: Plan) => Plan): AppData {
  const next = change(planFor(data, currentMonth));
  const past = Object.entries(data.plans).filter(([month]) => month < currentMonth);
  return { ...data, plans: { ...Object.fromEntries(past), [currentMonth]: next } };
}

function statusOf(category: Category, spent: number, budget: number): Status {
  if (spent > budget) return '초과';
  if (category.mode === 'auto') return '자동 반영';
  if (spent > 0 && spent >= budget * 0.8) return '주의';
  return '여유';
}

const inRange = <T extends { date: string }>(items: T[], start: string, end: string) =>
  items.filter((e) => e.date >= start && e.date <= end);

export function summarizeMonth(data: AppData, month: string, today: string): MonthSummary {
  const plan = planFor(data, month);
  const budgets = budgetsOf(plan);
  const period = periodOf(month, data.period);
  const records = inRange(data.expenses, period.start, period.end);
  const incomes = inRange(data.incomes, period.start, period.end);
  const extraFor = (use: IncomeUse) => sum(incomes.filter((i) => i.use === use).map((i) => i.amount));
  const extra = {
    reserve: extraFor('reserve'),
    living: extraFor('living'),
    leisure: extraFor('leisure'),
    savings: extraFor('savings'),
  };
  const extraIncome = sum(Object.values(extra));
  const savingsId = plan.categories.find((c) => c.isSavings)?.id;

  const categories = plan.categories.map((category): CategorySummary => {
    const own = records.filter((e) => e.categoryId === category.id);
    const planned =
      budgets[category.id] +
      (category.budget === 'remainder' ? extra.reserve : 0) +
      (category.id === FOOD_ID ? extra.living : 0) +
      (category.id === LEISURE_ID ? extra.leisure : 0);
    const auto = category.mode === 'auto' && month >= data.startMonth;
    const recorded = own.length > 0 ? sum(own.map((e) => e.amount)) : auto ? planned : 0;
    // 저축하기로 한 수입은 받은 만큼 바로 저축한 것으로 본다. 예산도 같이 늘려 초과로 보이지 않게 한다.
    const savedExtra = category.id === savingsId ? extra.savings : 0;
    const budget = planned + savedExtra;
    const spent = recorded + savedExtra;
    return {
      category,
      budget,
      spent,
      left: budget - spent,
      status: statusOf(category, recorded, planned),
      overridden: auto && own.length > 0,
    };
  });

  const living = categories.filter((c) => c.category.isLiving);
  const livingBudget = sum(living.map((c) => c.budget));
  const livingSpent = sum(living.map((c) => c.spent));
  const livingLeft = livingBudget - livingSpent;
  const food = categories.find((c) => c.category.id === FOOD_ID);
  const foodLeft = food?.left ?? 0;

  const parts = categories.filter((c) => c.category.id === LEISURE_ID || c.category.budget === 'remainder');
  const flexible = {
    budget: sum(parts.map((c) => c.budget)),
    spent: sum(parts.map((c) => c.spent)),
    left: sum(parts.map((c) => c.left)),
    parts,
  };

  const position = today > period.end ? 'past' : today < period.start ? 'future' : 'current';
  const daysLeft =
    position === 'past' ? null : position === 'future' ? period.days : daysBetween(today, period.end) + 1;

  // 달이 바뀌는 주는 오늘이 속한 달의 날만 센다. 그래야 주간 한도의 합이 이달 식비 예산과 맞는다.
  const calendarWeek = weekOf(today);
  const thisPeriod = position === 'current' ? period : periodOf(monthOf(today, data.period), data.period);
  const week = {
    start: calendarWeek.start < thisPeriod.start ? thisPeriod.start : calendarWeek.start,
    end: calendarWeek.end > thisPeriod.end ? thisPeriod.end : calendarWeek.end,
  };
  const weekSpent = sum(
    inRange(data.expenses, week.start, week.end)
      .filter((e) => e.categoryId === FOOD_ID)
      .map((e) => e.amount),
  );

  const limitFor = (days: number) => Math.round(((food?.budget ?? 0) * days) / period.days / 100) * 100;
  const weekDays = daysBetween(week.start, week.end) + 1;
  const spentBefore = sum(
    inRange(data.expenses, period.start, addDays(week.start, -1))
      .filter((e) => e.categoryId === FOOD_ID)
      .map((e) => e.amount),
  );
  const available = Math.max(0, (food?.budget ?? 0) - spentBefore);
  const share = (available * weekDays) / (daysBetween(week.start, period.end) + 1);
  // 반올림 때문에 마지막 주에 남은 식비보다 큰 한도가 나오지 않게 한다.
  const weekLimit = Math.min(available, Math.round(share / 100) * 100);
  const weekRoom = weekLimit - weekSpent;
  const capped = weekRoom > 0 && foodLeft < weekRoom;
  const thisWeek =
    position === 'current'
      ? {
          ...week,
          days: weekDays,
          limit: weekLimit,
          adjusted: weekLimit - limitFor(weekDays),
          left: capped ? Math.max(0, foodLeft) : weekRoom,
          daysLeft: daysBetween(today, week.end) + 1,
          capped,
        }
      : null;
  const perDay = (left: number, days: number) => Math.max(0, Math.floor(left / days / 100) * 100);

  const net = netIncome(plan.income);
  const saved = sum(categories.filter((c) => c.category.isSavings).map((c) => c.spent));
  const spent = sum(categories.filter((c) => !c.category.isSavings).map((c) => c.spent));

  return {
    month,
    period,
    position,
    net,
    extraIncome,
    extra,
    categories,
    overBudget: categories.some((c) => c.category.budget === 'remainder' && c.budget < 0),
    livingBudget,
    livingSpent,
    livingLeft,
    foodLeft,
    daysLeft,
    dailyAllowance: thisWeek
      ? perDay(thisWeek.left, thisWeek.daysLeft)
      : daysLeft === null
        ? null
        : perDay(foodLeft, daysLeft),
    weeklyLimit: limitFor(7),
    weekSpent,
    week: thisWeek,
    flexible,
    spent,
    saved,
    remaining: net + extraIncome - spent - saved,
  };
}

export type HistoryRow = MonthSummary & { cumulativeSaved: number };

/** 처음 기록한 달(또는 시작 월)부터 이번 달까지. 최근 달이 먼저 온다. */
export function monthlyHistory(data: AppData, today: string): HistoryRow[] {
  const current = monthOf(today, data.period);
  const firstRecord = [...data.expenses, ...data.incomes].reduce((min, e) => (e.date < min ? e.date : min), today);
  const candidates = [monthOf(firstRecord, data.period), data.startMonth, current];
  let month = candidates.sort()[0];
  const rows: HistoryRow[] = [];
  let cumulativeSaved = 0;
  for (; month <= current; month = addMonths(month, 1)) {
    const summary = summarizeMonth(data, month, today);
    cumulativeSaved += summary.saved;
    rows.push({ ...summary, cumulativeSaved });
  }
  return rows.reverse();
}
