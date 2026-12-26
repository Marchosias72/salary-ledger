import type { AppData, Category, Expense, Income, IncomeUse, Plan, Subscription } from './budget';
import { isValidDate, isValidMonth } from './dates';

type Obj = Record<string, unknown>;

const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const isText = (v: unknown): v is string => typeof v === 'string' && v.length > 0;
const USES: IncomeUse[] = ['reserve', 'living', 'leisure', 'savings'];
const isUse = (v: unknown): v is IncomeUse => USES.includes(v as IncomeUse);
const isWon = (v: unknown): v is number => Number.isSafeInteger(v) && (v as number) >= 0;

function check(ok: boolean, what: string): asserts ok {
  if (!ok) throw new Error(`${what}이(가) 올바르지 않습니다.`);
}

const uniqueIds = (items: { id: string }[]) => new Set(items.map((x) => x.id)).size === items.length;

function parseCategory(v: unknown): Category {
  check(isObj(v) && isText(v.id) && isText(v.name), '예산 항목');
  check(isWon(v.budget) || v.budget === 'subscriptionsTotal' || v.budget === 'remainder', `${v.name} 예산`);
  check(v.mode === 'auto' || v.mode === 'manual', `${v.name} 반영 방식`);
  return {
    id: v.id,
    name: v.name,
    budget: v.budget as Category['budget'],
    mode: v.mode,
    ...(v.isLiving === true && { isLiving: true }),
    ...(v.isSavings === true && { isSavings: true }),
  };
}

function parseSubscription(v: unknown): Subscription {
  check(isObj(v) && isText(v.id) && typeof v.name === 'string' && isWon(v.amount), '구독 목록');
  return { id: v.id, name: v.name, amount: v.amount };
}

function parsePlan(v: unknown): Plan {
  check(isObj(v) && isObj(v.income) && Array.isArray(v.categories) && Array.isArray(v.subscriptions), '월별 설정');
  const { gross, taxRate } = v.income;
  check(isWon(gross), '월급');
  check(typeof taxRate === 'number' && taxRate >= 0 && taxRate <= 1, '세율');
  const plan: Plan = {
    income: { gross, taxRate },
    categories: v.categories.map(parseCategory),
    subscriptions: v.subscriptions.map(parseSubscription),
  };
  check(plan.categories.length > 0 && uniqueIds(plan.categories), '예산 항목');
  check(plan.categories.filter((c) => c.budget === 'remainder').length <= 1, '예비비 항목');
  check(plan.categories.filter((c) => c.budget === 'subscriptionsTotal').length <= 1, '구독료 항목');
  check(uniqueIds(plan.subscriptions), '구독 목록');
  return plan;
}

function parseExpense(v: unknown): Expense {
  check(isObj(v) && isText(v.id) && isText(v.categoryId), '지출 기록');
  check(isValidDate(v.date), '지출 날짜');
  check(isWon(v.amount) && v.amount > 0, '지출 금액');
  check(v.memo === undefined || typeof v.memo === 'string', '지출 메모');
  return {
    id: v.id,
    date: v.date,
    categoryId: v.categoryId,
    amount: v.amount,
    ...(v.memo ? { memo: v.memo as string } : {}),
  };
}

function parseIncome(v: unknown): Income {
  check(isObj(v) && isText(v.id) && isText(v.source), '수입 기록');
  check(isValidDate(v.date), '수입 날짜');
  check(isWon(v.amount) && v.amount > 0, '수입 금액');
  check(isUse(v.use), '수입을 더할 곳');
  check(v.memo === undefined || typeof v.memo === 'string', '수입 메모');
  return {
    id: v.id,
    date: v.date,
    source: v.source,
    use: v.use,
    amount: v.amount,
    ...(v.memo ? { memo: v.memo as string } : {}),
  };
}

/** 가져온 파일을 검사한다. 하나라도 틀리면 아무것도 바꾸지 않도록 오류를 던진다. */
export function parseAppData(v: unknown): AppData {
  if (!isObj(v) || !isObj(v.plans) || !Array.isArray(v.expenses)) {
    throw new Error('이 앱에서 내보낸 파일이 아닙니다.');
  }
  if (v.version !== 1 && v.version !== 2) throw new Error('지원하지 않는 버전의 파일입니다.');
  check(isObj(v.period), '월급날');
  const { payDay, adjust } = v.period;
  check(Number.isInteger(payDay) && (payDay as number) >= 1 && (payDay as number) <= 31, '월급날');
  check(adjust === 'none' || adjust === 'previousBusinessDay', '월급날');
  check(isValidMonth(v.startMonth), '시작 월');

  const months = Object.keys(v.plans);
  check(months.length > 0 && months.every(isValidMonth), '월별 설정');
  const plans = Object.fromEntries(Object.entries(v.plans).map(([m, p]) => [m, parsePlan(p)]));

  const expenses = v.expenses.map(parseExpense);
  check(uniqueIds(expenses), '지출 기록');
  const known = new Set(Object.values(plans).flatMap((p) => p.categories.map((c) => c.id)));
  check(expenses.every((e) => known.has(e.categoryId)), '지출 항목');

  // 1 버전에는 수입 기록이 없었다.
  const rawIncomes = v.version === 1 ? [] : v.incomes;
  check(Array.isArray(rawIncomes), '수입 기록');
  const incomes = rawIncomes.map(parseIncome);
  check(uniqueIds(incomes), '수입 기록');

  const kept = v.carryKept ?? {};
  check(isObj(kept) && Object.entries(kept).every(([m, on]) => isValidMonth(m) && on === true), '남은 돈 기록');

  return {
    version: 2,
    period: { payDay: payDay as number, adjust },
    startMonth: v.startMonth,
    plans,
    expenses,
    incomes,
    ...(Object.keys(kept).length > 0 && { carryKept: kept as Record<string, true> }),
  };
}

export function parseBackup(text: string): AppData {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    throw new Error('JSON 파일이 아니거나 파일이 손상되었습니다.');
  }
  return parseAppData(json);
}
