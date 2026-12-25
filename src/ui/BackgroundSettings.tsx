import { useEffect, useState, type ChangeEvent, type CSSProperties } from 'react';
import { BACKGROUND_SLOTS, type Background, type BackgroundSlot } from '../storage';
import type { BackgroundControl } from '../useBackground';

type AdjustProps = { label: string; value: number; onChange: (value: number) => void };

function Adjust({ label, value, onChange }: AdjustProps) {
  return (
    <label>
      <span className="field-label">
        {label} {value}%
      </span>
      <input
        type="range"
        min={0}
        max={100}
        step={5}
        value={value}
        aria-valuetext={`${value}%`}
        style={{ '--fill': `${value}%` } as CSSProperties}
        onChange={(e) => onChange(Number(e.target.value))}
      />
    </label>
  );
}

const SLOT_NAMES: Record<BackgroundSlot, string> = {
  common: '공통',
  home: '이번 달',
  history: '내역',
  analysis: '분석',
  settings: '설정',
};

type Props = { control: BackgroundControl; notify: (text: string, undo?: () => void) => void };

export function BackgroundSettings({ control, notify }: Props) {
  const { saved, urlOf, setPreview, save, choose } = control;
  const [slot, setSlot] = useState<BackgroundSlot>('common');
  const [error, setError] = useState<string | null>(null);
  const [working, setWorking] = useState(false);
  const background = saved[slot];
  const name = SLOT_NAMES[slot];

  // 설정을 떠나면 미리보기를 끝낸다.
  useEffect(() => () => setPreview(null), [setPreview]);

  async function attempt(work: () => Promise<void>, failure: string) {
    setError(null);
    setPreview(slot);
    try {
      await work();
      return true;
    } catch {
      setError(failure);
      return false;
    }
  }

  const adjust = (change: Partial<Background>) =>
    attempt(() => save(slot, { ...background!, ...change }), '저장하지 못했습니다.');

  async function pick(e: ChangeEvent<HTMLInputElement>) {
    const input = e.target;
    const file = input.files?.[0];
    if (!file) return;
    setWorking(true);
    await attempt(() => choose(slot, file), '이 사진은 쓸 수 없습니다. 다른 사진을 골라 주세요.');
    setWorking(false);
    input.value = '';
  }

  async function remove() {
    if (!background) return;
    if (await attempt(() => save(slot, null), '배경을 지우지 못했습니다.')) {
      notify(`${name} 배경 사진을 뺐습니다.`, () => save(slot, background));
    }
  }

  let status = '투명도를 올리면 사진이 더 잘 보이고, 내리면 글자가 더 잘 읽힙니다.';
  if (!background && slot === 'common') status = '화면마다 따로 고르지 않으면 이 사진을 씁니다.';
  else if (!background) {
    status = saved.common
      ? `${name} 화면은 지금 공통 사진을 쓰고 있습니다.`
      : `${name} 화면에는 아직 배경 사진이 없습니다.`;
  }

  return (
    <section>
      <h2 className="section-title">배경 사진</h2>
      <p className="hint">
        사진을 깔 화면을 고르세요. 고른 화면의 배경이 여기에 미리 보입니다. 사진은 이 기기에만 저장되며 동기화하지
        않습니다.
      </p>
      <div className="chips" role="radiogroup" aria-label="배경을 바꿀 화면">
        {BACKGROUND_SLOTS.map((s) => (
          <label key={s} className="chip">
            <input
              type="radio"
              name="background-slot"
              checked={s === slot}
              onChange={() => {
                setSlot(s);
                setPreview(s);
                setError(null);
              }}
            />
            <span>{SLOT_NAMES[s]}</span>
          </label>
        ))}
      </div>
      {background && (
        <div className="photo-settings">
          <img src={urlOf(background)} alt={`${name} 배경 사진`} />
          <div>
            <Adjust
              label="글자판 투명도"
              value={background.transparency}
              onChange={(transparency) => adjust({ transparency })}
            />
            <Adjust label="사진 위치" value={background.position} onChange={(position) => adjust({ position })} />
          </div>
        </div>
      )}
      <p className="hint">{status}</p>
      <div className="data-buttons">
        <label className="secondary">
          {working ? '준비하는 중' : background ? '사진 바꾸기' : `${name} 사진 고르기`}
          <input type="file" accept="image/*" disabled={working} onChange={pick} />
        </label>
        {background && (
          <button type="button" className="secondary" onClick={remove}>
            {slot !== 'common' && saved.common ? '공통 사진 쓰기' : '사진 빼기'}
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
