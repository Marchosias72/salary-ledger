import { useState } from 'react';
import { dayWithWeekday, won } from '../format';
import { planFor, type AppData, type Expense } from '../logic/budget';
import { periodOf } from '../logic/dates';

type Props = { data: AppData; month: string; onEdit: (expense: Expense) => void };

export function History({ data, month, onEdit }: Props) {
  const [filter, setFilter] = useState('');
  const period = periodOf(month, data.period);
  const { categories } = planFor(data, month);
  const nameOf = (id: string) => categories.find((c) => c.id === id)?.name ?? id;

  const shown = data.expenses.filter(
    (e) => e.date >= period.start && e.date <= period.end && (!filter || e.categoryId === filter),
  );
  const days = [...new Set(shown.map((e) => e.date))].sort().reverse();
  const total = (list: Expense[]) => list.reduce((a, e) => a + e.amount, 0);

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
          {shown.length}건 <strong>{won(total(shown))}</strong>
        </p>
      </div>

      {days.length === 0 && (
        <p className="empty">
          {filter ? `${nameOf(filter)} 지출 기록이 없습니다.` : '아직 적은 지출이 없습니다. 아래 + 버튼으로 추가하세요.'}
        </p>
      )}

      {days.map((date) => {
        // 같은 날에는 나중에 적은 지출이 위로 온다.
        const list = shown.filter((e) => e.date === date).reverse();
        return (
          <section key={date} className="day">
            <div className="line">
              <h2>{dayWithWeekday(date)}</h2>
              <span>{won(total(list))}</span>
            </div>
            <ul className="rows">
              {list.map((e) => (
                <li key={e.id}>
                  <button type="button" className="expense" onClick={() => onEdit(e)}>
                    <span>
                      <span className="name">{nameOf(e.categoryId)}</span>
                      {e.memo && <span className="memo">{e.memo}</span>}
                    </span>
                    <strong>{won(e.amount)}</strong>
                  </button>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </>
  );
}
