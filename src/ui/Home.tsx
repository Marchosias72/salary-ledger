import { dayLabel, monthLabel, monthName, shortDay, won } from '../format';
import { FOOD_ID, LEISURE_ID, summarizeMonth, type AppData, type CategorySummary } from '../logic/budget';
import { carriedInto, pendingCarry, type CarryChoice } from '../logic/carry';
import { periodOf } from '../logic/dates';
import { Bar } from './Bar';
import { CarryOver } from './CarryOver';

const STATUS_CLASS = { 초과: 'over', '자동 반영': 'auto', 주의: 'warn', 여유: 'ok' } as const;

const leftText = (left: number) => (left < 0 ? `${won(-left)} 초과` : `${won(left)} 남음`);

type RowProps = { row: CategorySummary; extra: number; /** extra 중 지난달에서 넘어온 돈 */ carried: number };

function CategoryRow({ row, extra, carried }: RowProps) {
  const tone = STATUS_CLASS[row.status];
  return (
    <li className="category">
      <div className="line">
        <span className="name">{row.category.name}</span>
        <span className={`status ${tone}`}>{row.status}</span>
        <strong className={row.left < 0 ? 'negative' : ''}>
          {leftText(row.left)}
        </strong>
      </div>
      <Bar value={row.spent} max={row.budget} tone={tone} />
      <p className="detail">
        {won(row.spent)} 씀 / 예산 {won(row.budget)}
        {row.overridden && ' · 직접 적은 금액'}
        {carried > 0 && ` · 지난달 남은 돈 ${won(carried)} 포함`}
        {extra > carried && ` · 추가 수입 ${won(extra - carried)} 포함`}
      </p>
    </li>
  );
}

type Props = {
  data: AppData;
  month: string;
  today: string;
  onSetUp: () => void;
  onCarry: (from: string, choice: CarryChoice, amount: number) => void;
};

