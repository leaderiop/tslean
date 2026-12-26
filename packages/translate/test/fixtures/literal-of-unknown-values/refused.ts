// T-P6-218: what is no object or list of `unknown` values that the program writes out: each stays refused, located.

interface Named { readonly n: number }
interface Box { readonly v: unknown }
function show(v: unknown): string { return typeof v }
function box(b: Box): string { return show(b.v) }
// The value of a declared record may hold keys its type does not name.
export function recordMember(r: Named): string { return show({ r }) }
export function recordItem(r: Named): string { return show([r]) }
export function recordSpread(r: Named): string { return show({ ...r, m: 1 }) }
export function literalByName(n: number): string { const o = { n }; return show(o) }
// The keys depend on a test (T-P6-285).
export function conditionalSpread(b: boolean, x: unknown): string { return show({ ...(b ? { x } : {}), n: 1 }) }
// No kind of the carrier.
export function functionMember(n: number): string { return show({ f: (x: number) => x + n }) }
export function setMember(s: ReadonlySet<number>): string { return show([s]) }
// The checker keeps the type of the literal below a `satisfies` of another type than the place's.
export function otherType(n: number): string { return box({ v: { n } } satisfies { v: { n: number } }) }
// Not a property of the object.
export function prototype(n: number): string { return show({ __proto__: null, n }) }
export function accessor(n: number): string { return show({ get v() { return n } }) }
// The literal holds the list itself, which a later write changes.
export function writtenLater(n: number): string { const ns: number[] = [n]; const o: unknown = { ns }; ns.push(2); return show(o) }
export function writtenInList(n: number): string { const ns: number[] = [n]; const o: unknown = [ns]; ns.push(2); return show(o) }
// A list of `unknown` values a literal starts is written by no `push`, and is no operand of an identity.
export function pushed(x: unknown): number { const out: unknown[] = [x]; out.push(1); return out.length }
export function searched(x: unknown): boolean { return [x].includes(1) }
// A cast to another type than the place's is an operator over the value (T-P6-219).
export function cast(x: unknown): string { return x !== null && x !== undefined ? show({ v: x } as Box) : "nil" }
// The literal keeps the type the checker gives it below the `satisfies`, where the member is a union of kinds or a list of numbers.
export function keptKinds(x: unknown): string { if (typeof x !== "number" && x !== null) return "other"; const o = { v: { x } } satisfies Box; return o.v.x === null ? "null" : `${o.v.x}` }
export function keptNumbers(x: unknown): number { if (!isNums(x)) return 0; const o = { v: [x] } satisfies Box; return o.v.length }
function isNums(v: unknown): v is readonly number[] { return Array.isArray(v) && v.every((i) => typeof i === "number") }
// Read by an operator or at a type of its own, the value is no member of the literal.
export function readByOperator(x: unknown): string { return x === null || x === undefined ? show([x ?? 1]) : "other" }
export function readAtAny(x: unknown): boolean { return x === null || x === undefined ? Array.isArray(x ?? [1]) : isNums(x) ? Array.isArray(x!) : false }
export function typedMember(x: unknown): string { return typeof x === "string" || typeof x === "number" ? show([same(x)]) : "other" }
function same(v: string | number): string | number { return v }
