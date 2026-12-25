import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { changePlan, planFor, type AppData, type Expense } from '../logic/budget';
import { createInitialData } from '../logic/initialData';
import { createSampleData } from '../logic/sampleData';
import { syncOnce, type SyncState, type SyncStore } from './engine';
import { decode, encode, parseRepo } from './github';
import { mergeData, same } from './merge';

/** 메모리에만 있는 가짜 GitHub 저장소 */
class FakeGitHub {
  content: string | null = null;
  version = 0;
  writes = 0;
  isPrivate = true;
  large = false;
  status: number | null = null;
  beforeWrite: (() => void) | null = null;

  fetch = async (url: string, init: RequestInit) => {
    const reply = (status: number, body: unknown = {}) => new Response(JSON.stringify(body), { status });
    if (this.status) return reply(this.status);
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer token_1');
    expect(init.cache).toBe('no-store');
    const path = url.replace('https://api.github.com/repos/me/ledger', '');
    if (path === '') return reply(200, { private: this.isPrivate });
    if (path.startsWith('/git/blobs/')) return reply(200, { encoding: 'base64', content: this.content });
    expect(path).toBe('/contents/ledger.json');
    if (init.method === 'GET') {
      if (this.content === null) return reply(404);
      const sha = `v${this.version}`;
      return reply(200, this.large ? { sha, encoding: 'none', content: '' } : { sha, encoding: 'base64', content: this.content });
    }
    this.beforeWrite?.();
    const body = JSON.parse(init.body as string);
    if (this.content !== null && body.sha === undefined) return reply(422);
    if (this.content !== null && body.sha !== `v${this.version}`) return reply(409);
    this.put(body.content);
    return reply(200);
  };

  put(base64: string) {
    this.content = base64;
    this.version++;
    this.writes++;
  }

  get data(): AppData {
    return JSON.parse(decode(this.content!));
  }
}

class Device {
  sync: SyncState | null = { repo: 'me/ledger', token: 'token_1', base: null, lastSyncedAt: null };
  duringSync: (() => void) | null = null;
  constructor(public data: AppData) {}

  store: SyncStore = {
    read: async () => structuredClone({ data: this.data, sync: this.sync }),
    commit: async (snapshot, merged) => {
      this.duringSync?.();
      this.duringSync = null;
      if (!this.sync) return null;
      this.data = structuredClone(mergeData(snapshot, this.data, merged));
      this.sync = { ...this.sync, base: structuredClone(merged), lastSyncedAt: 1 };
      return this.data;
    },
  };

  go = () => syncOnce(this.store);
  add = (id: string, patch: Partial<Expense> = {}) => {
    const expense: Expense = { id, date: '2027-02-01', categoryId: 'food', amount: 1_000, ...patch };
    this.data = { ...this.data, expenses: [...this.data.expenses, expense] };
  };
  edit = (id: string, patch: Partial<Expense>) => {
    this.data = { ...this.data, expenses: this.data.expenses.map((e) => (e.id === id ? { ...e, ...patch } : e)) };
  };
  remove = (id: string) => {
    this.data = { ...this.data, expenses: this.data.expenses.filter((e) => e.id !== id) };
  };
  budget = (month: string, id: string, budget: number) => {
    this.data = changePlan(this.data, month, (p) => ({
      ...p,
      categories: p.categories.map((c) => (c.id === id ? { ...c, budget } : c)),
    }));
  };
  budgetOf = (month: string, id: string) => planFor(this.data, month).categories.find((c) => c.id === id)!.budget;
  get ids() {
    return this.data.expenses.map((e) => e.id).sort();
  }
}

let hub: FakeGitHub;
let phone: Device;
let laptop: Device;

beforeEach(() => {
  hub = new FakeGitHub();
  vi.stubGlobal('fetch', hub.fetch);
  phone = new Device(createSampleData());
  laptop = new Device(createInitialData());
});
afterEach(() => vi.unstubAllGlobals());

