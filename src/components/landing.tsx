'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Search } from 'lucide-react';
import { DRAWERS, slugByName } from '@/lib/cabinet';
import { demoItems } from '@/lib/demo';
import { searchParts } from '@/lib/inventory';
import { Link, go } from '@/lib/nav';
import { stage } from '@/lib/stage';
import { TroveMark } from './brand';

const clamp = (v: number) => Math.min(1, Math.max(0, v));
const write = (el: HTMLElement, text: string) => {
  if (el.textContent !== text) el.textContent = text;
};
const ID = 'ESP32-WROOM-32';
const FILED = new Set(DRAWERS.map((d) => d.slug));
const NOT_FILED = new Set([...FILED].filter((s) => s !== 'development-boards'));

export default function Landing() {
  const parts = useMemo(demoItems, []);
  const [q, setQ] = useState('');
  const found = useMemo(() => (q.trim() ? searchParts(parts, q).slice(0, 4) : []), [parts, q]);
  const pulled = [...new Set(found.map((p) => slugByName.get(p.group)!))].join();
  const file = useRef<HTMLElement>(null);
  const take = useRef<HTMLElement>(null);
  const typed = useRef<HTMLParagraphElement>(null);
  const count = useRef<HTMLParagraphElement>(null);

  useEffect(() => {
    let queued = 0;
    const read = () => {
      queued = 0;
      if (!file.current || !take.current || !typed.current || !count.current) return;
      const vh = window.innerHeight;
      // `at` runs 0 to 1 while a scene holds still; `near` turns on as it slides into place.
      const track = (el: HTMLElement) => {
        const box = el.getBoundingClientRect();
        const at = -box.top / (box.height - vh);
        return { at: clamp(at), near: box.top < vh * 0.55 && box.bottom > vh * 0.45 };
      };
      const a = track(file.current!);
      const b = track(take.current!);
      const letters = Math.round(clamp(a.at / 0.4) * ID.length);
      write(typed.current, ID.slice(0, letters) || '\u00a0');
      write(count.current, String(b.at < 0.35 ? 14 : b.at < 0.6 ? 13 : 12));
      if (a.near) {
        const lift = 1 - clamp((a.at - 0.42) / 0.4);
        const slug = 'development-boards';
        stage.set('screen', {
          focus: slug,
          open: { [slug]: a.at > 0.9 ? 0 : 1 },
          held: { drawer: slug, key: 'development-boards:0', lift },
          painted: lift < 0.25 ? FILED : NOT_FILED,
        });
      } else if (b.near) {
        const slug = 'amplifiers';
        stage.set('screen', {
          focus: slug,
          open: { [slug]: 1 },
          held: { drawer: slug, key: 'amplifiers:0', lift: clamp(b.at / 0.6) },
        });
      } else
        stage.set('screen', {
          open:
            window.scrollY < vh / 2
              ? Object.fromEntries(
                  pulled
                    .split(',')
                    .filter(Boolean)
                    .map((s) => [s, 0.7]),
                )
              : {},
        });
    };
    const queue = () => (queued ||= requestAnimationFrame(read));
    read();
    window.addEventListener('scroll', queue, { passive: true });
    window.addEventListener('resize', queue);
    return () => {
      cancelAnimationFrame(queued);
      window.removeEventListener('scroll', queue);
      window.removeEventListener('resize', queue);
      stage.set('screen', null);
    };
  }, [pulled]);

  return (
    <div className="landing">
      <section className="hero">
        <div>
          <h1>
            <span>Every electronic </span>
            <span>part you own, </span>
            <span>one drawer away.</span>
          </h1>
          <form
            role="search"
            className="search big"
            onSubmit={(e) => {
              e.preventDefault();
              go(
                found.length === 1
                  ? `/demo/parts/${found[0].id}`
                  : `/demo${q ? `?q=${encodeURIComponent(q)}` : ''}`,
              );
            }}
          >
            <Search size={24} aria-hidden="true" />
            <input
              aria-label="Search the demo parts"
              placeholder="Try a part ID"
              autoComplete="off"
              spellCheck={false}
              value={q}
              maxLength={100}
              onChange={(e) => setQ(e.target.value)}
              onKeyDown={(e) => e.key === 'Escape' && setQ('')}
            />
          </form>
          <div className="finds" aria-live="polite">
            {found.length ? (
              found.map((p) => (
                <Link key={p.id} href={`/demo/parts/${p.id}`} className="find">
                  <img src={p.photo} alt="" width={56} height={56} />
                  <b className="id">{p.partId}</b>
                  <span>{p.group}</span>
                  <strong>{p.quantity}</strong>
                </Link>
              ))
            ) : q ? (
              <p>Not in the demo. Your own cabinet takes any ID.</p>
            ) : (
              ['NE555', 'SG90', 'BME280'].map((id) => (
                <button key={id} className="chip id" onClick={() => setQ(id)}>
                  {id}
                </button>
              ))
            )}
          </div>
          <div className="row">
            <Link className="button primary large" href="/demo">
              Open the demo
            </Link>
            <Link className="button large" href="/register">
              Create account
            </Link>
          </div>
        </div>
      </section>
      <section className="story" ref={file}>
        <div>
          <div className="panel">
            <h2>Type the ID and it files itself.</h2>
            <p className="typed id" ref={typed} />
          </div>
        </div>
      </section>
      <section className="story" ref={take}>
        <div>
          <div className="panel">
            <h2>Take two and the count drops.</h2>
            <p className="big-count" ref={count}>
              14
            </p>
          </div>
        </div>
      </section>
      <section className="wall">
        <h2>Pick any drawer.</h2>
        <PosterGrid base="/demo" />
      </section>
      <footer className="foot">
        <h2>Start with an empty cabinet.</h2>
        <Link className="button large" href="/register">
          Create account
        </Link>
        <div className="foot-row">
          <span className="brand">
            <TroveMark size={36} />
            <span>treasuretrove</span>
          </span>
          <a href="https://github.com/dakiemdarktharr/treasuretrove">Source on GitHub</a>
        </div>
      </footer>
    </div>
  );
}
export function PosterGrid({
  base,
  slugs,
  counts,
}: {
  base: string;
  slugs?: Set<string>;
  counts?: Map<string, number>;
}) {
  return (
    <ul className="posters">
      {DRAWERS.filter((d) => !slugs || slugs.has(d.slug)).map((d) => (
        <li key={d.slug}>
          <Link
            href={`${base}/drawers/${d.slug}`}
            data-empty={counts ? !counts.get(d.slug) : undefined}
            onPointerEnter={(e) =>
              counts && e.pointerType !== 'touch' && stage.set('hover', { open: { [d.slug]: 0.6 } })
            }
            onPointerLeave={() => counts && stage.set('hover', null)}
          >
            <span className="poster">
              <img src={`/posters/${d.slug}.webp`} alt="" width={360} height={360} loading="lazy" />
            </span>
            <span className="poster-name">
              {d.name}
              {counts && <b>{counts.get(d.slug) ?? 0}</b>}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
