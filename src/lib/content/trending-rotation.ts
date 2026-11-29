/**
 * Deterministická „trending" rotace pro homepage.
 *
 * Stejná pro všechny uživatele v daném období — žádná randomizace na klientu,
 * žádné cookies. Stránka se revaliduje (ISR), takže se sada obmění při první
 * revalidaci po přelomu periody. Když se někdo vrátí ten samý den, vidí stejné
 * interprety (což je přesně to, co chceme — „přirozené" chování).
 *
 * Pattern: pool = N nejznámějších, zobrazí se `count`. Každá perioda udělá
 * 1–3 výměny (jedna ven, jedna dovnitř). Sada se tedy mění postupně, ne celá
 * najednou — působí to jako reálný trending, ne jako random shuffle.
 */

const PERIOD_MS = 3 * 24 * 60 * 60 * 1000; // 3 dny
const EPOCH = Date.UTC(2026, 0, 1); // pevná epocha → stabilní periody
const SEED = 42;

function mulberry32(seed: number) {
  return function () {
    let t = (seed += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Index aktuální 3denní periody (od pevné epochy). */
export function currentPeriod(now: number = Date.now()): number {
  return Math.floor((now - EPOCH) / PERIOD_MS);
}

/**
 * Vybere `count` položek z `pool` deterministicky pro danou periodu.
 *
 * Start = prvních `count` (nejznámější). Každá perioda provede 1–3 výměny,
 * replay od periody 0 → sada se mění postupně.
 */
export function rotatePool<T extends { id: string }>(
  pool: T[],
  count: number,
  period: number,
): T[] {
  if (pool.length <= count) return pool.slice();

  const ids = pool.map((x) => x.id);
  const current = ids.slice(0, count);
  const prng = mulberry32(SEED); // pevný seed → stejná sekvence pro všechny

  for (let p = 0; p <= period; p++) {
    const swaps = 1 + Math.floor(prng() * 3); // 1–3 výměny za periodu
    for (let s = 0; s < swaps; s++) {
      const removeIdx = Math.floor(prng() * current.length);
      const outside = ids.filter((id) => !current.includes(id));
      if (outside.length === 0) break;
      const addIdx = Math.floor(prng() * outside.length);
      current[removeIdx] = outside[addIdx];
    }
  }

  const byId = new Map(pool.map((x) => [x.id, x] as const));
  return current
    .map((id) => byId.get(id))
    .filter((x): x is T => Boolean(x));
}