/** 두 기기가 같은 내용으로 연결된 상태 */
async function connected() {
  phone.add('a', { memo: '점심 🍚' });
  await phone.go();
  await laptop.go();
}

describe('두 기기 맞추기', () => {
  it('새 기기는 저장소의 설정과 기록을 그대로 받는다', async () => {
    await connected();
    expect(laptop.data).toEqual(phone.data);
    expect(hub.data).toEqual(phone.data);
    expect(hub.writes).toBe(1);
  });

  it('바뀐 것이 없으면 다시 쓰지 않는다', async () => {
    await connected();
    await phone.go();
    await laptop.go();
    expect(hub.writes).toBe(1);
  });

  it('각자 오프라인에서 추가·수정·삭제한 내용을 모두 합친다', async () => {
    phone.add('b');
    phone.add('c');
    await connected();
    phone.add('phone');
    phone.remove('b');
    laptop.add('laptop');
    laptop.edit('c', { amount: 7_777 });
    await phone.go();
    await laptop.go();
    await phone.go();
    expect(phone.ids).toEqual(['a', 'c', 'laptop', 'phone']);
    expect(phone.data.expenses.find((e) => e.id === 'c')!.amount).toBe(7_777);
    expect(same(phone.data, laptop.data)).toBe(true);
  });

  it('한쪽이 지우고 다른 쪽이 고친 지출은 남긴다', async () => {
    await connected();
    phone.remove('a');
    laptop.edit('a', { amount: 2_000 });
    await phone.go();
    await laptop.go();
    await phone.go();
    expect(phone.data.expenses).toMatchObject([{ id: 'a', amount: 2_000 }]);
  });

  it('같은 달의 서로 다른 예산을 각자 바꿔도 둘 다 남는다', async () => {
    await connected();
    phone.budget('2027-02', 'food', 333_000);
    laptop.budget('2027-02', 'rent', 444_000);
    await phone.go();
    await laptop.go();
    await phone.go();
    for (const d of [phone, laptop]) {
      expect(d.budgetOf('2027-02', 'food')).toBe(333_000);
      expect(d.budgetOf('2027-02', 'rent')).toBe(444_000);
      expect(d.budgetOf('2027-01', 'food')).toBe(400_000);
    }
  });

  it('앞선 달에 바꾼 예산이 다른 기기에서 바꾼 뒷달에도 이어진다', async () => {
    await connected();
    phone.budget('2027-02', 'food', 333_000);
    laptop.budget('2027-03', 'rent', 444_000);
    await laptop.go();
    await phone.go();
    await laptop.go();
    expect(laptop.budgetOf('2027-03', 'food')).toBe(333_000);
    expect(laptop.budgetOf('2027-03', 'rent')).toBe(444_000);
    expect(laptop.budgetOf('2027-02', 'rent')).toBe(400_000);
  });

  it('이미 기록이 있는 기기를 연결해도 양쪽 기록이 남고 설정은 저장소를 따른다', async () => {
    phone.add('a');
    await phone.go();
    laptop.add('old');
    laptop.budget('2026-12', 'food', 1);
    await laptop.go();
    expect(laptop.ids).toEqual(['a', 'old']);
    expect(laptop.budgetOf('2027-01', 'food')).toBe(400_000);
  });
});

