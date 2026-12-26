// T-P6-217, with `noUncheckedIndexedAccess` off. An element of `unknown[]` or of `(T | undefined)[]` is typed alike with the flag
// on and off, so it is read alike. An element of another type may be absent, which its type does not say: it is `undefined` at a
// place typed `unknown`. Each function named `u…` takes a list of `unknown`, each one named `s…` a list of strings, `o…` one of
// `string | undefined`; every one is called with an empty list too.

function show(v: unknown): string { return v === undefined ? "undefined" : v === null ? "null" : typeof v === "string" ? v : typeof v }
interface Box { readonly v: unknown }
function box(b: Box): string { return show(b.v) }
function pair(p: readonly [unknown, unknown]): string { return `${show(p[0])},${show(p[1])}` }
function joined(xs: string[]): string { let all = ""; for (const x of xs) all += x; return all }
function call(f: () => unknown): string { return show(f()) }

// --- an element of `unknown[]`
function uFirst(xs: unknown[]): unknown { return xs[0] }
const uArrowOf = (xs: unknown[]): unknown => xs[0]
function uFirstOf(xs: unknown[] | undefined): unknown { return xs?.[0] }
export function uReturned(xs: unknown[]): string { return show(uFirst(xs)) }
export function uArrow(xs: unknown[]): string { return show(uArrowOf(xs)) }
export function uChain(xs: unknown[]): string { return show(uFirstOf(xs)) + show(uFirstOf(undefined)) }
export function uName(xs: unknown[]): string { const y = xs[0]; return typeof y }
export function uNamePassed(xs: unknown[]): string { const y = xs[0]; return show(y) }
export function uNameDeclared(xs: unknown[]): string { const y: unknown = xs[0]; return show(y) }
export function uNameChain(xs: unknown[] | undefined): string { const y = xs?.[0]; return show(y) }
export function uNameNils(xs: unknown[]): string { const y = xs[0]; return y === undefined ? "absent" : y === null ? "nil" : show(y) }
export function uNameKind(xs: unknown[]): string { const y = xs[0]; return typeof y === "string" ? y : "no string" }
export function uNameList(xs: unknown[]): string { const y = xs[0]; return Array.isArray(y) ? `${y.length}` : "no list" }
export function uNameInner(xs: unknown[]): string { const y = xs[0]; const f = (): string => show(y); return f() }
export function uPattern(xs: unknown[]): string { const [a, , b] = xs; return show(a) + show(b) }
export function uKind(xs: unknown[]): string { return typeof xs[0] === "string" ? xs[0] : "no string" }
export function uKindLength(xs: unknown[]): string { return typeof xs[0] === "string" ? `${xs[0].length}` : "no string" }
export function uTested(xs: unknown[]): string { return xs[0] === undefined ? "absent" : typeof xs[0] }
export function uList(xs: unknown[]): string { return Array.isArray(xs[0]) ? `${xs[0].length}` : "no list" }
export function uDeclaredKinds(xs: unknown[]): string { const x = xs[0]; if (typeof x === "string" || typeof x === "number") { const y: unknown = x; return show(y) } return "other" }

// --- an element whose own type admits `undefined`
export function oTested(xs: (string | undefined)[]): string { return xs[0] !== undefined ? xs[0] : "absent" }
export function oOperand(xs: (string | undefined)[]): string { return xs[0] === undefined ? "absent" : xs[0] + "!" }
export function oName(xs: (string | undefined)[]): string { const y = xs[0]; return y === undefined ? "absent" : y }
export function oDeclared(xs: (string | undefined)[]): string { const y: string | undefined = xs[0]; return y ?? "absent" }
function oTextOf(x: string | (string | undefined)[]): string { return x[0] !== undefined ? x[0] : "absent" }
function oChainOf(xs: (string | undefined)[] | undefined): string { return xs?.[0] !== undefined ? xs[0] : "absent" }
function oKeyOf(d: Record<string, string | undefined>, k: string): string { return (d[k] !== undefined ? d[k] : "absent") + (d.q !== undefined ? d.q : "absent") }
export function oText(xs: (string | undefined)[]): string { return oTextOf(xs) + oTextOf("") + oTextOf("ab") }
export function oChain(xs: (string | undefined)[]): string { return oChainOf(xs) + oChainOf(undefined) }
export function oKey(xs: (string | undefined)[]): string { const held: string | undefined = xs[0]; return oKeyOf({ q: held }, "q") + oKeyOf({ q: held }, "r") }

