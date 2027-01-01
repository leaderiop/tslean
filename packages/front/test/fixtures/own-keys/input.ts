import { keysThere, MATCHED } from "./other.ts"

/* A match has the own keys `index`, `input` and `groups`, and an object can have a hidden key. The model holds neither (T-P6-839). */
export const keyCount = (v: unknown): number => (typeof v === "object" && v !== null ? Object.keys(v).length : 0)
export const valueCount = (v: unknown): number => (typeof v === "object" && v !== null ? Object.values(v).length : 0)
export const ownsIndex = (v: unknown): number => (typeof v === "object" && v !== null && Object.hasOwn(v, "index") ? 4 : 1)
export const hasIndex = (v: unknown): number => (typeof v === "object" && v !== null && "index" in v ? 4 : 1)

// The match gets to a question: each answers 4 in Node and would be 1 in the model.
export const ofMatch = (): number => keyCount("a".match(/a/))
export const ofExec = (): number => keyCount(/a/.exec("a"))
export const ofValues = (): number => valueCount("a".match(/a/))
export const ofHasOwn = (): number => ownsIndex("a".match(/a/))
export const ofMatchAll = (): number => {
  let n = 0
  for (const m of "a".matchAll(/a/g)) n += keyCount(m)
  return n
}
export const ofSpreadMatchAll = (): number => keyCount([..."a".matchAll(/a/g)][0])
const found = (s: string): readonly string[] => s.match(/a/) ?? []
export const ofAnswer = (): number => keyCount(found("a"))
export const ofConst = (): number => {
  const m: readonly string[] | null = "a".match(/a/)
  return keyCount(m)
}
export const ofAssignment = (): number => {
  let m: readonly string[] = []
  m = "a".match(/a/) ?? []
  return keyCount(m)
}
export const ofField = (): number => {
  const h: { readonly m: readonly string[] } = { m: "a".match(/a/) ?? [] }
  return keyCount(h.m)
}
export const ofTuple = (): number => {
  const t: readonly [number, readonly string[]] = [1, "a".match(/a/) ?? []]
  return keyCount(t[1])
}
export const ofElement = (): number => {
  let n = 0
  for (const xs of [("a".match(/a/) ?? [])]) n += keyCount(xs)
  return n
}
export const ofMap = (): number => keyCount(new Map([["k", ("a".match(/a/) ?? [])]]).get("k"))
export const ofSet = (): number => {
  let n = 0
  for (const xs of new Set([("a".match(/a/) ?? [])])) n += keyCount(xs)
  return n
}
const same = <T>(x: T): T => x
export const ofGeneric = (): number => keyCount(same(("a".match(/a/) ?? [])))
const askedBy = <T>(x: T): number => keyCount(x)
export const ofGenericQuestion = (): number => askedBy(("a".match(/a/) ?? []))
export const ofClosure = (): number => {
  const m = ("a".match(/a/) ?? [])
  const ask = (): number => keyCount(m)
  return ask()
}
export const ofCallback = (): number => [0].map(() => ("a".match(/a/) ?? [])).map(keyCount)[0] ?? 0
export const ofBranch = (c: boolean): number => keyCount(c ? "a".match(/a/) : null)
export const ofDictionary = (): number => {
  const d: Readonly<Record<string, readonly string[]>> = { k: ("a".match(/a/) ?? []) }
  return keyCount(d["k"])
}
export const ofFrozen = (): number => keyCount(Object.freeze(("a".match(/a/) ?? [])))
export const ofModule = (): number => keyCount(MATCHED)
export const toModule = (): number => keysThere("a".match(/a/))

export const ofConditional = (): number => {
  const m = "a".match(/a/)
  return m === null ? 0 : keyCount(m)
}

// It does not: read as a list, answered, copied, or with no keys of its own beside the elements.
export const read = (s: string): string => {
  const m = s.match(/(a)(b)?/)
  return m === null ? "" : `${m[0]}${m[1] ?? ""}${m.length}`
}
export const answered = (s: string): readonly string[] => s.match(/a/) ?? []
export const asUnknown = (s: string): unknown => s.match(/a/)
export const copied = (): number => {
  const m = "a".match(/a/)
  return m === null ? 0 : keyCount([...m])
}
export const itsText = (): number => keyCount("a".match(/a/)?.[0])
export const everyMatch = (): number => keyCount("aa".match(/a/g))
export const split = (): number => keyCount("a-b".split(/-/))
export const anotherValue = (v: unknown, s: string): number => (s.match(/a/) === null ? keyCount(v) : 0)

// The model stops at the `in` of a list, so no answer of it is proven, and a theorem that rests on the stop has the boundary `stop-unseen`.
export const ofIn = (): number => hasIndex("a".match(/a/))

// The other ways to a list with further keys or to a hidden key, each refused for a reason of its own.
const tag = (parts: TemplateStringsArray): number => keyCount(parts)
export const ofTemplate = (): number => tag`a`
export const ofAssign = (): number => keyCount(Object.assign(["a"], { k: 1 }))
export const ofDefined = (): number => valueCount(Object.defineProperty({}, "k", { value: 2 }))
export const ofDefinedAll = (): number => valueCount(Object.defineProperties({}, { k: { value: 2 } }))
export const ofCreated = (): number => valueCount(Object.create({}, { k: { value: 2 } }))
export const ofError = (): number => ownsIndex(new Error("a"))
export const ofCaughtError = (): number => {
  try {
    throw new Error("a")
  } catch (e) {
    return ownsIndex(e)
  }
}
class Listed extends Array<string> {
  readonly k = 1
}
export const ofSubclass = (): number => keyCount(new Listed("a"))
export const ofWrite = (): number => {
  const xs: string[] & { k?: number } = ["a"]
  xs.k = 1
  return keyCount(xs)
}
export const ofCopy = (): number => keyCount(structuredClone("a".match(/a/)))
export const ofGroups = (): number => hasIndex("a".match(/(?<index>a)/)?.groups)

// Values from outside.
export const typedKeys = (xs: readonly string[]): number => keyCount(xs)
export const typedCopy = (xs: readonly string[]): number => keyCount([...xs])
export const typedRead = (xs: readonly string[]): number => xs.length
export const ofDictionaryOutside = (d: Readonly<Record<string, number>>): number => ownsIndex(d)
export const readKey = (d: Readonly<Record<string, number>>): number => d["k"] ?? 0
export const ofLists = (d: Readonly<Record<string, readonly string[]>>): number => Object.keys(d).length + Object.values(d).length
export const ofFunction = (f: () => readonly string[]): number => keyCount(f())
