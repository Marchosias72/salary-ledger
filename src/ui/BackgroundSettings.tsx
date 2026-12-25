import { useState, type ChangeEvent, type CSSProperties } from 'react';
import type { BackgroundControl } from '../useBackground';

type Props = { control: BackgroundControl; notify: (text: string, undo?: () => void) => void };

export function BackgroundSettings({ control, notify }: Props) {
  const { background, url, save, choose } = control;
  const [error, setError] = useState<string | null>(null);
  const [working, setWorking] = useState(false);

  async function attempt(work: () => Promise<void>, failure: string) {
    setError(null);
    try {
      await work();
      return true;
    } catch {
      setError(failure);
      return false;
    }
  }

  async function pick(e: ChangeEvent<HTMLInputElement>) {
    const input = e.target;
    const file = input.files?.[0];
    if (!file) return;
    setWorking(true);
    await attempt(() => choose(file), '이 사진은 쓸 수 없습니다. 다른 사진을 골라 주세요.');
    setWorking(false);
    input.value = '';
  }

  async function remove() {
    const previous = background;
    if (await attempt(() => save(null), '배경을 지우지 못했습니다.')) {
      notify('배경 사진을 뺐습니다.', () => save(previous));
    }
  }

  return (
    <section>
      <h2 className="section-title">배경 사진</h2>
      <p className="hint">사진은 이 기기에만 저장됩니다. 동기화하거나 내보내지 않으니 기기마다 따로 고르세요.</p>
      {background && url && (
        <div className="photo-settings">
          <img src={url} alt="지금 배경 사진" />
          <label>
            <span className="field-label">사진 선명도</span>
            <input
              type="range"
              min={0}
              max={100}
              step={5}
              value={background.clarity}
              aria-valuetext={`${background.clarity}%`}
              style={{ '--fill': `${background.clarity}%` } as CSSProperties}
              onChange={(e) => {
                const clarity = Number(e.target.value);
                attempt(() => save({ ...background, clarity }), '저장하지 못했습니다.');
              }}
            />
          </label>
        </div>
      )}
      <div className="data-buttons">
        <label className="secondary">
          {working ? '준비하는 중' : background ? '사진 바꾸기' : '사진 고르기'}
          <input type="file" accept="image/*" disabled={working} onChange={pick} />
        </label>
        {background && (
          <button type="button" className="secondary" onClick={remove}>
            사진 빼기
          </button>
        )}
      </div>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}
