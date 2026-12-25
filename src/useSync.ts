import { useCallback, useEffect, useRef, useState } from 'react';
import type { AppData } from './logic/budget';
import { loadSync, restoreSync, saveSyncTarget, syncStore } from './storage';
import { syncOnce } from './sync/engine';
import { SyncError, type Target } from './sync/github';

const AFTER_CHANGE_MS = 2_500;
const INTERVAL_MS = 120_000;

const toSyncError = (error: unknown) =>
  error instanceof SyncError ? error : new SyncError('other', error instanceof Error ? error.message : String(error));

/** 탭이 여러 개여도 한 번에 하나만 맞춘다. */
const exclusively = <T,>(work: () => Promise<T>): Promise<T> =>
  navigator.locks ? navigator.locks.request('salary-ledger-sync', work) : work();

export type Sync = ReturnType<typeof useSync>;

/** changes는 이 기기에서 내용을 바꿀 때마다 늘어나는 수, adopt는 맞춘 결과를 화면에 반영하는 함수 */
export function useSync(changes: number, adopt: (data: AppData) => void) {
  const [info, setInfo] = useState<{ repo: string; lastSyncedAt: number | null } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<SyncError | null>(null);
  const running = useRef<Promise<SyncError | null> | null>(null);
  const again = useRef(false);

  const refreshInfo = useCallback(async () => {
    const state = await loadSync();
    // 한 번도 맞추지 못한 저장소는 아직 연결된 것으로 보여주지 않는다. (입력 화면과 오류를 유지)
    if (!state) setInfo(null);
    else if (state.base) setInfo({ repo: state.repo, lastSyncedAt: state.lastSyncedAt });
    return state;
  }, []);

  const sync = useCallback((): Promise<SyncError | null> => {
    if (running.current) {
      again.current = true;
      return running.current;
    }
    const run = async () => {
      let failure: SyncError | null = null;
      try {
        if (!(await refreshInfo())) return null;
        setBusy(true);
        do {
          again.current = false;
          const data = await exclusively(() => syncOnce(syncStore));
          if (data) adopt(data);
        } while (again.current);
        await refreshInfo();
      } catch (e) {
        failure = toSyncError(e);
      } finally {
        running.current = null;
        again.current = false;
        setBusy(false);
      }
      setError(failure);
      return failure;
    };
    running.current = run();
    return running.current;
  }, [adopt, refreshInfo]);

  useEffect(() => {
    const onVisible = () => !document.hidden && sync();
    sync();
    const timer = setInterval(onVisible, INTERVAL_MS);
    document.addEventListener('visibilitychange', onVisible);
    window.addEventListener('online', sync);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisible);
      window.removeEventListener('online', sync);
    };
  }, [sync]);

  useEffect(() => {
    if (changes === 0) return;
    // 연달아 고칠 때는 모아서 한 번에 올리고, 앱을 내리면 바로 올린다.
    const timer = setTimeout(sync, AFTER_CHANGE_MS);
    const onHide = () => {
      if (!document.hidden) return;
      clearTimeout(timer);
      sync();
    };
    document.addEventListener('visibilitychange', onHide);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', onHide);
    };
  }, [changes, sync]);

  /** 연결에 실패하면 이전 상태로 되돌리고 이유를 돌려준다. */
  const connect = useCallback(
    async (target: Target): Promise<SyncError | null> => {
      await running.current;
      const previous = await saveSyncTarget(target);
      const failure = await sync();
      if (failure) {
        await restoreSync(previous);
        await refreshInfo();
        if (!previous) setError(null);
      }
      return failure;
    },
    [refreshInfo, sync],
  );

  const disconnect = useCallback(async () => {
    await running.current;
    await restoreSync(null);
    setError(null);
    await refreshInfo();
  }, [refreshInfo]);

  return { info, busy, error, sync, connect, disconnect };
}