// --- an element of another type, at a place typed `unknown`
function sFirst(xs: string[]): unknown { return xs[0] }
const sArrowOf = (xs: string[]): unknown => xs[0]
const sArrowBlockOf = (xs: string[]): unknown => { return (xs[0]) }
function sFirstOf(xs: string[] | undefined): unknown { return xs?.[0] }
function sNumberOf(xs: number[]): unknown { return xs[1] }
function sTruthOf(xs: boolean[]): unknown { return xs[1] }
function sListOf(xs: string[][]): unknown { return xs[1] }
function sUnitOf(s: string): unknown { return s[1] }
function sKeyOf(d: Record<string, string>, k: string): unknown { return d[k] }
function sNamedKeyOf(d: Record<string, string>): unknown { return d["q"] }
function sBoxOf(xs: string[]): Box { return { v: xs[0] } }
function sListAs(xs: string[]): unknown[] { return [xs[0], 1] }
export function sReturned(xs: string[]): string { return show(sFirst(xs)) }
export function sArrow(xs: string[]): string { return show(sArrowOf(xs)) }
export function sArrowBlock(xs: string[]): string { return show(sArrowBlockOf(xs)) }
export function sChain(xs: string[]): string { return show(sFirstOf(xs)) + show(sFirstOf(undefined)) }
export function sNumber(xs: string[]): string { return show(sNumberOf(xs.map((x) => x.length))) }
export function sTruth(xs: string[]): string { return show(sTruthOf(xs.map((x) => x === "a"))) }
export function sList(xs: string[]): string { return show(sListOf(xs.map((x) => [x]))) }
export function sUnit(xs: string[]): string { return show(sUnitOf(joined(xs))) }
export function sKey(xs: string[]): string { return show(sKeyOf({ q: "v" }, joined(xs))) + show(sNamedKeyOf({ q: "v" })) + show(sNamedKeyOf({})) }
export function sDeclared(xs: string[]): string { const y: unknown = xs[0]; return show(y) }
export function sDeclaredTag(xs: string[]): string { const y: unknown = xs[0]; return typeof y }
export function sDeclaredKind(xs: string[]): string { const y: unknown = xs[0]; return typeof y === "string" ? `${y.length}` : "no string" }
export function sDeclaredChain(xs: string[] | undefined): string { const y: unknown = xs?.[0]; return show(y) }
export function sDeclaredLet(xs: string[]): string { let y: unknown = xs[0]; const before = show(y); y = xs[1]; return before + show(y) }
export function sLoop(xs: string[]): string { let y: unknown = 0; for (let i = 0; i < 2; i++) { y = xs[i] } return show(y) }
export function sBranch(xs: string[]): string { let y: unknown = 0; if (xs.length !== 1) y = xs[1]; return typeof y === "string" ? y : typeof y }
export function sPattern(xs: string[]): string { const [a]: unknown[] = xs; return show(a) }
export function sName(xs: string[]): string { const y = xs[0]; const z: unknown = y; return show(y) + show(z) }
export function sNameBox(xs: string[]): string { const v = xs[0]; return box({ v }) + box({ v: v }) }
export function sNameTested(xs: string[]): string { const y = xs[0]; return y === undefined ? "absent" : box({ v: y }) }
export function sBox(xs: string[]): string { return box({ v: xs[0] }) }
export function sBoxReturned(xs: string[]): string { return box(sBoxOf(xs)) }
export function sBoxDeclared(xs: string[]): string { const o: Box = { v: xs[0] }; return box(o) }
export function sBoxSpread(xs: string[]): string { const b: Box = { v: 1 }; return box({ ...b, v: xs[0] }) + box({ ...{ v: xs[0] } }) }
export function sBoxNested(xs: string[]): string { const o: { readonly b: Box } = { b: { v: xs[0] } }; return box(o.b) }
export function sPair(xs: string[]): string { return pair([xs[0], xs[1]]) }
export function sPairMixed(xs: string[]): string { return pair([1, xs[0]]) }
export function sItems(xs: string[]): string { return sListAs(xs).length === 2 ? joined(sListAs(xs).map((x) => show(x))) : "no" }
export function sArm(xs: string[]): string { return show(xs.length === 1 ? 1 : xs[0]) + show(xs.length !== 1 ? (xs.length === 2 ? "two" : xs[0]) : null) }
export function sArmBox(xs: string[]): string { return box({ v: xs.length === 1 ? null : xs[0] }) }
export function sThunk(xs: string[]): string { return call(() => xs[0]) + call(() => { return xs[1] }) + call(function () { return xs[0] }) }
export function sThunkDeclared(xs: string[]): string { const f: (i: number) => unknown = (i) => xs[i]; return show(f(0)) + show(f(1)) }
export function sThunkBox(xs: string[]): string { const g = (f: () => Box): string => box(f()); return g(() => ({ v: xs[0] })) + g(() => { if (xs.length === 1) return { v: 1 }; return { v: xs[0] } }) }
export function sCast(xs: string[]): string { return show(xs[0] as unknown) + box({ v: xs[0] as unknown }) + show(<unknown>xs[0]) }
export function sCastName(xs: string[]): string { const y = xs[0] as string | undefined; return y === undefined ? "absent" : y }
export function sTypeArgument(xs: string[]): string { return show(held<unknown>({ v: xs[0] })) }
function held<T>(b: { readonly v: T }): T { return b.v }
function thrown(xs: string[]): string { throw xs[0] }
export function sThrown(xs: string[]): string { return xs.length === 1 ? "no" : thrown(xs) }
