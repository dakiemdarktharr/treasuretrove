'use client';
import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { Upload } from 'lucide-react';
import { drawerBySlug, slugByName } from '@/lib/cabinet';
import { FAMILIES, GROUPS, suggestGroup, type GroupName } from '@/lib/inventory';
import { Link, close, go } from '@/lib/nav';
import { stage } from '@/lib/stage';
import type { Item } from '@/lib/store';
import { Sheet, type ScreenProps } from './inventory';

async function imageData(file: File): Promise<string> {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type))
    throw new Error('Choose a JPG, PNG or WebP picture.');
  if (file.size > 15_000_000) throw new Error('Choose a picture smaller than 15 MB.');
  const bitmap = await createImageBitmap(file).catch(() => {
    throw new Error('This picture could not be opened. Try another one.');
  });
  try {
    const scale = Math.min(1, 1200 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    canvas.getContext('2d')!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const data = canvas.toDataURL('image/webp', 0.82);
    if (data.length > 2_600_000) throw new Error('Choose a smaller picture.');
    return data;
  } finally {
    bitmap.close();
  }
}
const drawing = (slug: string) => `/objects/${slug}-0.webp`;
async function drawingData(slug: string) {
  const blob = await (await fetch(drawing(slug))).blob();
  return imageData(new File([blob], 'part.webp', { type: 'image/webp' }));
}

