import { useCallback, useEffect, useRef, useState } from 'react';
import type { AppData } from './logic/budget';
import { todayInSeoul } from './logic/dates';
import { loadData, replaceData, updateData } from './storage';

export type Update = (change: (data: AppData) => AppData) => Promise<boolean>;

const message = (error: unknown) => (error instanceof Error ? error.message : String(error));

export function useLedger() {
  const [data, setData] = useState<AppData | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);
  /** 이 기기에서 내용을 바꾼 횟수. 동기화를 시작하는 신호로 쓴다. */
  const [changes, setChanges] = useState(0);
  const channel = useRef<BroadcastChannel | null>(null);

  useEffect(() => {
    const load = () =>
      loadData().then(
        (d) => {
          setData(d);
          setLoadError(null);
        },
        (error) => setLoadError(message(error)),
      );
    load();
    // 다른 탭에서 저장하면 다시 읽는다.
    channel.current = new BroadcastChannel('salary-ledger');
    channel.current.onmessage = load;
    return () => channel.current?.close();
  }, []);

  /** 저장이 끝난 데이터를 화면과 다른 탭에 반영한다. */
  const adopt = useCallback((next: AppData) => {
    setData(next);
    setLoadError(null);
    channel.current?.postMessage('changed');
  }, []);

  const save = useCallback(async (work: Promise<AppData>) => {
    try {
      adopt(await work);
      setSaveError(null);
      setChanges((n) => n + 1);
      // 브라우저가 저장 데이터를 임의로 지우지 않도록 요청한다.
      navigator.storage?.persist?.().catch(() => {});
      return true;
    } catch (error) {
      setSaveError(message(error));
      return false;
    }
  }, [adopt]);

  const update: Update = useCallback((change) => save(updateData(change)), [save]);
  const replace = useCallback((next: AppData) => save(replaceData(next)), [save]);

  return { data, loadError, saveError, changes, adopt, update, replace };
}

/** 앱을 켜 둔 채 자정이 지나도 오늘 날짜를 따라간다. */
export function useToday(): string {
  const [today, setToday] = useState(() => todayInSeoul());
  useEffect(() => {
    const refresh = () => setToday(todayInSeoul());
    const timer = setInterval(refresh, 30_000);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, []);
  return today;
}