export function Home({ data, month, today, onSetUp, onCarry }: Props) {
  const s = summarizeMonth(data, month, today);
  const pending = s.position === 'current' ? pendingCarry(data, today) : null;
  const carried = carriedInto(data, month);
  const carriedAmount = carried?.amount ?? 0;
  const carriedTo = ({ category }: CategorySummary) => {
    if (carried?.use === 'reserve') return category.budget === 'remainder' ? carriedAmount : 0;
    if (carried?.use === 'savings') return category.isSavings ? carriedAmount : 0;
    return category.id === (carried?.use === 'leisure' ? LEISURE_ID : FOOD_ID) ? carriedAmount : 0;
  };
  const extraOf = ({ category }: CategorySummary) => {
    if (category.budget === 'remainder') return s.extra.reserve;
    if (category.isSavings) return s.extra.savings;
    if (category.id === LEISURE_ID) return s.extra.leisure;
    return category.id === FOOD_ID ? s.extra.living : 0;
  };
  const weekOver = s.week !== null && s.weekSpent > s.week.limit;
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
          예산 합계가 들어온 돈보다 {won(-s.categories.find((c) => c.category.budget === 'remainder')!.budget)} 많습니다.
          설정에서 예산을 줄여 주세요.
        </p>
      )}

      {pending && (
        <CarryOver
          key={`${pending.month} ${pending.amount}`}
          name={monthName(pending.month, data.period)}
          amount={pending.amount}
          onChoose={(choice, amount) => onCarry(pending.month, choice, amount)}
        />
      )}

      <div className="cols">
        <div className="col">
          <section className="hero" aria-label="식비 요약">
            {s.week ? (
              <div>
                <h2>{s.week.left < 0 ? '이번 주 넘긴 식비' : '이번 주 남은 식비'}</h2>
                <p className={`big ${s.week.left < 0 ? 'negative' : ''}`}>{won(Math.abs(s.week.left))}</p>
                {s.week.capped && <p className="detail">이달 남은 식비에 맞춘 금액입니다.</p>}
              </div>
            ) : (
              <div>
                <h2>{s.foodLeft < 0 ? '넘긴 식비' : '남은 식비'}</h2>
                <p className={`big ${s.foodLeft < 0 ? 'negative' : ''}`}>{won(Math.abs(s.foodLeft))}</p>
              </div>
            )}
            {s.dailyAllowance !== null && (
              <div>
                <h2>하루 쓸 수 있는 식비</h2>
                <p className="big">{won(s.dailyAllowance)}</p>
                <p className="detail">
                  {s.week ? `오늘부터 ${s.week.end === s.period.end ? '이달 마지막 날' : '토요일'}까지 ${s.week.daysLeft}일` : `${s.daysLeft}일 동안`}
                </p>
              </div>
            )}
            {(s.week || s.extra.living > 0) && (
              <p className="detail hero-month">
                {s.week && `이달 식비 ${leftText(s.foodLeft)}`}
                {s.week && s.extra.living > 0 && ' · '}
                {s.extra.living > 0 && `추가 수입 ${won(s.extra.living)} 포함`}
              </p>
            )}
          </section>

          {s.week && (
            <section className="week">
              <div className="line">
                <h2>이번 주 식비</h2>
                <strong className={weekOver ? 'negative' : ''}>{won(s.weekSpent)}</strong>
              </div>
              <Bar value={s.weekSpent} max={s.week.limit} tone={weekOver ? 'over' : 'ok'} />
              <p className="detail">
                {s.week.days === 7 ? '일~토' : `${shortDay(s.week.start)}~${shortDay(s.week.end)} · ${s.week.days}일`} 기준 · 주간 한도{' '}
                {won(s.week.limit)}
                {weekOver && ` · ${won(s.weekSpent - s.week.limit)} 초과`}
              </p>
              {/* 몇백 원은 반올림 때문에 생기는 차이라 알리지 않는다. */}
              {Math.abs(s.week.adjusted) >= 500 && (
                <p className="detail">
                  앞에서 {s.week.adjusted > 0 ? '남은' : '넘긴'} 식비를 나눠 한도가 {won(Math.abs(s.week.adjusted))}{' '}
                  {s.week.adjusted > 0 ? '늘었습니다' : '줄었습니다'}.
                </p>
              )}
            </section>
          )}

          {s.position === 'future' && (
            <section className="week">
              <div className="line">
                <h2>주간 식비 한도</h2>
                <strong>{won(s.weeklyLimit)}</strong>
              </div>
              <p className="detail">일~토 7일 기준</p>
            </section>
          )}

          <section className="week">
            <div className="line">
              <h2>
                {s.position === 'current' ? '이번 달' : monthName(month, data.period)}{' '}
                {s.flexible.parts.map((p) => p.category.name).join(' + ')}
              </h2>
              <strong className={s.flexible.left < 0 ? 'negative' : ''}>{leftText(s.flexible.left)}</strong>
            </div>
            <Bar value={s.flexible.spent} max={s.flexible.budget} tone={s.flexible.left < 0 ? 'over' : 'ok'} />
            <p className="detail">
              {won(s.flexible.spent)} 씀 / 예산 {won(s.flexible.budget)}
            </p>
            <ul className="parts">
              {s.flexible.parts.map((p) => (
                <li key={p.category.id}>
                  <span>{p.category.name}</span>
                  <span className={p.left < 0 ? 'negative' : ''}>{leftText(p.left)}</span>
                </li>
              ))}
            </ul>
          </section>

          <dl className="totals">
            <div>
              <dt>들어온 돈</dt>
              <dd className="income">{won(s.net + s.extraIncome)}</dd>
              {carriedAmount > 0 && <dd className="detail income">지난달 남은 돈 +{won(carriedAmount)}</dd>}
              {s.extraIncome > carriedAmount && (
                <dd className="detail income">추가 수입 +{won(s.extraIncome - carriedAmount)}</dd>
              )}
            </div>
            <div>
              <dt>쓴 돈 (저축 제외)</dt>
              <dd>{won(s.spent)}</dd>
            </div>
            <div>
              <dt>저축</dt>
              <dd>{won(s.saved)}</dd>
            </div>
            <div>
              <dt>남은 돈</dt>
              <dd className={s.remaining < 0 ? 'negative' : ''}>{won(s.remaining)}</dd>
            </div>
          </dl>
        </div>
        <div className="col">
          <section>
            <h2 className="section-title">항목별 예산</h2>
            {month < data.startMonth && (
              <p className="hint">
                자동 항목은 {monthLabel(data.startMonth, data.period)}({dayLabel(periodOf(data.startMonth, data.period).start)}
                )부터 반영됩니다.
              </p>
            )}
            <ul className="rows">
              {s.categories.map((row) => (
                <CategoryRow
                  key={row.category.id}
                  row={row}
                  extra={extraOf(row)}
                  carried={carriedTo(row)}
                />
              ))}
            </ul>
          </section>
        </div>
      </div>
    </>
  );
}
