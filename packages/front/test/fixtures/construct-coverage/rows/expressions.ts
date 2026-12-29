// NumericLiteral: modelled
export function numeric(): number { return 0x10 + 1_000 }
// NumericLiteral: refused TSL-E218
export function tooLarge(): number { return 1e999 }
// BigIntLiteral: refused TSL-E212
export function bigint(a: bigint): bigint { return a * 2n }
// BigIntLiteral: refused TSL-E212
export function bigintAdd(a: bigint): bigint { return a + 2n }
// BigIntLiteral: refused TSL-E212
export function bigintLess(a: bigint): boolean { return a < 2n }
// BigIntLiteral: refused TSL-E100
export function bigintValue(): bigint { return 2n }
// BigIntLiteral: refused TSL-E303
export function bigintEqual(a: bigint): boolean { return a === 2n }
// StringLiteral: modelled
export function string(): string { return "a" }
// RegularExpressionLiteral: modelled
export function regexTest(s: string): boolean { return /^[a-z]+$/.test(s) }
// RegularExpressionLiteral: refused TSL-E247
export function regexNamed(s: string): boolean { return /(?<y>\d)/.test(s) }
// TemplateExpression: modelled
// TemplateHead: modelled
// TemplateMiddle: modelled
// TemplateTail: modelled
// TemplateSpan: modelled
export function template(s: string, n: number): string { return `a${s}b${n}c` }
// TemplateExpression: refused TSL-E219
// TemplateSpan: refused TSL-E219
export function templateObject(o: { readonly a: number }): string { return `${o}` }
// NoSubstitutionTemplateLiteral: modelled
export function plainTemplate(): string { return `a` }
// Identifier: modelled
export function identifier(n: number): number { return n }
// TrueKeyword: modelled
// FalseKeyword: modelled
// NullKeyword: modelled
export function literals(n: number): boolean | null { return n > 0 ? true : n < 0 ? false : null }
// ThisKeyword: refused TSL-E211
export function thisOutside(this: { readonly a: number }): number { return this.a }
// ArrayLiteralExpression: modelled
export function array(xs: readonly number[]): readonly number[] { return [1, ...xs, 2] }
// ArrayLiteralExpression: refused TSL-E214
// OmittedExpression: refused TSL-E214
export function sparse(): number { return [1, , 2].length }
interface P { readonly a: number; readonly b?: number }
// ObjectLiteralExpression: modelled
export function object(a: number): P { return { a, b: 2 } }
// ObjectLiteralExpression: refused TSL-E214
export function computedKey(k: string): Readonly<Record<string, number>> { return { [k]: 1 } }
// ObjectLiteralExpression: modelled
export function spread(p: P): P { return { ...p, a: 1 } }
// ObjectLiteralExpression: refused TSL-E305
export function spreadLast(p: P): P { return { b: 1, ...p } }
// ObjectLiteralExpression: refused TSL-E214
export function getter(): { readonly a: number } { return { get a() { return 1 } } }
// PropertyAccessExpression: modelled
export function property(p: P): number { return p.a }
// PropertyAccessExpression: modelled
export function chain(p: P | undefined): number | undefined { return p?.a }
// PropertyAccessExpression: modelled
export function libraryConstant(): number { return Number.MAX_SAFE_INTEGER }
// PropertyAccessExpression: refused TSL-E213
export function libraryConstantOut(): number { return Number.MAX_VALUE }
// ElementAccessExpression: modelled
export function element(xs: readonly number[]): number { return xs[0] ?? 0 }
// CallExpression: modelled
export function call(n: number): number { return numeric() + identifier(n) }
// CallExpression: modelled
export function libraryCall(xs: readonly number[]): readonly number[] { return xs.filter((x) => x > 1) }
// CallExpression: opaque
export function libraryCallOpaque(n: number): number { return Math.hypot(n, 1) }
// CallExpression: refused TSL-E214
export function spreadArgument(xs: readonly number[]): number { return Math.max(...xs) }
// CallExpression: refused TSL-E207
export function objectIs(a: number): boolean { return Object.is(a, 1) }
// NewExpression: modelled
export function newMap(): ReadonlyMap<string, number> { return new Map([["a", 1]]) }
// NewExpression: modelled
export function newSet(xs: readonly number[]): ReadonlySet<number> { return new Set(xs) }
// NewExpression: modelled
export function newDate(t: number): number { return new Date(t).getTime() }
// NewExpression: refused TSL-E205
export function newArray(n: number): number { return new Array<number>(n).length }
const tag = (s: TemplateStringsArray, n: number): number => s.length + n
// TaggedTemplateExpression: refused TSL-E206
export function tagged(n: number): number { return tag`a${n}` }
// ArrowFunction: modelled
export function arrow(xs: readonly number[]): readonly number[] { return xs.map((x) => { const y = x + 1; return y }) }
// ArrowFunction: refused TSL-E302
export function arrowWrites(xs: readonly number[]): number { let n = 0; xs.forEach((x) => { n += x }); return n }
// FunctionExpression: modelled
export function functionExpression(xs: readonly number[]): readonly number[] { return xs.map(function (x) { return x + 1 }) }
// Identifier: refused TSL-E210
export function functionArguments(n: number): number { return arguments.length + n }
// TypeAssertionExpression: modelled
export function assertion(x: P | undefined): P { return <P>x }
// ParenthesizedExpression: modelled
export function parenthesized(n: number): number { return (n) }
// DeleteExpression: refused TSL-E214
export function deletes(o: { a?: number }): number { delete o.a; return 1 }
// TypeOfExpression: modelled
export function typeOf(x: string | number): number { return typeof x === "string" ? 0 : x }
// VoidExpression: refused TSL-E203
export function voids(n: number): undefined { return void n }
// FunctionDeclaration: modelled
export async function helper(n: number): Promise<number> { return n + 1 }
// AwaitExpression: modelled
export async function awaits(n: number): Promise<number> { return (await helper(n)) + 1 }
// AwaitExpression: refused TSL-E406
export async function awaitsHeld(n: number): Promise<number> { const p = helper(n); return await p }
// AwaitExpression: refused TSL-E407
export async function awaitsResolved(n: number): Promise<number> { return await Promise.resolve(n) }
// AwaitExpression: refused TSL-E100
export async function awaitsForeign(p: Promise<number>): Promise<number> { return await p }
// CallExpression: refused TSL-E407
export function promiseStatic(): Promise<number> { return Promise.race([helper(1)]) }
// PrefixUnaryExpression: modelled
export function negates(n: number, b: boolean): number { return !b ? -n : n }
// PrefixUnaryExpression: modelled
export function unaryPlus(s: string): number { return +s }
// PrefixUnaryExpression: modelled
export function minusText(s: string): number { return -s }
// PrefixUnaryExpression: modelled
export function plusNumber(n: number): number { return +n }
// PrefixUnaryExpression: refused TSL-E214
export function bitwiseNot(n: number): number { return ~n }
// PrefixUnaryExpression: modelled
export function prefixStep(n: number): number { let i = n; ++i; return i }
// PrefixUnaryExpression: refused TSL-E215
export function prefixValue(xs: readonly number[]): number { let i = 0; return (xs[++i] ?? 0) + i }
// PostfixUnaryExpression: modelled
export function postfixStep(n: number): number { let i = n; i++; return i }
// PostfixUnaryExpression: modelled
export function postfixInitializer(n: number): number { let i = n; const j = i++; return i + j }
// PostfixUnaryExpression: refused TSL-E215
export function postfixValue(xs: readonly number[]): number { let i = 0; return (xs[i++] ?? 0) + i }
// BinaryExpression: modelled
export function add(a: number, b: number): number { return a + b * 2 - (a % 3) }
// BinaryExpression: modelled
export function concat(a: string, b: string): string { return a + b }
// BinaryExpression: refused TSL-E219
export function addMixed(a: string, b: P): string { return a + b }
// BinaryExpression: refused TSL-E200
export function looseEqual(a: number, b: number | string): boolean { return a == b }
// BinaryExpression: refused TSL-E303
export function objectEqual(a: P, b: P): boolean { return a === b }
// BinaryExpression: modelled
export function inOperator(o: { readonly a: number } | { readonly b: number }): boolean { return "a" in o }
// BinaryExpression: refused TSL-E214
export function bitwise(a: number): number { return a & 1 }
// BinaryExpression: refused TSL-E204
export function comma(a: number): number { return (numeric(), a) }
// BinaryExpression: modelled
export function logical(a: boolean, b: boolean): boolean { return a && b || !a }
// BinaryExpression: refused TSL-E215
export function assignValue(n: number): number { let a = 0; return (a = n) + a }
// BinaryExpression: refused TSL-E314
export function interiorAssign(o: { a: number }): number { o.a = 1; return o.a }
// BinaryExpression: refused TSL-E213
export function instanceOf(x: unknown): boolean { return x instanceof Date }
// ConditionalExpression: modelled
export function conditional(n: number): number { return n > 0 ? 1 : 2 }
// YieldExpression: refused TSL-E213
export function yields(): Generator<number> { return (function* () { yield 1 })() }
// ClassExpression: refused TSL-E205
export function classExpression(): number { return new (class { readonly a = 1 })().a }
// AsExpression: modelled
export function cast(x: P | undefined): number { return (x as P).a }
// NonNullExpression: modelled
export function nonNull(x: P | undefined): number { return x!.a }
// SatisfiesExpression: modelled
export function satisfies(n: number): P { return { a: n } satisfies P }
// MetaProperty: refused TSL-E214
export function importMeta(): string { return typeof import.meta }
// MetaProperty: refused TSL-E214
export function newTarget(): boolean { return new.target === undefined }
// ObjectLiteralExpression: modelled
export function objectOrder(a: number): { readonly a: number; readonly m: (n: number) => number } { return { a, m: (n) => n } }
// ObjectLiteralExpression: refused TSL-E214
export function method(): { readonly m: () => number } { return { m() { return 1 } } }
type Kind = { readonly k: "a"; readonly x: number } | { readonly k: "b" }
// ObjectLiteralExpression: modelled
export function conditionalSpread(c: boolean): Kind { return { ...(c ? { k: "a" as const, x: 1 } : { k: "b" as const }) } }
// CallExpression: refused TSL-E103
export function arrayIsArray(x: number | readonly number[]): boolean { return Array.isArray(x) }
// CallExpression: modelled
export function entriesOf(o: Readonly<Record<string, number>>): number { return Object.entries(o).length }
// CallExpression: refused TSL-E305
export function keysOfRecord(p: P): number { return Object.keys(p).length }
// CallExpression: modelled
export function clock(): number { return Date.now() }
// CallExpression: modelled
export function dateUtc(y: number): number { return Date.UTC(y, 1) }
// CallExpression: refused TSL-E214
export function dateToString(d: Date): string { return d.toISOString() }
// CallExpression: modelled
export function floorDivision(a: number, b: number): number { return Math.floor(a / b) }
// CallExpression: opaque
export function upperCase(s: string): string { return s.toUpperCase() }
// CallExpression: refused TSL-E305
export function jsonStringify(p: P): string { return JSON.stringify(p) }
// CallExpression: modelled
export function sorts(xs: readonly number[]): readonly number[] { return xs.toSorted((a, b) => a - b) }
// CallExpression: refused TSL-E313
export function pushesParameter(xs: number[]): number { xs.push(1); return xs.length }
// CallExpression: modelled
export function pushesLocal(n: number): readonly number[] { const xs: number[] = []; xs.push(n); return xs }
// NewExpression: modelled
export function newMapCopy(m: ReadonlyMap<string, number>): ReadonlyMap<string, number> { return new Map(m) }
// NewExpression: refused TSL-E214
export function newDateParts(y: number): number { return new Date(y, 1).getTime() }
// NeverKeyword: refused TSL-E116
export function newError(s: string): never { throw new Error(s) }
// BinaryExpression: modelled
export function looseSame(a: number, b: number): boolean { return a == b }
// BinaryExpression: refused TSL-E200
export function looseNull(a: number | null): boolean { return a == null }
// BinaryExpression: modelled
export function instanceOfDate(x: number | Date): boolean { return x instanceof Date }
// BinaryExpression: refused TSL-E101
export function instanceOfError(x: Error): boolean { return x instanceof TypeError }
// AsExpression: modelled
export function castElement(xs: readonly number[]): number { return xs[0] as number }
// AsExpression: refused TSL-E101
export function castAny(x: string): number { return x as unknown as number }
// BinaryExpression: refused TSL-E214
export function shifts(a: number): number { return (a << 1) | 0 }
// BinaryExpression: modelled
export function assignInitializer(n: number): number { let a = 0; const b = (a = n); return a + b }
// PrefixUnaryExpression: modelled
export function plusBoolean(b: boolean): number { return +b }
// BinaryExpression: refused TSL-E314
export function elementWrite(xs: number[]): number { xs[0] = 1; return xs.length }
// ElementAccessExpression: modelled
export function elementOfRecord(o: Readonly<Record<string, number>>, k: string): number { return o[k] ?? 0 }
// ElementAccessExpression: modelled
export function elementOfString(s: string): string { return s[0] ?? "" }
// ExpressionStatement: modelled
export function voidCall(n: number): void { numeric() }
// ArrowFunction: modelled
export function lambdaThis(n: number): number { const f = () => n; return f() }

