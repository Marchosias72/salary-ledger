import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { won } from '../format';
import { budgetLimit, budgetsOf, linkedPair, setBudget, type Category, type Plan } from '../logic/budget';
import { MoneyField } from './MoneyInput';

type SliderProps = {
  label: string;
  value: number;
  /** 이보다 오른쪽으로는 움직이지 않는다. */
  limit: number;
  /** blocked는 한도보다 더 올리려고 했는지 */
  onMove: (value: number, blocked: boolean) => void;
  onRelease: (value: number) => void;
};

function Slider({ label, value, limit, onMove, onRelease }: SliderProps) {
  // 다른 항목을 움직일 때 손잡이가 흔들리지 않도록 눈금 범위는 처음 금액으로 정해 둔다.
  const [range, setRange] = useState(() => Math.max(100_000, Math.ceil((value * 2) / 50_000) * 50_000));
  if (value > range) setRange(Math.ceil(value / 50_000) * 50_000);
  const step = range > 300_000 ? 5_000 : 1_000;

  const release = useRef(onRelease);
  release.current = onRelease;
  /** 마지막으로 움직인 금액. input.value는 눈금에 맞춰 반올림되어 한도에 걸린 금액과 다를 수 있다. */
  const moved = useRef<number | null>(null);

  useEffect(() => {
    // 손을 떼면 저장한다. 움직인 값을 화면에서 한도에 맞춰 되돌리면 브라우저가 change를 보내지 않을 때가 있어,
    // 손이나 키를 떼는 신호를 모두 듣는다. 먼저 온 신호가 저장하면 나머지는 할 일이 없다.
    const finish = () => {
      if (moved.current === null) return;
      const value = moved.current;
      moved.current = null;
      release.current(value);
    };
    const signals = ['change', 'pointerup', 'pointercancel', 'touchend', 'keyup', 'focusout'];
    for (const signal of signals) window.addEventListener(signal, finish);
    return () => {
      for (const signal of signals) window.removeEventListener(signal, finish);
    };
  }, []);

  return (
    <input
      type="range"
      min={0}
      max={range}
      step={step}
      value={value}
      aria-label={`${label} 예산 조절`}
      aria-valuetext={won(value)}
      style={{ '--fill': `${(value / range) * 100}%` } as CSSProperties}
      onChange={(e) => {
        // 손을 뗀 뒤 오는 change에는 눈금에 맞춰 반올림된 금액이 들어 있어, 움직인 것으로 잘못 보게 된다.
        if (e.nativeEvent.type === 'change') return;
        const wanted = Number(e.target.value);
        moved.current = Math.min(wanted, limit);
        onMove(moved.current, wanted > limit);
      }}
    />
  );
}

type Props = {
  plan: Plan;
  /** 설정을 바꾼다. 저장에 실패하면 false */
  edit: (change: (plan: Plan) => Plan) => Promise<boolean>;
  onModeChange: (id: string, mode: Category['mode']) => void;
  notify: (text: string, undo?: () => void) => void;
};

