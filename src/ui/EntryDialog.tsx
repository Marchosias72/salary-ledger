import { useState, type FormEvent } from 'react';
import { monthLabel, won } from '../format';
import { budgetsOf, INCOME_SOURCES, planFor, type AppData, type Entry, type IncomeUse } from '../logic/budget';
import { isValidDate, monthOf } from '../logic/dates';
import { Dialog } from './Dialog';
import { USE_NAMES } from './incomeUse';
import { MoneyInput } from './MoneyInput';

type Props = {
  data: AppData;
  today: string;
  /** 있으면 수정, 없으면 추가 */
  entry?: Entry;
  /** 새로 추가할 때의 날짜. 없으면 오늘 */
  initialDate?: string;
  onSave: (entry: Entry) => Promise<boolean>;
  onDelete: (entry: Entry) => void;
  onClose: () => void;
};

const USE_HINTS: Record<IncomeUse, string> = {
  reserve: '예비비가 늘고, 하루 쓸 수 있는 식비는 그대로입니다.',
  living: '남은 식비와 하루 쓸 수 있는 식비, 주간 한도가 늘어납니다.',
  leisure: '생활·여가비가 늘고, 하루 쓸 수 있는 식비는 그대로입니다.',
  savings: '바로 저축한 것으로 계산합니다. 저축 지출로 또 적지 마세요.',
};

const NAMES = { expense: '지출', income: '수입' } as const;

export function EntryDialog({ data, today, entry, initialDate, onSave, onDelete, onClose }: Props) {
  const [kind, setKind] = useState<Entry['kind']>(entry?.kind ?? 'expense');
  const [amount, setAmount] = useState<number | null>(entry?.item.amount ?? null);
  const [categoryId, setCategoryId] = useState(entry?.kind === 'expense' ? entry.item.categoryId : '');
  const [source, setSource] = useState(entry?.kind === 'income' ? entry.item.source : '');
  const [use, setUse] = useState<IncomeUse>(entry?.kind === 'income' ? entry.item.use : 'reserve');
  const [date, setDate] = useState(entry?.item.date ?? initialDate ?? today);
  const [memo, setMemo] = useState(entry?.item.memo ?? '');
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);

  const isIncome = kind === 'income';
  const dateOk = isValidDate(date);
  const month = monthOf(dateOk ? date : today, data.period);
  const plan = planFor(data, month);
  const category = plan.categories.find((c) => c.id === categoryId);
  const ready = !!amount && (isIncome ? !!source : !!category) && dateOk && !saving;
  const replacesAuto = !isIncome && category?.mode === 'auto' && month >= data.startMonth;

  const options = isIncome
    ? [...new Set([...INCOME_SOURCES, ...(source ? [source] : [])])].map((s) => ({ id: s, name: s }))
    : plan.categories;
  const chosen = isIncome ? source : categoryId;
  const choose = isIncome ? setSource : setCategoryId;

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!ready) return;
    setSaving(true);
    const note = memo.trim();
    const common = {
      id: entry?.item.id ?? crypto.randomUUID(),
      date,
      amount: amount!,
      ...(note && { memo: note }),
    };
    const saved = await onSave(
      isIncome ? { kind: 'income', item: { ...common, source, use } } : { kind: 'expense', item: { ...common, categoryId } },
    );
    if (!saved) {
      setSaving(false);
      setFailed(true);
    }
  }

  return (
    <Dialog title={`${NAMES[kind]} ${entry ? '수정' : '추가'}`} onClose={onClose}>
      <form onSubmit={submit}>
        {!entry && (
          <div className="segments" role="group" aria-label="종류">
            {(['expense', 'income'] as const).map((k) => (
              <button key={k} type="button" aria-pressed={kind === k} onClick={() => setKind(k)}>
                {NAMES[k]}
              </button>
            ))}
          </div>
        )}
        <label className="amount-entry">
          <span className="field-label">{isIncome ? '실제로 받은 금액' : '금액'}</span>
          <span className="amount-line">
            <MoneyInput value={amount} onChange={setAmount} placeholder="0" data-autofocus aria-label="금액" />
            <span aria-hidden="true">원</span>
          </span>
        </label>

        <fieldset>
          <legend className="field-label">{isIncome ? '종류' : '항목'}</legend>
          <div className="chips">
            {options.map((c) => (
              <label key={c.id} className="chip">
                <input
                  type="radio"
                  name="category"
                  value={c.id}
                  checked={c.id === chosen}
                  onChange={() => choose(c.id)}
                />
                <span>{c.name}</span>
              </label>
            ))}
          </div>
          {replacesAuto && (
            <p className="hint">
              자동 항목입니다. {monthLabel(month, data.period)}에는 예산 {won(budgetsOf(plan)[categoryId])} 대신 직접 적은 금액으로
              계산합니다.
            </p>
          )}
          {isIncome && <p className="hint">월급은 자동으로 들어가니 적지 마세요.</p>}
        </fieldset>

        {isIncome && (
          <fieldset>
            <legend className="field-label">더할 곳</legend>
            <div className="chips">
              {(['reserve', 'living', 'leisure', 'savings'] as const).map((u) => (
                <label key={u} className="chip">
                  <input type="radio" name="use" value={u} checked={u === use} onChange={() => setUse(u)} />
                  <span>{USE_NAMES[u]}</span>
                </label>
              ))}
            </div>
            <p className="hint">{USE_HINTS[use]}</p>
          </fieldset>
        )}

        <div className="field">
          <label className="field-label" htmlFor="expense-date">
            날짜
          </label>
          <input id="expense-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
          {dateOk && (
            <p className="hint">
              {monthLabel(month, data.period)} {isIncome ? '수입으로' : '지출로'} 계산합니다.
            </p>
          )}
        </div>

        <div className="field">
          <label className="field-label" htmlFor="expense-memo">
            메모 (선택)
          </label>
          <input
            id="expense-memo"
            type="text"
            value={memo}
            maxLength={100}
            autoComplete="off"
            onChange={(e) => setMemo(e.target.value)}
          />
        </div>

        {failed && (
          <p className="error" role="alert">
            저장하지 못했습니다. 다시 시도해 주세요.
          </p>
        )}
        <button type="submit" className="primary" disabled={!ready}>
          저장
        </button>
        {entry && (
          <button type="button" className="danger" onClick={() => onDelete(entry)}>
            이 {NAMES[kind]} 삭제
          </button>
        )}
      </form>
    </Dialog>
  );
}
