import type { AppData } from './budget';
import { createInitialData } from './initialData';

const BUDGETS: Record<string, number> = {
  rent: 400_000,
  utilities: 50_000,
  internet: 30_000,
  fuel: 50_000,
  transit: 50_000,
  food: 400_000,
  leisure: 223_450,
  savings: 300_000,
};

/** 테스트에 쓰는 지어낸 금액 */
export function createSampleData(): AppData {
  const data = createInitialData();
  const [month, plan] = Object.entries(data.plans)[0];
  return {
    ...data,
    plans: {
      [month]: {
        income: { gross: 2_000_000, taxRate: 0.1 },
        categories: plan.categories.map((c) => (c.id in BUDGETS ? { ...c, budget: BUDGETS[c.id] } : c)),
        subscriptions: [
          { id: 'music', name: '음악', amount: 10_000 },
          { id: 'video', name: '영상', amount: 5_500 },
        ],
      },
    },
  };
}
