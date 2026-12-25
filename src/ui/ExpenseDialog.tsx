import { useState, type FormEvent } from 'react';
import { monthLabel, won } from '../format';
import { budgetsOf, planFor, type AppData, type Expense } from '../logic/budget';
import { isValidDate, monthOf } from '../logic/dates';
import { Dialog } from './Dialog';
import { MoneyInput } from './MoneyInput';

type Props = {
  data: AppData;
  today: string;
  /** 있으면 수정, 없으면 추가 */
  expense?: Expense;
  /** 새로 추가할 때의 날짜. 없으면 오늘 */
  initialDate?: string;
  onSave: (expense: Expense) => Promise<boolean>;
  onDelete: (expense: Expense) => void;
  onClose: () => void;
};

export function ExpenseDialog({ data, today, expense, initialDate, onSave, onDelete, onClose }: Props) {
  const [amount, setAmount] = useState<number | null>(expense?.amount ?? null);
  const [categoryId, setCategoryId] = useState(expense?.categoryId ?? '');
  const [date, setDate] = useState(expense?.date ?? initialDate ?? today);
  const [memo, setMemo] = useState(expense?.memo ?? '');
  const [saving, setSaving] = useState(false);
  const [failed, setFailed] = useState(false);

  const dateOk = isValidDate(date);
  const month = monthOf(dateOk ? date : today, data.period);
  const plan = planFor(data, month);
  const category = plan.categories.find((c) => c.id === categoryId);
  const ready = !!amount && !!category && dateOk && !saving;
  const replacesAuto = category?.mode === 'auto' && month >= data.startMonth;

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!ready) return;
    setSaving(true);
    const note = memo.trim();
    const saved = await onSave({
      id: expense?.id ?? crypto.randomUUID(),
      date,
      categoryId,
      amount: amount!,
      ...(note && { memo: note }),
    });
    if (!saved) {
      setSaving(false);
      setFailed(true);
    }
  }

  return (
    <Dialog title={expense ? '지출 수정' : '지출 추가'} onClose={onClose}>
      <form onSubmit={submit}>
        <label className="amount-entry">
          <span className="field-label">금액</span>
          <span className="amount-line">
            <MoneyInput value={amount} onChange={setAmount} placeholder="0" data-autofocus aria-label="금액" />
            <span aria-hidden="true">원</span>
          </span>
        </label>

        <fieldset>
          <legend className="field-label">항목</legend>
          <div className="chips">
            {plan.categories.map((c) => (
              <label key={c.id} className="chip">
                <input
                  type="radio"
                  name="category"
                  value={c.id}
                  checked={c.id === categoryId}
                  onChange={() => setCategoryId(c.id)}
                />
                <span>{c.name}</span>
              </label>
            ))}
          </div>
          {replacesAuto && (
            <p className="hint">
              자동 항목입니다. {monthLabel(month)}에는 예산 {won(budgetsOf(plan)[categoryId])} 대신 직접 적은 금액으로
              계산합니다.
            </p>
          )}
        </fieldset>

        <div className="field">
          <label className="field-label" htmlFor="expense-date">
            날짜
          </label>
          <input id="expense-date" type="date" value={date} onChange={(e) => setDate(e.target.value)} required />
          {dateOk && <p className="hint">{monthLabel(month)} 지출로 계산합니다.</p>}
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
        {expense && (
          <button type="button" className="danger" onClick={() => onDelete(expense)}>
            이 지출 삭제
          </button>
        )}
      </form>
    </Dialog>
  );
}
