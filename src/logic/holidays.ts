/**
 * 월급날을 직전 평일로 당길 때 쓰는 대한민국 공휴일.
 *
 * - 음력 공휴일은 2026~2040년만 들어 있다. 그 뒤에는 LUNAR에 해를 추가한다.
 * - 임시공휴일과 선거일은 미리 알 수 없어 들어 있지 않다.
 */

/** 해마다 [설날, 부처님오신날, 추석] */
const LUNAR: Record<string, [string, string, string]> = {
  2026: ['02-17', '05-24', '09-25'],
  2027: ['02-07', '05-13', '09-15'],
  2028: ['01-27', '05-02', '10-03'],
  2029: ['02-13', '05-20', '09-22'],
  2030: ['02-03', '05-09', '09-12'],
  2031: ['01-23', '05-28', '10-01'],
  2032: ['02-11', '05-16', '09-19'],
  2033: ['01-31', '05-06', '09-08'],
  2034: ['02-19', '05-25', '09-27'],
  2035: ['02-08', '05-15', '09-16'],
  2036: ['01-28', '05-03', '10-04'],
  2037: ['02-15', '05-22', '09-24'],
  2038: ['02-04', '05-11', '09-13'],
  2039: ['01-24', '04-30', '10-02'],
  2040: ['02-12', '05-18', '09-21'],
};

const shift = (date: string, n: number) =>
  new Date(Date.parse(`${date}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
const dayOfWeek = (date: string) => new Date(`${date}T00:00:00Z`).getUTCDay();

function build(year: string): Set<string> {
  const fixed = (md: string) => `${year}-${md}`;
  // 묶음마다 하루라도 쉬는 날과 겹치면 다음 평일 하루가 대체공휴일이 된다.
  const groups: { dates: string[]; saturdayCounts: boolean }[] = [
    '03-01', '05-05', '08-15', '10-03', '10-09', '12-25',
  ].map((md) => ({ dates: [fixed(md)], saturdayCounts: true }));

  const lunar = LUNAR[year];
  if (lunar) {
    const [seollal, buddha, chuseok] = lunar.map(fixed);
    groups.push({ dates: [buddha], saturdayCounts: true });
    // 설날·추석 연휴는 일요일이나 다른 공휴일과 겹칠 때만 대체공휴일이 생긴다.
    for (const d of [seollal, chuseok]) {
      groups.push({ dates: [shift(d, -1), d, shift(d, 1)], saturdayCounts: false });
    }
  }

  // 신정과 현충일은 대체공휴일이 없다.
  const all = [fixed('01-01'), fixed('06-06'), ...groups.flatMap((g) => g.dates)];
  const result = new Set(all);
  const handled = new Set<string>();
  for (const group of groups.sort((a, b) => a.dates[0].localeCompare(b.dates[0]))) {
    const overlapping = group.dates.filter((d) => {
      const dow = dayOfWeek(d);
      const shared = all.filter((x) => x === d).length > 1 && !handled.has(d);
      return dow === 0 || (group.saturdayCounts && dow === 6) || shared;
    });
    overlapping.forEach((d) => handled.add(d));
    if (overlapping.length === 0) continue;
    let substitute = shift(group.dates[group.dates.length - 1], 1);
    while (result.has(substitute) || [0, 6].includes(dayOfWeek(substitute))) {
      substitute = shift(substitute, 1);
    }
    result.add(substitute);
  }
  return result;
}

const cache = new Map<string, Set<string>>();

export function isHoliday(date: string): boolean {
  const year = date.slice(0, 4);
  let set = cache.get(year);
  if (!set) cache.set(year, (set = build(year)));
  return set.has(date);
}
