import { useState, type PointerEvent } from 'react';
import { comma, shortAmount, won } from '../format';
import type { Trend } from '../logic/analysis';

/** 최댓값을 덮는 깔끔한 눈금 간격 (1·2·5 × 10ⁿ) */
function tickStep(max: number): number {
  const rough = Math.max(max, 1_000) / 3;
  const power = 10 ** Math.floor(Math.log10(rough));
  return [1, 2, 5, 10].map((n) => n * power).find((n) => n >= rough)!;
}

type Props = { trend: Trend; currentName: string; previousName: string };

export function TrendChart({ trend, currentName, previousName }: Props) {
  const { current, previous } = trend;
  const [hover, setHover] = useState<number | null>(null);
  const days = Math.max(current.length, previous?.length ?? 0, 28);
  const max = Math.max(...current, ...(previous ?? []));
  const step = tickStep(max);
  const top = Math.max(1, Math.ceil(max / step)) * step;
  const ticks = Array.from({ length: Math.round(top / step) + 1 }, (_, i) => i * step);

  const x = (i: number) => (i / (days - 1)) * 100;
  const y = (v: number) => 100 - (v / top) * 100;
  const path = (values: number[]) => values.map((v, i) => `${i ? 'L' : 'M'}${x(i)} ${y(v)}`).join('');

  const point = (e: PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    const i = Math.round(((e.clientX - box.left) / box.width) * (days - 1));
    setHover(Math.min(days - 1, Math.max(0, i)));
  };

  const last = current.length - 1;
  // 끝난 달은 손대기 전까지 두 달의 전체 금액을 보여준다. 제목의 비교와 같은 금액이다.
  const whole = hover === null && trend.complete;
  const at = hover ?? last;
  const indexIn = (values: number[]) => (whole ? values.length - 1 : at);
  const dot = (values: number[] | null, className: string) => {
    if (!values) return null;
    const i = indexIn(values);
    if (i < 0 || i >= values.length) return null;
    return <span className={`dot ${className}`} style={{ left: `${x(i)}%`, top: `${y(values[i])}%` }} />;
  };

  return (
    <figure className="trend">
      <figcaption className="legend">
        <span className="key this">{currentName}</span>
        {previous && <span className="key last">{previousName}</span>}
      </figcaption>
      <p className="readout" aria-live="off">
        {whole ? '한 달 전체' : `${at + 1}일째`}
        {at < current.length && (
          <>
            {' '}
            · {currentName} <strong>{won(current[at])}</strong>
          </>
        )}
        {previous && indexIn(previous) < previous.length && (
          <>
            {' '}
            · {previousName} <strong>{won(previous[indexIn(previous)])}</strong>
          </>
        )}
      </p>
      <div className="plot-area">
        <div
          className="plot"
          onPointerDown={point}
          onPointerMove={point}
          onPointerLeave={() => setHover(null)}
          onPointerCancel={() => setHover(null)}
        >
          {ticks.map((t) => (
            <span key={t} className="grid" style={{ top: `${y(t)}%` }}>
              <span>{t === 0 ? '0' : shortAmount(t)}</span>
            </span>
          ))}
          {hover !== null && <span className="cursor" style={{ left: `${x(hover)}%` }} />}
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
            {previous && <path className="last" d={path(previous)} vectorEffect="non-scaling-stroke" />}
            {current.length > 0 && <path className="this" d={path(current)} vectorEffect="non-scaling-stroke" />}
          </svg>
          {dot(previous, 'last')}
          {dot(current, 'this')}
        </div>
        <div className="x-axis" aria-hidden="true">
          <span>1일째</span>
          <span>{days}일째</span>
        </div>
      </div>
      <details>
        <summary>표로 보기</summary>
        <table>
          <thead>
            <tr>
              <th scope="col">날짜</th>
              <th scope="col">{currentName}</th>
              {previous && <th scope="col">{previousName}</th>}
            </tr>
          </thead>
          <tbody>
            {Array.from({ length: days }, (_, i) => (
              <tr key={i}>
                <th scope="row">{i + 1}일째</th>
                <td>{i < current.length ? comma(current[i]) : '-'}</td>
                {previous && <td>{i < previous.length ? comma(previous[i]) : '-'}</td>}
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}
