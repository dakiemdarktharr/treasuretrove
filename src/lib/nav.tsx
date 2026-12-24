'use client';
import type { AnchorHTMLAttributes, MouseEvent } from 'react';

// Every screen shares one page, so the 3D cabinet never reloads between them.
let session = true;
/** The demo does not look up who is signed in, so leaving it needs a real page load. */
export const setSessionKnown = (known: boolean) => (session = known);
const isDemo = (path: string) => /^\/demo(\/|\?|$)/.test(path);
/** The screen that opened this one, when it was opened by a click here. */
let opener = '';
export const forgetOpener = () => (opener = '');
const scrolls = new Map<string, number>();
export const savedScroll = (path: string) => scrolls.get(path) ?? 0;

export function go(href: string, replace = false) {
  if (!session && !isDemo(href)) return window.location.assign(href);
  if (href === window.location.pathname + window.location.search)
    return window.scrollTo({ top: 0, behavior: 'smooth' });
  if (replace) window.history.replaceState(null, '', href);
  else {
    opener = window.location.pathname;
    scrolls.set(opener, window.scrollY);
    window.history.scrollRestoration = 'manual';
    window.history.pushState(null, '', href);
  }
}
/** Closes a form: a real step back when that leads to `href`, so Back never lands on it twice. */
export function close(href: string) {
  if (opener === href) window.history.back();
  else go(href, true);
}
export function Link({
  href,
  onClick,
  ...rest
}: AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) {
  return (
    <a
      href={href}
      onClick={(e: MouseEvent<HTMLAnchorElement>) => {
        onClick?.(e);
        if (e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey)
          return;
        e.preventDefault();
        go(href);
      }}
      {...rest}
    />
  );
}
