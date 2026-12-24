'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, LayoutGrid, List, Minus, Plus } from 'lucide-react';
import { DRAWERS, drawerBySlug, slugByName } from '@/lib/cabinet';
import { FAMILIES } from '@/lib/inventory';
import { Link } from '@/lib/nav';
import { stage } from '@/lib/stage';
import type { Item, Store } from '@/lib/store';
import type { Actions } from './app';
import { PosterGrid } from './landing';

export type ScreenProps = { store: Store; base: string; actions: Actions };
export type Prefs = { stock: 'all' | 'in' | 'out'; sort: 'id' | 'most' | 'recent' };
const number = (n: number) => n.toLocaleString('en');
const plural = (n: number, one: string, many = one + 's') => `${number(n)} ${n === 1 ? one : many}`;

export function Home({
  store,
  base,
  actions,
  q,
  found,
  prefs,
  setPrefs,
}: ScreenProps & { q: string; found: Item[] | null; prefs: Prefs; setPrefs: (p: Prefs) => void }) {
  const { items, loading, error } = store;
  const { stock, sort } = prefs;
  const [view, setView] = useState<'grid' | 'list'>('grid');
  useEffect(() => {
    if (localStorage.getItem('tt-view') === 'list') setView('list');
  }, []);
  const shown = useMemo(() => {
    const list = (found ?? items).filter(
      (p) => stock === 'all' || (stock === 'in') === p.quantity > 0,
    );
    // Search results are already in order of match.
    if (found && sort === 'id') return list;
    return [...list].sort((a, b) =>
      sort === 'most'
        ? b.quantity - a.quantity
        : sort === 'recent'
          ? b.updatedAt.localeCompare(a.updatedAt)
          : a.partId.localeCompare(b.partId, 'en', { numeric: true }),
    );
  }, [found, items, stock, sort]);
  const pieces = items.reduce((sum, p) => sum + p.quantity, 0);
  if (loading) return <Sheet title="Opening the cabinet" busy />;
  if (error && !items.length)
    return (
      <Sheet title="The cabinet would not open.">
        <p role="alert">{error}</p>
        <button className="button primary" onClick={() => void store.load()}>
          Try again
        </button>
      </Sheet>
    );
  if (!items.length)
    return (
      <Sheet title="The cabinet is empty.">
        <Link className="button primary large" href={`${base}/new`}>
          Add a part
        </Link>
      </Sheet>
    );
  if (found && !found.length)
    return (
      <Sheet title={`Nothing matches “${q}”.`}>
        <Link className="button primary large" href={`${base}/new?id=${encodeURIComponent(q)}`}>
          <Plus size={20} /> Add {q.length > 24 ? 'it' : q}
        </Link>
      </Sheet>
    );
  return (
    <Sheet
      title={
        found
          ? `${plural(found.length, 'part')} for “${q}”`
          : `${plural(items.length, 'part')}, ${plural(pieces, 'piece')}`
      }
    >
      <div className="tools">
        <div className="segments" role="group" aria-label="Stock">
          {(['all', 'in', 'out'] as const).map((s) => (
            <button key={s} aria-pressed={stock === s} onClick={() => setPrefs({ sort, stock: s })}>
              {{ all: 'All', in: 'In stock', out: 'Out' }[s]}
            </button>
          ))}
        </div>
        <select
          aria-label="Sort by"
          value={sort}
          onChange={(e) => setPrefs({ stock, sort: e.target.value as Prefs['sort'] })}
        >
          <option value="id">By ID</option>
          <option value="most">Most stock</option>
          <option value="recent">Last changed</option>
        </select>
        <div className="segments" role="group" aria-label="Layout">
          {(['grid', 'list'] as const).map((v) => (
            <button
              key={v}
              aria-label={v === 'grid' ? 'Pictures' : 'List'}
              title={v === 'grid' ? 'Pictures' : 'List'}
              aria-pressed={view === v}
              onClick={() => {
                setView(v);
                localStorage.setItem('tt-view', v);
              }}
            >
              {v === 'grid' ? <LayoutGrid size={20} /> : <List size={20} />}
            </button>
          ))}
        </div>
      </div>
      {shown.length ? (
        <Parts {...{ store, base, actions, view }} items={shown} />
      ) : (
        <p className="quiet">
          {stock === 'out' ? 'Nothing has run out.' : 'Everything here has run out.'}
        </p>
      )}
    </Sheet>
  );
}
/** The page's one column. On phones it is a sheet that slides over the cabinet. */
export function Sheet({
  title,
  busy,
  children,
  className = '',
}: {
  title: string;
  busy?: boolean;
  children?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={`sheet ${className}`} aria-busy={busy}>
      <h1>{title}</h1>
      {children}
      {busy && (
        <ul className="parts grid" aria-hidden="true">
          {Array.from({ length: 6 }, (_, i) => (
            <li key={i} className="part blank" />
          ))}
        </ul>
      )}
    </div>
  );
}
function Parts({
  items,
  view,
  store,
  base,
  actions,
}: ScreenProps & { items: Item[]; view: 'grid' | 'list' }) {
  return (
    <ul className={`parts ${view}`}>
      {items.map((p) => (
        <PartTile key={p.id} {...{ item: p, base, actions }} busy={store.busy.has(p.id)} />
      ))}
    </ul>
  );
}
function PartTile({
  item,
  base,
  actions,
  busy,
}: {
  item: Item;
  base: string;
  actions: Actions;
  busy: boolean;
}) {
  const picture = useRef<HTMLImageElement>(null);
  const slug = slugByName.get(item.group)!;
  return (
    <li
      className="part"
      data-out={!item.quantity}
      onPointerEnter={(e) =>
        e.pointerType !== 'touch' && stage.set('hover', { open: { [slug]: 0.42 } })
      }
      onPointerLeave={() => stage.set('hover', null)}
    >
      <Link className="part-link" href={`${base}/parts/${item.id}`}>
        <span className="part-picture">
          <img ref={picture} src={item.photo} alt="" width={320} height={320} loading="lazy" />
        </span>
        <span className="part-words">
          <b className="id">{item.partId}</b>
          <span>{item.name || item.group}</span>
        </span>
      </Link>
      <Stepper
        item={item}
        busy={busy}
        onStep={(d) => void actions.adjust(item, d, picture.current)}
      />
    </li>
  );
}
export function Stepper({
  item,
  busy,
  onStep,
}: {
  item: Item;
  busy: boolean;
  onStep: (delta: number) => void;
}) {
  return (
    <div className="stepper">
      <button
        aria-label={`Take one ${item.partId}`}
        disabled={item.quantity < 1}
        aria-disabled={busy}
        onClick={() => onStep(-1)}
      >
        <Minus size={18} strokeWidth={2.5} />
      </button>
      <output key={item.quantity}>{number(item.quantity)}</output>
      <button
        aria-label={`Add one ${item.partId}`}
        disabled={item.quantity >= 1_000_000}
        aria-disabled={busy}
        onClick={() => onStep(1)}
      >
        <Plus size={18} strokeWidth={2.5} />
      </button>
    </div>
  );
}
export function Drawers({ store, base }: ScreenProps) {
  const filled = store.counts.size;
  return (
    <Sheet
      title={
        filled ? `${filled} of ${DRAWERS.length} drawers hold parts` : 'Every drawer is empty.'
      }
      className="shelves"
    >
      {FAMILIES.map((family) => (
        <section key={family}>
          <h2>{family}</h2>
          <PosterGrid
            base={base}
            counts={store.counts}
            slugs={new Set(DRAWERS.filter((d) => d.family === family).map((d) => d.slug))}
          />
        </section>
      ))}
    </Sheet>
  );
}
export function DrawerPage({ store, base, actions, slug }: ScreenProps & { slug: string }) {
  const drawer = drawerBySlug.get(slug)!;
  const inside = store.items
    .filter((p) => p.group === drawer.name)
    .sort((a, b) => a.partId.localeCompare(b.partId, 'en', { numeric: true }));
  const near = (step: number) => DRAWERS[(drawer.index + step + DRAWERS.length) % DRAWERS.length];
  return (
    <div className="sheet drawer">
      <div className="drawer-head">
        <img src={`/posters/${slug}.webp`} alt="" width={360} height={360} />
        <div>
          <h1>{drawer.name}</h1>
          <div className="row">
            <Link className="button primary" href={`${base}/new?drawer=${slug}`}>
              <Plus size={20} /> Add a part
            </Link>
            <Link
              className="icon-button"
              href={`${base}/drawers/${near(-1).slug}`}
              aria-label={`Previous drawer, ${near(-1).name}`}
              title={near(-1).name}
            >
              <ChevronLeft size={22} />
            </Link>
            <Link
              className="icon-button"
              href={`${base}/drawers/${near(1).slug}`}
              aria-label={`Next drawer, ${near(1).name}`}
              title={near(1).name}
            >
              <ChevronRight size={22} />
            </Link>
          </div>
        </div>
      </div>
      {inside.length ? (
        <Parts {...{ store, base, actions }} items={inside} view="grid" />
      ) : (
        <p className="quiet">{store.loading ? '' : 'This drawer is empty.'}</p>
      )}
    </div>
  );
}
