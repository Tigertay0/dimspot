/**
 * The street in the homepage's scroll scene: 41 houses in three rows, one per
 * report. Built from a fixed seed, so the server and the browser draw the same.
 */
export interface House {
  id: number;
  /** 0 is the nearest row, 2 the farthest. */
  row: 0 | 1 | 2;
  x: number;
  y: number;
  width: number;
  height: number;
  roof: number;
  windows: { x: number; y: number; width: number; height: number }[];
}

export const STREET = { width: 1440, height: 420 };

const ROWS = [
  { count: 11, base: 420, width: 96, height: 104, roof: 46 },
  { count: 14, base: 330, width: 76, height: 78, roof: 36 },
  { count: 16, base: 258, width: 60, height: 56, roof: 28 },
] as const;

function random(seed: number) {
  let state = seed;
  return () => {
    state = (state * 16807) % 2147483647;
    return (state - 1) / 2147483646;
  };
}

const round = (value: number) => Math.round(value * 10) / 10;

export function buildStreet(): House[] {
  const rand = random(41);
  let id = 0;
  return ROWS.flatMap(({ count, base, width: w, height: h, roof }, row) => {
    const step = STREET.width / count;
    return Array.from({ length: count }, (_, i): House => {
      // The middle house of the front row is "yours": no jitter, always centered.
      const yours = row === 0 && i === (count - 1) / 2;
      const width = yours ? w : w * (0.85 + rand() * 0.35);
      const height = yours ? h : h * (0.8 + rand() * 0.45);
      const drift = yours ? 0 : (rand() - 0.5) * (step - width) * 0.8;
      const x = step * (i + 0.5) - width / 2 + drift;
      const y = base - height;

      const columns = width > 70 ? 3 : 2;
      const floors = height > 70 ? 2 : 1;
      const paneW = width * 0.16;
      const paneH = Math.min(height * 0.2, paneW * 1.35);
      const windows = Array.from({ length: columns * floors }, (_, n) => ({
        x: round(x + (width / (columns + 1)) * ((n % columns) + 1) - paneW / 2),
        y: round(y + height * (floors === 2 ? 0.16 + 0.4 * Math.floor(n / columns) : 0.28)),
        width: round(paneW),
        height: round(paneH),
        // Someone is always out; your own house has every light on.
      })).filter(() => yours || rand() > 0.22);

      return {
        id: id++,
        row: row as House["row"],
        x: round(x),
        y: round(y),
        width: round(width),
        height: round(height),
        roof,
        windows,
      };
    });
  });
}

/** Stars, which a lit street hides and a dark one does not. */
export function buildStars(count: number) {
  const rand = random(7);
  return Array.from({ length: count }, () => ({
    x: round(rand() * 100),
    y: round(rand() * 100),
    size: rand() > 0.8 ? 2 : 1,
    opacity: round(0.3 + rand() * 0.6),
  }));
}

export const YOURS = (ROWS[0].count - 1) / 2;

const middle = (house: House) => ({ x: house.x + house.width / 2, y: house.y + house.height });

/** The order the houses go dark in: yours, then outward from it. */
export function outageOrder(houses: House[]): number[] {
  const home = middle(houses[YOURS]);
  const distance = (house: House) => {
    const at = middle(house);
    // Rows are closer together on paper than they are on the ground.
    return Math.hypot(at.x - home.x, (at.y - home.y) * 2);
  };
  return [...houses].sort((a, b) => distance(a) - distance(b)).map((house) => house.id);
}

/** Share of the scroll at which the street starts, and has finished, going dark. */
export const SPREAD = { from: 0.24, to: 0.8 };

/** How many houses are dark at a point in the scroll, 0 to 1. Yours is first, almost at once. */
export function darkAt(progress: number, total: number): number {
  if (progress < 0.06) return 0;
  if (progress <= SPREAD.from) return 1;
  const share = Math.min(1, (progress - SPREAD.from) / (SPREAD.to - SPREAD.from));
  // A few at first, then many: how reports of a real outage come in.
  return Math.min(total, 1 + Math.floor(share ** 1.6 * (total - 1) + 1e-6));
}

/** Where in the scroll the nth house (0 is yours) goes dark: the inverse of darkAt. */
export function darkFrom(n: number, total: number): number {
  if (n === 0) return 0.06;
  return SPREAD.from + (n / (total - 1)) ** (1 / 1.6) * (SPREAD.to - SPREAD.from);
}
