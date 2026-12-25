import type { AppData } from './logic/budget';
import { createInitialData } from './logic/initialData';
import { parseAppData } from './logic/validate';
import type { SyncState, SyncStore } from './sync/engine';
import type { Target } from './sync/github';
import { mergeData } from './sync/merge';

const DB_NAME = 'salary-ledger';
const STORE = 'state';
const DATA = 'data';
const SYNC = 'sync';
const BACKGROUND = 'background';

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1);
    request.onupgradeneeded = () => request.result.createObjectStore(STORE);
    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => db.close();
      resolve(db);
    };
    request.onerror = () => reject(request.error);
  });
}

type Saved = { data: unknown; sync: SyncState | null };

/** 읽고 바꾸고 쓰는 일을 한 트랜잭션에서 처리해, 탭이 여러 개여도 서로 덮어쓰지 않는다. */
async function transact<T>(work: (saved: Saved, store: IDBObjectStore) => T): Promise<T> {
  const db = await open();
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite');
      const store = tx.objectStore(STORE);
      let result: T;
      let failure: unknown;
      const data = store.get(DATA);
      const sync = store.get(SYNC);
      sync.onsuccess = () => {
        try {
          result = work({ data: data.result, sync: sync.result ?? null }, store);
        } catch (error) {
          failure = error;
          tx.abort();
        }
      };
      tx.oncomplete = () => resolve(result);
      tx.onabort = () => reject(failure ?? tx.error);
    });
  } finally {
    db.close();
  }
}

const parseSaved = (value: unknown) => (value === undefined ? createInitialData() : parseAppData(value));

export const updateData = (change: (data: AppData) => AppData): Promise<AppData> =>
  transact((saved, store) => {
    const current = parseSaved(saved.data);
    const next = change(current);
    if (next !== current || saved.data === undefined) store.put(next, DATA);
    return next;
  });

export const loadData = () => updateData((data) => data);

/** 저장된 데이터가 손상됐어도 백업으로 되돌릴 수 있도록 기존 값을 검사하지 않고 바꾼다. */
export const replaceData = (data: AppData): Promise<AppData> =>
  transact((_, store) => {
    store.put(data, DATA);
    return data;
  });

export const loadSync = (): Promise<SyncState | null> => transact(({ sync }) => sync);

/** 연결 정보를 바꾸고 이전 상태를 돌려준다. 같은 저장소에 토큰만 바꾸면 맞춘 기록을 이어 간다. */
export const saveSyncTarget = (target: Target): Promise<SyncState | null> =>
  transact(({ sync }, store) => {
    const kept = sync?.repo === target.repo ? sync : { base: null, lastSyncedAt: null };
    store.put({ ...kept, ...target } satisfies SyncState, SYNC);
    return sync;
  });

export const restoreSync = (state: SyncState | null): Promise<void> =>
  transact((_, store) => {
    if (state) store.put(state, SYNC);
    else store.delete(SYNC);
  });

export const syncStore: SyncStore = {
  read: () =>
    transact(({ data, sync }) => ({
      data: parseSaved(data),
      // 맞춘 내용도 예전 버전일 수 있어 지금 형식으로 바꿔 비교한다.
      sync: sync && { ...sync, base: sync.base && parseAppData(sync.base) },
    })),
  commit: (snapshot, merged, target) =>
    transact((saved, store) => {
      const { sync } = saved;
      if (!sync || sync.repo !== target.repo || sync.token !== target.token) return null;
      const next = mergeData(snapshot, parseSaved(saved.data), merged);
      store.put(next, DATA);
      store.put({ ...sync, base: merged, lastSyncedAt: Date.now() } satisfies SyncState, SYNC);
      return next;
    }),
};

/**
 * 배경 사진. position은 화면보다 커서 잘리는 방향으로 보여줄 위치(0~100),
 * transparency는 글자판 투명도(%)
 */
export type Background = { photo: Blob; position: number; transparency: number };

export const DEFAULT_BACKGROUND = { position: 50, transparency: 65 };

async function backgroundRequest<T>(mode: IDBTransactionMode, work: (store: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open();
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      const request = work(tx.objectStore(STORE));
      tx.oncomplete = () => resolve(request.result);
      tx.onabort = () => reject(tx.error);
    });
  } finally {
    db.close();
  }
}

/** 배경을 따로 둘 수 있는 화면. common은 따로 고르지 않은 화면에 쓴다. */
export const BACKGROUND_SLOTS = ['common', 'home', 'history', 'analysis', 'settings'] as const;
export type BackgroundSlot = (typeof BACKGROUND_SLOTS)[number];

/** 화면을 나누기 전에 고른 사진이 공통 사진으로 이어지도록 common은 예전 이름을 그대로 쓴다. */
const backgroundKey = (slot: BackgroundSlot) => (slot === 'common' ? BACKGROUND : `${BACKGROUND}:${slot}`);

export async function loadBackground(slot: BackgroundSlot): Promise<Background | null> {
  const saved = await backgroundRequest('readonly', (store) => store.get(backgroundKey(slot)));
  // 예전에 저장한 사진에는 위치와 투명도가 없다.
  return saved ? { ...DEFAULT_BACKGROUND, ...saved } : null;
}

export async function saveBackground(slot: BackgroundSlot, background: Background | null): Promise<void> {
  const key = backgroundKey(slot);
  if (background) await backgroundRequest('readwrite', (store) => store.put(background, key));
  else await backgroundRequest('readwrite', (store) => store.delete(key));
}
