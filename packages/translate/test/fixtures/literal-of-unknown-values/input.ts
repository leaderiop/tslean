// T-P6-218: an object or a list literal at a place typed `unknown`, or a list of them, is that object or list of `unknown` values:
// a member of it is itself at such a place. `text` writes out what the literal holds, two levels deep.

interface Box { readonly v: unknown }
interface Two { readonly v: unknown; readonly w: unknown }
interface Hold { readonly b: Box }
interface Counts { readonly c: Record<string, number> }
function leaf(v: unknown): string {
  if (v === null) return "null"
  if (v === undefined) return "undefined"
  if (typeof v === "string") return v
  if (typeof v === "number") return `${v}`
  if (typeof v === "boolean") return v ? "true" : "false"
  return Array.isArray(v) ? "list" : typeof v
}
function inner(v: unknown): string {
  if (Array.isArray(v)) {
    let out = "["
    for (const item of v) out = `${out}${leaf(item)};`
    return `${out}]`
  }
  if (typeof v === "object" && v !== null) {
    let out = "{"
    for (const key of Object.keys(v)) out = `${out}${key};`
    for (const item of Object.values(v)) out = `${out}${leaf(item)};`
    return `${out}}`
  }
  return leaf(v)
}
export function text(v: unknown): string {
  if (Array.isArray(v)) {
    let out = "["
    for (const item of v) out = `${out}${inner(item)};`
    return `${out}]`
  }
  if (typeof v === "object" && v !== null) {
    let out = "{"
    for (const key of Object.keys(v)) out = `${out}${key};`
    for (const item of Object.values(v)) out = `${out}${inner(item)};`
    return `${out}}`
  }
  return leaf(v)
}
function list(p: readonly unknown[]): string { return text(p) }
function rest(...p: readonly unknown[]): string { return text(p) }
function restAfter(a: unknown, ...p: readonly unknown[]): string { return `${text(a)}/${text(p)}` }
function box(b: Box): string { return text(b.v) }
function two(b: Two): string { return `${text(b.v)}/${text(b.w)}` }
function hold(b: Hold): string { return box(b.b) }
function run(f: () => unknown): string { return text(f()) }
function maybe(v?: unknown): string { return text(v) }
function either(v: readonly unknown[] | undefined): string { return v === undefined ? "none" : text(v) }
function orNull(v: readonly unknown[] | null): string { return v === null ? "none" : text(v) }
function pair(p: readonly [unknown, unknown]): string { return `${text(p[0])}/${text(p[1])}` }
function annotatedAs(x: unknown): string { const o: unknown = { v: x }; const l: readonly unknown[] = [x, 1]; const r: Record<string, unknown> = { l: [x] }; return text(o) + text(l) + text(r) }
function result(x: unknown): unknown { return x !== null ? { v: x } : [x] }
function results(x: unknown): readonly unknown[] { return x !== null ? [x, { x }] : [] }
export function listOf(x: unknown): string { return text([x]) }
export function listOfTested(x: unknown): string { return x !== null && x !== undefined ? text([x]) : "nil" }
export function listOfHalfTested(x: unknown): string { return x !== null ? text([x, 1]) : "nil" }
export function listOfString(x: unknown): string { return typeof x === "string" ? list([x, 1]) : "other" }
export function listBeside(x: unknown): string { return list([x, 1]) }
export function listBesideTested(x: unknown): string { return x !== undefined ? list([1, x]) : "nil" }
export function field(x: unknown): string { return text({ v: x }) }
export function fieldTested(x: unknown): string { return x !== null && x !== undefined ? text({ v: x }) : "nil" }
export function shorthand(x: unknown): string { return x !== null ? text({ x, n: 1 }) : "nil" }
export function nested(x: unknown): string { return text({ v: { w: x }, l: [x, "a"] }) }
export function nestedTested(x: unknown): string { return x !== null ? text([{ w: x }, [x]]) : "nil" }
export function atField(x: unknown): string { return box({ v: { w: x } }) + box({ v: [x, 1] }) }
export function atMember(x: unknown): string { return x !== null ? pair([{ x }, [x, 1]]) : "nil" }
export function atRest(x: unknown): string { return rest(x, 1) }
export function atRestTested(x: unknown): string { return x !== null ? rest(x, { x }) : "nil" }
export function atRestAfter(x: unknown): string { return x !== null ? restAfter(x, x, [x]) : "nil" }
export function arm(x: unknown): string { return x !== null ? text([x === undefined ? { x } : x]) : "nil" }
export function returned(x: unknown): string { return x !== null ? run(() => ({ v: x })) + run(() => { return [x, 1] }) : "nil" }
export function checked(x: unknown): string { return x !== null ? text({ v: x } satisfies Box) + text([x, "a"] as const) + box({ v: { w: x } } satisfies Box) : "nil" }
export function merged(x: unknown): string { return x !== null ? box({ ...{ v: x } }) + box({ ...{ v: x }, v: [x] }) + box({ ...(x === undefined ? { v: x } : { v: [x, 1] }) }) : "nil" }
export function mergedArms(x: unknown): string { return x !== null && x !== undefined ? box({ ...(typeof x === "string" ? { v: x } : { v: x }) }) + hold({ b: { ...{ v: 1 }, v: x } }) : "nil" }
// A value spread first, exact, whose own type is not the one the place demands.
export function mergedOver(x: unknown): string { const a = { v: 1, w: "x", z: 2 }; return x !== null && x !== undefined ? two({ ...a, v: x }) + two({ ...a, w: { x } }) + two({ ...a, ...(typeof x === "string" ? { w: x } : { w: [x] }) }) : "nil" }
export function mergedTwice(x: unknown): string { const a = { v: 1 }; const b = { v: "s", w: 1 }; return x !== null && x !== undefined ? two({ ...a, ...b, w: x }) + two({ ...a, ...b, v: [x] }) : "nil" }
// `as const` names a type of the literal, which its place does not read.
export function asserted(x: unknown): string { return list([x, 1] as const) + list([...([x] as const), 1]) + text({ v: [x] as const }) + text(<const>[x]) }
export function assertedTested(x: unknown): string { return x !== null && x !== undefined ? box({ v: x } as const) + hold({ b: { v: x } as const }) + pair([x, 1] as const) + list([x] as const) : "nil" }
export function annotated(x: unknown): string { return annotatedAs(x) + text(result(x)) + text(results(x)) }
// Tested for several kinds at once, or for a list of one kind: no one kind of the carrier, and each member is the carrier's value.
function isNums(v: unknown): v is readonly number[] { return Array.isArray(v) && v.every((i) => typeof i === "number") }
export function nilItem(x: unknown): string { return x === null || x === undefined ? text([x]) : "other" }
export function nilField(x: unknown): string { return x === null || x === undefined ? text({ v: x }) : "other" }
export function nilNested(x: unknown): string { return x === null || x === undefined ? box({ v: { x } }) : "other" }
export function kindsItem(x: unknown): string { return typeof x === "string" || typeof x === "number" ? text([x]) : "other" }
export function kindsField(x: unknown): string { return typeof x === "string" || typeof x === "number" ? text({ x }) : "other" }
export function kindsList(x: unknown): string { return typeof x === "boolean" || x === undefined ? list([x, { x }]) : "other" }
export function numsItem(x: unknown): string { return isNums(x) ? text([x]) : "other" }
export function numsField(x: unknown): string { return isNums(x) ? text({ v: x }) : "other" }
export function numsNested(x: unknown): string { return isNums(x) ? list([[x], { x }]) : "other" }
export function nilArms(x: unknown): string { return x === null || x === undefined ? text([x === null ? x : 1]) + text(x === null ? { a: x } : [[x]]) : "other" }
export function kindsArm(x: unknown): string { return typeof x === "string" || typeof x === "number" ? text([text(x) === "b" ? 1 : x]) : "other" }
export function nilAsserted(x: unknown): string { return x === null || x === undefined ? text([x] as const) + pair([x, [x]] as const) + box({ v: { x } } satisfies Box) : "other" }
export function nilSpread(x: unknown): string { return x === null || x === undefined ? list([...[x], 1]) + text({ ...{ x }, y: [x] }) : "other" }
export function nilReturned(x: unknown): string { return x === null || x === undefined ? run(() => [x]) + run(() => { return { x } }) : "other" }
export function nilDeclared(x: unknown): string { if (x !== null && x !== undefined) return "other"; const o: unknown = { v: x }; const l: readonly unknown[] = [[x]]; const r: Record<string, unknown> = { l: [x] }; return text(o) + text(l) + text(r) }
export function kindsOfProperty(x: unknown): string { return propertyOf({ v: x }) }
function propertyOf(b: Box): string { return typeof b.v === "string" || typeof b.v === "number" ? text([b.v]) + text({ v: b.v }) : "other" }
export function kindsOfElement(xs: readonly unknown[]): string { return typeof xs[0] === "string" || typeof xs[0] === "number" ? text({ e: xs[0] }) + text([xs[0]]) + rest(xs[0], [xs[0]]) : "other" }
export function kindsOfConst(xs: readonly unknown[]): string { const e = xs[0]; return typeof e === "string" || typeof e === "number" ? text({ e }) + text([e]) : "other" }
export function nilOfElement(xs: readonly unknown[]): string { return xs[0] === null || xs[0] === undefined ? text([xs[0]]) + text({ e: [xs[0]] }) : "other" }
export function element(xs: readonly unknown[]): string { return text([xs[0]]) }
export function elementTested(xs: readonly unknown[]): string { return xs[0] !== null ? text([xs[0], 1]) : "nil" }
export function elementField(xs: readonly unknown[]): string { return xs[0] !== null && xs[0] !== undefined ? text({ v: xs[0] }) : "nil" }
export function elementFieldUntested(xs: readonly unknown[]): string { return text({ v: xs[0], n: null }) }
export function elementRest(xs: readonly unknown[]): string { return rest(xs[0], 1) }
export function elementRestTested(xs: readonly unknown[]): string { return xs[0] !== null ? rest(xs[0], 1) : "nil" }
export function elementRestAfter(xs: readonly unknown[]): string { return xs[0] !== null ? restAfter(1, xs[0], "a") : "nil" }
export function name(xs: readonly unknown[]): string { const x = xs[0]; return x !== null && x !== undefined ? text([x]) + text({ x }) + rest(x) : "nil" }
export function copied(xs: readonly unknown[]): string { return list([...xs, 1]) }
export function copiedAlone(xs: readonly unknown[]): string { return text([...xs]) }
export function copiedTwice(xs: readonly unknown[]): string { return list([...xs, 0, ...xs]) }
export function copiedField(xs: readonly unknown[]): string { return text({ l: [...xs] }) }
export function spreadRest(xs: readonly unknown[]): string { return rest(...xs) + rest(1, ...xs) }
export function spreadArms(xs: readonly unknown[]): string { return xs[0] !== null ? list([...(xs[0] === undefined ? [] : [xs[0]]), 1]) + text({ ...{ v: xs[0] }, w: 1 }) : "nil" }
export function bound(xs: readonly unknown[]): string { const l = [xs[0], 1]; let n = ""; for (const x of [...l, xs[1]]) n = `${n}${leaf(x)};`; return n }

