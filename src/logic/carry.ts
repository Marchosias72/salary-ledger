import { summarizeMonth, type AppData, type Income } from './budget';
import { addMonths, monthOf, periodOf, shownMonth } from './dates';

/** 남은 돈을 넘길 곳. 'keep'은 넘기지 않고 그달 기록으로만 둔다. */
export type CarryChoice = 'savings' | 'reserve' | 'keep';

/** 달마다 하나뿐인 id라서 두 기기에서 따로 골라도 두 번 더해지지 않는다. */
export const carryId = (month: string) => `carry-${month}`;

/** `month`에서 다음 달로 넘긴 기록 */
export const carriedFrom = (data: AppData, month: string) => data.incomes.find((i) => i.id === carryId(month));

/** 지난달에서 `month`로 넘어온 기록. 날짜를 다른 달로 고쳤으면 없는 것으로 본다. */
export function carriedInto(data: AppData, month: string): Income | undefined {
  const income = carriedFrom(data, addMonths(month, -1));
  return income && monthOf(income.date, data.period) === month ? income : undefined;
}

/**
 * 지난달에 남았는데 아직 어떻게 할지 고르지 않은 돈.
 * 시작 월 전에는 월세 같은 자동 항목이 빠져 실제보다 많이 남은 것으로 나오므로 묻지 않는다.
 */
export function pendingCarry(data: AppData, today: string): { month: string; amount: number } | null {
  const month = addMonths(monthOf(today, data.period), -1);
  if (month < data.startMonth || data.carryKept?.[month] || carriedFrom(data, month)) return null;
  const { remaining } = summarizeMonth(data, month, today);
  return remaining > 0 ? { month, amount: remaining } : null;
}

/** `month`에 남은 돈을 다음 달 첫날의 기록으로 넘기거나, 그대로 두기로 했다고 적는다. */
export function applyCarry(data: AppData, month: string, choice: CarryChoice, amount: number): AppData {
  if (carriedFrom(data, month)) return data;
  if (choice === 'keep') return { ...data, carryKept: { ...data.carryKept, [month]: true } };
  const income: Income = {
    id: carryId(month),
    date: periodOf(addMonths(month, 1), data.period).start,
    source: `${Number(shownMonth(month, data.period).slice(5))}월 남은 돈`,
    use: choice,
    amount,
  };
  return { ...data, incomes: [...data.incomes, income] };
}

/** 고르기 전으로 되돌린다. */
export function undoCarry(data: AppData, month: string): AppData {
  const { carryKept, ...rest } = data;
  const { [month]: _, ...kept } = carryKept ?? {};
  return {
    ...rest,
    incomes: data.incomes.filter((i) => i.id !== carryId(month)),
    ...(Object.keys(kept).length > 0 && { carryKept: kept }),
  };
}
