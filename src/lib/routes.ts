import { drawerBySlug } from './cabinet';

export type Route =
  | { page: 'landing' }
  | { page: 'auth'; mode: 'login' | 'register' | 'recover' }
  | { page: 'home' }
  | { page: 'drawers' }
  | { page: 'drawer'; slug: string }
  | { page: 'part'; id: string }
  | { page: 'edit'; id: string }
  | { page: 'new' };
export type Place = { demo: boolean; base: '' | '/demo'; route: Route };

/** Turns an address into a screen, or null when no such screen exists. */
export function parsePath(pathname: string, signedIn: boolean): Place | null {
  const bits = pathname.split('/').filter(Boolean);
  const demo = bits[0] === 'demo';
  if (demo) bits.shift();
  const base = demo ? '/demo' : '';
  const at = (route: Route): Place => ({ demo, base, route });
  if (!bits.length) return at({ page: demo || signedIn ? 'home' : 'landing' });
  const [first, second, third] = bits;
  if (
    !demo &&
    bits.length === 1 &&
    (first === 'login' || first === 'register' || first === 'recover')
  )
    return at({ page: 'auth', mode: first });
  if (first === 'drawers' && bits.length === 1) return at({ page: 'drawers' });
  if (first === 'drawers' && bits.length === 2 && drawerBySlug.has(second))
    return at({ page: 'drawer', slug: second });
  if (first === 'new' && bits.length === 1) return at({ page: 'new' });
  if (first === 'parts' && second && (demo ? /^[a-z0-9-]{1,60}$/ : /^[a-f0-9]{24}$/).test(second)) {
    if (bits.length === 2) return at({ page: 'part', id: second });
    if (bits.length === 3 && third === 'edit') return at({ page: 'edit', id: second });
  }
  return null;
}
