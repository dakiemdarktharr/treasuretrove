'use client';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';
import { AnimatePresence, LazyMotion, MotionConfig, domAnimation } from 'motion/react';
import * as m from 'motion/react-m';
import { LayoutGrid, Plus, Search, User, X, Rows3 } from 'lucide-react';
import { DRAWERS, drawerBySlug, slugByName } from '@/lib/cabinet';
import { searchParts } from '@/lib/inventory';
import { Link, forgetOpener, go, savedScroll, setSessionKnown } from '@/lib/nav';
import { parsePath, type Route } from '@/lib/routes';
import { stage } from '@/lib/stage';
import { useStore, type Item } from '@/lib/store';
import Auth, { KeyScreen } from './auth';
import { TroveMark } from './brand';
import { DrawerPage, Drawers, Home, type Prefs } from './inventory';
import Landing from './landing';
import Loader, { useLoading } from './loader';
import PartPage from './part';
import PartForm from './part-form';
import Stage from './stage';

const EASE = [0.2, 0.8, 0.2, 1] as const;
const ALL = new Set(DRAWERS.map((d) => d.slug));
const keyOf = (base: string, r: Route) =>
  [base, r.page, 'slug' in r ? r.slug : '', 'id' in r ? r.id : ''].join(':');
/** Screens in the app answer stock changes with a part flying to or from its drawer. */
export type Actions = {
  adjust: (item: Item, delta: number, from?: Element | null) => Promise<void>;
  say: (text: string, bad?: boolean) => void;
};

export default function App({ email, checked }: { email: string | null; checked: boolean }) {
  const pathname = usePathname();
  const q = useSearchParams().get('q') ?? '';
  const place = parsePath(pathname, !!email) ?? {
    demo: false,
    base: '' as const,
    route: { page: 'landing' } as Route,
  };
  return <Shell {...{ email, checked, q, place }} />;
}

