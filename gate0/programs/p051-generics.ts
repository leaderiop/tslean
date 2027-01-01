export function id<T>(x: T): T { return x }
export function useId(): string { return id("a") + id(1) + id(true) + id(undefined) + id(null) }
export function pair<A, B>(a: A, b: B): readonly [A, B] { return [a, b] }
export function usePair(): string { return JSON.stringify([pair(1, "a"), pair("a", 1), pair([1], { b: 2 })]) }
export function eq<T>(a: T, b: T): boolean { return a === b }
export function useEq(): string { return `${eq(1, 1)} ${eq("a", "b")} ${eq(NaN, NaN)} ${eq<number | string>(1, "1")}` }
export function eqObj(): boolean { return eq({ a: 1 }, { a: 1 }) }
export function kind<T>(x: T): string { return typeof x }
export function useKind(): string { return kind(1) + kind("a") + kind([1]) + kind(undefined) + kind(null) + kind(() => 1) }
export function keyBy<T>(xs: readonly T[], f: (x: T) => string): ReadonlyMap<string, T> { return new Map(xs.map((x) => [f(x), x])) }
export function useKeyBy(): string { return JSON.stringify([...keyBy([{ id: "b", n: 1 }, { id: "a", n: 2 }, { id: "b", n: 3 }], (x) => x.id)]) }
export function getK<T, K extends keyof T>(o: T, k: K): T[K] { return o[k] }
export function useGetK(): string { return getK({ a: 1, b: "x" }, "b") + getK([1, 2, 3], "length") }
export function isStr<T>(x: T | string): x is string { return typeof x === "string" }
export function useIsStr(): string { return `${isStr(1)} ${isStr("a")}` }
export function orElse<T>(x: T | undefined, d: T): T { return x ?? d }
export function useOr(): string { return `${orElse<number | null>(null, 5)} ${orElse(0, 5)} ${orElse<string | undefined>(undefined, "d")}` }
export function zip<A, B>(a: readonly A[], b: readonly B[]): readonly (readonly [A, B | undefined])[] { return a.map((x, i) => [x, b[i]]) }
export function useZip(): string { return JSON.stringify(zip([1, 2], ["a"])) }
export function memo<T>(f: () => T): () => T { let v: T | undefined; return () => (v ??= f()) }
export function useMemo(): number { let n = 0; const g = memo(() => { n++; return n }); g(); g(); return n }
