// T-P6-74: `unknown`-valued records through `Object.entries` / `Object.fromEntries`, `map` / `filter` over
// `[string, unknown]` pairs, tuple literals storing an `unknown` value, and `Object.fromEntries([])` in an `unknown` slot.
// `projectRec` / `project` are `fixtures/apps/field-path-project.ts`'s, verbatim (helpers included).
export type Pair = readonly [string, unknown]

export const entriesOf = (v: Record<string, unknown>) => Object.entries(v)

export const projectedPairs = (v: Record<string, unknown>): ReadonlyArray<Pair | undefined> =>
  Object.entries(v).map(([key, child]): Pair | undefined => (key === "drop" ? undefined : [key, child]))

export const indexedPairs = (v: Record<string, unknown>): ReadonlyArray<Pair> => Object.entries(v).map((kv): Pair => [kv[0], kv[1]])

export const present = (xs: ReadonlyArray<Pair | undefined>): ReadonlyArray<Pair> => xs.filter((e): e is Pair => e !== undefined)

// A `filter` that keeps the pairs as they are (no narrowing): the receiver's element is the result's.
export const withoutA = (xs: ReadonlyArray<Pair>): ReadonlyArray<Pair> => xs.filter((p) => p[0] !== "a")

export const fromPairs = (xs: ReadonlyArray<Pair>): Record<string, unknown> => Object.fromEntries(xs)

export const emptyRecord = (): Record<string, unknown> => Object.fromEntries([])

export const pairOf = (k: string, c: unknown): Pair => [k, c]

export const pairOfRecord = (k: string, v: Record<string, unknown>): Pair => [k, v]

export const emptyUnknown = (): unknown => Object.fromEntries([])

export const emptyInPair = (k: string): Pair => [k, Object.fromEntries([])]

export const emptyInOptionalPair = (k: string, star: boolean): Pair | undefined => (star ? [k, Object.fromEntries([])] : undefined)

export const objectInPair = (k: string, c: unknown): Pair | undefined => (typeof c === "object" && c !== null ? [k, c] : undefined)

export const pairList = (k: string, c: unknown): readonly Pair[] => [[k, c]]

export const numbersAsUnknown = (m: Record<string, number>): unknown => m

export const recordAsUnknown = (m: Record<string, unknown>): unknown => m

// An ES `Map` is no plain object: it has no conversion to the carrier (the translator refuses it).
export const esMapAsUnknown = (m: ReadonlyMap<string, unknown>): unknown => m

export const roundTrip = (v: Record<string, unknown>): Record<string, unknown> => Object.fromEntries(Object.entries(v))

/** Groups path tails by their first remaining segment, consuming it. */
const groupByHead = (
  tails: ReadonlyArray<ReadonlyArray<string>>,
): ReadonlyMap<string, ReadonlyArray<ReadonlyArray<string>>> => {
  const groups = new Map<string, Array<ReadonlyArray<string>>>();
  for (const tail of tails) {
    const head = tail[0];
    if (head === undefined) continue;
    const rest = tail.slice(1);
    const existing = groups.get(head);
    if (existing === undefined) groups.set(head, [rest]);
    else existing.push(rest);
  }
  return groups;
};

const grantsWhole = (tails: ReadonlyArray<ReadonlyArray<string>>): boolean =>
  tails.some((tail) => tail.length === 0) || tails.some((tail) => (tail.length === 1 ? tail[0] : "") === "**");

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const sizeOf = (v: Record<string, unknown>): number => Object.entries(v).length

// A value narrowed to a plain object by the user predicate, read at a `Record<string, unknown>` parameter.
export const sizeIfPlain = (c: unknown): number => (isPlainObject(c) ? sizeOf(c) : -1)

// Narrowed alike and read in parentheses at the `Record<string, unknown>` parameter.
export const sizeIfPlainParen = (c: unknown): number => (isPlainObject(c) ? sizeOf((c)) : -1)

// Narrowed alike and read at a `Record<string, unknown>` parameter whose result shows the entries in their own order.
export const entriesIfPlain = (c: unknown): ReadonlyArray<Pair> => (isPlainObject(c) ? entriesOf(c) : [])

const projectRec = (
  value: Record<string, unknown>,
  tails: ReadonlyArray<ReadonlyArray<string>>,
): Record<string, unknown> | undefined => {
  if (grantsWhole(tails)) {
    return value;
  }
  if (typeof value === "object" && value !== null && !Array.isArray(value)) {
    const deeper = groupByHead(tails.filter((t) => (t.length === 1 ? t[0] : "") !== "*" && (t.length === 1 ? t[0] : "") !== "**"));
    const starOne = tails.some((t) => (t.length === 1 ? t[0] : "") === "*");
    const entries = Object.entries(value).map(([key, child]): readonly [string, unknown] | undefined => {
      const childTails = deeper.get(key);
      if (childTails === undefined) {
        return starOne
          ? [key, typeof child === "object" && child !== null && !Array.isArray(child) ? Object.fromEntries([]) : child]
          : undefined;
      }
      if (grantsWhole(childTails)) {
        return [key, child];
      }
      if (!(typeof child === "object" && child !== null && !Array.isArray(child))) {
        return starOne ? [key, child] : undefined;
      }
      if (isPlainObject(child)) {
        const projected = projectRec(child, childTails);
        if (projected === undefined) {
          return starOne ? [key, Object.fromEntries([])] : undefined;
        }
        return [key, projected];
      }
      return starOne ? [key, child] : undefined;
    }).filter((entry): entry is readonly [string, unknown] => entry !== undefined);
    return entries.length === 0 ? undefined : Object.fromEntries(entries);
  }
  return undefined;
};

export const project = (data: Record<string, unknown>, specs: ReadonlyArray<string>): Record<string, unknown> => {
  const result = projectRec(data, specs.map((s) => s.split(".")));
  if (result === undefined) {
    return Object.fromEntries([]);
  }
  return result;
};
