// T-P6-294: `Object.freeze`, `Object.seal` and `Object.preventExtensions` return their operand, so what they return is
// fresh storage, but not storage the program can still extend and write. `sealed-builders.test.ts` runs every export in
// Node and compares what it does with what the extraction decides.

// --- Node throws a TypeError: refused -----------------------------------------------------------------------------
export const sealPush = (): number => { const o = Object.seal([1]); o.push(2); return o.length }
export const sealUnshift = (): number => { const o = Object.seal([1]); o.unshift(2); return o.length }
export const sealPop = (): number => { const o = Object.seal([1]); o.pop(); return o.length }
export const sealTakenPop = (): number => { const o = Object.seal([1]); const x = o.pop(); return x ?? 0 }
export const sealShift = (): number => { const o = Object.seal([1]); o.shift(); return o.length }
export const sealSplice = (): number => { const o = Object.seal([1]); o.splice(0, 1); return o.length }
export const preventPush = (): number => { const o = Object.preventExtensions([1]); o.push(2); return o.length }
export const preventSplice = (): number => { const o = Object.preventExtensions([1]); o.splice(0, 0, 2); return o.length }
export const freezePush = (): number => { const o = Object.freeze([1]) as number[]; o.push(2); return o.length }
export const freezePop = (): number => { const o = Object.freeze([1]) as number[]; o.pop(); return o.length }
export const freezeSplice = (): number => { const o = Object.freeze([1]) as number[]; o.splice(0, 1); return o.length }
export const freezeSortTemporary = (): number[] => (Object.freeze([2, 1]) as number[]).sort()
export const sealPushTemporary = (): number => Object.seal([1]).push(2)
export const throughCast = (): number => { const o = Object.seal([1]) as number[]; o.push(2); return o.length }
export const throughThen = (c: boolean): number => { const o = c ? Object.seal([1]) : [1]; o.push(2); return o.length }
export const throughElse = (c: boolean): number => { const o = !c ? [1] : Object.seal([1]); o.push(2); return o.length }
export const throughLogic = (): number => { const o = [1] && Object.seal([1]); o.push(2); return o.length }
export const throughWriter = (): number => { const o = Object.seal([2, 1]).sort(); o.push(3); return o.length }
export const throughAssign = (): number => { const o = Object.assign(Object.seal([1]), [2]); o.push(3); return o.length }
export const throughTwo = (): number => { const o = Object.freeze(Object.seal([1])) as number[]; o.push(2); return o.length }
export const inLoop = (n: number): number => { const o = Object.seal([1]); for (let i = 0; i < n; i++) o.push(i); return o.length }
export const inLambda = (xs: number[]): number[] => xs.map((x) => { const o = Object.seal([x]); o.push(2); return o.length })
export const inMapEntry = (k: string): Map<string, number[]> => {
  const m = new Map<string, number[]>()
  m.set(k, Object.seal([1]))
  const e = m.get(k)
  if (e === undefined) m.set(k, [2])
  else e.push(3)
  return m
}
export const assignToFrozen = (): { n: number } => Object.assign(Object.freeze({ n: 1 }) as { n: number }, { n: 2 })

// The same through a user function that returns the restricted value.
const sealed = (): number[] => Object.seal([1])
const sealedLocal = (): number[] => { const o = Object.seal([1]); return o }
const sealedLater = (): number[] => { let o = [1]; o = Object.seal([2]); return o }
const sealedByCallee = (): number[] => sealed()
const sealedLocalByCallee = (): number[] => { const o = sealed(); return o }
const sealedOnOnePath = (c: boolean): number[] => { if (c) return sealedByCallee(); return [1] }
const sealedAtTheEnd = (n: number): number[] => (n > 0 ? sealedAtTheEnd(n - 1) : Object.seal([1]))
export const fromSealed = (): number => { const o = sealed(); o.push(2); return o.length }
export const fromSealedLocal = (): number => { const o = sealedLocal(); o.push(2); return o.length }
export const fromSealedLater = (): number => { const o = sealedLater(); o.push(2); return o.length }
export const fromSealedByCallee = (): number => { const o = sealedByCallee(); o.push(2); return o.length }
export const fromSealedLocalByCallee = (): number => { const o = sealedLocalByCallee(); o.push(2); return o.length }
export const fromSealedOnOnePath = (c: boolean): number => { const o = sealedOnOnePath(c); o.push(2); return o.length }
export const fromSealedAtTheEnd = (n: number): number => { const o = sealedAtTheEnd(n); o.push(2); return o.length }

