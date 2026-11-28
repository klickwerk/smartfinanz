import type { Ring } from '../types';
import { RING_COLOR } from './Glass';

export interface RingValue {
  ring: Ring;
  progress: number; // 0..1
}

/**
 * Die Zwiebel: Muss im Kern, Kann in der Mitte, Firma außen.
 * Voll = für diesen Monat alles bezahlt.
 */
export const RingStack = ({ values, size = 104, stroke = 11, center, label }: {
  values: RingValue[]; size?: number; stroke?: number; center?: React.ReactNode; label: string;
}) => {
  // Reihenfolge von außen nach innen: Firma, Kann, Muss
  const order: Ring[] = ['firma', 'kann', 'muss'];
  const gap = Math.round(stroke * 0.27);
  return (
    <div role="img" aria-label={label} className="relative flex-shrink-0" style={{ width: size, height: size }}>
      {order.map((ring, i) => {
        const v = values.find((x) => x.ring === ring);
        const inset = i * (stroke + gap);
        const d = size - inset * 2;
        const pct = Math.round(Math.max(0, Math.min(1, v?.progress ?? 0)) * 1000) / 10;
        const c = RING_COLOR[ring];
        const mask = `radial-gradient(farthest-side, transparent calc(100% - ${stroke}px), #000 calc(100% - ${stroke}px + 1px))`;
        return (
          <div key={ring} className="absolute rounded-full transition-[background] duration-700"
            style={{
              left: inset, top: inset, width: d, height: d,
              background: `conic-gradient(${c} 0 ${pct}%, ${c}33 ${pct}% 100%)`,
              WebkitMask: mask, mask,
              filter: `drop-shadow(0 0 6px ${c}88)`,
            }} />
        );
      })}
      {center && <div className="absolute inset-0 flex flex-col items-center justify-center text-center">{center}</div>}
    </div>
  );
};

/** Ein einzelner Ring, z. B. für Autonomie (grün) oder ein Ziel. */
export const SingleRing = ({ progress, color, size = 112, stroke = 13, center, label }: {
  progress: number; color: string; size?: number; stroke?: number; center?: React.ReactNode; label: string;
}) => {
  const pct = Math.round(Math.max(0, Math.min(1, progress)) * 1000) / 10;
  const mask = `radial-gradient(farthest-side, transparent calc(100% - ${stroke}px), #000 calc(100% - ${stroke}px + 1px))`;
  return (
    <div role="img" aria-label={label} className="relative flex-shrink-0" style={{ width: size, height: size }}>
      <div className="absolute inset-0 rounded-full" style={{ background: `conic-gradient(${color} 0 ${pct}%, ${color}33 ${pct}% 100%)`, WebkitMask: mask, mask, filter: `drop-shadow(0 0 6px ${color}88)` }} />
      {center && <div className="absolute inset-0 flex flex-col items-center justify-center text-center">{center}</div>}
    </div>
  );
};
