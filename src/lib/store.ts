'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { slugByName } from './cabinet';
import { demoItems } from './demo';
import { normalizeId, type Part } from './inventory';

/** A part plus the picture and 3D model the screen shows for it. */
export type Item = Part & { photo: string; model: string };
export type Draft = Pick<
  Part,
  'partId' | 'name' | 'type' | 'usage' | 'group' | 'location' | 'notes'
> & {
  quantity: number;
  photo?: string;
};
const fromServer = (p: Part): Item => ({
  ...p,
  photo: `/api/parts/${p.id}/photo?v=${p.photoVersion}`,
  model: slugByName.get(p.group) ?? 'uncategorized',
});
async function call<T>(url: string, method = 'GET', body?: unknown): Promise<T> {
  let response: Response;
  try {
    response = await fetch(url, {
      method,
      cache: 'no-store',
      ...(body
        ? { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }
        : {}),
    });
  } catch {
    throw new Error('No connection. Check your network and try again.');
  }
  const data = await response.json().catch(() => ({}));
  if (response.status === 401) {
    // Never throw away a half-filled form: say what happened and leave the page as it is.
    if (method === 'GET' && !/\/(new|edit)$/.test(window.location.pathname))
      window.location.assign('/login');
    throw new Error('You were signed out. Sign in from another tab, then try again here.');
  }
  if (!response.ok) throw new Error(data.error || 'That did not save. Try again.');
  return data as T;
}
const KEY = 'tt-demo';

export type Store = ReturnType<typeof useStore>;
export function useStore(demo: boolean, active: boolean) {
  const [items, setItems] = useState<Item[]>(() => (demo ? demoItems() : []));
  const [loading, setLoading] = useState(!demo);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState<ReadonlySet<string>>(new Set());
  const busyRef = useRef(new Set<string>());
  const turn = useRef(0);

  const load = useCallback(async () => {
    if (demo || busyRef.current.size) return;
    const mine = ++turn.current;
    try {
      const data = await call<{ parts: Part[] }>('/api/parts');
      if (mine !== turn.current) return;
      setItems(data.parts.map(fromServer));
      setError('');
    } catch (e) {
      if (mine === turn.current) setError((e as Error).message);
    } finally {
      if (mine === turn.current) setLoading(false);
    }
  }, [demo]);
  useEffect(() => {
    if (!active) return;
    if (demo) {
      try {
        const saved = JSON.parse(sessionStorage.getItem(KEY) || 'null');
        if (Array.isArray(saved)) setItems(saved);
      } catch {}
      return;
    }
    void load();
    const refresh = () => document.visibilityState === 'visible' && void load();
    const timer = setInterval(refresh, 20_000);
    window.addEventListener('focus', refresh);
    return () => {
      clearInterval(timer);
      window.removeEventListener('focus', refresh);
    };
  }, [active, demo, load]);

  const put = useCallback(
    (change: (now: Item[]) => Item[]) => {
      turn.current++;
      setItems((now) => {
        const next = change(now);
        if (demo)
          try {
            sessionStorage.setItem(KEY, JSON.stringify(next));
          } catch {}
        return next;
      });
    },
    [demo],
  );
  const adjust = useCallback(
    async (item: Item, delta: number) => {
      if (busyRef.current.has(item.id)) return false;
      const updatedAt = new Date().toISOString();
      if (demo) {
        put((now) =>
          now.map((p) =>
            p.id === item.id ? { ...p, quantity: p.quantity + delta, updatedAt } : p,
          ),
        );
        return true;
      }
      busyRef.current.add(item.id);
      setBusy(new Set(busyRef.current));
      try {
        const { part } = await call<{ part: Part }>(`/api/parts/${item.id}`, 'PATCH', { delta });
        put((now) => now.map((p) => (p.id === part.id ? fromServer(part) : p)));
        return true;
      } finally {
        busyRef.current.delete(item.id);
        setBusy(new Set(busyRef.current));
      }
    },
    [demo, put],
  );
  const save = useCallback(
    async (draft: Draft, existing?: Item): Promise<Item> => {
      let saved: Item;
      if (demo) {
        if (
          items.some(
            (p) => p.id !== existing?.id && normalizeId(p.partId) === normalizeId(draft.partId),
          )
        )
          throw new Error('That part ID is already in the cabinet.');
        saved = {
          id: existing?.id ?? 'new-' + Date.now().toString(36),
          photoVersion: '1',
          ...draft,
          quantity: existing?.quantity ?? draft.quantity,
          updatedAt: new Date().toISOString(),
          photo: draft.photo ?? existing!.photo,
          model: existing?.group === draft.group ? existing.model : slugByName.get(draft.group)!,
        };
      } else {
        const { part } = await call<{ part: Part }>(
          existing ? `/api/parts/${existing.id}` : '/api/parts',
          existing ? 'PATCH' : 'POST',
          draft,
        );
        saved = fromServer(part);
      }
      put((now) => (existing ? now.map((p) => (p.id === saved.id ? saved : p)) : [...now, saved]));
      return saved;
    },
    [demo, items, put],
  );
  const remove = useCallback(
    async (item: Item) => {
      if (!demo) await call(`/api/parts/${item.id}`, 'DELETE');
      put((now) => now.filter((p) => p.id !== item.id));
    },
    [demo, put],
  );
  const reset = useCallback(() => put(demoItems), [put]);
  const counts = useMemo(() => {
    const map = new Map<string, number>();
    for (const p of items) {
      const slug = slugByName.get(p.group)!;
      map.set(slug, (map.get(slug) ?? 0) + 1);
    }
    return map;
  }, [items]);
  return { demo, items, counts, loading, error, busy, load, adjust, save, remove, reset };
}
