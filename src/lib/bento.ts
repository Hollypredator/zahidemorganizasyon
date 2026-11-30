// Hizmet kartlari icin irili ufakli (bento) yerlesim.
//
// Eskiden 12 hizmete gore elle yazilmis sabit bir tablo vardi; hizmet sayisi 12'den
// farkli olunca (panelden ekleme/silme) bosluk kaliyor ya da sayfa cokuyordu.
// Burada her hizmet sayisi icin 4 sutunluk izgarayi BOSLUKSUZ dolduran bir yerlesim
// hesaplanir. Tercih sirasi eski tasarimin deseni (buyuk, kucuk, buyuk, kucuk, genis...)
// oldugu icin 12 hizmette birebir ayni gorunum cikar.
//
// L = 2x2 (buyuk), W = 2x1 (genis), T = 1x2 (dikey), s = 1x1 (kucuk)

export type BentoKind = "L" | "W" | "T" | "s";

const SPAN: Record<BentoKind, { c: number; r: number }> = {
  L: { c: 2, r: 2 },
  W: { c: 2, r: 1 },
  T: { c: 1, r: 2 },
  s: { c: 1, r: 1 },
};

// Eski tasarimdaki sira
const CYCLE: BentoKind[] = ["L", "s", "L", "s", "W", "s", "W", "s", "s", "s", "s", "s"];
const ALTERNATIVES: BentoKind[] = ["s", "W", "T", "L"];
const COLS = 4;
const MAX_STEPS = 300_000;

function place(grid: boolean[][], kind: BentoKind): boolean {
  const { c, r } = SPAN[kind];
  for (let row = 0; ; row++) {
    while (grid.length < row + r) grid.push(new Array(COLS).fill(false));
    for (let col = 0; col + c <= COLS; col++) {
      let free = true;
      for (let dr = 0; dr < r && free; dr++) for (let dc = 0; dc < c; dc++) if (grid[row + dr][col + dc]) { free = false; break; }
      if (free) {
        for (let dr = 0; dr < r; dr++) for (let dc = 0; dc < c; dc++) grid[row + dr][col + dc] = true;
        return true;
      }
    }
    if (row > 200) return false;
  }
}

function holes(grid: boolean[][]): number {
  let n = 0;
  for (const row of grid) for (const cell of row) if (!cell) n++;
  return n;
}

export function buildBento(n: number): BentoKind[] {
  if (n <= 0) return [];
  const result: BentoKind[] = [];
  let steps = 0;

  const dfs = (i: number, grid: boolean[][]): boolean => {
    if (++steps > MAX_STEPS) return false;
    if (i === n) return holes(grid) === 0;
    const remaining = n - i;
    const order = [CYCLE[i % CYCLE.length], ...ALTERNATIVES.filter((k) => k !== CYCLE[i % CYCLE.length])];
    for (const kind of order) {
      const next = grid.map((row) => row.slice());
      if (!place(next, kind)) continue;
      // Kalan kartlar (en az 1 hucre) doldurabileceginden fazla bosluk varsa bu dal olmaz
      if (holes(next) - (COLS - (next[next.length - 1].filter(Boolean).length % COLS || COLS)) * 0 > remaining * 4 + COLS) continue;
      result[i] = kind;
      if (dfs(i + 1, next)) return true;
    }
    return false;
  };

  if (dfs(0, [])) return result.slice(0, n);
  // Yedek: hepsi kucuk kart (bosluk olabilir ama sayfa bozulmaz)
  return new Array(n).fill("s");
}

// Tailwind sinif adlari statik olmali; bu yuzden tam metin.
export const BENTO_CLASS: Record<BentoKind, string> = {
  L: "lg:col-span-2 lg:row-span-2",
  W: "lg:col-span-2",
  T: "lg:row-span-2",
  s: "",
};
