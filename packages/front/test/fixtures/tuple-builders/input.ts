// T-P6-300: the length of a tuple and the place of each member are read from its type, so a write in place that changes
// them has no update in the model. `tuple-builders.test.ts` runs every export in Node and compares what it does with what
// the extraction decides.
type One = readonly [number[]] extends readonly [infer T] ? [T] : never
type Named = [number[]]
type Again = Named
type Generic<T> = [T]
type List = number[]

// --- the write changes what the type of the tuple says: refused ----------------------------------------------------
export const popLength = (): number => { const t: [number[]] = [[1, 2]]; t.pop(); return t.length }
export const popMember = (): boolean => { const t: [number[]] = [[1, 2]]; t.pop(); return t[0] === undefined }
export const popMemberLength = (): number => { const t: [number[]] = [[1, 2]]; t.pop(); return t[0].length }
export const shiftLength = (): number => { const t: [number[]] = [[1, 2]]; t.shift(); return t.length }
export const pushLength = (): number => { const t: [number[]] = [[1, 2]]; t.push([3]); return t.length }
export const unshiftMember = (): number => { const t: [number[]] = [[1, 2]]; t.unshift([3]); return t[0].length }
export const spliceLength = (): number => { const t: [number[]] = [[1, 2]]; t.splice(0, 1); return t.length }
export const takenPop = (): number => { const t: [number[]] = [[1, 2]]; const x = t.pop(); return x === undefined ? -1 : t.length }
export const takenShift = (): number => { const t: [number[]] = [[1, 2]]; const x = t.shift(); return x === undefined ? -1 : t.length }
export const sortMember = (): number => { const t: [number, number] = [2, 1]; t.sort(); return t[0] }
export const reverseMember = (): number => { const t: [number, number] = [2, 1]; t.reverse(); return t[0] }
export const fillMember = (): number => { const t: [number, number] = [2, 1]; t.fill(7); return t[0] }
export const copyMember = (): number => { const t: [number, number] = [2, 1]; t.copyWithin(0, 1); return t[0] }
export const onePush = (): number => { const t: [number] = [1]; t.push(2); return t.length }
export const pairPop = (): number => { const t: [number, number] = [1, 2]; t.pop(); return t.length }
export const mixedPop = (): number => { const t: [number, number[]] = [1, [2]]; t.pop(); return t.length }
export const nestedPop = (): number => { const t: [[number[]]] = [[[1, 2]]]; t.pop(); return t.length }
export const recordPop = (): number => { const t: [readonly { readonly a: number }[]] = [[{ a: 1 }]]; t.pop(); return t.length }

// through every way a local gets and keeps the tuple
export const throughLet = (): number => { let t: [number[]] = [[1, 2]]; t.pop(); return t.length }
export const throughNamed = (): number => { const t: Named = [[1, 2]]; t.pop(); return t.length }
export const throughAgain = (): number => { const t: Again = [[1, 2]]; t.pop(); return t.length }
export const throughGeneric = (): number => { const t: Generic<number[]> = [[1, 2]]; t.pop(); return t.length }
export const throughConditionalType = (): number => { const t: One = [[1, 2]]; t.pop(); return t.length }
export const throughOptional = (): number => { const t: Named | undefined = [[1, 2]]; t.pop(); return t.length }
export const throughChain = (): number => { const t: Named | undefined = [[1, 2]]; t?.pop(); return t?.length }
export const throughCast = (): number => { const t = [[1, 2]] as [number[]]; t.pop(); return t.length }
export const throughConditional = (c: boolean): number => { const t: [number[]] = c ? [[1, 2]] : [[3]]; t.pop(); return t.length }
export const throughName = (): number => { const t: [number[]] = [[1, 2]]; const u: number[][] = t; u.pop(); return t.length }
export const throughParameter = (t: [number[]]): number => { t.pop(); return t.length }
export const throughLoop = (n: number): number => { const t: [number[]] = [[1, 2]]; for (let i = 0; i < n; i++) t.pop(); return t.length }
export const throughLambda = (xs: number[]): number[] => xs.map((x) => { const t: [number[]] = [[x]]; t.pop(); return t.length })
export const throughTest = (): number => { const t: [number[]] = [[1, 2]]; if (Array.isArray(t)) t.pop(); return t.length }
export const throughSeal = (): number => { const t: Named = Object.seal([[1, 2]] as Named); t.pop(); return t.length }
export const throughSort = (): number => { const t = ([[2, 1]] as [number[]]).sort(); t.pop(); return t.length }
function make(): [number[]] { return [[1, 2]] }
export function throughResult(): number { const t = make(); t.pop(); return t.length }
export function throughMapEntry(k: string): number {
  const m = new Map<string, [number[]]>()
  m.set(k, [[1]])
  const e = m.get(k)
  if (e === undefined) m.set(k, [[2]])
  else e.push([3])
  return m.size
}

