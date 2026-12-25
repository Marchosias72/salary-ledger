import { useEffect, useLayoutEffect, useRef, useState, type InputHTMLAttributes } from 'react';
import { comma } from '../format';

const MAX_DIGITS = 10;

type Props = {
  value: number | null;
  onChange: (value: number | null) => void;
} & Omit<InputHTMLAttributes<HTMLInputElement>, 'value' | 'onChange' | 'type'>;

/** 쉼표를 넣어 보여주는 원 단위 입력 칸 */
export function MoneyInput({ value, onChange, ...rest }: Props) {
  const ref = useRef<HTMLInputElement>(null);
  /** 커서 오른쪽에 있는 숫자 개수. 쉼표가 바뀌어도 커서 위치를 지킨다. */
  const digitsAfter = useRef<number | null>(null);
  const text = value === null ? '' : comma(value);

  useLayoutEffect(() => {
    const input = ref.current;
    if (!input || digitsAfter.current === null) return;
    let position = text.length;
    for (let left = digitsAfter.current; left > 0 && position > 0; position--) {
      if (/\d/.test(text[position - 1])) left--;
    }
    input.setSelectionRange(position, position);
    digitsAfter.current = null;
  });

  return (
    <input
      {...rest}
      ref={ref}
      type="text"
      inputMode="numeric"
      autoComplete="off"
      value={text}
      onChange={(e) => {
        const { value: raw, selectionStart } = e.target;
        const digits = raw.replace(/\D/g, '').slice(0, MAX_DIGITS);
        digitsAfter.current = raw.slice(selectionStart ?? raw.length).replace(/\D/g, '').length;
        onChange(digits === '' ? null : Number(digits));
      }}
    />
  );
}

type FieldProps = { value: number; onCommit: (value: number) => void; label: string; id?: string };

/** 입력을 마치면(칸을 벗어나거나 Enter) 저장하는 금액 칸 */
export function MoneyField({ value, onCommit, label, id }: FieldProps) {
  const [draft, setDraft] = useState<number | null>(value);
  useEffect(() => setDraft(value), [value]);
  return (
    <span className="money-field">
      <MoneyInput
        id={id}
        aria-label={label}
        value={draft}
        onChange={setDraft}
        onFocus={(e) => e.target.select()}
        onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
        onBlur={() => {
          const next = draft ?? 0;
          setDraft(next);
          if (next !== value) onCommit(next);
        }}
      />
      <span aria-hidden="true">원</span>
    </span>
  );
}