// BinaryExpression: refused TSL-E201
export function inRecord(o: { readonly a: number }, k: string): boolean { return k in o }
// BinaryExpression: refused TSL-E212
export function bigintSubtract(a: bigint, b: bigint): bigint { return a - b }
// ObjectLiteralExpression: modelled
export function severalSpreads(n: number): P { const a = { a: n }; const b = { b: n }; return { ...a, ...b } }
// CallExpression: modelled
export function fromEntries(xs: readonly (readonly [string, number])[]): Readonly<Record<string, number>> { return Object.fromEntries(xs) }
// CallExpression: modelled
export function dateParse(s: string): number { return Date.parse(s) }
// CallExpression: modelled
export function dateYear(d: Date): number { return d.getUTCFullYear() + d.getFullYear() }
// CallExpression: modelled
export function dateSet(n: number): number { return new Date(n).setUTCDate(1) }
// CallExpression: refused TSL-E313
export function dateSetParameter(d: Date): number { return d.setUTCDate(1) }
// CallExpression: refused TSL-E214
export function clockInLoop(n: number): number { let t = 0; for (let i = 0; i < n; i++) t = Date.now(); return t }
// CallExpression: modelled
export function mathNamed(k: "min" | "max", a: number, b: number): number { return Math[k](a, b) }
// CallExpression: refused TSL-E213
export function mathComputed(k: string, a: number): number { return (Math as unknown as Readonly<Record<string, (n: number) => number>>)[k]!(a) }
// CallExpression: modelled
export function hasOwn(x: unknown): boolean { return typeof x === "object" && x !== null && Object.hasOwn(x, "a") }
// BinaryExpression: modelled
// PrefixUnaryExpression: modelled
export function dateSubtract(a: Date, b: Date): number { return +a - +b }
// BinaryExpression: modelled
export function dateLess(a: Date, b: Date): boolean { return a < b }
// BinaryExpression: modelled
export function unknownHas(x: unknown): boolean { return typeof x === "object" && x !== null && "a" in x }
// NewExpression: modelled
export function newMapEntries(n: number): number { return new Map<string, number>([["a", n]]).size }
// NewExpression: modelled
export function newSetCopy(s: ReadonlySet<string>): number { return new Set(s).size }
// NewExpression: modelled
export function newDateCopy(d: Date): number { return new Date(d).getTime() }
// NewExpression: modelled
export function newDateString(s: string): number { return new Date(s).getTime() }
// NewExpression: modelled
export function newDateNow(): number { return new Date().getTime() }
// NewExpression: refused TSL-E214
export function newDateUnion(v: string | number): number { return new Date(v).getTime() }
// NewExpression: refused TSL-E205
export function newSetString(s: string): number { return new Set(s).size }
// NewExpression: modelled
export function newMapUnion(k: "a" | "b"): number { return new Map<"a" | "b", number>([[k, 1]]).size }
// AsExpression: modelled
export function castArm(s: Kind): number { return (s as Extract<Kind, { readonly k: "a" }>).x }
type Wide = Kind | { readonly k: "c" }
// AsExpression: modelled
export function castUnion(s: Wide): Kind { return s as Kind }
// NonNullExpression: opaque
export function nonNullChain(o: { readonly a: readonly number[] } | undefined): string | undefined { return o?.a.find((x) => x > 1)!.toString() }
// TupleType: refused TSL-E313
export function reversesTuple(t: [number, number]): number { t.reverse(); return t[0] }
// CallExpression: opaque
export function upperByLocale(s: string): string { return s.toLocaleUpperCase() }
// CallExpression: opaque
export function lowerByLocale(s: string): string { return s.toLocaleLowerCase("tr") }