// a tuple that stays optional, whichever value stands for none
function makeOptional(): Named | undefined { return [[1, 2]] }
export const optionalPop = (): number => { const t = makeOptional(); t?.pop(); return t?.length ?? -1 }
export const optionalTaken = (): number => { const t = makeOptional(); const x = t?.pop(); return x === undefined ? -1 : (t?.length ?? -1) }
export const optionalPush = (): number => { const t = [[1, 2]] as Named | undefined; t?.push([3]); return t?.length ?? -1 }
export const nullablePop = (): number => { const t = [[1, 2]] as Named | null; t?.pop(); return t?.length ?? -1 }
export const nullishPop = (): number => { const t = [[1, 2]] as Named | null | undefined; t?.pop(); return t?.length ?? -1 }
export const optionalTemporary = (): number => ([2, 1] as [number, number] | undefined)?.sort()[0] ?? -1
export const nullableTemporary = (): number => ([2, 1] as [number, number] | null)?.reverse()[0] ?? -1
export const optionalParameter = (t: Named | undefined): number => { t?.pop(); return t?.length ?? -1 }

// on a value with no name
export const temporaryPop = (): number => ([[1, 2]] as [number[]]).pop()?.length ?? -1
export const temporaryPush = (): number => ([[1, 2]] as Named).push([3])
export const temporaryReverse = (): number => ([1, 2] as [number, number]).reverse().length
export const temporarySort = (): number => ([2, 1] as [number, number]).sort()[0]
export const temporaryFill = (): number => ([[1, 2]] as [number[]]).fill([3])[0].length
export const constantPush: number = ([[1, 2]] as [number[]]).push([3])

// by an assignment, whatever the type of the array
export const throughIndex = (): number => { let t: [number[]] = [[1, 2]]; t[0] = [3]; return t[0].length }
export const throughLength = (): number => { let t: number[] = [1]; t.length = 0; return t.length }

// --- the tuple is only read, or keeps its members --------------------------------------------------------------------
export const readMember = (): number => { const t: [number, number] = [1, 2]; return t[1] + t.length }
export const readMembers = (): boolean => { const t: [number, number] = [1, 2]; return t.includes(2) }
export const readCopy = (): number => { const t: [number, number] = [1, 2]; return t.slice(1).length }
export const popCopy = (): number => { const t: [number, number] = [1, 2]; const a = t.slice(); a.pop(); return a.length + t.length }
export const popSpread = (): number => { const t: [number[]] = [[1, 2]]; const a = [...t]; a.pop(); return a.length + t.length }
export const sealTuple = (): number => Object.seal([1, 2] as [number, number])[0]
export const assignTuple = (): number => { const from: [number, number] = [3, 4]; return Object.assign([1, 2] as [number, number], from)[0] }

