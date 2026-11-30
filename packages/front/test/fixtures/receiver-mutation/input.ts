// T-P0-47 fixture: receiver-mutating built-in calls. A receiver mutation is not
// carried by the value semantics (a Lean `let` is immutable and the call's
// result is bound to `_`), so it must be REFUSED (TSL-E313) unless the mutated
// operand is a fresh temporary nobody else can observe. Every function is
// self-contained so one refusal never hides another's status.

export type Bag = { items: number[]; tags: Map<string, number>; n: number }

// --- refused: the receiver is a LOCAL builder --------------------------------

export const localPush = (): number[] => { const out: number[] = []; out.push(1); return out }
export const localUnshift = (): number[] => { const out: number[] = [2]; out.unshift(1); return out }
export const localPop = (): number => { const out: number[] = [1, 2]; out.pop(); return out.length }
export const localShift = (): number => { const out: number[] = [1, 2]; out.shift(); return out.length }
export const localSplice = (): number[] => { const out: number[] = [1, 2, 3]; out.splice(1, 1); return out }
export const localSort = (xs: readonly number[]): number[] => { const out = [...xs]; out.sort(); return out }
export const localReverse = (xs: readonly number[]): number[] => { const out = [...xs]; out.reverse(); return out }
export const localFill = (): number[] => { const out: number[] = [1, 2]; out.fill(0); return out }
export const localCopyWithin = (): number[] => { const out: number[] = [1, 2, 3]; out.copyWithin(0, 1); return out }
export const localMapSet = (): Map<string, number> => { const m = new Map<string, number>(); m.set("a", 1); return m }
export const localMapDelete = (): Map<string, number> => { const m = new Map<string, number>(); m.delete("a"); return m }
export const localMapClear = (): Map<string, number> => { const m = new Map<string, number>(); m.clear(); return m }
export const localSetAdd = (): Set<number> => { const s = new Set<number>(); s.add(1); return s }
export const localSetDelete = (): Set<number> => { const s = new Set<number>([1]); s.delete(1); return s }
export const localSetClear = (): Set<number> => { const s = new Set<number>([1]); s.clear(); return s }
export const localAssign = (a: { x: number }): { x: number; y: number } => {
  const t = { x: a.x, y: 0 }
  Object.assign(t, { y: 1 })
  return t
}

// The shape that started it (fixtures/apps/group-by-head.ts).
export const groupBuilder = (tails: ReadonlyArray<ReadonlyArray<string>>): Map<string, Array<ReadonlyArray<string>>> => {
  const groups = new Map<string, Array<ReadonlyArray<string>>>()
  for (const tail of tails) {
    const head = tail[0]
    if (head === undefined) continue
    const rest = tail.slice(1)
    const existing = groups.get(head)
    if (existing === undefined) groups.set(head, [rest])
    else existing.push(rest)
  }
  return groups
}

// The result of the call is used, the mutation is still observable afterwards.
export const localPushLength = (): number => { const out: number[] = []; const n = out.push(1); return n + out.length }
export const localSortResult = (xs: readonly number[]): number[] => { const tmp = [...xs]; const sorted = tmp.sort(); return tmp.length === sorted.length ? tmp : sorted }

// --- refused: the receiver is a PARAMETER (the caller observes the update) ---

export const paramPush = (xs: number[]): void => { xs.push(1) }
export const paramSort = (xs: number[]): number[] => xs.sort()
export const paramReverse = (xs: number[]): number[] => xs.reverse()
export const paramSplice = (xs: number[]): number[] => xs.splice(0, 1)
export const paramMapSet = (m: Map<string, number>): void => { m.set("a", 1) }
export const paramMapDelete = (m: Map<string, number>): boolean => m.delete("a")
export const paramSetAdd = (s: Set<number>): void => { s.add(1) }
export const paramAssign = (t: { x: number }): { x: number } => Object.assign(t, { x: 2 })
export const paramFreeze = (t: { x: number }): Readonly<{ x: number }> => Object.freeze(t)

// --- refused: reachable from a parameter, a local, a call or a module const ---

