import { useState, type ChangeEvent } from 'react';
import type { AppData } from '../logic/budget';
import { parseBackup } from '../logic/validate';
import { Dialog } from './Dialog';

type Props = {
  /** 저장된 데이터를 읽지 못했을 때는 null. 가져오기만 할 수 있다. */
  data: AppData | null;
  today: string;
  replace: (data: AppData) => Promise<boolean>;
  /** 다른 기기와 연결되어 있으면 가져온 내용이 그 기기들에도 적용된다. */
  synced?: boolean;
  notify: (text: string) => void;
};

async function exportFile(data: AppData, today: string): Promise<boolean> {
  const file = new File([JSON.stringify(data, null, 2)], `가계부-${today}.json`, { type: 'application/json' });
  // 휴대폰 홈 화면 앱에서는 다운로드가 막힐 수 있어 공유 창을 먼저 쓴다.
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return true;
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return false;
    }
  }
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = file.name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 60_000);
  return true;
}

export function DataManager({ data, today, replace, synced = false, notify }: Props) {
  const [incoming, setIncoming] = useState<AppData | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function choose(e: ChangeEvent<HTMLInputElement>) {
    const input = e.target;
    const file = input.files?.[0];
    if (!file) return;
    setError(null);
    try {
      setIncoming(parseBackup(await file.text()));
    } catch (err) {
      setError(err instanceof Error ? err.message : '파일을 읽지 못했습니다.');
    }
    input.value = '';
  }

  return (
    <section>
      <h2 className="section-title">데이터 관리</h2>
      <p className="hint">
        {synced
          ? '기록을 파일로 따로 보관하거나, 보관한 파일로 되돌립니다.'
          : '기록은 이 기기의 브라우저 안에만 있습니다. 브라우저 데이터를 지우면 함께 사라지므로 가끔 내보내 두세요.'}
      </p>
      <div className="data-buttons">
        {data && (
          <button
            type="button"
            className="secondary"
            onClick={async () => (await exportFile(data, today)) && notify('파일로 내보냈습니다.')}
          >
            내보내기
          </button>
        )}
        <label className="secondary">
          가져오기
          <input type="file" accept="application/json,.json" onChange={choose} />
        </label>
      </div>
      {error && (
        <p className="error" role="alert">
          가져오지 못했습니다. {error} 기존 데이터는 그대로입니다.
        </p>
      )}
      {incoming && (
        <Dialog title="데이터 가져오기" onClose={() => setIncoming(null)}>
          <p>
            {data && `지금 이 기기에 있는 지출 ${data.expenses.length}건, 추가 수입 ${data.incomes.length}건과 예산 설정을 모두 지우고, `}
            파일의 지출 {incoming.expenses.length}건, 추가 수입 {incoming.incomes.length}건과 예산 설정으로 바꿉니다.
            {synced && ' 연결된 다른 기기에도 적용됩니다.'} 되돌릴 수 없습니다.
          </p>
          <button
            type="button"
            className="danger solid"
            onClick={async () => {
              const ok = await replace(incoming);
              setIncoming(null);
              if (ok) notify('데이터를 가져왔습니다.');
            }}
          >
            바꾸기
          </button>
        </Dialog>
      )}
    </section>
  );
}
