import { dayLabel, monthLabel } from '../format';
import { addMonths, periodOf, type PeriodRule } from '../logic/dates';

type Props = { month: string; current: string; rule: PeriodRule; onChange: (month: string) => void };

export function MonthNav({ month, current, rule, onChange }: Props) {
  const period = periodOf(month, rule);
  return (
    <header className="month-nav">
      <button type="button" className="arrow" aria-label="이전 달" onClick={() => onChange(addMonths(month, -1))}>
        ‹
      </button>
      <div>
        <h1>{monthLabel(month, rule)}</h1>
        <p>
          {dayLabel(period.start)} ~ {dayLabel(period.end)}
          {month !== current && (
            <button type="button" className="quiet" onClick={() => onChange(current)}>
              이번 달로
            </button>
          )}
        </p>
      </div>
      <button type="button" className="arrow" aria-label="다음 달" onClick={() => onChange(addMonths(month, 1))}>
        ›
      </button>
    </header>
  );
}
