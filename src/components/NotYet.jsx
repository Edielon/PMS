/* PMS — "Not working yet" tag for planned or simulated features (design §7.3). */
import { Btn, Icon } from './ui';

const DEFAULT_NOTE = 'Planned. Not built in this version.';

export function NotYet({ note = DEFAULT_NOTE }) {
  return (
    <span
      className="inline-flex items-center gap-1 rounded-md border border-orange-200 bg-cstl px-1.5 py-0.5 text-[11px] font-semibold text-orange-800 whitespace-nowrap"
      title={note}
    >
      <Icon n="Construction" s={12} />
      Not working yet
      <span className="sr-only">: {note}</span>
    </span>
  );
}

/** A disabled button that says it doesn't work yet. */
export function NotYetButton({ children, note = DEFAULT_NOTE, icon, size = 'sm' }) {
  return (
    <span className="inline-flex items-center gap-1.5" title={note}>
      <Btn size={size} icon={icon} disabled aria-disabled="true" className="opacity-60 cursor-not-allowed">
        {children}
      </Btn>
      <NotYet note={note} />
    </span>
  );
}