// --- an optional array that something else holds, or an entry that may be absent: refused, and no tuple ----------------
export const arrayParameter = (xs: number[] | undefined): number => { xs?.push(1); return xs?.length ?? -1 }
export const arrayField = (r: { readonly xs?: number[] }): number => { r.xs?.push(1); return r.xs?.length ?? -1 }
export const arrayConditional = (c: boolean): number => (c ? [1] : undefined)?.push(2) ?? -1
export const absentEntry = (k: string): number => { const m = new Map<string, number[] | undefined>(); m.set("a", [1]); const e = m.get(k); e?.push(2); return m.size }
export const absentEntryNull = (k: string): number => { const m = new Map<string, number[] | null>(); m.set("a", [1]); const e = m.get(k); if (e !== undefined) e?.unshift(2); return m.size }

// --- an array stays a builder ------------------------------------------------------------------------------------------
export const inferred = (): number => { const t = [[1, 2]]; t.pop(); return t.length }
export const inferredTaken = (): number => { const t = [[1, 2]]; const x = t.shift(); return x === undefined ? -1 : t.length }
export const annotated = (): number => { const t: number[][] = []; t.push([1]); return t.length }
export const named = (): number => { const t: List = []; t.push(1); return t.length }
export const optional = (): number => { let t: List | undefined = [1]; t.push(2); return t.length }
export const ofRest = (): number => { const t: [...number[]] = [1, 2]; t.pop(); return t.length }
export const ofTuples = (): number => { const t: [number, number][] = []; t.push([1, 2]); t.push([3, 4]); t.pop(); return t.length }
export const temporaryArray = (): number => ([2, 1] as List).sort().length
export const mapEntry = (k: string): Map<string, number[]> => { const m = new Map<string, number[]>(); const e = m.get(k); if (e === undefined) m.set(k, [2]); else e.push(3); return m }

// an optional array: the write is made where there is one
export const optionalSlice = (xs: List | undefined): number => { const t = xs?.slice(); t?.push(1); return t?.length ?? -1 }
export const nullableSlice = (xs: List | null): number => { const t = xs?.slice(); t?.unshift(7); return t?.[0] ?? -1 }
function makeList(): List | undefined { return [1, 5] }
export const optionalResult = (): number => { const t = makeList(); t?.shift(); return t?.[0] ?? -1 }
export const optionalResultTaken = (): number => { const t = makeList(); const x = t?.pop(); return (x ?? -1) + (t?.length ?? -1) }
export const optionalSplice = (xs: List | undefined): number => { const t = xs?.slice(); t?.splice(0, 1); return t?.[0] ?? -1 }
export const optionalCast = (): number => { const t = [1] as List | undefined; t?.push(2); return t?.length ?? -1 }
export const nullableCast = (): number => { const t = [1] as List | null; t?.push(2); return t?.length ?? -1 }
export const nullishCast = (): number => { const t = [1] as List | null | undefined; t?.push(2); return t?.length ?? -1 }
export const optionalSort = (xs: List | undefined): number => xs?.slice().sort()[0] ?? -1
export const optionalReverse = (xs: List | undefined): List => xs?.slice()?.reverse() ?? []
export const entrySort = (m: ReadonlyMap<string, List>): List => m.get("a")?.slice().sort((a, b) => a - b) ?? []
export const entryFilterSort = (m: ReadonlyMap<string, List>): List => m.get("a")?.filter((x) => x > 1)?.sort((a, b) => a - b) ?? []
export const entryPresent = (k: string): Map<string, List> => { const m = new Map<string, List>(); const e = m.get(k); if (e === undefined) m.set(k, [2]); else e?.push(3); return m }

// --- a type the mapper refuses keeps its own code ------------------------------------------------------------------------
export const optionalMember = (): number => { const t: [number[], number?] = [[1, 2]]; t.pop(); return t.length }
export const restMember = (): number => { const t: [number[], ...number[]] = [[1, 2]]; t.pop(); return t.length }
interface Sub extends Array<number> {}
export const subclass = (): number => { const t: Sub = [1]; t.pop(); return t.length }
export const subclassTemporary = (): number => ([1] as Sub).push(2)
export const optionalSubclass = (): number => ([1] as Sub | undefined)?.push(2) ?? -1
export const optionalOptionalMember = (): number => { const t = [[1, 2]] as [number[], number?] | undefined; t?.pop(); return t?.length ?? -1 }
