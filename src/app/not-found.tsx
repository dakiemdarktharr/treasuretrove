import { TroveMark } from '@/components/brand';

export default function NotFound() {
  return (
    <main className="lost">
      <TroveMark size={72} />
      <h1>No drawer has that label.</h1>
      <a className="button primary" href="/">
        Go to the cabinet
      </a>
    </main>
  );
}
