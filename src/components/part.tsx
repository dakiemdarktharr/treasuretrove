'use client';
import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, Maximize2, Minus, Pencil, Plus, Trash2, X } from 'lucide-react';
import { slugByName } from '@/lib/cabinet';
import { Link, go } from '@/lib/nav';
import { Sheet, type ScreenProps } from './inventory';

export default function PartPage({ store, base, actions, id }: ScreenProps & { id: string }) {
  const item = store.items.find((p) => p.id === id);
  const [amount, setAmount] = useState('1');
  const [asking, setAsking] = useState(false);
  const [removing, setRemoving] = useState(false);
  const askedAt = useRef(0);
  const deleter = useRef<HTMLButtonElement>(null);
  const picture = useRef<HTMLImageElement>(null);
  const zoom = useRef<HTMLDialogElement>(null);
  // Keeps the page steady while it slides away after a delete.
  const last = useRef(item);
  if (item) last.current = item;
  const part = item ?? (removing ? last.current : undefined);
  useEffect(() => {
    if (!asking) return;
    const timer = setTimeout(() => setAsking(false), 6000);
    return () => clearTimeout(timer);
  }, [asking]);
  if (!part)
    return store.loading ? (
      <Sheet title="Opening the drawer" />
    ) : (
      <Sheet title={store.error || 'That part is not in the cabinet.'}>
        <Link className="button primary" href={base || '/'}>
          See all parts
        </Link>
      </Sheet>
    );
  const slug = slugByName.get(part.group)!;
  const n = /^\d{1,7}$/.test(amount) ? Number(amount) : 0;
  const busy = store.busy.has(part.id) || removing;
  const step = (delta: number) => void actions.adjust(part, delta, picture.current);
  const remove = async () => {
    if (!asking) {
      askedAt.current = Date.now();
      return setAsking(true);
    }
    // The second half of a double click is not an answer.
    if (removing || Date.now() - askedAt.current < 600) return;
    setRemoving(true);
    try {
      await store.remove(part);
      actions.say(`${part.partId} deleted`);
      go(`${base}/drawers/${slug}`, true);
    } catch (e) {
      setRemoving(false);
      actions.say((e as Error).message, true);
    }
  };
  const facts = [
    ['Kept in', part.location],
    ['Type', part.type],
    ['Used for', part.usage],
    ['Notes', part.notes],
  ].filter(([, v]) => v);
  return (
    <div className="sheet one">
      <Link className="up" href={`${base}/drawers/${slug}`}>
        <ChevronLeft size={20} /> {part.group}
      </Link>
      <h1 className="id" data-long={part.partId.length > 16}>
        {part.partId}
      </h1>
      {part.name && <p className="lead">{part.name}</p>}
      <div className="one-body">
        <button
          className="one-picture"
          aria-label="Enlarge picture"
          onClick={() => zoom.current?.showModal()}
        >
          <img
            ref={picture}
            src={part.photo}
            alt={part.name || part.partId}
            width={640}
            height={640}
          />
          <Maximize2 size={20} aria-hidden="true" />
        </button>
        <div className="stock">
          <output className="big-count" key={part.quantity}>
            {part.quantity.toLocaleString('en')}
          </output>
          <label className="amount">
            <span>
              {n > part.quantity ? `Only ${part.quantity.toLocaleString('en')} here` : 'How many'}
            </span>
            <input
              inputMode="numeric"
              value={amount}
              maxLength={7}
              onChange={(e) => setAmount(e.target.value.replace(/\D/g, ''))}
            />
          </label>
          <div className="row">
            <button
              className="button"
              disabled={!n || n > part.quantity}
              aria-disabled={busy}
              onClick={() => step(-n)}
            >
              <Minus size={20} /> Take
            </button>
            <button
              className="button"
              disabled={!n || part.quantity + n > 1_000_000}
              aria-disabled={busy}
              onClick={() => step(n)}
            >
              <Plus size={20} /> Add
            </button>
          </div>
        </div>
      </div>
      {!!facts.length && (
        <dl>
          {facts.map(([k, v]) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
        </dl>
      )}
      <div className="row">
        <Link className="button" href={`${base}/parts/${part.id}/edit`}>
          <Pencil size={18} /> Edit
        </Link>
        <button
          ref={deleter}
          className="button plain"
          data-asking={asking}
          aria-disabled={removing}
          onClick={() => void remove()}
        >
          <Trash2 size={18} /> {asking ? 'Delete for good' : 'Delete'}
        </button>
        {asking && (
          <button
            className="button plain"
            onClick={() => (setAsking(false), deleter.current?.focus())}
          >
            Keep it
          </button>
        )}
      </div>
      <dialog
        ref={zoom}
        className="zoom"
        aria-label={part.partId}
        onClick={() => zoom.current?.close()}
      >
        <img src={part.photo} alt={part.name || part.partId} />
        <button className="icon-button" aria-label="Close picture">
          <X size={22} />
        </button>
      </dialog>
    </div>
  );
}