// Members the checker types by their own kinds, which no one type of the model holds.
export function kinds(n: number): string { return text({ a: [1, n, "s", null, undefined, true], b: { c: n }, d: "e" }) }
export function mixedList(n: number): string { return list([n, "a", null, { n }, [n, "b"]]) }
export function numberKeys(n: number): string { return text({ "2": "two", b: n, "1": "one", a: "last", "01": "text" }) }
export function empty(n: number): string { return text({}) + text([]) + text({ a: {}, l: [], n }) }
export function armsOf(b: boolean): string { return text(b ? { v: 1 } : [1, "a"]) + text([b ? { w: 1 } : "s"]) + list(b ? [1, "a"] : [2]) }
export function armsOfNot(b: boolean): string { return armsOf(!b) }
export function optional(n: number): string { return maybe({ v: n }) + either([n, "a", null]) + either(undefined) }
export function typedMembers(xs: readonly number[]): string { return text({ xs, ys: [...xs, "a"] }) + list([...xs, "a", ...xs]) }
export function typedRecord(r: Record<string, number>): string { return text({ r }) + text([r, r["a"]]) }
export function asConst(n: number): string { return text({ v: n, w: [n, "a"] } as const) + text([n, "a"] as const) + text({ v: [n] as const }) }
export function satisfied(n: number): string { return text({ v: { w: [n, "a"] } } satisfies { v: { w: (string | number)[] } }) + text([n, "a"] satisfies (string | number)[]) }
export function keyed(n: number): string { return text({ ["a b"]: n, [`c`]: "d", 3: n }) }
export function flattened(n: number): string { return text({ ...{ b: "x", a: "y" }, a: n }) }
export function spreadLiterals(b: boolean, n: number): string { return list([...[n, "a"], 1]) + text([...(b ? [n, { n }] : []), "end"]) + rest(...(b ? ["r", n] : [])) + text({ ...{ p: { n } }, q: [n, "a"] }) }
export function armsMerged(b: boolean, n: number, ns: readonly number[]): string { return box({ ...(b ? { v: [n] } : { v: ns }) }) + box({ ...(b ? { v: ns } : { v: [n] }) }) }
export function besideNil(n: number): string { return orNull([n, "a"]) + orNull(null) }
export function defaulted(ns: readonly number[] | undefined, n: number): string { return list(ns ?? [n]) }
export function heldTwice(n: number): string { const o = { a: { c: { n } } satisfies Counts } satisfies { readonly a: Counts }; return `${o.a.c.n}` }
export function heldByType(n: number): string { const o = { v: { n } } satisfies Box; return `${o.v.n}` }

// A constant is a value the model computes when the module is translated: it reads the same literals.
function first(v: unknown): string { return Array.isArray(v) ? leaf(v[0]) : typeof v }
export const ofList: string = first(["a", 1])
export const ofObject: string = first({ a: ["a", 1], b: { c: null } })
