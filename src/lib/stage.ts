// Screens pose the cabinet by setting a layer. Later layers win; open drawers add up.
export type Held = { drawer: string; key: string; lift: number } | null;
export type Pose = {
  open?: Record<string, number>;
  focus?: string | null;
  held?: Held;
  painted?: Set<string>;
};
const ORDER = ['route', 'screen', 'hover', 'pulse'] as const;
type Layer = (typeof ORDER)[number];
const layers: Partial<Record<Layer, Pose | null>> = {};
const listeners = new Set<() => void>();

export const stage = {
  set(layer: Layer, pose: Pose | null) {
    layers[layer] = pose;
    listeners.forEach((run) => run());
  },
  pose() {
    const out = {
      open: new Map<string, number>(),
      focus: null as string | null,
      held: null as Held,
      painted: null as Set<string> | null,
    };
    for (const name of ORDER) {
      const pose = layers[name];
      if (!pose) continue;
      for (const [slug, far] of Object.entries(pose.open ?? {}))
        out.open.set(slug, Math.max(far, out.open.get(slug) ?? 0));
      if (pose.focus !== undefined) out.focus = pose.focus;
      if (pose.held !== undefined) out.held = pose.held;
      if (pose.painted) out.painted = pose.painted;
    }
    return out;
  },
  subscribe(run: () => void) {
    listeners.add(run);
    return () => void listeners.delete(run);
  },
  /** Opens a drawer for a moment. */
  pulse(slug: string) {
    stage.set('pulse', { open: { [slug]: 0.75 } });
    clearTimeout(timer);
    timer = setTimeout(() => stage.set('pulse', null), 620);
  },
  /** Where a drawer front is on screen. Filled in by the stage once it is mounted. */
  point: (_slug: string): { x: number; y: number } | null => null,
};
let timer: ReturnType<typeof setTimeout> | undefined;
