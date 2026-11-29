// Strich-Icons des Design Renew (24er Raster, currentColor)
type P = { size?: number; className?: string; strokeWidth?: number };
const S = ({ size = 22, className, strokeWidth = 1.9, children }: P & { children: React.ReactNode }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth}
    strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className={className}>
    {children}
  </svg>
);

export const IconHome = (p: P) => <S {...p}><path d="M3 11 12 4l9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" /></S>;
export const IconRings = (p: P) => <S {...p}><circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="5" /></S>;
export const IconCalendar = (p: P) => <S {...p}><rect x="3.5" y="5" width="17" height="15" rx="3" /><path d="M3.5 10h17M8 3v4M16 3v4" /></S>;
export const IconGoal = (p: P) => <S {...p}><path d="M12 21s-7-4.4-7-10a7 7 0 0 1 14 0c0 5.6-7 10-7 10z" /><circle cx="12" cy="11" r="2.5" /></S>;
export const IconUser = (p: P) => <S {...p}><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></S>;
export const IconPlus = (p: P) => <S strokeWidth={2.6} {...p}><path d="M12 5v14M5 12h14" /></S>;
export const IconCheck = (p: P) => <S strokeWidth={3} {...p}><path d="M20 6 9 17l-5-5" /></S>;
export const IconChevronRight = (p: P) => <S strokeWidth={2.4} size={16} {...p}><path d="m9 6 6 6-6 6" /></S>;
export const IconChevronLeft = (p: P) => <S strokeWidth={2.4} size={18} {...p}><path d="m15 6-6 6 6 6" /></S>;
export const IconUndo = (p: P) => <S strokeWidth={2.2} {...p}><path d="M9 14 4 9l5-5" /><path d="M4 9h10a6 6 0 0 1 0 12h-3" /></S>;
export const IconTrash = (p: P) => <S {...p}><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13" /></S>;
export const IconYears = (p: P) => <S {...p}><path d="M4 20V10M10 20V4M16 20v-7M22 20H2" /></S>;
export const IconBriefcase = (p: P) => <S {...p}><rect x="3" y="7" width="18" height="13" rx="2.5" /><path d="M9 7V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2M3 13h18" /></S>;
export const IconPots = (p: P) => <S {...p}><rect x="3.5" y="9" width="7" height="11" rx="2" /><rect x="13.5" y="5" width="7" height="15" rx="2" /></S>;
export const IconPot = (p: P) => <S strokeWidth={2} {...p}><path d="M5 8h14l-1 12H6z" /><path d="M9 8V6a3 3 0 0 1 6 0v2" /></S>;
export const IconLogout = (p: P) => <S {...p}><path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 17l-5-5 5-5M5 12h11" /></S>;
export const IconSparkle = ({ size = 16, className }: P) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={className}>
    <path d="M12 2l1.8 5.2L19 9l-5.2 1.8L12 16l-1.8-5.2L5 9l5.2-1.8zM19 14l.9 2.6 2.6.9-2.6.9L19 21l-.9-2.6-2.6-.9 2.6-.9z" />
  </svg>
);
