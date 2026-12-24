'use client';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { RotateCw } from 'lucide-react';
import {
  CABINET_VIEW,
  DRAWERS,
  drawerBySlug,
  drawerOutline,
  drawerView,
  project,
} from '@/lib/cabinet';
import { useReducedMotion } from '@/lib/motion-preference';
import { Link } from '@/lib/nav';
import { stage } from '@/lib/stage';
import type { CabinetScene } from '@/three/cabinet-scene';

// Starts downloading with the page itself instead of waiting for the first render.
const model = typeof window === 'undefined' ? null : import('@/three/cabinet-scene');
model?.catch(() => {});
const rest = () => new Promise((r) => setTimeout(r));
const OUTLINES = DRAWERS.map((d) => ({
  ...d,
  points: drawerOutline(d),
  target: drawerOutline(d, 0, 0.12),
}));
const STILL = { w: CABINET_VIEW.w * 1.25, h: CABINET_VIEW.h * 1.25 };

/** The cabinet. It stays mounted across every screen; CSS on `.slot` decides where it stands. */
export default function Stage({
  page,
  counts,
  painted,
  linkBase,
  bare,
  ready,
  onReady,
}: {
  page: string;
  counts: Map<string, number> | null;
  painted: Set<string>;
  linkBase: string;
  bare: boolean;
  /** The loading screen has gone. */
  ready: boolean;
  onReady: () => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const slot = useRef<HTMLDivElement>(null);
  const tip = useRef<HTMLDivElement>(null);
  const scene = useRef<CabinetScene | null>(null);
  const hovered = useRef<string | null>(null);
  const [mode, setMode] = useState<'loading' | 'live' | 'still'>('loading');
  const [focus, setFocus] = useState<string | null>(null);
  const [holding, setHolding] = useState(false);
  const reduced = useReducedMotion();
  const paintedRef = useRef(painted);
  paintedRef.current = painted;

  const push = useCallback(() => {
    const pose = stage.pose();
    setFocus(pose.focus);
    setHolding(!!pose.held && pose.held.lift > 0.9);
    const box = slot.current?.getBoundingClientRect();
    if (!scene.current || !box || !box.width) return;
    scene.current.update({
      slot: { x: box.left, y: box.top, w: box.width, h: box.height },
      painted: pose.painted ?? paintedRef.current,
      open: pose.open,
      focus: pose.focus,
      held: pose.held,
    });
  }, []);

  const hover = (slug: string | null, e?: React.PointerEvent) => {
    if (e?.pointerType === 'touch') return;
    hovered.current = slug;
    stage.set('hover', slug ? { open: { [slug]: 0.22 } } : null);
    const el = tip.current;
    if (!el) return;
    el.hidden = !slug;
    if (!slug) return;
    const n = counts?.get(slug) ?? 0;
    el.textContent =
      drawerBySlug.get(slug)!.name + (counts ? `, ${n || 'no'} ${n === 1 ? 'part' : 'parts'}` : '');
    const at = stage.point(slug);
    const box = slot.current!.getBoundingClientRect();
    const half = el.offsetWidth / 2;
    if (at)
      el.style.transform = `translate(${Math.max(box.left + half, Math.min(at.x, innerWidth - half - 8))}px, ${at.y}px) translate(-50%, -52px)`;
  };
  const hide = useRef(() => {});
  hide.current = () => tip.current && !tip.current.hidden && hover(null);
  useEffect(() => {
    let gone = false;
    let made: CabinetScene | null = null;
    const start = async () => {
      try {
        const { CabinetScene } = (await model)!;
        if (gone || !canvas.current) return;
        const { clientWidth, clientHeight } = canvas.current;
        made = new CabinetScene(canvas.current, true);
        made.setReduced(window.matchMedia('(prefers-reduced-motion: reduce)').matches);
        let since = performance.now();
        for (const _ of made.build()) {
          if (performance.now() - since < 12) continue;
          await rest();
          if (gone) return;
          since = performance.now();
        }
        made.resize(clientWidth, clientHeight);
        scene.current = made;
        push();
        await made.prepare();
        if (gone) return;
        setMode('live');
        // While nothing else is going on, model what is inside the drawers.
        for (const d of DRAWERS) {
          await new Promise<unknown>((r) =>
            'requestIdleCallback' in window ? requestIdleCallback(r) : setTimeout(r, 60),
          );
          if (gone) return;
          made.warm(d.slug);
        }
      } catch {
        // No WebGL, or too slow for it: the still picture and the coloured outlines carry on.
        if (gone) return;
        made?.dispose();
        scene.current = null;
        setMode('still');
      }
    };
    void start();
    const resize = () => {
      if (canvas.current)
        scene.current?.resize(canvas.current.clientWidth, canvas.current.clientHeight);
      push();
    };
    const lost = (e: Event) => {
      e.preventDefault();
      scene.current?.dispose();
      scene.current = null;
      setMode('still');
    };
    const el = canvas.current;
    el?.addEventListener('webglcontextlost', lost);
    window.addEventListener('resize', resize);
    const off = stage.subscribe(push);
    const scrolled = () => hide.current();
    window.addEventListener('scroll', scrolled, { passive: true });
    return () => {
      gone = true;
      off();
      window.removeEventListener('scroll', scrolled);
      window.removeEventListener('resize', resize);
      el?.removeEventListener('webglcontextlost', lost);
      made?.dispose();
      scene.current = null;
    };
  }, [push]);
  useEffect(() => {
    if (mode !== 'loading') onReady();
  }, [mode, onReady]);
  useEffect(() => scene.current?.setReduced(reduced), [reduced, mode]);
  useLayoutEffect(push, [push, page, painted]);
  useEffect(() => {
    stage.point = (slug) => {
      const d = drawerBySlug.get(slug);
      const box = slot.current?.getBoundingClientRect();
      if (!d || !box?.width) return null;
      const now = stage.pose().focus;
      const view = now ? drawerView(now) : CABINET_VIEW;
      const k = Math.min(box.width / view.w, box.height / view.h);
      const [px, py] = project(d.x, d.y, 1);
      return {
        x: box.left + box.width / 2 + (px - view.cx) * k,
        y: box.top + box.height / 2 - (py - view.cy) * k,
      };
    };
  }, []);

  const view = focus ? drawerView(focus) : CABINET_VIEW;
  const drag = useRef<number | null>(null);
  return (
    <div className="stage" data-page={page} data-mode={mode}>
      <canvas ref={canvas} aria-hidden="true" />
      <div className="slot" ref={slot}>
        <svg
          aria-hidden="true"
          viewBox={`${view.cx - view.w / 2} ${-(view.cy + view.h / 2)} ${view.w} ${view.h}`}
          onPointerLeave={() => hover(null)}
        >
          {(mode === 'still' || (ready && mode === 'loading')) && (
            <image
              href="/cabinet.webp"
              x={CABINET_VIEW.cx - STILL.w / 2}
              y={-(CABINET_VIEW.cy + STILL.h / 2)}
              width={STILL.w}
              height={STILL.h}
            />
          )}
          {OUTLINES.map((d) => (
            <Link
              key={d.slug}
              href={`${linkBase}/drawers/${d.slug}`}
              tabIndex={-1}
              onClick={() => hover(null)}
            >
              <polygon
                points={mode === 'live' ? d.target : d.points}
                onPointerMove={(e) => {
                  // Only a real movement counts, not the cabinet sliding under a resting pointer.
                  if ((e.movementX || e.movementY) && hovered.current !== d.slug) hover(d.slug, e);
                }}
                fill={mode !== 'live' && bare && !painted.has(d.slug) ? '#d2694b' : 'transparent'}
                data-here={mode === 'still' && focus === d.slug}
              />
            </Link>
          ))}
        </svg>
        {holding && mode === 'live' && (
          <>
            <div
              className="turner"
              onPointerDown={(e) => {
                drag.current = e.clientX;
                e.currentTarget.setPointerCapture(e.pointerId);
              }}
              onPointerMove={(e) => {
                if (drag.current === null) return;
                scene.current?.spin((e.clientX - drag.current) * 0.011, true);
                drag.current = e.clientX;
              }}
              onPointerUp={() => (drag.current = null)}
              onPointerCancel={() => (drag.current = null)}
            />
            <button
              className="turn button"
              aria-label="Turn the part"
              onClick={() => scene.current?.spin(Math.PI / 2)}
            >
              <RotateCw size={18} /> Turn
            </button>
          </>
        )}
      </div>
      <div className="tip" ref={tip} hidden aria-hidden="true" />
    </div>
  );
}
