import { useEffect, useState, type FormEvent } from 'react';
import { monthLabel, won } from '../format';
import {
  budgetsOf,
  changePlan,
  netIncome,
  planFor,
  subscriptionsTotal,
  type AppData,
  type Category,
  type Plan,
  type Subscription,
} from '../logic/budget';
import type { Update } from '../useLedger';
import type { Sync } from '../useSync';
import { DataManager } from './DataManager';
import { MoneyField, MoneyInput } from './MoneyInput';
import { SyncSettings } from './SyncSettings';

type Props = {
  data: AppData;
  currentMonth: string;
  today: string;
  update: Update;
  replace: (data: AppData) => Promise<boolean>;
  sync: Sync;
  notify: (text: string, undo?: () => void) => void;
};

const MAX_TAX_PERCENT = 100;

function TaxField({ rate, onCommit }: { rate: number; onCommit: (rate: number) => void }) {
  const toText = (r: number) => String(Number((r * 100).toFixed(4)));
  const [draft, setDraft] = useState(toText(rate));
  useEffect(() => setDraft(toText(rate)), [rate]);
  return (
    <span className="money-field">
      <input
        id="tax-rate"
        type="text"
        inputMode="decimal"
        autoComplete="off"
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onFocus={(e) => e.target.select()}
        onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
        onBlur={() => {
          const percent = Number(draft.replace(',', '.'));
          if (draft.trim() === '' || !(percent >= 0 && percent <= MAX_TAX_PERCENT)) {
            setDraft(toText(rate));
            return;
          }
          const next = Number((percent / 100).toFixed(6));
          setDraft(toText(next));
          if (next !== rate) onCommit(next);
        }}
      />
      <span aria-hidden="true">%</span>
    </span>
  );
}

function NameField({ value, onCommit }: { value: string; onCommit: (name: string) => void }) {
  const [draft, setDraft] = useState(value);
  useEffect(() => setDraft(value), [value]);
  return (
    <input
      type="text"
      className="name-field"
      aria-label="구독 이름"
      value={draft}
      maxLength={50}
      autoComplete="off"
      onChange={(e) => setDraft(e.target.value)}
      onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
      onBlur={() => {
        const next = draft.trim();
        if (!next) setDraft(value);
        else if (next !== value) onCommit(next);
      }}
    />
  );
}

function AddSubscription({ onAdd }: { onAdd: (s: Subscription) => Promise<boolean> }) {
  const [name, setName] = useState('');
  const [amount, setAmount] = useState<number | null>(null);
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!name.trim() || !amount) return;
    if (await onAdd({ id: crypto.randomUUID(), name: name.trim(), amount })) {
      setName('');
      setAmount(null);
    }
  }
  return (
    <form className="subscription add" onSubmit={submit}>
      <input
        type="text"
        className="name-field"
        placeholder="새 구독 이름"
        aria-label="새 구독 이름"
        maxLength={50}
        autoComplete="off"
        value={name}
        onChange={(e) => setName(e.target.value)}
      />
      <span className="money-field">
        <MoneyInput value={amount} onChange={setAmount} placeholder="0" aria-label="새 구독 금액" />
        <span aria-hidden="true">원</span>
      </span>
      <button type="submit" className="quiet" disabled={!name.trim() || !amount}>
        추가
      </button>
    </form>
  );
}

