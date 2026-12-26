import { useState } from 'react';
import { dayWithWeekday, won } from '../format';
import { totalOf } from '../logic/analysis';
import { planFor, type AppData, type Entry } from '../logic/budget';
import { periodOf } from '../logic/dates';
import { Calendar } from './Calendar';
import { EntryRows } from './EntryRows';
import { USE_NAMES } from './incomeUse';

type Props = {
  data: AppData;
  month: string;
  today: string;
  onEdit: (entry: Entry) => void;
  onAdd: (date: string) => void;
};

/** 항목 id와 겹치지 않는 필터 값 */
const INCOME_ONLY = ':income';

export function History({ data, month, today, onEdit, onAdd }: Props) {
  const [filter, setFilter] = useState('');
  const [selected, setSelected] = useState<string | null>(null);
  const period = periodOf(month, data.period);
  const { categories } = planFor(data, month);
  const nameOf = (id: string) => categories.find((c) => c.id === id)?.name ?? id;
  const filterName = filter === INCOME_ONLY ? '추가 수입' : filter ? `${nameOf(filter)} 지출` : '';

  const inMonth = (x: { date: string }) => x.date >= period.start && x.date <= period.end;
  const expenses = data.expenses.filter((e) => inMonth(e) && (!filter || e.categoryId === filter));
  const incomes = data.incomes.filter((e) => inMonth(e) && (!filter || filter === INCOME_ONLY));
  const days = selected
    ? [selected]
    : [...new Set([...expenses, ...incomes].map((e) => e.date))].sort().reverse();

  return (
    <>
      <div className="cols">
        <div className="col">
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
                <option value={INCOME_ONLY}>추가 수입</option>
              </select>
            </label>
            <p>
              {filter !== INCOME_ONLY && (
                <>
                  지출 {expenses.length}건 <strong>{won(totalOf(expenses))}</strong>
                </>
              )}
              {(incomes.length > 0 || filter === INCOME_ONLY) && (
                <span className="income-total">
                  수입 {incomes.length}건 <strong className="income">+{won(totalOf(incomes))}</strong>
                </span>
              )}
            </p>
          </div>

          <Calendar
            period={period}
            today={today}
            expenses={expenses}
            incomes={incomes}
            selected={selected}
            onSelect={setSelected}
          />
        </div>
        {/* 넓은 화면에서는 따로 스크롤된다. 고른 날이나 항목이 바뀌면 맨 위부터 보여준다. */}
        <div className="col entry-list" key={`${selected} ${filter}`}>
          {days.length === 0 && (
            <p className="empty">
              {filter ? `${filterName} 기록이 없습니다.` : '아직 적은 지출이 없습니다. 아래 + 버튼으로 추가하세요.'}
            </p>
          )}

          {days.map((date) => {
            // 같은 날에는 나중에 적은 것이 위로 온다.
            const spent = expenses.filter((e) => e.date === date).reverse();
            const earned = incomes.filter((e) => e.date === date).reverse();
            const entries: Entry[] = [
              ...earned.map((item) => ({ kind: 'income' as const, item })),
              ...spent.map((item) => ({ kind: 'expense' as const, item })),
            ];
            return (
              <section key={date} className="day" aria-live={selected ? 'polite' : undefined}>
                <div className="line">
                  <h2>{dayWithWeekday(date)}</h2>
                  <span>
                    {earned.length > 0 && <span className="income">+{won(totalOf(earned))}</span>}
                    {earned.length > 0 && spent.length > 0 && ' · '}
                    {spent.length > 0 && <span className="spent">{won(totalOf(spent))}</span>}
                    {spent.length === 0 && earned.length === 0 && won(0)}
                  </span>
                </div>
                {entries.length === 0 && (
                  <p className="hint">{filter ? `${filterName} 기록이 없는 날입니다.` : '지출이 없는 날입니다.'}</p>
                )}
                <EntryRows
                  entries={entries}
                  title={(e) => (e.kind === 'income' ? e.item.source : nameOf(e.item.categoryId))}
                  note={(e) =>
                    e.kind === 'income'
                      ? [`${USE_NAMES[e.item.use]}에 더함`, e.item.memo].filter(Boolean).join(' · ')
                      : e.item.memo
                  }
                  onEdit={onEdit}
                />
              </section>
            );
          })}

          {selected && (
            <div className="data-buttons day-actions">
              <button type="button" className="secondary" onClick={() => onAdd(selected)}>
                이 날에 추가
              </button>
              <button type="button" className="secondary" onClick={() => setSelected(null)}>
                전체 보기
              </button>
            </div>
          )}
        </div>
      </div>
    </>
  );
}
