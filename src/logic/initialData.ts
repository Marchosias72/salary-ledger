import type { AppData } from './budget';

/** 처음 설정은 어떤 달보다도 앞서 있어, 이후 변경이 지난달로 거슬러 가지 않는다. */
const BASE_MONTH = '2000-01';

/** 처음 열었을 때의 빈 가계부. 공개되는 코드이므로 실제 월급과 예산은 넣지 않는다. */
export function createInitialData(): AppData {
  return {
    version: 2,
    period: { payDay: 25, adjust: 'previousBusinessDay' },
    startMonth: '2027-01',
    plans: {
      [BASE_MONTH]: {
        income: { gross: 0, taxRate: 0 },
        categories: [
          { id: 'rent', name: '월세', budget: 0, mode: 'auto' },
          { id: 'utilities', name: '공과금', budget: 0, mode: 'manual' },
          { id: 'internet', name: '인터넷', budget: 0, mode: 'auto' },
          { id: 'subscriptions', name: '구독료', budget: 'subscriptionsTotal', mode: 'auto' },
          { id: 'fuel', name: '기름값', budget: 0, mode: 'manual' },
          { id: 'transit', name: '대중교통', budget: 0, mode: 'manual' },
          { id: 'food', name: '식비', budget: 0, mode: 'manual', isLiving: true },
          { id: 'leisure', name: '생활·여가비', budget: 0, mode: 'manual', isLiving: true },
          { id: 'savings', name: '저축', budget: 0, mode: 'auto', isSavings: true },
          { id: 'reserve', name: '예비비', budget: 'remainder', mode: 'manual' },
        ],
        subscriptions: [],
      },
    },
    expenses: [],
    incomes: [],
  };
}
