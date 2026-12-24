'use client';
import { TroveMark } from '@/components/brand';

export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <main className="lost">
      <TroveMark size={72} />
      <h1>The cabinet would not open.</h1>
      <button className="button primary" onClick={reset}>
        Try again
      </button>
    </main>
  );
}
