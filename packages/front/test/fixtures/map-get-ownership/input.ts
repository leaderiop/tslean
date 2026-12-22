/** T-P2-138: R-Escape reads a call the translator models (`find`, `at`, `Map#get`: a `libCall`) and one it does not
 * (`findLast`: an `extCall`) through the same catalogue row: the receiver is read, a kept part of it escapes. */

/** A slot of the builder is written after a part of it was read out: the part is not that slot's storage. */
export function slotAfterFind(): readonly number[] | undefined {
  const out: number[][] = [[1], [2]]
  const kept = out.find((x) => x.length > 0)
  out[0] = [9]
  return kept
}

export function slotAfterFindLast(): readonly number[] | undefined {
  const out: number[][] = [[1], [2]]
  const kept = out.findLast((x) => x.length > 0)
  out[0] = [9]
  return kept
}

interface Row {
  n: number
}

/** A value the builder holds is written after a kept part of it was read out: `kept` may see the write. */
export function partAfterFind(): Row | undefined {
  const box: { readonly rows: Row[]; readonly first: Row } = { rows: [{ n: 2 }], first: { n: 1 } }
  const kept = box.rows.find((r) => r.n > 0)
  box.first.n = 9
  return kept
}

export function partAfterFindLast(): Row | undefined {
  const box: { readonly rows: Row[]; readonly first: Row } = { rows: [{ n: 2 }], first: { n: 1 } }
  const kept = box.rows.findLast((r) => r.n > 0)
  box.first.n = 9
  return kept
}

/** A map builder read by `get` between its writes (the get-then-set idiom). */
export function counted(words: readonly string[]): ReadonlyMap<string, readonly string[]> {
  const groups = new Map<string, readonly string[]>()
  for (const w of words) {
    const seen = groups.get(w)
    if (seen === undefined) groups.set(w, [w])
    else groups.set(w, [...seen, w])
  }
  return groups
}

/** The get-then-push idiom whose entry the caller also keeps: the push reaches both holders. */
export function entryKept(k: string): readonly string[] | undefined {
  const m = new Map<string, string[]>()
  m.set(k, ["a"])
  const kept = m.get(k)
  const e = m.get(k)
  if (e !== undefined) e.push("b")
  return kept
}

/** A primitive receiver holds no storage: the string is borrowed, not escaping. */
export function parts(path: string): readonly string[] {
  return path.split(".")
}

export function readBox(box: { readonly path: string }): readonly string[] {
  return box.path.split(".")
}

/** An array receiver's elements are handed out by a kept result. */
export function firstRow(rows: readonly (readonly number[])[]): readonly number[] | undefined {
  return rows.at(0)
}

/** A callee that keeps its argument in its result, and says which index to read. */
function keepIn(r: readonly number[], n: number): { readonly held: readonly number[]; readonly at: number } {
  return { held: r, at: n }
}

/** The call in a receiver's index key runs, and an unknown callee may keep `y`: the later write may be seen. */
export function keyThenSlice(t: readonly (readonly number[])[], cb: (r: Row) => number): readonly number[] | undefined {
  const y: Row = { n: 1 }
  const kept = t[cb(y)]?.slice(0)
  y.n = 9
  return kept
}

export function keyThenGet(t: readonly ReadonlyMap<string, Row>[], k: string, cb: (r: Row) => number): Row | undefined {
  const y: Row = { n: 1 }
  const kept = t[cb(y)]?.get(k)
  y.n = 9
  return kept
}

export function keyThenFindLast(t: readonly (readonly Row[])[], cb: (r: Row) => number): Row | undefined {
  const y: Row = { n: 1 }
  const kept = t[cb(y)]?.findLast((r) => r.n > 0)
  y.n = 9
  return kept
}

/** `y` was handed to a callee that keeps it, so the result of `mkUser` is not fresh and its caller may not write it. */
function mkUser(ts: readonly (readonly number[])[]): number[] {
  const y: number[] = [1]
  const kept = ts[keepIn(y, 0).at]?.slice(0)
  if (kept === undefined) return [2]
  return y
}

export function useUser(ts: readonly (readonly number[])[]): number {
  const d = mkUser(ts)
  d.push(7)
  return d.length
}
