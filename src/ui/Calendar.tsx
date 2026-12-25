import { dayWithWeekday, shortAmount, won } from '../format';
import { calendarWeeks, totalOf } from '../logic/analysis';
import type { Expense, Income } from '../logic/budget';
import type { Period } from '../logic/dates';

type Props = {
  period: Period;
  today: string;
  expenses: Expense[];
  incomes: Income[];
  selected: string | null;
  onSelect: (date: string | null) => void;
};

export function Calendar({ period, today, expenses, incomes, selected, onSelect }: Props) {
  return (
    <div className="calendar">
      <div className="week-row names" aria-hidden="true">
        {[...'일월화수목금토'].map((d) => (
          <span key={d}>{d}</span>
        ))}
      </div>
      {calendarWeeks(period).map((week, i) => (
        <div key={i} className="week-row">
          {week.map((date, j) => {
            if (!date) return <span key={j} />;
            const total = totalOf(expenses.filter((e) => e.date === date));
            const earned = totalOf(incomes.filter((e) => e.date === date));
            const day = Number(date.slice(8));
            // 한 기간에 두 달이 걸치므로 첫날과 1일에는 월도 적는다.
            const label = day === 1 || date === period.start ? `${Number(date.slice(5, 7))}/${day}` : day;
            return (
              <button
                key={j}
                type="button"
                className={date === today ? 'today' : undefined}
                aria-pressed={date === selected}
                aria-current={date === today ? 'date' : undefined}
                aria-label={`${dayWithWeekday(date)} ${total ? `지출 ${won(total)}` : '지출 없음'}${earned ? `, 수입 ${won(earned)}` : ''}`}
                onClick={() => onSelect(date === selected ? null : date)}
              >
                <span className="day-number">{label}</span>
                <span className="day-total spent">{total > 0 && shortAmount(total)}</span>
                {earned > 0 && <span className="day-total income">+{shortAmount(earned)}</span>}
              </button>
            );
          })}
        </div>
      ))}
    </div>
  );
}
