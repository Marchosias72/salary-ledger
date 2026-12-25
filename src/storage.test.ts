import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { changePlan, type AppData, type Expense } from './logic/budget';
import { createInitialData } from './logic/initialData';
import { parseBackup } from './logic/validate';
import { BACKGROUND_SLOTS, loadBackground, loadData, loadSync, replaceData, restoreSync, saveBackground, saveSyncTarget, syncStore, updateData, type Background } from './storage';

const expense = (id: string): Expense => ({ id, date: '2026-12-25', categoryId: 'food', amount: 9_000, memo: '점심' });
const add = (id: string) => updateData((d) => ({ ...d, expenses: [...d.expenses, expense(id)] }));

describe('저장소', () => {
  it('처음에는 초기 데이터를 만들고, 동시에 저장해도 빠뜨리지 않는다', async () => {
    expect(await loadData()).toEqual(createInitialData());
    await Promise.all(['a', 'b', 'c'].map(add));
    expect((await loadData()).expenses.map((e) => e.id).sort()).toEqual(['a', 'b', 'c']);
  });

  it('변경 중 오류가 나면 기존 데이터를 지킨다', async () => {
    const before = await loadData();
    await expect(updateData(() => { throw new Error('실패'); })).rejects.toThrow('실패');
    expect(await loadData()).toEqual(before);
  });

  it('내보낸 파일을 다시 가져오면 똑같다', async () => {
    const data = changePlan({ ...createInitialData(), expenses: [expense('x')] }, '2027-02', (p) => ({
      ...p,
      income: { gross: 2_000_000, taxRate: 0.033 },
    }));
    await replaceData(parseBackup(JSON.stringify(data)));
    expect(await loadData()).toEqual(data);
  });
});

describe('수입이 없던 1 버전 데이터', () => {
  const { incomes: _, ...rest } = { ...createInitialData(), expenses: [expense('old')] };
  const old = { ...rest, version: 1 } as unknown as AppData;

  it('저장된 기록과 맞춘 기록을 그대로 이어 쓴다', async () => {
    await replaceData(old);
    await restoreSync({ repo: 'me/ledger', token: 't', base: old, lastSyncedAt: 1 });
    const { data, sync } = await syncStore.read();
    expect(data).toEqual({ ...createInitialData(), expenses: [expense('old')] });
    expect(sync!.base).toEqual(data);
    await restoreSync(null);
  });

  it('예전에 내보낸 파일도 가져온다', () => {
    expect(parseBackup(JSON.stringify(old))).toMatchObject({ version: 2, incomes: [] });
  });
});

describe('동기화 상태 저장', () => {
  const target = { repo: 'me/ledger', token: 'token_1' };

  it('맞추는 동안 적은 지출을 지키고, 연결을 끊으면 토큰을 지운다', async () => {
    await replaceData(createInitialData());
    await saveSyncTarget(target);
    const { data } = await syncStore.read();
    await add('late');
    const merged = { ...data, expenses: [expense('remote')] };
    const next = await syncStore.commit(data, merged, target);
    expect(next!.expenses.map((e) => e.id).sort()).toEqual(['late', 'remote']);
    expect(await loadData()).toEqual(next);
    expect((await loadSync())!.base).toEqual(merged);

    // 토큰만 바꾸면 이어서 맞추고, 다른 저장소면 처음부터 맞춘다.
    await saveSyncTarget({ ...target, token: 'token_2' });
    expect(await loadSync()).toMatchObject({ token: 'token_2', base: merged });
    await saveSyncTarget({ ...target, repo: 'me/other' });
    expect((await loadSync())!.base).toBeNull();

    await restoreSync(null);
    expect(await loadSync()).toBeNull();
    expect(await syncStore.commit(data, data, target)).toBeNull();
    expect((await loadData()).expenses).toHaveLength(2);
  });
});

describe('배경 사진', () => {
  it('화면마다 따로 저장하고 하나를 지워도 다른 화면은 남는다', async () => {
    const make = (transparency: number) => ({ photo: new Blob(['사진']), position: 50, transparency });
    await saveBackground('common', make(10));
    await saveBackground('history', make(20));
    await saveBackground('analysis', make(30));
    await saveBackground('history', null);
    const found = await Promise.all(BACKGROUND_SLOTS.map(async (slot) => (await loadBackground(slot))?.transparency));
    expect(found).toEqual([10, undefined, undefined, 30, undefined]);
    await saveBackground('common', null);
    await saveBackground('analysis', null);
  });

  it('가계부 데이터와 따로 저장해 동기화와 내보내기에 들어가지 않는다', async () => {
    const background = { photo: new Blob(['사진'], { type: 'image/jpeg' }), position: 20, transparency: 40 };
    await saveBackground('common', background);
    expect(await loadBackground('common')).toMatchObject({ position: 20, transparency: 40 });
    expect(JSON.stringify(await syncStore.read())).not.toContain('transparency');
    // 가져오기로 데이터를 바꿔도 배경은 남는다.
    await replaceData(createInitialData());
    expect(await loadBackground('common')).not.toBeNull();
    // 위치와 투명도가 없던 예전 사진도 그대로 쓴다.
    await saveBackground('common', { photo: background.photo, clarity: 60 } as unknown as Background);
    expect(await loadBackground('common')).toMatchObject({ position: 50, transparency: 65 });
    await saveBackground('common', null);
    expect(await loadBackground('common')).toBeNull();
    expect(await loadData()).toEqual(createInitialData());
  });
});

describe('가져오기 검사', () => {
  const broken = (change: (d: any) => void) => {
    const d = structuredClone({ ...createInitialData(), expenses: [expense('x')] });
    change(d);
    return () => parseBackup(JSON.stringify(d));
  };

  it('잘못된 파일을 거부한다', () => {
    expect(() => parseBackup('가나다')).toThrow('JSON');
    expect(() => parseBackup('{}')).toThrow('내보낸 파일이 아닙니다');
    expect(broken((d) => (d.version = 3))).toThrow('버전');
    expect(broken((d) => (d.expenses[0].amount = 1.5))).toThrow('지출 금액');
    expect(broken((d) => (d.expenses[0].date = '2027-02-30'))).toThrow('지출 날짜');
    expect(broken((d) => (d.expenses[0].categoryId = '없음'))).toThrow('지출 항목');
    expect(broken((d) => d.expenses.push(d.expenses[0]))).toThrow('지출 기록');
    expect(broken((d) => (d.plans['2000-01'].income.gross = '많이'))).toThrow('월급');
    expect(broken((d) => (d.incomes = undefined))).toThrow('수입 기록');
    expect(broken((d) => (d.incomes = [{ id: 'i', date: '2027-01-01', source: '용돈', use: 'reserve', amount: -1 }]))).toThrow('수입 금액');
    expect(broken((d) => (d.incomes = [{ id: 'i', date: '2027-01-01', source: '용돈', amount: 1 }]))).toThrow('더할 곳');
    expect(broken((d) => (d.plans = {}))).toThrow('월별 설정');
  });
});