export default function PartForm(props: ScreenProps & { id?: string }) {
  const { store, id, base } = props;
  const part = id ? store.items.find((p) => p.id === id) : undefined;
  if (id && !part)
    return store.loading ? (
      <Sheet title="Opening the drawer" />
    ) : (
      <Sheet title="That part is not in the cabinet.">
        <Link className="button primary" href={base || '/'}>
          See all parts
        </Link>
      </Sheet>
    );
  return <Form {...props} part={part} />;
}
function Form({ store, base, actions, part }: ScreenProps & { part?: Item }) {
  const start = useSearchParams();
  const [partId, setPartId] = useState(part?.partId ?? start.get('id')?.slice(0, 100) ?? '');
  const [type, setType] = useState(part?.type ?? '');
  const [usage, setUsage] = useState(part?.usage ?? '');
  const [name, setName] = useState(part?.name ?? '');
  const [chosen, setChosen] = useState<GroupName | ''>(
    part?.group ??
      (drawerBySlug.get(start.get('drawer') ?? '')?.name as GroupName | undefined) ??
      '',
  );
  const [photo, setPhoto] = useState('');
  const [over, setOver] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const file = useRef<HTMLInputElement>(null);
  const guess = suggestGroup(usage, `${type} ${name}`, partId);
  const group = chosen || guess;
  const slug = slugByName.get(group)!;
  const sorted = !!chosen || group !== 'Uncategorized';
  const [filing, setFiling] = useState(false);

  // The drawer this part will land in slides out while you type.
  useEffect(() => {
    const key = part && part.group === group ? part.model : slug;
    stage.set(
      'screen',
      sorted
        ? { focus: slug, open: { [slug]: 1 }, held: { drawer: slug, key, lift: filing ? 0 : 1 } }
        : { focus: null, held: null },
    );
  }, [slug, sorted, group, part, filing]);
  useEffect(() => () => stage.set('screen', null), []);

  const accept = async (picked?: File | null) => {
    if (!picked) return;
    setError('');
    try {
      setPhoto(await imageData(picked));
    } catch (e) {
      setError((e as Error).message);
    }
  };
  useEffect(() => {
    const paste = (e: ClipboardEvent) => {
      const picked = [...(e.clipboardData?.items ?? [])]
        .find((i) => i.type.startsWith('image/'))
        ?.getAsFile();
      if (!picked) return;
      e.preventDefault();
      void accept(picked);
    };
    document.addEventListener('paste', paste);
    return () => document.removeEventListener('paste', paste);
  }, []);
  const submit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (busy) return;
    const form = new FormData(e.currentTarget);
    const text = (key: string) => String(form.get(key) ?? '').trim();
    setBusy(true);
    setError('');
    try {
      const saved = await store.save(
        {
          partId: partId.trim(),
          name: name.trim(),
          type: type.trim(),
          usage: usage.trim(),
          group,
          location: text('location'),
          notes: text('notes'),
          quantity: part?.quantity ?? Number(form.get('quantity')),
          ...(photo
            ? { photo }
            : part
              ? {}
              : { photo: store.demo ? drawing(slug) : await drawingData(slug) }),
        },
        part,
      );
      setFiling(true);
      actions.say(part ? 'Changes saved' : `${saved.partId} filed under ${saved.group}`);
      if (!matchMedia('(prefers-reduced-motion: reduce)').matches)
        await new Promise((r) => setTimeout(r, 620));
      if (part) close(`${base}/parts/${saved.id}`);
      else go(`${base}/parts/${saved.id}`, true);
    } catch (err) {
      setBusy(false);
      setError((err as Error).message);
    }
  };
  return (
    <form className="sheet form" onSubmit={submit}>
      <h1>{part ? 'Edit part' : 'New part'}</h1>
      <label>
        Part ID
        <input
          className="id"
          value={partId}
          onChange={(e) => setPartId(e.target.value)}
          required
          maxLength={100}
          autoComplete="off"
          spellCheck={false}
          autoFocus={!part}
        />
      </label>
      <div className="pair">
        <label>
          {sorted && !chosen ? 'Drawer, suggested' : 'Drawer'}
          <select value={chosen} onChange={(e) => setChosen(e.target.value as GroupName | '')}>
            <option value="">{guess === 'Uncategorized' ? 'Pick a drawer' : guess}</option>
            {FAMILIES.map((family) => (
              <optgroup key={family} label={family}>
                {GROUPS.filter((g) => g.family === family).map((g) => (
                  <option key={g.name}>{g.name}</option>
                ))}
              </optgroup>
            ))}
          </select>
        </label>
        {!part && (
          <label>
            Quantity
            <input
              name="quantity"
              type="number"
              inputMode="numeric"
              defaultValue={1}
              min={0}
              max={1_000_000}
              step={1}
              required
            />
          </label>
        )}
      </div>
      <div
        className="photo"
        data-over={over}
        onDragOver={(e) => {
          e.preventDefault();
          setOver(true);
        }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setOver(false);
          void accept(e.dataTransfer.files[0]);
        }}
      >
        <img
          src={photo || part?.photo || drawing(slug)}
          alt="Picture for this part"
          width={160}
          height={160}
        />
        <div>
          <button type="button" className="button" onClick={() => file.current?.click()}>
            <Upload size={18} /> Use a photo
          </button>
          <span>or drop or paste one here</span>
        </div>
        <input
          ref={file}
          hidden
          type="file"
          aria-label="Photo"
          accept="image/png,image/jpeg,image/webp"
          onChange={(e) => {
            void accept(e.target.files?.[0]);
            e.target.value = '';
          }}
        />
      </div>
      <div className="pair">
        <label>
          Name
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={150} />
        </label>
        <label>
          Type
          <input value={type} onChange={(e) => setType(e.target.value)} maxLength={100} />
        </label>
      </div>
      <label>
        Kept in
        <input
          name="location"
          defaultValue={part?.location}
          placeholder="Shelf 2, box A"
          maxLength={100}
        />
      </label>
      <label>
        Used for
        <input value={usage} onChange={(e) => setUsage(e.target.value)} maxLength={500} />
      </label>
      <label>
        Notes
        <textarea name="notes" defaultValue={part?.notes} maxLength={2000} rows={3} />
      </label>
      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      <div className="row">
        <button className="button primary large" aria-disabled={busy}>
          {busy ? 'Saving' : part ? 'Save changes' : 'File it'}
        </button>
        <button
          type="button"
          className="button plain large"
          onClick={() => close(part ? `${base}/parts/${part.id}` : base || '/')}
        >
          Cancel
        </button>
      </div>
    </form>
  );
}
