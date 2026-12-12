// T-P2-31: a receiver-mutating built-in on an OWNED, NON-ESCAPING local builder is emitted as a rebinding of the
// local (`out := out ++ [x]`, `groups := JsMap.set groups k v`); every other receiver stays TSL-E313.

// --- extracted: the builders --------------------------------------------------------

/** qadi's `groupByHead` (`fixtures/apps/group-by-head.ts`): the get-then-push idiom over a map builder. */
export const groupByHead = (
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

/** The same idiom with `!==` and the branches swapped, a number key, and `unshift`. */
export const groupByParity = (xs: readonly number[]): Map<number, number[]> => {
  const groups = new Map<number, number[]>()
  for (const x of xs) {
    const key = x % 2
    const seen = groups.get(key)
    if (seen !== undefined) seen.unshift(x)
    else groups.set(key, [x])
  }
  return groups
}

export const doubled = (xs: readonly number[]): number[] => {
  const out: number[] = []
  for (const x of xs) out.push(x * 2)
  return out
}

export const reversed = (xs: readonly string[]): string[] => {
  const out: string[] = []
  for (const x of xs) out.unshift(x)
  return out
}

/** `pop` and `shift` as statements, a several-argument `push`, reads of the builder between its updates. */
export const trimmed = (xs: readonly number[]): number[] => {
  const out = [...xs]
  out.pop()
  out.shift()
  out.push(out.length, -1)
  return out
}

/** A `while` loop carries the builder (`TsLean.Loop.run`), next to an ordinary counter. */
export const upTo = (n: number): number[] => {
  const out: number[] = []
  let i = 0
  while (i < n) {
    out.push(i)
    i = i + 1
  }
  return out
}

/** Counting with a string-keyed map: `set` of an existing key keeps its position, `delete` and `size`. */
export const countWords = (words: readonly string[], drop: string): number => {
  const counts = new Map<string, number>()
  for (const w of words) counts.set(w, (counts.get(w) ?? 0) + 1)
  counts.delete(drop)
  return counts.size
}

/** A number-keyed map is updated by the fallible `setM`/`deleteM`. */
export const lastIndexByValue = (xs: readonly number[]): Map<number, number> => {
  const at = new Map<number, number>()
  let i = 0
  for (const x of xs) {
    at.set(x, i)
    i = i + 1
  }
  at.delete(0)
  return at
}

export const distinct = (xs: readonly string[], drop: string): string[] => {
  const seen = new Set<string>()
  for (const x of xs) seen.add(x)
  seen.delete(drop)
  return [...seen]
}

export const distinctNums = (xs: readonly number[]): number => {
  const seen = new Set<number>()
  for (const x of xs) seen.add(x)
  return seen.size
}

export const cleared = (xs: readonly string[]): number => {
  const m = new Map<string, number>()
  const s = new Set<string>()
  for (const x of xs) {
    m.set(x, 1)
    s.add(x)
  }
  m.clear()
  s.clear()
  m.set("z", 2)
  return m.size + s.size
}

// --- refused TSL-E313: the receiver is not an owned, non-escaping local builder -------------------

/** Another name holds the builder. */
export const aliased = (): number => {
  const out: number[] = []
  const alias = out
  out.push(1)
  return alias.length
}

/** A closure holds the builder (the `forEach` idiom). */
export const captured = (xs: readonly number[]): number[] => {
  const out: number[] = []
  xs.forEach((x) => out.push(x))
  return out
}

/** The call's result is kept. */
export const keptResult = (): number => {
  const out: number[] = []
  const n = out.push(1)
  return n + out.length
}

/** A parameter is not owned by the function. */
export const onParameter = (xs: number[]): number => {
  xs.push(1)
  return xs.length
}

/** The builder is stored in another value. */
export const stored = (): number => {
  const out: number[] = []
  const holder = [out]
  out.push(1)
  return holder[0]!.length
}

/** `splice` has no rebinding (relative-index clamping has no Lean model): it stays refused. */
export const spliced = (): number[] => {
  const out = [1, 2, 3]
  out.splice(0, 1)
  return out
}

/** A `finally` runs after `return out` handed the array out: the caller sees the push. */
export const pushedInFinally = (): number[] => {
  const out: number[] = []
  try {
    return out
  } finally {
    out.push(1)
  }
}

/** JavaScript's `for…of` is live: the loop sees its own pushes. */
export const liveIteration = (): number[] => {
  const out = [1, 2]
  for (const x of out) {
    if (out.length < 4) out.push(x)
  }
  return out
}

/** Two write-backs of one entry: the second must see the first. */
export const pushedTwice = (): Map<string, string[]> => {
  const m = new Map<string, string[]>()
  m.set("a", [])
  const e = m.get("a")
  if (e !== undefined) {
    e.push("x")
    e.push("y")
  }
  return m
}

/** The entry is replaced between the get and the push: JavaScript's push reaches the old array, not the map. */
export const pushedAfterSet = (): Map<string, string[]> => {
  const m = new Map<string, string[]>()
  m.set("a", ["old"])
  const e = m.get("a")
  m.set("a", [])
  if (e !== undefined) e.push("x")
  return m
}

/** The stored array has another holder, which sees the push. */
export const pushedShared = (): number => {
  const shared: string[] = []
  const m = new Map<string, string[]>()
  m.set("a", shared)
  const e = m.get("a")
  if (e !== undefined) e.push("x")
  return shared.length
}

/** A callback is handed the builder (`map`'s third argument) and keeps it: `keep[0]` IS `out`, and sees the push. */
export const handedToCallback = (): number => {
  const out: number[] = [1]
  const keep = out.map((_x, _i, arr) => arr)
  out.push(2)
  return keep[0]!.length
}

/** The source never `set`s the map: the write-back is not rewritten (no `Map#set` call node registers its external). */
export const pushedWithoutSet = (k: string): Map<string, string[]> => {
  const m = new Map<string, string[]>()
  const e = m.get(k)
  if (e !== undefined) e.push("x")
  return m
}
