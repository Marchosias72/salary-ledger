import { useCallback, useEffect, useState } from 'react';
import type { AppData, Entry } from './logic/budget';
import { monthName } from './format';
import { applyCarry, undoCarry, type CarryChoice } from './logic/carry';
import { monthOf } from './logic/dates';
import { Analysis } from './ui/Analysis';
import { DataManager } from './ui/DataManager';
import { EntryDialog } from './ui/EntryDialog';
import { History } from './ui/History';
import { Home } from './ui/Home';
import { MonthNav } from './ui/MonthNav';
import { Records } from './ui/Records';
import { Settings } from './ui/Settings';
import { useBackground } from './useBackground';
import { useLedger, useToday } from './useLedger';
import { useSync } from './useSync';

type Tab = 'home' | 'history' | 'analysis' | 'settings';
/** 열려 있는 입력 창. entry가 있으면 수정, 없으면 추가 */
type Editing = { entry?: Entry; date?: string };

const KIND = {
  expense: { list: 'expenses', saved: '지출을' },
  income: { list: 'incomes', saved: '수입을' },
} as const;

/** 지출이나 수입 목록 하나만 바꾼 새 데이터를 만든다. */
function changeList(data: AppData, kind: Entry['kind'], change: (list: Entry['item'][]) => Entry['item'][]): AppData {
  const key = KIND[kind].list;
  return { ...data, [key]: change(data[key]) };
}
type Toast = { key: number; text: string; undo?: () => void };

const TOAST_MS = 7_000;

/** 입력 칸은 벗어날 때 저장된다. iOS는 버튼을 눌러도 칸을 벗어나지 않아 직접 벗어나게 한다. */
const finishTyping = () => (document.activeElement as HTMLElement | null)?.blur();

