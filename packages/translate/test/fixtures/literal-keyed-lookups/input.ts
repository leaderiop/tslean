// T-P6-181: lookups in a set whose elements, or a map whose keys, are a literal, a union of string literals or a string
// enum, and maps built from entries keyed by a literal. Beside them the lookups of a whole kind (`wide…`).
type AB = "a" | "b"
export enum Color { Red = "red", Blue = "blue" }

export function hasOne(s: ReadonlySet<1>): boolean { return s.has(1) }
export function hasNegative(s: Set<-1>, k: -1): boolean { return s.has(k) }
export function hasTrue(s: ReadonlySet<true>): boolean { return s.has(true) }
export function hasFalse(s: ReadonlySet<false>, k: false): boolean { return s.has(k) }
export function hasText(s: ReadonlySet<"a">): boolean { return s.has("a") }
export function hasUnion(s: ReadonlySet<"a" | "b">, k: "a" | "b"): boolean { return s.has(k) }
export function hasMember(s: ReadonlySet<AB>): boolean { return s.has("b") }
export function hasEnum(s: ReadonlySet<Color>, k: Color): boolean { return s.has(k) }
export function hasBuilt(xs: readonly AB[], k: AB): boolean { return new Set<AB>(xs).has(k) }
export function hasUpdated(add: boolean): boolean { const s = new Set<1>(); if (add) s.add(1); return s.has(1) }

export function getOne(m: ReadonlyMap<1, number>): number { return m.get(1) ?? 0 }
export function getTrue(m: Map<true, number>, k: true): number { return m.get(k) ?? 0 }
export function getText(m: ReadonlyMap<"a", number>): number { return m.get("a") ?? 0 }
export function getAbsent(m: ReadonlyMap<"a", number | undefined>): boolean { return m.get("a") === undefined }

export function entriesOne(xs: readonly (readonly [1, number])[]): number { return new Map<1, number>(xs).size }
export function entriesLast(xs: readonly (readonly [1, number])[]): number { return new Map<1, number>(xs).get(1) ?? 0 }
export function entriesTrue(xs: readonly (readonly [true, number])[]): number { return new Map<true, number>(xs).get(true) ?? 0 }
export function entriesText(xs: readonly (readonly ["a", number])[]): number { return new Map<"a", number>(xs).get("a") ?? 0 }
export function entriesIntoNumbers(xs: readonly (readonly [1, number])[], k: number): number { return new Map<number, number>(xs).get(k) ?? 0 }
export function entriesIntoBooleans(xs: readonly (readonly [true, number])[], k: boolean): number { return new Map<boolean, number>(xs).get(k) ?? 0 }
export function entriesIntoStrings(xs: readonly (readonly [AB, number])[], k: string): number { return new Map<string, number>(xs).get(k) ?? 0 }

export function wideNumber(s: ReadonlySet<number>, k: 1): boolean { return s.has(k) }
export function wideBoolean(s: ReadonlySet<boolean>, k: true): boolean { return s.has(k) }
export function wideString(s: ReadonlySet<string>, k: AB): boolean { return s.has(k) }
