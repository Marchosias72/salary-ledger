import { monthLabel, monthName, won } from '../format';
import { monthlyHistory, type AppData } from '../logic/budget';
import { carriedFrom, carriedInto } from '../logic/carry';
import { monthOf } from '../logic/dates';
import { USE_NAMES } from './incomeUse';

export function Records({ data, today, onOpen }: { data: AppData; today: string; onOpen: (month: string) => void }) {
  const rows = monthlyHistory(data, today).map((r) => ({
    ...r,
    from: carriedInto(data, r.month)?.amount ?? 0,
    to: carriedFrom(data, r.month),
  }));
  return (
    <>
      <section className="hero">
        <div>
          <h2>누적 저축</h2>
          <p className="big">{won(rows[0].cumulativeSaved)}</p>
        </div>
      </section>
      <ul className="rows records">
        {rows.map((r) => (
          <li key={r.month}>
            <div className="line">
              <h2>{monthLabel(r.month, data.period)}</h2>
              {r.position === 'current' && <span className="status auto">진행 중</span>}
              <button type="button" className="quiet" onClick={() => onOpen(r.month)}>
                자세히
              </button>
            </div>
            <dl>
              <div>
                <dt>들어온 돈</dt>
                <dd className="income">{won(r.net + r.extraIncome)}</dd>
              </div>
              <div>
                <dt>추가 수입</dt>
                <dd className="income">{won(r.extraIncome - r.from)}</dd>
              </div>
              <div>
                <dt>쓴 돈</dt>
                <dd>{won(r.spent)}</dd>
              </div>
              <div>
                <dt>저축</dt>
                <dd>{won(r.saved)}</dd>
              </div>
              <div>
                <dt>남은 돈</dt>
                <dd className={r.remaining < 0 ? 'negative' : ''}>{won(r.remaining)}</dd>
              </div>
              <div>
                <dt>누적 저축</dt>
                <dd>{won(r.cumulativeSaved)}</dd>
              </div>
            </dl>
            {r.from > 0 && <p className="detail">들어온 돈에 지난달 남은 돈 {won(r.from)}이 들어 있습니다.</p>}
            {r.to && (
              <p className="detail">
                남은 돈 중 {won(r.to.amount)}을 {monthName(monthOf(r.to.date, data.period), data.period)} {USE_NAMES[r.to.use]}에
                더했습니다.
              </p>
            )}
          </li>
        ))}
      </ul>
    </>
  );
}
