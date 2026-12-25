import { won } from '../format';
import type { Share } from '../logic/analysis';

/**
 * 항목마다 색을 고정하고 도넛도 이 순서로 그린다. 여덟 항목이 모두 있을 때 이웃한 색은 색약이 있어도 구분된다.
 * 빠진 항목이 있으면 비슷한 색이 붙을 수 있어, 조각 사이를 띄우고 아래 목록에 이름과 금액을 함께 적는다.
 */
const ORDER = ['food', 'leisure', 'rent', 'transit', 'fuel', 'utilities', 'subscriptions', 'internet'];
const MAX_SLICES = 5;
/** 이보다 작은 조각은 누르기도 읽기도 어려워 '그 외'로 묶는다. */
const MIN_SHARE = 0.03;
const REST = 'rest';

/** 따로 그릴 항목. 나머지는 '그 외'로 묶는다. rows는 큰 순서로 온다. */
function shownIds(rows: Share[]): string[] {
  const large = rows.filter((r) => r.share >= MIN_SHARE && ORDER.includes(r.category.id)).slice(0, MAX_SLICES);
  return ORDER.filter((id) => large.some((r) => r.category.id === id));
}

/** 목록의 색 표시에 쓰는 클래스 */
export function sliceClass(rows: Share[], id: string): string {
  return shownIds(rows).includes(id) ? `slice-${ORDER.indexOf(id) + 1}` : 'slice-rest';
}

type Props = { rows: Share[]; total: number; selected: string | null; onSelect: (id: string | null) => void };

export function Donut({ rows, total, selected, onSelect }: Props) {
  const ids = shownIds(rows);
  const rest = rows.filter((r) => !ids.includes(r.category.id));
  const slices = ids.map((id) => {
    const row = rows.find((r) => r.category.id === id)!;
    return { id, name: row.category.name, spent: row.spent, share: row.share };
  });
  if (rest.length > 0) {
    const spent = rest.reduce((sum, r) => sum + r.spent, 0);
    slices.push({ id: REST, name: rest.length === 1 ? rest[0].category.name : '그 외', spent, share: spent / total });
  }

  // 목록에서 묶인 항목을 고르면 '그 외' 조각을 가리킨다.
  const active = selected && !ids.includes(selected) ? REST : selected;
  const picked = slices.find((s) => s.id === active);
  const gap = slices.length > 1 ? 0.7 : 0;
  let offset = 0;

  return (
    <div className="donut">
      <svg
        viewBox="0 0 120 120"
        role="img"
        aria-label={slices.map((s) => `${s.name} ${Math.round(s.share * 100)}%`).join(', ')}
      >
        <g transform="rotate(-90 60 60)">
          {slices.map((s) => {
            const start = offset;
            const size = s.share * 100;
            offset += size;
            return (
              <circle
                key={s.id}
                cx="60"
                cy="60"
                r="48"
                pathLength={100}
                strokeDasharray={`${Math.max(0.1, size - gap)} ${100 - Math.max(0.1, size - gap)}`}
                strokeDashoffset={-(start + gap / 2)}
                className={`${s.id === REST ? 'slice-rest' : `slice-${ORDER.indexOf(s.id) + 1}`} ${
                  active && active !== s.id ? 'dim' : ''
                }`}
                onClick={() => onSelect(active === s.id ? null : s.id)}
              />
            );
          })}
        </g>
      </svg>
      <p>
        <span>{picked ? `${picked.name} ${Math.round(picked.share * 100)}%` : '쓴 돈'}</span>
        <strong>{won(picked ? picked.spent : total)}</strong>
      </p>
    </div>
  );
}
