/** Room that one pin or group circle needs on screen, so that no two overlap. */
const WIDTH = 40;
const HEIGHT = 44;

export interface ScreenPoint { x: number; y: number }

function overlap(a: ScreenPoint, b: ScreenPoint) {
  return Math.abs(a.x - b.x) < WIDTH && Math.abs(a.y - b.y) < HEIGHT;
}

/** Joins pins that would cover each other. A group stands at its first member; `alone` always keeps its own pin. */
export function groupPins<T>(items: readonly T[], pointOf: (item: T) => ScreenPoint, alone?: T): T[][] {
  const groups: { at: ScreenPoint; items: T[] }[] = [];
  const single: T[][] = [];
  for (const item of items) {
    if (item === alone) { single.push([item]); continue; }
    const at = pointOf(item);
    const group = groups.find(candidate => overlap(candidate.at, at));
    if (group) group.items.push(item);
    else groups.push({ at, items: [item] });
  }
  return [...groups.map(group => group.items), ...single];
}

/** The first zoom level, from `from` to `to`, at which nothing covers the chosen pin. */
export function clearZoom<T>(items: readonly T[], chosen: T, pointAt: (item: T, zoom: number) => ScreenPoint, from: number, to: number): number {
  for (let zoom = from; zoom < to; zoom++) {
    const at = pointAt(chosen, zoom);
    if (!items.some(item => item !== chosen && overlap(pointAt(item, zoom), at))) return zoom;
  }
  return Math.max(from, to);
}
