import type { ReactNode } from 'react';
import { won } from '../format';
import type { Entry } from '../logic/budget';

type Props = {
  entries: Entry[];
  title: (entry: Entry) => ReactNode;
  note: (entry: Entry) => ReactNode;
  onEdit: (entry: Entry) => void;
};

/** 누르면 수정 창이 열리는 지출·수입 목록 */
export function EntryRows({ entries, title, note, onEdit }: Props) {
  return (
    <ul className="rows">
      {entries.map((e) => (
        <li key={e.item.id}>
          <button type="button" className="expense" onClick={() => onEdit(e)}>
            <span>
              <span className="name">{title(e)}</span>
              {note(e) && <span className="memo">{note(e)}</span>}
            </span>
            {e.kind === 'income' ? (
              <strong className="income">+{won(e.item.amount)}</strong>
            ) : (
              <strong className="spent">{won(e.item.amount)}</strong>
            )}
          </button>
        </li>
      ))}
    </ul>
  );
}