export const fieldOfParamPush = (b: Bag): void => { b.items.push(1) }
export const fieldOfParamMapSet = (b: Bag): void => { b.tags.set("a", 1) }
export const elementOfParamPush = (xss: number[][]): void => { xss[0]?.push(1) }
export const viaLoopBinding = (xss: number[][]): void => { for (const xs of xss) xs.push(1) }
export const viaLambdaParam = (xss: number[][]): void => { xss.forEach((xs) => xs.push(1)) }
export const viaLambdaBlock = (xss: number[][]): void => { xss.forEach((xs) => { xs.sort() }) }
export const viaGetResult = (m: Map<string, number[]>): void => { m.get("a")?.push(1) }
const shared: number[] = [1, 2, 3]
export const viaModuleConst = (): number[] => { shared.push(4); return shared }
export const viaCondition = (c: boolean, xs: number[]): number => (c ? xs : [1]).push(2)
export const viaCastOfLocal = (xs: number[]): number => (xs as number[]).push(2)
export const insideIf = (c: boolean, xs: number[]): void => { if (c) { xs.push(1) } }
export const insideSwitch = (k: "a" | "b", xs: number[]): void => { switch (k) { case "a": xs.push(1); return; default: return } }
export const insideWhile = (xs: number[]): void => { let i = 0; while (i < 3) { xs.push(i); i = i + 1 } }
export const insideCondition = (xs: number[]): boolean => xs.pop() === undefined
export const asArgument = (xs: number[]): number => Math.max(xs.push(1), 0)
export const asTemplate = (xs: number[]): string => `${xs.push(1)}`
export const inObjectField = (xs: number[]): { n: number } => ({ n: xs.push(1) })
export const inArrayItem = (xs: number[]): number[] => [xs.push(1)]

// --- refused: an indirect invocation (the callee is a value the IR does not carry) ---

export const indirectCall = (xs: number[]): number => xs.push.call(xs, 1)
export const indirectApply = (xs: number[]): number => xs.push.apply(xs, [1])
export const indirectBind = (xs: number[]): number => { const f = xs.push.bind(xs); return f(1) }

// --- refused in a class method and a module constant initialiser --------------

export class Pusher {
  readonly label: string

  push(xs: number[]): number { return xs.push(1) }
  sorted(xs: readonly number[]): number[] { return [...xs].sort() }
}
export const pushedLength = shared.push(5)
export const sortedTable = [...shared].sort()

// --- accepted: a fresh temporary nobody else can observe ---------------------

export const tempSpreadSort = (xs: readonly number[]): number[] => [...xs].sort()
export const tempSliceSort = (xs: readonly number[]): number[] => xs.slice().sort()
export const tempSpreadReverse = (xs: readonly number[]): number[] => [...xs].reverse()
export const tempLiteralPush = (): number => [1, 2].push(3)
export const tempSetSpread = (a: readonly number[]): number[] => [...new Set(a)].sort()
export const tempSortReverse = (xs: readonly number[]): number[] => [...xs].sort().reverse()
export const tempFilterSort = (xs: readonly number[]): number[] => xs.filter((x) => x > 0).sort()
export const tempMapSort = (xs: readonly number[]): number[] => xs.map((x) => x + 1).sort()
export const tempConcatSort = (a: readonly number[], b: readonly number[]): number[] => a.concat(b).sort()
export const tempSplitSort = (s: string): string[] => s.split(",").sort()
export const tempNewMapSet = (): number => new Map<string, number>().set("a", 1).size
export const tempNewSetAdd = (): number => new Set<number>().add(1).size
export const tempObjectAssign = (a: { x: number }): { x: number; y: number } => Object.assign({ y: 1 }, a)
export const tempSpreadObjectAssign = (a: { x: number }): { x: number } => Object.assign({ ...a }, { x: 2 })
export const tempFrozenLiteral = (): Readonly<{ x: number }> => Object.freeze({ x: 1 })
export const tempLiteralInBranch = (c: boolean): number[] => (c ? [2, 1] : [4, 3]).sort()

// --- accepted: non-mutating members, and reads of locals/parameters ---------

export const readSlice = (xs: readonly number[]): number[] => { const ys = xs.slice(); return ys }
export const readConcat = (xs: readonly number[]): number[] => xs.concat([1])
export const readMap = (m: ReadonlyMap<string, number>): number | undefined => m.get("a")
export const readSetHas = (s: ReadonlySet<number>): boolean => s.has(1)
export const readIncludes = (xs: readonly number[]): boolean => xs.includes(1)
export const readToSorted = (xs: readonly number[]): number[] => xs.toSorted()
export const readToReversed = (xs: readonly number[]): number[] => xs.toReversed()
export const readSpreadUpdate = (b: { n: number }): { n: number } => ({ ...b, n: 2 })
export const readMapNew = (xs: readonly number[]): number[] => xs.map((x) => x + 1)
export const readLocalBuilderByFold = (xs: readonly number[]): number[] => xs.reduce((acc: number[], x) => [...acc, x], [])

