import { monthLabel, won } from '../format';
import { monthlyHistory, type AppData } from '../logic/budget';

export function Records({ data, today, onOpen }: { data: AppData; today: string; onOpen: (month: string) => void }) {
  const rows = monthlyHistory(data, today);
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
              <h2>{monthLabel(r.month)}</h2>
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
                <dd className="income">{won(r.extraIncome)}</dd>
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
          </li>
        ))}
      </ul>
    </>
  );
}
