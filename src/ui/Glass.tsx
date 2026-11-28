import { ReactNode, useEffect } from 'react';
import type { Ring } from '../types';
import { IconChevronRight } from './icons';

const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ');

export const RING_COLOR: Record<Ring, string> = { muss: '#9B87F5', kann: '#6EE7C8', firma: '#F6CF7A' };
export const RING_TEXT: Record<Ring, string> = { muss: 'text-muss-light', kann: 'text-kann-light', firma: 'text-firma-light' };
export const RING_LABEL: Record<Ring, string> = { muss: 'Muss', kann: 'Kann', firma: 'Firma' };

/** Glas-Karte: die Grundfläche fast jedes Elements. */
export const Card = ({ children, className, as: As = 'div', ...rest }: {
  children: ReactNode; className?: string; as?: 'div' | 'section' | 'button';
} & React.HTMLAttributes<HTMLElement>) => (
  <As className={cx('glass rounded-[22px]', className)} {...rest}>{children}</As>
);

export const Dot = ({ color, size = 8 }: { color: string; size?: number }) => (
  <span className="inline-block rounded-full flex-shrink-0" style={{ width: size, height: size, background: color, boxShadow: `0 0 8px ${color}` }} />
);

export const Divider = ({ inset = 16 }: { inset?: number }) => (
  <div className="h-px bg-white/[.08]" style={{ marginLeft: inset }} />
);

export const Pill = ({ children, tone = 'neutral', className }: {
  children: ReactNode; tone?: 'neutral' | 'plus' | 'ai' | 'topf'; className?: string;
}) => {
  const tones = {
    neutral: 'bg-white/10 text-ink',
    plus: 'bg-[rgba(48,209,88,.18)] text-plus',
    ai: 'bg-[rgba(191,90,242,.18)] text-[#D7A8FF]',
    topf: 'bg-[rgba(255,214,10,.18)] text-topf',
  };
  return <span className={cx('inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-bold', tones[tone], className)}>{children}</span>;
};

/** Segment-Umschalter (iOS-Stil) mit echten Buttons. */
export function Segmented<T extends string>({ options, value, onChange, label }: {
  options: { value: T; label: ReactNode }[]; value: T; onChange: (v: T) => void; label: string;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="glass rounded-full p-1 grid" style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button key={o.value} type="button" role="radio" aria-checked={on} onClick={() => onChange(o.value)}
            className={cx('min-h-[36px] rounded-full text-sm font-semibold flex items-center justify-center gap-1.5 transition-colors',
              on ? 'bg-white/20 text-white shadow-[inset_0_1px_0_rgba(255,255,255,.25)]' : 'text-ink-soft hover:text-white')}>
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

/** Zeile in einer Glas-Liste; mit onClick als Button. */
export const Row = ({ children, onClick, chevron, className }: {
  children: ReactNode; onClick?: () => void; chevron?: boolean; className?: string;
}) => {
  const inner = (
    <>
      {children}
      {chevron && <IconChevronRight className="text-ink-faint flex-shrink-0" />}
    </>
  );
  const base = cx('w-full flex items-center gap-3 px-4 py-2.5 text-left', className);
  return onClick ? <button type="button" onClick={onClick} className={cx(base, 'hover:bg-white/[.04] transition-colors')}>{inner}</button> : <div className={base}>{inner}</div>;
};

export const Toggle = ({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) => (
  <button type="button" role="switch" aria-checked={checked} aria-label={label} onClick={() => onChange(!checked)}
    className={cx('relative w-[51px] h-[31px] rounded-full transition-colors flex-shrink-0', checked ? 'bg-[#30D158]' : 'bg-white/[.16]')}>
    <span className={cx('absolute top-[2px] w-[27px] h-[27px] rounded-full bg-white shadow transition-[left]', checked ? 'left-[22px]' : 'left-[2px]')} />
  </button>
);

export const PrimaryButton = ({ children, className, ...rest }: React.ButtonHTMLAttributes<HTMLButtonElement>) => (
  <button {...rest} className={cx('min-h-[50px] rounded-2xl bg-white/95 text-black font-bold text-[16px] px-5 shadow-[0_10px_30px_rgba(0,0,0,.4)] active:scale-[.98] transition disabled:opacity-50', className)}>
    {children}
  </button>
);

export const ScreenTitle = ({ eyebrow, title, right }: { eyebrow: string; title: string; right?: ReactNode }) => (
  <div className="flex items-end justify-between gap-3">
    <div>
      <div className="text-[13px] font-semibold text-ink-muted">{eyebrow}</div>
      <h1 className="text-[34px] font-extrabold tracking-[-.03em] leading-tight">{title}</h1>
    </div>
    {right}
  </div>
);

/** Bottom-Sheet am Handy, zentrierter Dialog ab Tablet. */
export const Sheet = ({ open, onClose, title, children, actions }: {
  open: boolean; onClose: () => void; title: string; children: ReactNode; actions?: ReactNode;
}) => {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end tab:items-center justify-center">
      <button type="button" aria-label="Schließen" onClick={onClose} className="absolute inset-0 bg-black/60 backdrop-blur-sm" />
      <div role="dialog" aria-modal="true" aria-label={title}
        className="relative w-full tab:max-w-[480px] max-h-[92vh] overflow-y-auto rounded-t-[28px] tab:rounded-[28px] bg-[#111114]/95 border border-white/[.14] shadow-[inset_0_1px_0_rgba(255,255,255,.18)] px-[18px] pt-3 pb-[max(20px,env(safe-area-inset-bottom))] animate-slide-up tab:animate-scale-in">
        <div className="w-9 h-[5px] rounded-full bg-white/30 mx-auto mb-2 tab:hidden" />
        <div className="flex items-center justify-between min-h-[44px]">
          <button type="button" onClick={onClose} className="text-link text-[16px] min-h-[44px] pr-2">Abbrechen</button>
          <div className="text-[16px] font-bold">{title}</div>
          <div className="min-w-[72px] flex justify-end">{actions}</div>
        </div>
        <div className="mt-2 flex flex-col gap-4">{children}</div>
      </div>
    </div>
  );
};

export const FieldLabel = ({ children }: { children: ReactNode }) => (
  <span className="block text-sm font-semibold text-ink-muted mx-1 mb-1.5">{children}</span>
);

export const EmptyHint = ({ title, text, action }: { title: string; text: string; action?: ReactNode }) => (
  <Card className="p-5 text-center flex flex-col items-center gap-2">
    <div className="text-[17px] font-bold">{title}</div>
    <div className="text-sm text-ink-muted max-w-[300px]">{text}</div>
    {action}
  </Card>
);
