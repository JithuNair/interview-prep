import type { McqItem } from '../../lib/content';
import Markdown from '../Markdown';

interface Props {
  item: McqItem;
  picked: number[];
  onPick: (p: number[]) => void;
  locked?: boolean;
  reveal?: boolean;
}

export default function McqView({ item, picked, onPick, locked, reveal }: Props) {
  const multi = !!item.multi;
  const name = `mcq-${item.id}`;
  const toggle = (i: number) => {
    if (locked) return;
    if (multi) onPick(picked.includes(i) ? picked.filter((x) => x !== i) : [...picked, i].sort((a, b) => a - b));
    else onPick([i]);
  };
  return (
    <fieldset className="space-y-2">
      <legend className="mb-2 text-sm text-slate-600 dark:text-slate-300">
        {multi ? 'Select all that apply.' : 'Select one answer.'}
      </legend>
      {item.options.map((opt, i) => {
        const isPicked = picked.includes(i);
        const isRight = item.answer.includes(i);
        let tone = 'border-slate-300 dark:border-ink-600';
        if (reveal && isRight) tone = 'border-emerald-500 bg-emerald-500/10';
        else if (reveal && isPicked && !isRight) tone = 'border-rose-500 bg-rose-500/10';
        else if (isPicked) tone = 'border-emerald-500/70 bg-emerald-500/5';
        return (
          <label
            key={i}
            className={`flex cursor-pointer items-start gap-3 rounded-lg border p-3 transition-colors ${tone} ${locked ? 'cursor-default' : 'hover:border-emerald-500/60'}`}
          >
            <input
              type={multi ? 'checkbox' : 'radio'}
              name={name}
              className="mt-1 h-4 w-4 accent-emerald-600"
              checked={isPicked}
              disabled={locked}
              onChange={() => toggle(i)}
            />
            <span className="flex-1">
              <span className="sr-only">Option {String.fromCharCode(65 + i)}: </span>
              <Markdown className="[&>p]:my-0">{opt}</Markdown>
              {reveal && (isRight || isPicked) && (
                <span className={`mt-1 block text-xs font-medium ${isRight ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400'}`}>
                  {isRight ? (isPicked ? 'Correct, and you chose it' : 'Correct answer') : 'Your choice, not correct'}
                </span>
              )}
              {reveal && item.option_notes?.[i] && <span className="mt-1 block text-xs text-slate-500 dark:text-slate-400">{item.option_notes[i]}</span>}
            </span>
          </label>
        );
      })}
    </fieldset>
  );
}