function Shell({
  email,
  checked,
  q,
  place,
}: {
  email: string | null;
  checked: boolean;
  q: string;
  place: NonNullable<ReturnType<typeof parsePath>>;
}) {
  const { demo, base, route } = place;
  const inside = route.page !== 'landing' && route.page !== 'auth';
  const own = useStore(false, inside && !demo);
  const sample = useStore(true, inside && demo);
  const store = demo ? sample : own;
  const { items, counts } = store;
  const [key, setKey] = useState('');
  const [prefs, setPrefs] = useState<Prefs>({ stock: 'all', sort: 'id' });
  const [note, setNote] = useState<{ text: string; bad: boolean; n: number } | null>(null);
  const field = useRef<HTMLInputElement>(null);
  const popped = useRef(false);
  const home = base || '/';
  const pathKey = keyOf(base, route);
  const [loading, sceneReady] = useLoading();

  const say = useCallback((text: string, bad = false) => setNote({ text, bad, n: Date.now() }), []);
  useEffect(() => {
    if (!note) return;
    const timer = setTimeout(() => setNote(null), note.bad ? 6000 : 2400);
    return () => clearTimeout(timer);
  }, [note]);
  useEffect(() => void setSessionKnown(checked), [checked]);
  useEffect(() => {
    const pop = () => {
      popped.current = true;
      forgetOpener();
    };
    const leave = () => (history.scrollRestoration = 'auto');
    window.addEventListener('popstate', pop);
    window.addEventListener('pagehide', leave);
    return () => {
      window.removeEventListener('popstate', pop);
      window.removeEventListener('pagehide', leave);
    };
  }, []);
  // Runs when a new screen is in place: right scroll position, and keyboard focus not left on a removed link.
  const settle = () => {
    history.scrollRestoration = 'manual';
    if (!document.activeElement || document.activeElement === document.body)
      document.getElementById('content')?.focus({ preventScroll: true });
    window.scrollTo(0, popped.current ? savedScroll(window.location.pathname) : 0);
    popped.current = false;
  };

  // What the cabinet does on each screen.
  const slug = route.page === 'drawer' ? route.slug : null;
  const shown = route.page === 'part' ? items.find((p) => p.id === route.id) : undefined;
  const found = useMemo(
    () => (route.page === 'home' && q ? searchParts(items, q) : null),
    [route.page, q, items],
  );
  const pulled = found
    ? [...new Set(found.map((p) => slugByName.get(p.group)!))].slice(0, 6).join()
    : '';
  const shownSlug = shown && slugByName.get(shown.group);
  const shownKey = shown?.model;
  useEffect(() => {
    if (slug) stage.set('route', { focus: slug, open: { [slug]: 0.92 } });
    else if (shownSlug && shownKey)
      stage.set('route', {
        focus: shownSlug,
        open: { [shownSlug]: 1 },
        held: { drawer: shownSlug, key: shownKey, lift: 1 },
      });
    else
      stage.set('route', {
        open: Object.fromEntries(
          pulled
            .split(',')
            .filter(Boolean)
            .map((s) => [s, 0.5]),
        ),
      });
    stage.set('hover', null);
  }, [slug, shownSlug, shownKey, pulled]);
  const painted = useMemo(() => (inside ? new Set(counts.keys()) : ALL), [inside, counts]);

  const partName = shown?.partId;
  useEffect(() => {
    const name = {
      landing: '',
      auth:
        route.page === 'auth'
          ? { login: 'Sign in', register: 'Create account', recover: 'Reset password' }[route.mode]
          : '',
      home: 'Parts',
      drawers: 'Drawers',
      drawer: slug ? drawerBySlug.get(slug)!.name : '',
      part: partName ?? 'Part',
      edit: 'Edit part',
      new: 'New part',
    }[route.page];
    document.title = name
      ? `${name} · TreasureTrove`
      : 'TreasureTrove, an inventory for electronic parts';
  }, [route, slug, partName]);

  const adjust = useCallback<Actions['adjust']>(
    async (item, delta, from) => {
      if (store.busy.has(item.id)) return;
      const drawer = slugByName.get(item.group)!;
      stage.pulse(drawer);
      if (from) fly(item.photo, from, drawer, delta > 0);
      try {
        if (await store.adjust(item, delta))
          say(`${item.partId}: ${(item.quantity + delta).toLocaleString('en')} left`);
      } catch (e) {
        say((e as Error).message, true);
      }
    },
    [store.adjust, store.busy, say],
  );
  const actions = useMemo<Actions>(() => ({ adjust, say }), [adjust, say]);

  // The field keeps its own text, so fast typing and input methods are never interrupted by the address.
  const [text, setText] = useState(q);
  const sent = useRef(q);
  const wait = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const toHome = useRef(true);
  toHome.current = route.page === 'home';
  useEffect(() => {
    if (q !== sent.current) setText(q);
    sent.current = q;
  }, [q]);
  const search = (value: string, now = false) => {
    setText(value);
    clearTimeout(wait.current);
    wait.current = setTimeout(
      () => {
        if (value === sent.current && toHome.current) return;
        sent.current = value;
        go(value ? `${home}?q=${encodeURIComponent(value)}` : home, toHome.current);
      },
      now ? 0 : 90,
    );
  };
  useEffect(() => () => clearTimeout(wait.current), [pathKey]);
  useEffect(() => {
    if (!inside) return;
    const press = (e: KeyboardEvent) => {
      const typing = (e.target as Element).closest?.('input, textarea, select, [contenteditable]');
      if ((e.key === '/' && !typing) || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k')) {
        e.preventDefault();
        field.current?.focus();
        field.current?.select();
      } else if (e.key.toLowerCase() === 'n' && !typing && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        go(`${base}/new`);
      }
    };
    window.addEventListener('keydown', press);
    return () => window.removeEventListener('keydown', press);
  }, [inside, base]);

  const screen = () => {
    if (key) return <KeyScreen value={key} />;
    const shared = { store, base, actions };
    switch (route.page) {
      case 'landing':
        return <Landing />;
      case 'auth':
        return <Auth mode={route.mode} onKey={setKey} />;
      case 'home':
        return <Home {...shared} q={q} found={found} prefs={prefs} setPrefs={setPrefs} />;
      case 'drawers':
        return <Drawers {...shared} />;
      case 'drawer':
        return <DrawerPage {...shared} slug={route.slug} />;
      case 'part':
        return <PartPage {...shared} id={route.id} />;
      case 'edit':
        return <PartForm {...shared} id={route.id} />;
      case 'new':
        return <PartForm {...shared} />;
    }
  };
  const far = typeof window !== 'undefined' && window.innerWidth <= 860 ? '-100%' : '-60%';
  const tab = (href: string, on: boolean) => ({
    href,
    'aria-current': on ? ('page' as const) : undefined,
  });
  return (
    <LazyMotion features={domAnimation} strict>
      <MotionConfig reducedMotion="user">
        <Loader on={loading} />
        <div
          className="app"
          inert={loading === 'inert'}
          data-page={key ? 'auth' : route.page}
          data-inside={inside}
        >
          <a className="skip" href="#content">
            Skip to content
          </a>
          <Stage
            page={key ? 'auth' : route.page}
            counts={inside ? counts : null}
            painted={painted}
            linkBase={inside ? base : '/demo'}
            bare={inside}
            ready={loading === 'done'}
            onReady={sceneReady}
          />
          <header className="top">
            <Link className="brand" href={inside ? home : '/'} aria-label="TreasureTrove home">
              <TroveMark size={36} />
              <span>treasuretrove</span>
            </Link>
            {inside ? (
              <>
                <nav aria-label="Main" className="tabs">
                  <Link {...tab(home, route.page === 'home')}>Parts</Link>
                  <Link
                    {...tab(`${base}/drawers`, route.page === 'drawers' || route.page === 'drawer')}
                  >
                    Drawers
                  </Link>
                </nav>
                <form
                  role="search"
                  className="search"
                  onSubmit={(e) => {
                    e.preventDefault();
                    const hits = text.trim() ? searchParts(items, text) : [];
                    if (hits.length === 1) go(`${base}/parts/${hits[0].id}`);
                    else if (text.trim() && !hits.length && !store.loading)
                      go(`${base}/new?id=${encodeURIComponent(text.trim())}`);
                  }}
                >
                  <Search size={20} aria-hidden="true" />
                  <input
                    ref={field}
                    aria-label="Search parts"
                    placeholder="Part ID, name or shelf"
                    autoComplete="off"
                    spellCheck={false}
                    enterKeyHint="search"
                    value={text}
                    maxLength={100}
                    onChange={(e) =>
                      (e.nativeEvent as InputEvent).isComposing
                        ? setText(e.target.value)
                        : search(e.target.value)
                    }
                    onCompositionEnd={(e) => search(e.currentTarget.value)}
                    onKeyDown={(e) => {
                      if (e.key !== 'Escape' || e.nativeEvent.isComposing) return;
                      if (text) search('', true);
                      else e.currentTarget.blur();
                    }}
                  />
                  {text ? (
                    <button
                      type="button"
                      className="icon-button"
                      aria-label="Clear search"
                      onClick={() => (search('', true), field.current?.focus())}
                    >
                      <X size={18} />
                    </button>
                  ) : (
                    <kbd aria-hidden="true">/</kbd>
                  )}
                </form>
                <Link className="button primary wide-only" href={`${base}/new`}>
                  <Plus size={20} /> New part
                </Link>
                <Account
                  email={email}
                  demo={demo}
                  onReset={() => (store.reset(), go('/demo'), say('Demo stock restored'))}
                />
              </>
            ) : (
              route.page === 'landing' && (
                <Link className="button plain" href="/login">
                  Sign in
                </Link>
              )
            )}
          </header>
          <AnimatePresence mode="wait" initial={false}>
            {/* Each screen is a drawer: pushed in to the left, the next one pulled out. */}
            <m.main
              id="content"
              tabIndex={-1}
              key={key ? 'key' : keyOf(base, route)}
              initial={{ x: far }}
              animate={{ x: 0, transition: { duration: 0.44, ease: EASE } }}
              exit={{ x: far, transition: { duration: 0.2, ease: [0.6, 0, 0.9, 0.5] } }}
            >
              <Arrive run={settle} />
              {screen()}
            </m.main>
          </AnimatePresence>
          {inside && (
            <nav className="bar" aria-label="Main, phone">
              <Link {...tab(home, route.page === 'home')}>
                <LayoutGrid size={22} /> Parts
              </Link>
              <Link
                {...tab(`${base}/drawers`, route.page === 'drawers' || route.page === 'drawer')}
              >
                <Rows3 size={22} /> Drawers
              </Link>
              <Link {...tab(`${base}/new`, route.page === 'new')}>
                <Plus size={22} /> New part
              </Link>
            </nav>
          )}
          <div
            className="note"
            role={note?.bad ? 'alert' : 'status'}
            data-bad={note?.bad}
            data-on={!!note}
          >
            {note?.text}
          </div>
        </div>
      </MotionConfig>
    </LazyMotion>
  );
}

