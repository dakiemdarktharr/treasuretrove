import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import App from '@/components/app';
import { drawerBySlug } from '@/lib/cabinet';
import { parsePath } from '@/lib/routes';
import { cookies } from 'next/headers';
import { currentUser, sessionCookieNames } from '@/lib/security';

export const dynamic = 'force-dynamic';
type Props = { params: Promise<{ view?: string[] }> };
const pathOf = async (params: Props['params']) => '/' + ((await params).view ?? []).join('/');

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const store = await cookies();
  const place = parsePath(
    await pathOf(params),
    sessionCookieNames().some((name) => store.has(name)),
  );
  if (!place) return {};
  const { route, demo } = place;
  const name =
    route.page === 'drawer'
      ? drawerBySlug.get(route.slug)!.name
      : {
          landing: '',
          home: 'Parts',
          drawers: 'Drawers',
          part: 'Part',
          edit: 'Edit part',
          new: 'New part',
          auth: '',
        }[route.page];
  const door =
    route.page === 'auth' &&
    { login: 'Sign in', register: 'Create account', recover: 'Reset password' }[route.mode];
  return {
    ...(door || name ? { title: door || name } : {}),
    ...(route.page === 'landing' ? {} : { robots: { index: demo && route.page === 'home' } }),
  };
}
export default async function Page({ params }: Props) {
  const path = await pathOf(params);
  const isDemo = path === '/demo' || path.startsWith('/demo/');
  const user = isDemo ? null : await currentUser();
  const place = parsePath(path, !!user);
  if (!place) notFound();
  if (!isDemo) {
    if (user && place.route.page === 'auth') redirect('/');
    if (!user && !['landing', 'auth'].includes(place.route.page)) redirect('/login');
  }
  return <App email={user?.email ?? null} checked={!isDemo} />;
}