// --- Node completes, and the rule refuses: it asks for storage that can be extended AND written, whatever the write -----
export const sealSortTemporary = (): number[] => Object.seal([2, 1]).sort()
export const preventPop = (): number => { const o = Object.preventExtensions([1]); o.pop(); return o.length }
export const assignToSealed = (): { n: number } => Object.assign(Object.seal({ n: 1 }), { n: 2 })

// --- accepted -------------------------------------------------------------------------------------------------------
// A `Map`, a `Set` and a `Date` are updated in an internal slot, which no integrity level reaches.
export const sealedMap = (): number => { const m = Object.seal(new Map<string, number>()); m.set("a", 1); return m.size }
export const sealedMapDelete = (): number => { const m = Object.seal(new Map([["a", 1]])); m.delete("a"); return m.size }
export const preventedSet = (): number => { const s = Object.preventExtensions(new Set<string>()); s.add("a"); return s.size }
export const sealedDate = (): number => { const d = Object.seal(new Date(0)); d.setTime(5); return d.getTime() }
export const sealedMapTemporary = (): number => Object.seal(new Map<string, number>()).set("a", 1).size
const sealedIndex = (): Map<string, number> => Object.seal(new Map<string, number>())
export const fromSealedMap = (): number => { const m = sealedIndex(); m.set("a", 1); return m.size }
// Restricted after its last write, or copied out of a restricted array.
export const sealedCopyOfBuilder = (): number[] => { const o = [1]; o.push(2); return Object.seal([...o]) }
export const copyOfSealed = (): number => { const s = Object.seal([1]); const o = [...s]; o.push(2); return o.length }
export const sliceOfSealed = (): number => { const o = Object.seal([1]).slice(); o.push(2); return o.length }
export const restrictedTwice = (): readonly number[] => Object.freeze(Object.seal([1]))
export const readOfSealed = (): number => { const o = sealed(); return o.length }
// Returned by a writer that restricts nothing.
export const sortedThenPushed = (): number => { const o = [2, 1].sort(); o.push(3); return o.length }
export const assignedThenPushed = (): number => { const o = Object.assign([1], [2]); o.push(3); return o.length }
const open = (): number[] => { const o = [1]; return o }
export const fromOpen = (): number => { const o = open(); o.push(2); return o.length }
export const fromOpenOrLiteral = (c: boolean): number => { const o = c ? open() : [1]; o.push(2); return o.length }
const openAtTheEnd = (n: number): number[] => (n > 0 ? openAtTheEnd(n - 1) : [1])
export const fromOpenAtTheEnd = (n: number): number => { const o = openAtTheEnd(n); o.push(2); return o.length }
// Another local of the callee is sealed, at its declaration and by an assignment: the returned one is not.
const openBesideSealed = (): number[] => { let s = Object.seal([1]); s = Object.seal([2]); const o = [s.length]; return o }
export const fromOpenBesideSealed = (): number => { const o = openBesideSealed(); o.push(2); return o.length }
export const openMapEntry = (k: string): Map<string, number[]> => {
  const m = new Map<string, number[]>()
  m.set(k, [1])
  const e = m.get(k)
  if (e === undefined) m.set(k, [2])
  else e.push(3)
  return m
}
