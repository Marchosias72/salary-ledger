import { useState, type ChangeEvent, type CSSProperties } from 'react';
import type { Background } from '../storage';
import type { BackgroundControl } from '../useBackground';

type Props = { control: BackgroundControl; notify: (text: string, undo?: () => void) => void };

type AdjustProps = { label: string; min?: number; max: number; value: number; onChange: (value: number) => void };

function Adjust({ label, min = 0, max, value, onChange }: AdjustProps) {
  return (
    <label>
      <span className="field-label">
        {label} {value}%
      </span>
      <input
        type="range"
        min={min}
        max={max}
        step={5}
        value={value}
        aria-valuetext={`${value}%`}
        style={{ '--fill': `${((value - min) / (max - min)) * 100}%` } as CSSProperties}
        onChange={(e) => onChange(Number(e.target.value))}
      />
    </label>
  );
}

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

  const adjust = (change: Partial<Background>) =>
    attempt(() => save({ ...background!, ...change }), '저장하지 못했습니다.');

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
          <div>
            <Adjust
              label="첫 화면 사진 공간"
              max={60}
              value={background.space}
              onChange={(space) => adjust({ space })}
            />
            <Adjust
              label="사진 위아래 위치"
              min={-40}
              max={40}
              value={background.shift}
              onChange={(shift) => adjust({ shift })}
            />
            <Adjust label="글자판 투명도" max={80} value={background.clear} onChange={(clear) => adjust({ clear })} />
          </div>
        </div>
      )}
      {background && url && (
        <p className="hint">얼굴이 글자판에 가리면 사진 공간을 늘리거나 사진을 위로(왼쪽으로) 옮기세요.</p>
      )}
      {background && background.clear > 45 && (
        <p className="hint">글자가 잘 안 읽히면 글자판 투명도를 낮추세요.</p>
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
