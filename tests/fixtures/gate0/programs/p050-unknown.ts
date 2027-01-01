export function kind(x: unknown): string { return Array.isArray(x) ? "list" : x === null ? "null" : typeof x }
export function runKinds(): string { return [kind([1]), kind(null), kind(undefined), kind(() => 1), kind(new Date(0)), kind(new Map()), kind(/a/), kind(1n), kind({}), kind("a"), kind(NaN)].join() }
export function keys(x: unknown): number { return typeof x === "object" && x !== null ? Object.keys(x).length : -1 }
export function runKeys(): string { return [keys(new Date(0)), keys(new Map([["a", 1]])), keys(new Set([1])), keys({ a: undefined }), keys([1, 2]), keys({}), keys(new Error("x")), keys(/a/g)].join() }
export function len(x: unknown): number { return typeof x === "object" && x !== null && "length" in x && typeof x.length === "number" ? x.length : -1 }
export function runLen(): string { return [len([1, 2]), len({ length: 5 }), len({}), len(new Map())].join() }
export function str(x: unknown): string { return typeof x === "string" ? x : typeof x === "number" ? x.toFixed(0) : "?" }
export function same(a: unknown, b: unknown): boolean { return a === b }
export function runSame(): string { const l = [1]; return [same(1, 1), same("a", "a"), same(l, l), same([1], [1]), same(NaN, NaN), same(0, -0), same(null, undefined)].join() }
export function truthy(x: unknown): boolean { return !!x }
export function runTruthy(): string { return [truthy([]), truthy({}), truthy(""), truthy("0"), truthy(0n), truthy(-0), truthy(() => 1)].join() }
export function own(x: unknown, k: string): boolean { return typeof x === "object" && x !== null && Object.hasOwn(x, k) }
export function runOwn(): string { return [own({ a: 1 }, "a"), own([1], "0"), own([1], "length"), own({ a: undefined }, "a"), own({}, "toString"), own(new Map(), "size"), own([1], "1")].join() }
export function has(x: unknown, k: string): boolean { return typeof x === "object" && x !== null && k in x }
export function runHas(): string { return [has({}, "toString"), has([1], "push"), has(new Map(), "size"), has({ a: 1 }, "a"), has({}, "b"), has([1], "length"), has([1], "0"), has(new Date(0), "getTime")].join() }
export function vals(x: unknown): number { return typeof x === "object" && x !== null ? Object.values(x).length : 0 }