describe('추가 수입 맞추기', () => {
  const income = (id: string) => ({ id, date: '2027-02-01', source: '용돈', use: 'living' as const, amount: 50_000 });

  it('두 기기에서 적은 수입을 합치고, 지운 것은 지운다', async () => {
    await connected();
    phone.data = { ...phone.data, incomes: [income('p1'), income('p2')] };
    laptop.data = { ...laptop.data, incomes: [income('l')] };
    await phone.go();
    await laptop.go();
    laptop.data = { ...laptop.data, incomes: laptop.data.incomes.filter((i) => i.id !== 'p1') };
    await laptop.go();
    await phone.go();
    expect(phone.data.incomes.map((i) => i.id).sort()).toEqual(['l', 'p2']);
  });

  it('저장소 파일이 1 버전이면 읽기만 할 때는 두고, 바꿀 때 2로 올린다', async () => {
    await connected();
    const { incomes: _, ...old } = hub.data;
    hub.put(encode(JSON.stringify({ ...old, version: 1 })));
    await phone.go();
    expect(hub.data.version).toBe(1);
    phone.data = { ...phone.data, incomes: [income('p')] };
    await phone.go();
    expect(hub.data).toMatchObject({ version: 2, incomes: [{ id: 'p' }] });
    await laptop.go();
    expect(laptop.data.incomes).toHaveLength(1);
  });
});

describe('동시에 저장', () => {
  it('쓰기 직전에 다른 기기가 저장하면 다시 읽고 합친다', async () => {
    await connected();
    phone.add('phone');
    hub.beforeWrite = () => {
      hub.beforeWrite = null;
      const other = hub.data;
      other.expenses.push({ id: 'other', date: '2027-02-02', categoryId: 'food', amount: 5 });
      hub.put(encode(JSON.stringify(other)));
    };
    await phone.go();
    expect(phone.ids).toEqual(['a', 'other', 'phone']);
    expect(hub.data.expenses).toHaveLength(3);
  });

  it('맞추는 동안 적은 지출을 잃지 않고 다음에 올린다', async () => {
    await connected();
    phone.duringSync = () => phone.add('late');
    await phone.go();
    expect(phone.ids).toEqual(['a', 'late']);
    await phone.go();
    expect(hub.data.expenses).toHaveLength(2);
  });
});

describe('오류', () => {
  it('공개 저장소에는 올리지 않는다', async () => {
    hub.isPrivate = false;
    await expect(phone.go()).rejects.toMatchObject({ kind: 'setup' });
    expect(hub.content).toBeNull();
  });

  it('연결한 뒤 저장소가 공개로 바뀌어도 올리지 않는다', async () => {
    await connected();
    hub.isPrivate = false;
    phone.add('b');
    await expect(phone.go()).rejects.toMatchObject({ kind: 'setup' });
    expect(hub.writes).toBe(1);
  });

  it.each([
    [401, 'auth'],
    [403, 'auth'],
    [503, 'offline'],
  ])('응답 %i이면 %s 오류이고 기기 데이터는 그대로다', async (status, kind) => {
    await connected();
    const before = structuredClone(phone.data);
    hub.status = status;
    await expect(phone.go()).rejects.toMatchObject({ kind });
    expect(phone.data).toEqual(before);
  });

  it('인터넷이 없으면 offline 오류다', async () => {
    vi.stubGlobal('fetch', () => Promise.reject(new TypeError('Failed to fetch')));
    await expect(phone.go()).rejects.toMatchObject({ kind: 'offline' });
  });

  it('저장소 파일이 깨졌으면 덮어쓰지 않는다', async () => {
    await connected();
    hub.content = encode('{깨짐');
    phone.add('b');
    await expect(phone.go()).rejects.toMatchObject({ kind: 'other' });
    expect(hub.writes).toBe(1);
    expect(phone.ids).toEqual(['a', 'b']);
  });

  it('1MB가 넘는 파일도 읽는다', async () => {
    phone.add('a');
    await phone.go();
    hub.large = true;
    await laptop.go();
    expect(laptop.ids).toEqual(['a']);
  });
});

it('저장소 주소 읽기', () => {
  for (const text of ['me/my-ledger', ' https://github.com/me/my-ledger/ ', 'github.com/me/my-ledger.git']) {
    expect(parseRepo(text)).toBe('me/my-ledger');
  }
  for (const text of ['', 'me', 'me/a/b', 'https://example.com/me/a', 'me/a?x=1']) expect(parseRepo(text)).toBeNull();
});