export function Settings({ data, currentMonth, today, update, replace, sync, notify }: Props) {
  const plan = planFor(data, currentMonth);
  const budgets = budgetsOf(plan);

  const edit = (change: (plan: Plan) => Plan) => update((d) => changePlan(d, currentMonth, change));
  const editCategory = (id: string, patch: Partial<Category>) =>
    edit((p) => ({ ...p, categories: p.categories.map((c) => (c.id === id ? { ...c, ...patch } : c)) }));
  const editSubscription = (id: string, patch: Partial<Subscription>) =>
    edit((p) => ({ ...p, subscriptions: p.subscriptions.map((s) => (s.id === id ? { ...s, ...patch } : s)) }));

  async function removeSubscription(target: Subscription, index: number) {
    const removed = await edit((p) => ({ ...p, subscriptions: p.subscriptions.filter((s) => s.id !== target.id) }));
    if (!removed) return;
    notify(`${target.name} 구독을 삭제했습니다.`, () =>
      edit((p) =>
        p.subscriptions.some((s) => s.id === target.id)
          ? p
          : { ...p, subscriptions: p.subscriptions.toSpliced(index, 0, target) },
      ),
    );
  }

  const reserve = plan.categories.find((c) => c.budget === 'remainder');

  return (
    <>
      <header className="page-head">
        <h1>설정</h1>
        <p>바꾼 내용은 바로 저장되고 {monthLabel(currentMonth)}부터 적용됩니다. 지난달은 바뀌지 않습니다.</p>
      </header>

      {reserve && budgets[reserve.id] < 0 && (
        <p className="notice" role="alert">
          예산 합계가 실수령액보다 {won(-budgets[reserve.id])} 많습니다.
        </p>
      )}

      <section>
        <h2 className="section-title">월급</h2>
        <ul className="rows settings">
          <li>
            <label htmlFor="gross">세전 월급</label>
            <MoneyField
              id="gross"
              label="세전 월급"
              value={plan.income.gross}
              onCommit={(gross) => edit((p) => ({ ...p, income: { ...p.income, gross } }))}
            />
          </li>
          <li>
            <label htmlFor="tax-rate">세율</label>
            <TaxField
              rate={plan.income.taxRate}
              onCommit={(taxRate) => edit((p) => ({ ...p, income: { ...p.income, taxRate } }))}
            />
          </li>
          <li>
            <span>실수령액</span>
            <strong>{won(netIncome(plan.income))}</strong>
          </li>
        </ul>
      </section>

      <section>
        <h2 className="section-title">항목별 예산</h2>
        <p className="hint">자동 항목은 적지 않아도 매달 예산만큼 쓴 것으로 계산합니다.</p>
        <ul className="rows settings">
          {plan.categories.map((c) => (
            <li key={c.id}>
              <span className="name">{c.name}</span>
              {c.budget === 'remainder' ? (
                <span className="computed">남는 돈</span>
              ) : (
                <label className="toggle">
                  <input
                    type="checkbox"
                    checked={c.mode === 'auto'}
                    aria-label={`${c.name} 자동 반영`}
                    onChange={(e) => editCategory(c.id, { mode: e.target.checked ? 'auto' : 'manual' })}
                  />
                  <span>{c.mode === 'auto' ? '자동' : '직접'}</span>
                </label>
              )}
              {typeof c.budget === 'number' ? (
                <MoneyField
                  label={`${c.name} 예산`}
                  value={c.budget}
                  onCommit={(budget) => editCategory(c.id, { budget })}
                />
              ) : (
                <strong className={budgets[c.id] < 0 ? 'negative' : ''}>{won(budgets[c.id])}</strong>
              )}
            </li>
          ))}
        </ul>
      </section>

      <section>
        <div className="line section-title">
          <h2>구독 목록</h2>
          <strong>{won(subscriptionsTotal(plan))}</strong>
        </div>
        <ul className="rows">
          {plan.subscriptions.map((s, i) => (
            <li key={s.id} className="subscription">
              <NameField value={s.name} onCommit={(name) => editSubscription(s.id, { name })} />
              <MoneyField
                label={`${s.name} 금액`}
                value={s.amount}
                onCommit={(amount) => editSubscription(s.id, { amount })}
              />
              <button
                type="button"
                className="quiet"
                aria-label={`${s.name} 삭제`}
                onClick={() => removeSubscription(s, i)}
              >
                삭제
              </button>
            </li>
          ))}
        </ul>
        <AddSubscription onAdd={(s) => edit((p) => ({ ...p, subscriptions: [...p.subscriptions, s] }))} />
      </section>

      <SyncSettings sync={sync} notify={notify} />
      <DataManager data={data} today={today} replace={replace} synced={sync.info !== null} notify={notify} />
    </>
  );
}
