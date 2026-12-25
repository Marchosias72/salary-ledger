import { dayLabel, monthLabel, won } from '../format';
import { summarizeMonth, type AppData, type CategorySummary } from '../logic/budget';
import { periodOf } from '../logic/dates';

const STATUS_CLASS = { 초과: 'over', '자동 반영': 'auto', 주의: 'warn', 여유: 'ok' } as const;

function Bar({ value, max, tone }: { value: number; max: number; tone: string }) {
  const percent = max > 0 ? Math.min(100, (value / max) * 100) : value > 0 ? 100 : 0;
  return (
    <div className={`bar ${tone}`} aria-hidden="true">
      <span style={{ width: `${percent}%` }} />
    </div>
  );
}

function CategoryRow({ row }: { row: CategorySummary }) {
  const tone = STATUS_CLASS[row.status];
  return (
    <li className="category">
      <div className="line">
        <span className="name">{row.category.name}</span>
        <span className={`status ${tone}`}>{row.status}</span>
        <strong className={row.left < 0 ? 'negative' : ''}>
          {row.left < 0 ? `${won(-row.left)} 초과` : `${won(row.left)} 남음`}
        </strong>
      </div>
      <Bar value={row.spent} max={row.budget} tone={tone} />
      <p className="detail">
        {won(row.spent)} 씀 / 예산 {won(row.budget)}
        {row.overridden && ' · 직접 적은 금액'}
      </p>
    </li>
  );
}

type Props = { data: AppData; month: string; today: string; onSetUp: () => void };

export function Home({ data, month, today, onSetUp }: Props) {
  const s = summarizeMonth(data, month, today);
  const weekOver = s.weekSpent > s.weeklyLimit;
  return (
    <>
      {s.net === 0 && (
        <p className="welcome">
          아직 월급과 예산이 없습니다. 설정에서 직접 적거나, 파일을 가져오거나, 다른 기기와 연결하세요.
          <button type="button" className="quiet" onClick={onSetUp}>
            설정 열기
          </button>
        </p>
      )}

      {s.overBudget && (
        <p className="notice" role="alert">
          예산 합계가 실수령액보다 {won(-s.categories.find((c) => c.category.budget === 'remainder')!.budget)} 많습니다.
          설정에서 예산을 줄여 주세요.
        </p>
      )}

      <section className="hero" aria-label="생활비 요약">
        <div>
          <h2>{s.livingLeft < 0 ? '넘긴 생활비' : '남은 생활비'}</h2>
          <p className={`big ${s.livingLeft < 0 ? 'negative' : ''}`}>{won(Math.abs(s.livingLeft))}</p>
        </div>
        {s.dailyAllowance !== null && (
          <div>
            <h2>하루 쓸 수 있는 돈</h2>
            <p className="big">{won(s.dailyAllowance)}</p>
            <p className="detail">
              {s.position === 'current' ? `오늘 포함 ${s.daysLeft}일 남음` : `${s.daysLeft}일 동안`}
            </p>
          </div>
        )}
      </section>

      {s.position !== 'past' && (
        <section className="week">
          <div className="line">
            <h2>이번 주 생활비</h2>
            <strong className={weekOver ? 'negative' : ''}>{won(s.weekSpent)}</strong>
          </div>
          <Bar value={s.weekSpent} max={s.weeklyLimit} tone={weekOver ? 'over' : 'ok'} />
          <p className="detail">
            월~일 기준 · 주간 한도 {won(s.weeklyLimit)}
            {weekOver && ` · ${won(s.weekSpent - s.weeklyLimit)} 초과`}
          </p>
        </section>
      )}

      <dl className="totals">
        <div>
          <dt>쓴 돈 (저축 제외)</dt>
          <dd>{won(s.spent)}</dd>
        </div>
        <div>
          <dt>저축</dt>
          <dd>{won(s.saved)}</dd>
        </div>
      </dl>

      <section>
        <h2 className="section-title">항목별 예산</h2>
        {month < data.startMonth && (
          <p className="hint">
            자동 항목은 {monthLabel(data.startMonth)}({dayLabel(periodOf(data.startMonth, data.period).start)}
            )부터 반영됩니다.
          </p>
        )}
        <ul className="rows">
          {s.categories.map((row) => (
            <CategoryRow key={row.category.id} row={row} />
          ))}
        </ul>
      </section>
    </>
  );
}
