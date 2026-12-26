import { useState } from 'react';
import { dayWithWeekday, monthLabel, monthName, won } from '../format';
import { categoryShares, spendingTrend } from '../logic/analysis';
import type { AppData, Entry } from '../logic/budget';
import { addMonths } from '../logic/dates';
import { Bar } from './Bar';
import { Donut, sliceClass } from './Donut';
import { EntryRows } from './EntryRows';
import { TrendChart } from './TrendChart';

type Props = {
  data: AppData;
  month: string;
  currentMonth: string;
  today: string;
  onEdit: (entry: Entry) => void;
};

const percent = (share: number) => (share > 0 && share < 0.01 ? '1% 미만' : `${Math.round(share * 100)}%`);

export function Analysis({ data, month, currentMonth, today, onEdit }: Props) {
  const [chart, setChart] = useState<'donut' | 'bar'>('donut');
  const [slice, setSlice] = useState<string | null>(null);
  const trend = spendingTrend(data, month, today);
  const { total, rows } = categoryShares(data, month, today);
  // 매달 같은 자동 항목이 아니라, 스스로 쓴 곳을 짚어 준다.
  const most = rows.find((r) => r.category.mode === 'manual');
  const isCurrent = month === currentMonth;
  const before = isCurrent ? '지난달' : monthName(addMonths(month, -1), data.period);
  const recorded = trend.current.at(-1) ?? 0;

  const headline =
    trend.difference === null ? (
      <>
        직접 적은 지출은
        <br />
        <strong>{won(recorded)}</strong>이에요
      </>
    ) : trend.difference === 0 ? (
      <>{before}과 똑같이 썼어요</>
    ) : (
      <>
        {before}
        {isCurrent && ' 이맘때'}보다
        <br />
        <strong className={trend.difference > 0 ? 'more' : 'less'}>{won(Math.abs(trend.difference))}</strong>{' '}
        {trend.difference > 0 ? '더' : '덜'} 썼어요
      </>
    );

  return (
    <>
      <div className="cols">
        <div className="col">
          {month > currentMonth ? (
            <p className="empty">아직 시작하지 않은 달입니다. 매달 반영되는 자동 항목만 보입니다.</p>
          ) : (
            <section className="insight">
              <h2>{headline}</h2>
              <p className="hint">
                월세처럼 매달 같은 자동 항목과 저축은 뺀 금액입니다.
                {trend.previous === null && ` ${before} 기록이 쌓이면 비교해 드립니다.`}
              </p>
              {(recorded > 0 || trend.previous) && (
                <TrendChart
                  trend={trend}
                  currentName={isCurrent ? '이번 달' : monthName(month, data.period)}
                  previousName={before}
                />
              )}
            </section>
          )}
        </div>
        <div className="col">
          <section className="insight">
            {rows.length > 0 ? (
              <>
                <h2>
                  {most ? (
                    <>
                      {most !== rows[0] && '자동 항목을 빼면 '}
                      <strong>{most.category.name}</strong>에
                      <br />
                      가장 많이 썼어요
                    </>
                  ) : (
                    '항목별 지출'
                  )}
                </h2>
                <p className="hint">
                  {monthLabel(month, data.period)} 쓴 돈 {won(total)}. 저축은 빼고 자동 항목은 넣은 금액입니다.
                </p>
                <div className="segments compact" role="group" aria-label="그래프 종류">
                  <button type="button" aria-pressed={chart === 'donut'} onClick={() => setChart('donut')}>
                    도넛
                  </button>
                  <button type="button" aria-pressed={chart === 'bar'} onClick={() => setChart('bar')}>
                    막대
                  </button>
                </div>
                {chart === 'donut' && <Donut rows={rows} total={total} selected={slice} onSelect={setSlice} />}
                <ul className="rows shares">
                  {rows.map((row) => (
                    <li key={row.category.id}>
                      <details onToggle={(e) => e.currentTarget.open && setSlice(row.category.id)}>
                        <summary>
                          <span className="line">
                            {chart === 'donut' && (
                              <span className={`swatch ${sliceClass(rows, row.category.id)}`} aria-hidden="true" />
                            )}
                            <span className="name">{row.category.name}</span>
                            <span className="share">{percent(row.share)}</span>
                            <strong>{won(row.spent)}</strong>
                          </span>
                          {chart === 'bar' && <Bar value={row.spent} max={rows[0].spent} tone="ok" />}
                        </summary>
                        {row.estimated ? (
                          <p className="hint">매달 자동으로 반영되는 예산 금액입니다.</p>
                        ) : (
                          <>
                            <p className="hint">
                              {row.expenses.length}건 · 한 번에 평균 {won(Math.round(row.spent / row.expenses.length))} · 큰
                              금액부터
                            </p>
                            <EntryRows
                              entries={row.expenses.map((item) => ({ kind: 'expense', item }))}
                              title={(e) => e.item.memo || row.category.name}
                              note={(e) => dayWithWeekday(e.item.date)}
                              onEdit={onEdit}
                            />
                          </>
                        )}
                      </details>
                    </li>
                  ))}
                </ul>
              </>
            ) : (
              <p className="empty">아직 쓴 돈이 없습니다. 지출을 적으면 어디에 많이 썼는지 보여드립니다.</p>
            )}
          </section>
        </div>
      </div>
    </>
  );
}