// --- refused: an interior assignment (TSL-E314). Lean rebinds only the ROOT name: a `let` local
// builds and silently keeps the old value in every alias, element view and closure; a `const` or a
// parameter is rejected by Lean today (loud) and is refused here so an emitter change cannot make it silent.

export const interiorAliasField = (): number => { let o = { n: 1 }; const p = o; o.n = 2; return p.n }
export const interiorAliasIndex = (): number => { let a = [1, 2]; const b = a; a[0] = 9; return b[0] ?? 0 }
export const interiorAliasParam = (q: { n: number }): number => { let o = q; o.n = 2; return q.n }
export const interiorAliasClosure = (): number => { let o = { n: 1 }; const f = () => o.n; o.n = 5; return f() }
export const interiorNested = (): number => { let o = { a: { n: 1 } }; const e = o.a; o.a.n = 7; return e.n }
export const interiorConst = (): number => { const o = { n: 1 }; o.n = 2; return o.n }
export const interiorParamField = (b: Bag): number => { b.n = 5; return b.n }
export const interiorParamIndex = (xs: number[]): void => { xs[0] = 1 }
export const interiorLength = (): number => { const a = [1, 2]; a.length = 0; return a.length }
export const interiorCompound = (): number => { let o = { n: 1 }; o.n += 1; return o.n }
export const interiorInLambda = (): number[] => [1, 2].map((x) => { const o = { n: 0 }; o.n = x; return o.n })

// --- T-P0-48: still refused (TSL-E314). The re-admitted shape (`interior/input.ts`) is a depth-1 field
// assignment on a `let` record local initialised by fresh storage whose every other use is a field or index
// read or `return o`; each of these breaks one condition.
export const keptIndexLet = (): number[] => { let a = [1, 2]; a[0] = 9; return a }
export const keptLengthLet = (): number => { let a = [1, 2]; a.length = 0; return a.length }
export const keptReturnedInArray = (): { n: number }[] => { let o = { n: 1 }; o.n = 2; return [o] }
export const keptClosureAfter = (): number => { let o = { n: 1 }; o.n = 5; const f = (): number => o.n; return f() }
export const keptReboundToParam = (q: { n: number }): number => { let o = { n: 1 }; o = q; o.n = 2; return q.n }
export const keptPassedToCall = (): number => { let o = { n: 1 }; o.n = 2; return readN(o) }
export const keptStoredInField = (): number => { let o = { n: 1 }; const h = { o }; o.n = 2; return h.o.n }
export const keptNested = (): number => { let o = { a: { n: 1 } }; o.a.n = 7; return o.a.n }
export const keptSelfStore = (): number => { let o = { n: 1, k: { n: 0 } }; o.k = o; o.n = 5; return o.k.n }
export const keptCapturedInLambdaBody = (xs: readonly number[]): number[] => { let o = { n: 0 }; return xs.map((x) => { o.n = x; return o.n }) }
// A frozen fresh object (review F1): fresh and unaliased, but not writable. Node throws `TypeError: Cannot assign to
// read only property 'n'` (a module is strict); the emitted rebinding would succeed. Any call result is refused.
export const keptFrozen = (): number => { let o: { n: number } = Object.freeze({ n: 1 }); o.n = 2; return o.n }
export const keptFrozenArm = (c: boolean): number => { let o: { n: number } = c ? Object.freeze({ n: 1 }) : { n: 3 }; o.n = 2; return o.n }
export const keptFrozenElse = (c: boolean): number => { let o: { n: number } = c ? { n: 3 } : Object.freeze({ n: 1 }); o.n = 2; return o.n }
export const keptFrozenReturned = (): { n: number } => { let o: { n: number } = Object.freeze({ n: 1 }); o.n = 2; return o }
export const keptFrozenCast = (): number => { let o = Object.freeze({ n: 1 }) as { n: number }; o.n = 2; return o.n }
const readN = (b: { n: number }): number => b.n

// --- accepted: a whole-local rebinding is the emission, and a rebuilt value carries the update ---

export const rebindWhole = (): number => { let o = { n: 1 }; o = { n: 2 }; return o.n }
export const rebindSpread = (): number => { let o = { n: 1 }; const p = o; o = { ...o, n: 2 }; return p.n + o.n }
