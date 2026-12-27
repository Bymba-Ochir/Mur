import { describe, expect, it } from 'vitest';
import { clearZoom, groupPins } from '../../lib/mapPinGroups';

const at = (name: string, x: number, y = 0) => ({ name, x, y });
const names = (groups: { name: string }[][]) => groups.map(group => group.map(({ name }) => name).join('+'));
const point = ({ x, y }: { x: number; y: number }) => ({ x, y });

describe('clinic pins that would cover each other', () => {
  it('are joined, and pins with room stay apart', () => {
    expect(names(groupPins([at('a', 0), at('b', 39, 43), at('c', 40), at('d', 0, 44)], point))).toEqual(['a+b', 'c', 'd']);
  });

  it('leave no two drawn places covering each other', () => {
    const pins = Array.from({ length: 60 }, (_, index) => at(String(index), (index * 37) % 211, (index * 53) % 197));
    const groups = groupPins(pins, point);
    expect(groups.flat()).toHaveLength(60);
    groups.forEach(([a], index) => groups.slice(index + 1).forEach(([b]) => {
      expect(Math.abs(a.x - b.x) >= 40 || Math.abs(a.y - b.y) >= 44).toBe(true);
    }));
  });

  it('never swallow the chosen clinic', () => {
    const pins = [at('a', 0), at('b', 5), at('c', 8)];
    expect(names(groupPins(pins, point, pins[1]))).toEqual(['a+c', 'b']);
  });

  it('get as much zoom as the chosen one needs to stand free', () => {
    const pins = [at('a', 0), at('b', 0.004)];
    const scaled = ({ x, y }: { x: number; y: number }, zoom: number) => ({ x: x * 2 ** zoom, y: y * 2 ** zoom });
    expect(clearZoom(pins, pins[0], scaled, 12, 18)).toBe(14);
    expect(clearZoom([pins[0], at('same', 0)], pins[0], scaled, 12, 18)).toBe(18);
    expect(clearZoom(pins, pins[0], scaled, 16, 18)).toBe(16);
  });
});
