// Module constants whose initialiser reads a string-keyed plain object, directly, through a function or through another constant.
type Bag = Record<string, number>

export function read(o: Bag): number | undefined { return o["q"] }
export function readAt(o: Bag, k: string): number | undefined { return o[k] }
export function bound(o: Bag, k: string): number {
  const v = o[k]
  return v === undefined ? 0 : v + 1
}

export const A: Bag = { q: 2 }
export const own = A["q"]
export const dot = A.q
export const absent = A["z"]
export const absentDot = A.z
export const viaTemplate = A[`${"q"}`]
export const inPlace = ({ k: 4 } as Bag)["k"]
export const called = read(A)
export const calledEmpty = read({})
export const calledOwn = readAt(A, "q")
export const calledAbsent = readAt(A, "y")
export const calledBound = bound(A, "q")
export const calledUnbound = bound(A, "z")

// A receiver with nils.
export const maybe: Bag | undefined = A
export const chained = maybe?.["q"]
export const maybeNil: Bag | null | undefined = A
export const chainedNil = maybeNil?.["q"]
export const chainedDot = maybeNil?.z

// The value read, used.
export const orElse = A["z"] ?? 7
export const sum = (A["q"] ?? 0) + 1
export const isAbsent = A["z"] === undefined
export const asserted = A["q"]! + 1
export const alias = A
export const viaAlias = alias["q"]
export const viaConstant = [own, absent].length + 1

// Other values.
export const texts: Record<string, string> = { a: "x", b: "" }
export const sameText = texts["a"] === "x"
export const lists: Record<string, readonly string[]> = { a: ["x"] }
export const firstOfList = lists["a"]?.[0]
export const nested: Record<string, Bag> = { x: { y: 1 } }
export const nestedOwn = nested["x"]?.["y"]
export const nestedAbsent = nested["z"]?.["y"]
export const optional: Record<string, number | undefined> = { a: undefined, b: 1 }
export const ownUndefined = optional["a"]
export const ownPresent = optional["b"]
export const empty: Bag = {}
export const fromEmpty = empty["q"]

// The carrier: array-index names first, ascending; a repeated key keeps its place; an own key shadows `Object.prototype`.
export const ordered: Bag = { b: 2, "10": 3, a: 1, "2": 4, "01": 5, "4294967294": 6, "4294967295": 7, "0": 8, "-1": 9 }
export const orderedPairs = Object.entries(ordered)
export const orderedKeys = orderedPairs.map(([k]) => k)
export const orderedSum = orderedPairs.reduce((s, [, v]) => s * 2 + v, 0)
export const orderedIndex = ordered["10"]
export const repeated: Bag = Object.fromEntries([["z", 1], ["1", 2], ["z", 3]])
export const repeatedRead = repeated["z"]
export const repeatedKeys = Object.entries(repeated).map(([k]) => k)
export const shadowing: Bag = Object.fromEntries([["toString", 5], ["__proto__", 6]])
export const shadowed = shadowing["toString"]
export const shadowedProto = shadowing["__proto__"]
export const mapped = new Map(Object.entries(ordered))
export const mappedRead = (mapped.get("b") ?? 0) + 1

// The largest object and the longest key the translator emits a read of.
export const wide: Bag = { k0: 0, k1: 1, k2: 2, k3: 3, k4: 4, k5: 5, k6: 6, k7: 7, k8: 8, k9: 9, k10: 10, k11: 11, k12: 12, k13: 13, k14: 14 }
export const wideFirst = wide["k0"]
export const wideLast = wide["k14"]
export const wideAbsent = wide["zz"]
export const longKey: Bag = { kkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkk: 1 }
export const longRead = longKey["kkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkkk"]

// A text constant that is trimmed.
export const trimmed = " \t\u00a0a b\ufeff\n".trim()
export const trimmedLength = trimmed.length + 1
export const trimmedStart = "  a ".trimStart()
export const trimmedStartLength = trimmedStart.length + 1
export const trimmedEnd = "  a ".trimEnd()
export const trimmedEndLength = trimmedEnd.length + 1