function Account({
  email,
  demo,
  onReset,
}: {
  email: string | null;
  demo: boolean;
  onReset: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [error, setError] = useState('');
  const box = useRef<HTMLDivElement>(null);
  const opener = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: Event) => {
      if (
        e instanceof KeyboardEvent ? e.key === 'Escape' : !box.current?.contains(e.target as Node)
      )
        setOpen(false);
    };
    document.addEventListener('pointerdown', away);
    document.addEventListener('keydown', away);
    return () => {
      document.removeEventListener('pointerdown', away);
      document.removeEventListener('keydown', away);
    };
  }, [open]);
  const signOut = async () => {
    try {
      const response = await fetch('/api/auth/logout', { method: 'POST' });
      if (!response.ok) throw new Error();
      window.location.assign('/');
    } catch {
      setError('Still signed in. Try again.');
    }
  };
  return (
    <div className="account" ref={box}>
      <button
        ref={opener}
        className="icon-button"
        aria-label={demo ? 'Demo options' : 'Account'}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <User size={22} />
      </button>
      {open && (
        <div className="menu">
          {demo ? (
            <>
              {email ? (
                <Link href="/">My cabinet</Link>
              ) : (
                <Link href="/register">Create account</Link>
              )}
              <button onClick={() => (setOpen(false), opener.current?.focus(), onReset())}>
                Reset demo
              </button>
              {!email && <Link href="/">Leave demo</Link>}
            </>
          ) : (
            <>
              <span className="menu-email">{email}</span>
              <button onClick={signOut}>Sign out</button>
              {error && <span role="alert">{error}</span>}
            </>
          )}
        </div>
      )}
    </div>
  );
}