export function App() {
  const today = useToday();
  const { data, loadError, saveError, changes, adopt, update, replace } = useLedger();
  const sync = useSync(changes, adopt);
  const [tab, setTab] = useState<Tab>('home');
  const background = useBackground(tab);
  /** null이면 항상 이번 달을 따라간다. */
  const [pickedMonth, setPickedMonth] = useState<string | null>(null);
  const [editing, setEditing] = useState<Editing | null>(null);
  const [analysisView, setAnalysisView] = useState<'month' | 'records'>('month');
  const [toast, setToast] = useState<Toast | null>(null);

  const notify = useCallback((text: string, undo?: () => void) => setToast({ key: Date.now(), text, undo }), []);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), TOAST_MS);
    return () => clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    // 최신 Chrome의 scrollTo는 Promise를 돌려주므로 반환하지 않는다.
    window.scrollTo(0, 0);
  }, [tab]);

  useEffect(() => {
    const onHide = () => document.hidden && finishTyping();
    document.addEventListener('visibilitychange', onHide);
    return () => document.removeEventListener('visibilitychange', onHide);
  }, []);

  const toastView = toast && (
    <div className="toast" role="status" key={toast.key}>
      <span>{toast.text}</span>
      {toast.undo && (
        <button
          type="button"
          onClick={() => {
            toast.undo!();
            setToast(null);
          }}
        >
          취소
        </button>
      )}
    </div>
  );

  if (!data) {
    return (
      <main>
        {loadError ? (
          <>
            <p className="notice" role="alert">
              저장된 데이터를 읽지 못했습니다. ({loadError}) 내보낸 파일이 있으면 가져와서 복구할 수 있습니다.
            </p>
            <DataManager data={null} today={today} replace={replace} notify={notify} />
          </>
        ) : (
          <p className="empty">불러오는 중</p>
        )}
        {toastView}
      </main>
    );
  }

  const current = monthOf(today, data.period);
  const month = pickedMonth ?? current;
  const changeMonth = (next: string) => setPickedMonth(next === current ? null : next);

  async function saveEntry({ kind, item }: Entry) {
    const isEdit = editing?.entry !== undefined;
    const ok = await update((d) =>
      changeList(d, kind, (list) =>
        list.some((e) => e.id === item.id) ? list.map((e) => (e.id === item.id ? item : e)) : [...list, item],
      ),
    );
    if (ok) {
      setEditing(null);
      notify(`${KIND[kind].saved} ${isEdit ? '수정' : '저장'}했습니다.`);
    }
    return ok;
  }

  async function deleteEntry({ kind, item }: Entry) {
    const list = data![KIND[kind].list];
    const index = list.findIndex((e) => e.id === item.id);
    const original = list[index];
    const ok = await update((d) => changeList(d, kind, (l) => l.filter((e) => e.id !== item.id)));
    setEditing(null);
    if (!ok || !original) return;
    notify(`${KIND[kind].saved} 삭제했습니다.`, () =>
      update((d) =>
        changeList(d, kind, (l) => (l.some((e) => e.id === original.id) ? l : l.toSpliced(index, 0, original))),
      ),
    );
  }

  async function carryOver(from: string, choice: CarryChoice, amount: number) {
    finishTyping();
    if (!(await update((d) => applyCarry(d, from, choice, amount)))) return;
    const text = { savings: '저축에 더했습니다.', reserve: '예비비에 더했습니다.', keep: '그대로 두었습니다.' }[choice];
    notify(`${monthName(from, data!.period)}에 남은 돈을 ${text}`, () => update((d) => undoCarry(d, from)));
  }

  const openAdd = (date?: string) => {
    finishTyping();
    setEditing({ date });
  };
  const openEdit = (entry: Entry) => setEditing({ entry });

  const openTab = (id: Tab) => {
    finishTyping();
    setTab(id);
  };

  const tabButton = (id: Tab, label: string) => (
    <button type="button" aria-current={tab === id ? 'page' : undefined} onClick={() => openTab(id)}>
      {label}
    </button>
  );

  return (
    <>
      {background.shown && (
        <div className="photo" aria-hidden="true">
          <img
            src={background.urlOf(background.shown)}
            alt=""
            style={{ objectPosition: `${background.shown.position}% ${background.shown.position}%` }}
          />
        </div>
      )}
      <main>
        {saveError && (
          <p className="notice" role="alert">
            저장하지 못했습니다. 저장 공간을 확인하고 다시 시도해 주세요. ({saveError})
          </p>
        )}
        {sync.error && sync.error.kind !== 'offline' && tab !== 'settings' && (
          <p className="notice" role="alert">
            다른 기기와 맞추지 못했습니다. {sync.error.message}
            <button type="button" className="quiet" onClick={() => openTab('settings')}>
              설정 열기
            </button>
          </p>
        )}
        {tab === 'analysis' && (
          <div className="segments" role="group" aria-label="분석 종류">
            <button type="button" aria-pressed={analysisView === 'month'} onClick={() => setAnalysisView('month')}>
              지출 분석
            </button>
            <button type="button" aria-pressed={analysisView === 'records'} onClick={() => setAnalysisView('records')}>
              월별 기록
            </button>
          </div>
        )}
        {(tab === 'home' || tab === 'history' || (tab === 'analysis' && analysisView === 'month')) && (
          <MonthNav month={month} current={current} rule={data.period} onChange={changeMonth} />
        )}
        {tab === 'home' && (
          <Home data={data} month={month} today={today} onSetUp={() => openTab('settings')} onCarry={carryOver} />
        )}
        {tab === 'history' && (
          <History key={month} data={data} month={month} today={today} onEdit={openEdit} onAdd={openAdd} />
        )}
        {tab === 'analysis' && analysisView === 'month' && (
          <Analysis key={month} data={data} month={month} currentMonth={current} today={today} onEdit={openEdit} />
        )}
        {tab === 'analysis' && analysisView === 'records' && (
          <Records
            data={data}
            today={today}
            onOpen={(m) => {
              changeMonth(m);
              setTab('home');
            }}
          />
        )}
        {tab === 'settings' && (
          <Settings
            data={data}
            currentMonth={current}
            today={today}
            update={update}
            replace={replace}
            sync={sync}
            background={background}
            notify={notify}
          />
        )}
      </main>

      <nav className="tabs" aria-label="화면">
        {tabButton('home', '이번 달')}
        {tabButton('history', '내역')}
        <button type="button" className="add" aria-label="지출·수입 추가" onClick={() => openAdd()}>
          +<span className="add-label">지출·수입 추가</span>
        </button>
        {tabButton('analysis', '분석')}
        {tabButton('settings', '설정')}
      </nav>

      {editing && (
        <EntryDialog
          data={data}
          today={today}
          entry={editing.entry}
          initialDate={editing.date}
          onSave={saveEntry}
          onDelete={deleteEntry}
          onClose={() => setEditing(null)}
        />
      )}
      {toastView}
    </>
  );
}
