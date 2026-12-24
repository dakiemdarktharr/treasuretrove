'use client';
import { useEffect, useRef, useState } from 'react';
import { Check, Copy, Eye, EyeOff } from 'lucide-react';
import { Link } from '@/lib/nav';

type Mode = 'login' | 'register' | 'recover';
const TITLE = { login: 'Sign in', register: 'Create account', recover: 'Reset password' };

export default function Auth({ mode, onKey }: { mode: Mode; onKey: (key: string) => void }) {
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [show, setShow] = useState(false);
  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (busy) return;
    setBusy(true);
    setError('');
    const form = new FormData(e.currentTarget);
    try {
      const response = await fetch(`/api/auth/${mode}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: String(form.get('email')).trim(),
          password: form.get('password'),
          remember: form.get('remember') === 'on',
          ...(mode === 'recover' ? { recovery: form.get('recovery') } : {}),
        }),
      }).catch(() => {
        throw new Error('No connection. Check your network and try again.');
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || 'That did not work. Try again.');
      if (data.recoveryKey) onKey(data.recoveryKey);
      else window.location.assign('/');
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  };
  return (
    // `post` keeps the password out of the address if this is ever sent before the script has loaded.
    <form className="door form" method="post" onSubmit={submit}>
      <h1>{TITLE[mode]}</h1>
      <label>
        Email
        <input name="email" type="email" autoComplete="email" required maxLength={254} />
      </label>
      {mode === 'recover' && (
        <label>
          Recovery key
          <input
            name="recovery"
            className="id"
            autoComplete="off"
            spellCheck={false}
            required
            maxLength={100}
          />
        </label>
      )}
      <label>
        {mode === 'recover' ? 'New password' : 'Password'}
        <span className="password">
          <input
            name="password"
            type={show ? 'text' : 'password'}
            autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
            placeholder={mode === 'login' ? undefined : '12 characters or more'}
            minLength={12}
            maxLength={128}
            required
          />
          <button
            type="button"
            className="icon-button"
            aria-label={show ? 'Hide password' : 'Show password'}
            onClick={() => setShow(!show)}
          >
            {show ? <EyeOff size={20} /> : <Eye size={20} />}
          </button>
        </span>
      </label>
      <div className="between">
        <label className="check">
          <input type="checkbox" name="remember" /> Remember me
        </label>
        {mode === 'login' && <Link href="/recover">Forgot password?</Link>}
      </div>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <button className="button primary large" aria-disabled={busy}>
        {busy ? 'One moment' : TITLE[mode]}
      </button>
      <Link href={mode === 'login' ? '/register' : '/login'}>
        {mode === 'login' ? 'Create an account' : 'I have an account'}
      </Link>
    </form>
  );
}
/** Shown once. It stays up whatever happens to the address, until the person confirms. */
export function KeyScreen({ value: key }: { value: string }) {
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(false);
  const [saved, setSaved] = useState(false);
  const savedRef = useRef(false);
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => !savedRef.current && e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, []);
  return (
    <div className="door">
      <h1>Keep this key.</h1>
      <p>It is the only way back in if you forget your password.</p>
      <div className="key">
        <code className="id">{key}</code>
        <button
          className="button"
          onClick={() =>
            navigator.clipboard.writeText(key).then(
              () => setCopied(true),
              () => setError('Select the key and copy it by hand.'),
            )
          }
        >
          {copied ? <Check size={18} /> : <Copy size={18} />} {copied ? 'Copied' : 'Copy key'}
        </button>
      </div>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <label className="check">
        <input
          type="checkbox"
          checked={saved}
          onChange={(e) => setSaved((savedRef.current = e.target.checked))}
        />{' '}
        I saved my recovery key
      </label>
      <button
        className="button primary large"
        disabled={!saved}
        onClick={() => window.location.assign('/')}
      >
        Open the cabinet
      </button>
    </div>
  );
}
