'use client';
import { useCallback, useEffect, useState } from 'react';
import { TroveMark } from './brand';

const SHOW = 2000;
const GIVE_UP = 8000;
type Phase = 'first' | 'inert' | 'done';

/** The first visit shows the loading screen for two seconds, or longer while the cabinet is not ready. */
export function useLoading(): [Phase, () => void] {
  const [phase, setPhase] = useState<Phase>('first');
  const [ready, setReady] = useState(false);
  useEffect(() => {
    setPhase((now) => (now === 'first' ? 'inert' : now));
    const timer = setTimeout(() => setPhase('done'), GIVE_UP);
    return () => clearTimeout(timer);
  }, []);
  useEffect(() => {
    if (!ready) return;
    let seen = false;
    try {
      seen = !!sessionStorage.getItem('tt-loaded');
      sessionStorage.setItem('tt-loaded', '1');
    } catch {
      // Storage is blocked: show it again, no harm done.
    }
    const painted = performance.getEntriesByName('first-contentful-paint')[0]?.startTime ?? 0;
    const left = seen ? 0 : painted + SHOW - performance.now();
    const timer = setTimeout(() => setPhase('done'), Math.max(0, left));
    return () => clearTimeout(timer);
  }, [ready]);
  useEffect(() => {
    if (phase === 'done')
      document.querySelector<HTMLElement>('[autofocus]')?.focus({ preventScroll: true });
  }, [phase]);
  return [phase, useCallback(() => setReady(true), [])];
}

// The eight marks of the cabinet's drawers: front, then the shapes on it.
const [INK, RED, CREAM, BUTTER, LILAC, SAGE] = [
  '#292a24',
  '#c65336',
  '#fcfaf3',
  '#ebca68',
  '#cdbedf',
  '#c4d6b0',
];
const FRONTS: [string, (c: string[]) => React.ReactNode, string[]][] = [
  [
    BUTTER,
    ([a, b]) => (
      <>
        <circle cx="32" cy="40" r="22" fill={a} />
        <circle cx="32" cy="40" r="9" fill={b} />
      </>
    ),
    [INK, RED],
  ],
  [LILAC, ([a]) => <path d="M10 62V18a44 44 0 0 1 44 44Z" fill={a} />, [RED]],
  [
    INK,
    ([a, b, c]) => (
      <>
        <path d="M10 18h11v44H10z" fill={a} />
        <path d="M26 28h11v34H26z" fill={b} />
        <path d="M42 39h11v23H42z" fill={c} />
      </>
    ),
    [BUTTER, CREAM, SAGE],
  ],
  [
    SAGE,
    ([a, b]) => (
      <>
        <path d="M10 18v44h44Z" fill={a} />
        <circle cx="43" cy="28" r="8" fill={b} />
      </>
    ),
    [INK, RED],
  ],
  [
    CREAM,
    ([a, b]) => (
      <>
        <path d="M10 48a22 22 0 0 1 44 0Z" fill={a} />
        <path d="M10 53h44v7H10z" fill={b} />
      </>
    ),
    [RED, INK],
  ],
  [
    INK,
    ([a, b]) => (
      <>
        <path d="M10 18h22v22H10z" fill={a} />
        <path d="M32 40h22v22H32z" fill={b} />
      </>
    ),
    [SAGE, BUTTER],
  ],
  [
    BUTTER,
    ([a]) => <circle cx="32" cy="40" r="16" fill="none" stroke={a} strokeWidth="11" />,
    [RED],
  ],
  [
    LILAC,
    ([a, b]) => (
      <>
        <path d="M32 18a22 22 0 0 0 0 44Z" fill={a} />
        <path d="M32 18a22 22 0 0 1 0 44Z" fill={b} />
      </>
    ),
    [INK, CREAM],
  ],
];
const Front = ({ i, bare }: { i: number; bare?: boolean }) => {
  const [front, draw, colors] = FRONTS[i];
  return (
    <svg viewBox="0 0 104 80" className={bare ? undefined : 'fill'}>
      <rect width="104" height="80" fill={bare ? '#d2694b' : front} />
      {draw(bare ? ['#a94429', '#a94429', '#a94429'] : colors)}
      <circle cx="82" cy="40" r="9" fill={bare ? '#a94429' : RED} stroke={INK} strokeWidth="3" />
    </svg>
  );
};

/** Empty drawers fill up one by one. Only CSS moves here, so it runs smoothly while the cabinet is built. */
export default function Loader({ on }: { on: Phase }) {
  const [gone, setGone] = useState(false);
  useEffect(() => {
    if (on !== 'done') return;
    const timer = setTimeout(() => setGone(true), 700);
    return () => clearTimeout(timer);
  }, [on]);
  if (gone) return null;
  return (
    <div
      className="loader"
      data-on={on !== 'done'}
      role="status"
      aria-label="Loading TreasureTrove"
    >
      <noscript>
        <style>{'.loader{display:none}'}</style>
      </noscript>
      <div className="loader-case" aria-hidden="true">
        {FRONTS.map((_, i) => (
          <span key={i} style={{ '--i': i } as React.CSSProperties}>
            <Front i={i} bare />
            <Front i={i} />
          </span>
        ))}
      </div>
      <span className="brand" aria-hidden="true">
        <TroveMark size={36} />
        <span>treasuretrove</span>
      </span>
    </div>
  );
}
