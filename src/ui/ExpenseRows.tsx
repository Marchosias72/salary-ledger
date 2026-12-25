import type { ReactNode } from 'react';
import { won } from '../format';
import type { Expense } from '../logic/budget';

type Props = {
  expenses: Expense[];
  title: (expense: Expense) => ReactNode;
  note: (expense: Expense) => ReactNode;
  onEdit: (expense: Expense) => void;
};

/** 누르면 수정 창이 열리는 지출 목록 */
export function ExpenseRows({ expenses, title, note, onEdit }: Props) {
  return (
    <ul className="rows">
      {expenses.map((e) => (
        <li key={e.id}>
          <button type="button" className="expense" onClick={() => onEdit(e)}>
            <span>
              <span className="name">{title(e)}</span>
              {note(e) && <span className="memo">{note(e)}</span>}
            </span>
            <strong>{won(e.amount)}</strong>
          </button>
        </li>
      ))}
    </ul>
  );
}