/** Runs once its screen has replaced the previous one, but not on the first page load. */
let arrived = false;
function Arrive({ run }: { run: () => void }) {
  const now = useRef(run);
  now.current = run;
  useLayoutEffect(() => {
    if (arrived) now.current();
    arrived = true;
  }, []);
  return null;
}

/** Carries a small picture of the part along an arc between a button and its drawer. */
function fly(photo: string, from: Element, slug: string, into: boolean) {
  const to = stage.point(slug);
  if (!to || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const box = from.getBoundingClientRect();
  const a = { x: box.left + box.width / 2, y: box.top + box.height / 2 };
  const [p, r] = into ? [a, to] : [to, a];
  const chip = document.createElement('img');
  chip.src = photo;
  chip.alt = '';
  chip.className = 'flight';
  document.body.append(chip);
  const lift = Math.min(180, 60 + Math.hypot(r.x - p.x, r.y - p.y) * 0.22);
  const frames = Array.from({ length: 13 }, (_, i) => {
    const t = i / 12;
    const x = p.x + (r.x - p.x) * t;
    const y = p.y + (r.y - p.y) * t - Math.sin(t * Math.PI) * lift;
    const near = into ? t : 1 - t;
    return {
      transform: `translate(${x - 28}px, ${y - 28}px) rotate(${(into ? 1 : -1) * t * 90}deg) scale(${1 - near * 0.55})`,
      opacity: i === 0 || i === 12 ? 0.2 : 1,
    };
  });
  chip
    .animate(frames, { duration: 520, easing: 'cubic-bezier(.45,.05,.4,1)' })
    .finished.finally(() => chip.remove());
}