export function BudgetEditor({ plan: saved, edit, onModeChange, notify }: Props) {
  /** 손을 떼기 전까지 화면에만 보여주는 값 */
  const [draft, setDraft] = useState<{ id: string; value: number } | null>(null);
  /** 한도에 걸려 더 올리지 못한 항목 */
  const [blockedId, setBlockedId] = useState<string | null>(null);
  /** 저축과 생활·여가비를 반대로 움직일지. 예비비에서 옮길 때만 잠시 끈다. */
  const [linked, setLinked] = useState(true);
  const plan = draft ? setBudget(saved, draft.id, draft.value, linked) : saved;
  const budgets = budgetsOf(plan);
  const pair = linkedPair(saved);
  const reserve = plan.categories.find((c) => c.budget === 'remainder');
  const savings = plan.categories.find((c) => c.isSavings);
  const living = plan.categories.filter((c) => c.isLiving).reduce((sum, c) => sum + budgets[c.id], 0);

  async function commit(category: Category, value: number) {
    const next = setBudget(saved, category.id, value, linked);
    const before = saved.categories.filter((c, i) => c.budget !== next.categories[i].budget);
    if (before.length > 0) {
      const ok = await edit((p) => setBudget(p, category.id, value, linked));
      if (ok) {
        const changes = before.map((c) => `${c.name} ${won(budgetsOf(next)[c.id])}`).join(', ');
        notify(`예산을 바꿨습니다. ${changes}`, () =>
          edit((p) => ({
            ...p,
            categories: p.categories.map((c) => {
              const old = before.find((b) => b.id === c.id);
              return old ? { ...c, budget: old.budget } : c;
            }),
          })),
        );
      }
    }
    setDraft(null);
  }

  return (
    <section>
      <h2 className="section-title">항목별 예산</h2>
      <p className="hint">
        슬라이더를 움직이거나 금액을 직접 적으세요. 바꾼 만큼 예비비에서 빼거나 더합니다. 자동 항목은 적지 않아도 매달 예산만큼 쓴 것으로 계산합니다.
      </p>

      {pair && (
        <label className="link-toggle">
          <input
            type="checkbox"
            checked={linked}
            onChange={(e) => {
              setLinked(e.target.checked);
              setBlockedId(null);
            }}
          />
          <span>
            {pair[0].name}과 {pair[1].name} 연동
            <small>
              {linked
                ? '한쪽을 줄이면 다른 쪽이 그만큼 늘어납니다.'
                : '꺼져 있어 두 항목도 예비비에서 빼거나 더합니다.'}
            </small>
          </span>
        </label>
      )}

      <dl className="budget-summary">
        <div>
          <dt>생활비</dt>
          <dd>{won(living)}</dd>
        </div>
        {savings && (
          <div>
            <dt>{savings.name}</dt>
            <dd>{won(budgets[savings.id])}</dd>
          </div>
        )}
        {reserve && (
          <div>
            <dt>{reserve.name}</dt>
            <dd className={budgets[reserve.id] < 0 ? 'negative' : ''}>{won(budgets[reserve.id])}</dd>
          </div>
        )}
      </dl>

      <ul className="rows budgets">
        {plan.categories.map((c) => (
          <li key={c.id}>
            <div className="budget-line">
              <span className="name">{c.name}</span>
              {c.budget === 'remainder' ? (
                <span className="computed">남는 돈</span>
              ) : (
                <label className="toggle">
                  <input
                    type="checkbox"
                    checked={c.mode === 'auto'}
                    aria-label={`${c.name} 자동 반영`}
                    onChange={(e) => onModeChange(c.id, e.target.checked ? 'auto' : 'manual')}
                  />
                  <span>{c.mode === 'auto' ? '자동' : '직접'}</span>
                </label>
              )}
              {typeof c.budget === 'number' ? (
                <MoneyField
                  label={`${c.name} 예산`}
                  value={c.budget}
                  onCommit={(value) => {
                    setBlockedId(null);
                    commit(c, value);
                  }}
                />
              ) : (
                <strong className={budgets[c.id] < 0 ? 'negative' : ''}>{won(budgets[c.id])}</strong>
              )}
            </div>
            {typeof c.budget === 'number' && (
              <Slider
                label={c.name}
                value={c.budget}
                limit={budgetLimit(saved, c.id, linked)}
                onMove={(value, blocked) => {
                  setDraft({ id: c.id, value });
                  setBlockedId(blocked ? c.id : null);
                }}
                onRelease={(value) => commit(c, value)}
              />
            )}
            {blockedId === c.id && (
              <p className="hint" role="status">
                월급에서 남는 돈이 없어 {won(budgetLimit(saved, c.id, linked))}까지만 올릴 수 있습니다. 더 올리려면 다른 항목을 먼저 줄여 주세요.
              </p>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
