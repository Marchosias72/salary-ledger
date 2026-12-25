import { useState } from 'react';
import type { CarryChoice } from '../logic/carry';
import { MoneyInput } from './MoneyInput';

type Props = {
  month: string;
  /** 기록으로 계산한 남은 돈 */
  amount: number;
  onChoose: (choice: CarryChoice, amount: number) => void;
};

const CHOICES: [CarryChoice, string][] = [
  ['savings', '저축'],
  ['reserve', '예비비'],
  ['keep', '그대로'],
];

/** 월급날부터 고를 때까지 첫 화면에 나오는, 지난달 남은 돈을 넘기는 칸 */
export function CarryOver({ month, amount, onChoose }: Props) {
  const [value, setValue] = useState<number | null>(amount);
  const name = `${Number(month.slice(5))}월`;
  return (
    <section className="carry" aria-label="지난달 남은 돈">
      <div className="line">
        <h2>{name}에 남은 돈</h2>
        <span className="money-field">
          <MoneyInput value={value} onChange={setValue} aria-label={`${name}에 남은 돈`} />
          <span aria-hidden="true">원</span>
        </span>
      </div>
      <p className="hint">적은 기록으로 계산한 금액입니다. 통장에 남은 돈과 다르면 고쳐 주세요.</p>
      <div className="data-buttons">
        {CHOICES.map(([choice, label]) => (
          <button
            key={choice}
            type="button"
            className="secondary"
            disabled={choice !== 'keep' && !value}
            onClick={() => onChoose(choice, value ?? 0)}
          >
            {label}
          </button>
        ))}
      </div>
      <p className="hint">저축이나 예비비를 고르면 이번 달에 더하고, 그대로를 고르면 {name} 기록에만 남깁니다.</p>
    </section>
  );
}
