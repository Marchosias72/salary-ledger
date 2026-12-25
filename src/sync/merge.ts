import { planFor, type AppData } from '../logic/budget';

type Prefer = 'local' | 'remote';
type Obj = Record<string, unknown>;

const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const isList = (v: unknown): v is { id: string }[] =>
  Array.isArray(v) && v.every((x) => isObj(x) && typeof x.id === 'string');

/** 속성 순서에 상관없이 내용이 같은지 본다. */
export function same(a: unknown, b: unknown): boolean {
  if (Object.is(a, b)) return true;
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((x, i) => same(x, b[i]));
  if (!isObj(a) || !isObj(b)) return false;
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  return [...keys].every((k) => same(a[k], b[k]));
}

/**
 * 마지막으로 맞춘 내용(base)과 비교해 한쪽만 바꾼 것은 바꾼 쪽을 따른다.
 * 한쪽이 지우고 다른 쪽이 고쳤으면 고친 것을 살리고, 양쪽이 같은 값을 다르게 고쳤으면 prefer를 따른다.
 */
function merge(base: unknown, local: unknown, remote: unknown, prefer: Prefer): unknown {
  if (same(local, remote) || same(local, base)) return remote;
  if (same(remote, base)) return local;
  if (local === undefined) return remote;
  if (remote === undefined) return local;
  if (isList(local) && isList(remote)) {
    const find = (list: unknown, id: string) => (isList(list) ? list.find((x) => x.id === id) : undefined);
    const ids = new Set([...remote, ...local].map((x) => x.id));
    return [...ids]
      .map((id) => merge(find(base, id), find(local, id), find(remote, id), prefer))
      .filter((x) => x !== undefined);
  }
  if (isObj(local) && isObj(remote)) {
    const result: Obj = {};
    for (const key of new Set([...Object.keys(remote), ...Object.keys(local)])) {
      const value = merge(isObj(base) ? base[key] : undefined, local[key], remote[key], prefer);
      if (value !== undefined) result[key] = value;
    }
    return result;
  }
  return prefer === 'local' ? local : remote;
}

export function mergeData(base: AppData, local: AppData, remote: AppData, prefer: Prefer = 'local'): AppData {
  // 어느 달에 설정이 없으면 '그 달에 실제로 적용되는 설정'을 비교한다.
  // 두 기기가 같은 달의 다른 항목을 각자 처음 바꿔도 둘 다 살아남는다.
  const months = [...new Set([...Object.keys(remote.plans), ...Object.keys(local.plans)])].sort();
  const plans = Object.fromEntries(
    months.map((m) => [m, merge(planFor(base, m), planFor(local, m), planFor(remote, m), prefer)]),
  );
  const { plans: _b, ...baseRest } = base;
  const { plans: _l, ...localRest } = local;
  const { plans: _r, ...remoteRest } = remote;
  return { ...(merge(baseRest, localRest, remoteRest, prefer) as Omit<AppData, 'plans'>), plans } as AppData;
}
