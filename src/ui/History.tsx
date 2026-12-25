import { useState } from 'react';
import { dayWithWeekday, won } from '../format';
import { totalOf } from '../logic/analysis';
import { planFor, type AppData, type Expense } from '../logic/budget';
import { periodOf } from '../logic/dates';
import { Calendar } from './Calendar';
import { ExpenseRows } from './ExpenseRows';

type Props = {
  data: AppData;
  month: string;
  today: string;
  onEdit: (expense: Expense) => void;
  onAdd: (date: string) => void;
};

export function History({ data, month, today, onEdit, onAdd }: Props) {
  const [filter, setFilter] = useState('');
  const [selected, setSelected] = useState<string | null>(null);
  const period = periodOf(month, data.period);
  const { categories } = planFor(data, month);
  const nameOf = (id: string) => categories.find((c) => c.id === id)?.name ?? id;

  const inMonth = data.expenses.filter(
    (e) => e.date >= period.start && e.date <= period.end && (!filter || e.categoryId === filter),
  );
  const days = selected ? [selected] : [...new Set(inMonth.map((e) => e.date))].sort().reverse();

  return (
    <>
      <div className="filter">
        <label>
          <span className="field-label">항목</span>
          <select value={filter} onChange={(e) => setFilter(e.target.value)}>
            <option value="">전체</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        </label>
        <p>
          {inMonth.length}건 <strong>{won(totalOf(inMonth))}</strong>
        </p>
      </div>

      <Calendar period={period} today={today} expenses={inMonth} selected={selected} onSelect={setSelected} />

      {days.length === 0 && (
        <p className="empty">
          {filter ? `${nameOf(filter)} 지출 기록이 없습니다.` : '아직 적은 지출이 없습니다. 아래 + 버튼으로 추가하세요.'}
        </p>
      )}

      {days.map((date) => {
        // 같은 날에는 나중에 적은 지출이 위로 온다.
        const list = inMonth.filter((e) => e.date === date).reverse();
        return (
          <section key={date} className="day" aria-live={selected ? 'polite' : undefined}>
            <div className="line">
              <h2>{dayWithWeekday(date)}</h2>
              <span>{won(totalOf(list))}</span>
            </div>
            {list.length === 0 && (
              <p className="hint">{filter ? `${nameOf(filter)} 지출이 없는 날입니다.` : '지출이 없는 날입니다.'}</p>
            )}
            <ExpenseRows expenses={list} title={(e) => nameOf(e.categoryId)} note={(e) => e.memo} onEdit={onEdit} />
          </section>
        );
      })}

      {selected && (
        <div className="data-buttons day-actions">
          <button type="button" className="secondary" onClick={() => onAdd(selected)}>
            이 날 지출 추가
          </button>
          <button type="button" className="secondary" onClick={() => setSelected(null)}>
            전체 보기
          </button>
        </div>
      )}
    </>
  );
}
