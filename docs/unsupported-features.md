# Unsupported features

<!-- Made by `node --experimental-strip-types scripts/gen-unsupported-features.mjs` from the programs of packages/front/test/fixtures/construct-coverage
     and the registered titles and hints. Only the last part, on the legacy dialect, is written by hand. -->

ts-lean never guesses. What it does not model it refuses, with a code and the place in your file, and the rest of the project is still
verified. A function that calls a refused one is refused too (`TSL-E217`).

Each program below is run by a test of ts-lean, and it is refused with the code under which it stands. The status of every TypeScript construct is in
[construct coverage](../spec/components/016-construct-coverage.md), and the full rules are in [the diagnostics](../spec/components/008-tsl-diagnostics.md).

## Refused for good

These run code that nobody can know before, or show what a program must not depend on. No later version accepts them. Only the declaration that has one is refused.

```ts
// TSL-E209
export function evals(): string { eval("1"); return "a" }
// TSL-E310
export function newProxy(p: P): number { return new Proxy(p, {}).a }
// TSL-E205
export function newWeakRef(p: P): number { return new WeakRef(p).deref()?.a ?? 0 }
// TSL-E100
export async function importCall(s: string): Promise<number> { await import(s); return 1 }
// TSL-E234 (TypeScript reports it first, TSL-E001)
export function f(o: { readonly a: number }): number { with (o) { return 1 } }
```

## The project

### TSL-E001: Ill-typed file

Instead: Fix every error-category TypeScript diagnostic before extraction.

```ts
// a.ts
export function f(n: number): number { return "a" }
```

### TSL-E002: Required compiler option missing

Instead: Enable strict and every required strictness option in tsconfig.json.

```ts
// tsconfig.json: {"strict":false,"exactOptionalPropertyTypes":false}
// a.ts
export function f(n: number): number { return n }
```

### TSL-E003: Invalid TypeScript project configuration

Instead: Pass an existing, valid tsconfig.json file.

```ts
// the configuration missing.json, which is not there
// a.ts
export function f(n: number): number { return n }
```

### TSL-E005: Project source outside the repository root

Instead: Select a tsconfig.json in a directory that contains every source file of the project, or keep the project's include, files, paths and imports inside its own directory.

```ts
// app/a.ts
import { v } from "../../outside.ts"
export function g(): number { return v }
// ../outside.ts
export const v = 1
```

### TSL-E006: Source nested deeper than the front reads

Instead: Name intermediate results with `const` bindings, or split a long chain, sum, ladder or literal into steps.

```ts
// a.ts
export function f(n: number): number { return (((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((((( …
```

### TSL-E007: JavaScript sources are not type-checked

Instead: Set "checkJs": true in tsconfig.json, or write // @ts-check at the top of each named file, and fix what the checker reports; or leave the files out of the project.

```ts
// tsconfig.json: {"allowJs":true}
// a.ts
import { v } from "./b.js"
export function g(): number { return v }
// b.js
export const v = 1
```

### TSL-E008: Source file is not type-checked

Instead: Remove the @ts-nocheck comment and fix what the checker reports, or leave the file out of the project.

```ts
// a.ts
// @ts-nocheck
export function f(n: number): number { return n }
```

### TSL-E009: One file under two paths

Instead: Import the file by one path only, or leave the link out of the project.

```ts
// c.ts is a link to b.ts
// a.ts
import { v } from "./b.ts"
export function g(): number { return v }
// b.ts
export const v = 1
```

### TSL-E010: Import means another file for Node

Instead: Let TypeScript and Node find the same file: import it by its relative path, or give the types condition, paths and moduleSuffixes the file that runs.

```ts
// package.json: { "type": "module", "imports": { "#v": { "types": "./v1.ts", "default": "./v2.ts" } } }
// v1.ts
export const v = 1
// v2.ts
export const v = 2
// a.ts
import { v } from "#v"
export function g(): number { return v }
```

### TSL-E011: Name shared between files

Instead: Export the name from its file and import it where it is used, or make the file a module with `export {}`.

```ts
// tsconfig.json: {"module":"esnext","moduleResolution":"bundler"}
// g.ts
const v = 1
// a.ts
export function f(): number { return v }
```

### TSL-E012: Name declared twice

Instead: Give one of the two another name. A comment that silences the error of TypeScript does not make them one.

```ts
// a.ts
export function net(): number {
  const price = {
    net: 1,
    // @ts-ignore TypeScript reports the second name. JavaScript drops the first value without a word.
    net: 2,
  }
  return price.net
}
```

### TSL-E013: Silenced error that the program runs into

Instead: Repair what TypeScript reports without the comment.

```ts
// a.ts
import type { v } from "./b.ts"
export const f = (): string =>
  // @ts-ignore TypeScript reports the use of v, which is not there when the program runs.
  typeof v
// b.ts
export const v = 1
```

### TSL-E014: Import attribute that Node does not take

Instead: Leave the attribute out.

```ts
// a.ts
import { v } from "./b.ts" with { type: "json" }
export function g(): number { return v }
// b.ts
export const v = 1
```

### TSL-E015: Syntax that Node does not read, or reads as another program

Instead: Leave `defer` out of an import. For a decorator, `accessor` or `using`, set target to es2025 or lower, for which the compiler rewrites it. Otherwise give the thing another name, read the private field by itself, write to a variable or to a member without `?.`, or put braces around the body. With an assertion, give the value a name first, and put a long comment above the statement.

```ts
// tsconfig.json: {"target":"esnext"}
// a.ts
class Price {
  accessor net = 1
}
export const f = (): number => new Price().net
```

### TSL-E016: Name that the JavaScript does not have

Instead: `declare` gives no value: export one, or write `type` where only the type is meant.

```ts
// a.ts
import { rate } from "./b.ts"
export const now = rate
export const f = (n: number): number => n + 1
// b.ts
export declare const rate: number
```

## Types

### TSL-E100: A value typed `any` cannot be verified

Instead: Replace `any` with the concrete type the value carries.

```ts
export async function awaitsForeign(p: Promise<number>): Promise<number> { return await p }
export function anyType(x: any): number { return 1 }
export async function importCall(s: string): Promise<number> { await import(s); return 1 }
```

### TSL-E101: A value typed `unknown` is used other than by an inspection

Instead: Inspect the value (`typeof`, `Array.isArray`, `=== null`, `Object.hasOwn`/`keys`/`values`) or narrow it to a concrete type before any other use.

```ts
export function instanceOfError(x: Error): boolean { return x instanceof TypeError }
export function castAny(x: string): number { return x as unknown as number }
export function unknownReturned(x: unknown): {} { return x ?? 1 }
export function unknownSet(x: ReadonlySet<unknown>): number { return x.size }
```

### TSL-E102: A symbol-typed value is outside the verified subset

Instead: Use a string or numeric representation instead of `symbol`.

```ts
export function ofGenerator(xs: Iterable<number>): number { let s = 0; for (const x of xs) s += x; return s }
export function symbolType(x: symbol): number { return 1 }
export function symbolRecord(x: Readonly<Record<symbol, number>>): number { return 1 }
```

### TSL-E103: The union is not discriminated

Instead: Give every member the same string-literal tag property (prefer `_tag`).

```ts
export function arrayIsArray(x: number | readonly number[]): boolean { return Array.isArray(x) }
export function unionNilsOnly(x: null | undefined): number { return x === null ? 1 : 0 }
```

### TSL-E104: Index signatures are outside `Record<string, V>`

Instead: Use an explicit interface, or `Record<string, V>` with a mappable value type.

```ts
export function numberIndex(x: { readonly [k: number]: string }): number { return 1 }
```

### TSL-E105: This conditional type does not resolve to a supported shape

Instead: Replace the conditional with the concrete type each branch produces.

```ts
export function conditionalInside<T extends string>(n: number, f: (x: T extends "a" ? number : string) => number): number { return n }
```

### TSL-E106: This mapped type does not resolve to a supported shape

Instead: Write the mapped-out object type explicitly.

```ts
export function mappedOpen<T extends string>(x: Boxed<T>, k: T): number { return x[k] }
```

### TSL-E107: Class types are outside the verified subset

Instead: Use an interface plus plain functions instead of a class.

```ts
export function constructorType(c: new () => { readonly a: number }): number { return new c().a }
```

### TSL-E108: This intersection is not a merge of object types

Instead: Merge the fields into one interface, or drop the non-object member.

```ts
export function intersectionPrimitive(x: number & { readonly brand: "a" }): number { return x + 1 }
export function brand(x: string & { readonly __brand: "Id" }): string { return x }
export function intersectionConflict(x: { readonly a: string } & { readonly a: number }): number { return 1 }
```

### TSL-E109: A type recursing through Map or Set breaks positivity

Instead: Recursion must go through a named interface, array or option.

```ts
export function thisType(x: Fluent): number { return x.next().n }
```

### TSL-E110: String-mapped types are outside the verified subset

Instead: Use `string` or a string-literal union instead.

```ts
export function stringMapped(x: Uppercase<string>): string { return x }
```

### TSL-E111: This type parameter is not instantiated

Instead: Supply type arguments so the checker sees a concrete type.

```ts
export function e111(f: <T>(x: T) => T): number { return f(1) }
```

### TSL-E113: A map key or set element must be a string, a number or a boolean

Instead: Use `string`, `number`, `boolean` or a string-literal union as the key or element type.

```ts
export function mapObjectKey(x: ReadonlyMap<{ readonly a: number }, number>): number { return x.size }
```

### TSL-E114: Enums with non-string members are outside the verified subset

Instead: Use a string enum (`enum X { A = "a" }`) or a string-literal union.

```ts
export enum Level { Low, High }
export function enumNumeric(l: Level): number { return l }
```

### TSL-E115: Tuples with rest or optional members are outside the verified subset

Instead: Use a fully specified fixed-length tuple, or an array.

```ts
export function tupleOptional(t: readonly [number, string?]): number { return t[0] }
export function tupleRest(t: readonly [number, ...string[]]): number { return t[0] }
```

### TSL-E116: This type reference does not resolve to a declared type

Instead: Declare the type in a project file included by the tsconfig.

```ts
export function newError(s: string): never { throw new Error(s) }
export function neverType(x: never): number { return 1 }
```

### TSL-E117: This union mixes literal and object members

Instead: Split the union: object members become a discriminated union, literals stay separate.

```ts
export function e117(x: "a" | "b" | { readonly _tag: "c"; readonly a: number } | { readonly _tag: "d" }): number { return 1 }
```

### TSL-E118: This type nests deeper than the mapper supports

Instead: Name intermediate types with interfaces or type aliases.

```ts
export function weakMap(x: WeakMap<object, number>): number { return 1 }
export function recursiveMap(x: MapTree): number { return x.size }
```

### TSL-E121: Class is outside the v0 record+methods shape

Instead: v0 supports classes without heritage whose members are readonly fields plus methods.

```ts
export class Private { #a = 1; b(): number { return this.#a } }
export class ParameterProperty { constructor(readonly a: number) {} b(): number { return this.a } }
export class Mutable { a: number = 1; step(): void { this.a += 1 } }
export class Static { static a = 1; static { Static.a = 2 } }
export class Blocks { readonly a: number = 1; static { const n = 1; if (n > 1) throw n } }
```

### TSL-E122: Generic declaration is outside the verified subset

Instead: Call the generic at concrete type arguments so monomorphization can instantiate it; a generic class, a generic function that calls itself at type parameters of its own, and a function value that is generic itself are outside the subset.

```ts
export function conditionalOpen<T>(x: T, f: (y: Elem<T>) => number): number { return x === undefined ? 0 : f.length }
export function typeParameterOpen<T>(x: T, n: number): number { return n }
export class Box<T> { readonly value: T; constructor(value: T) { this.value = value } get(): T { return this.value } }
```

### TSL-E123: A type with null or undefined beneath the null or undefined of another type is outside the verified subset

Instead: Use `T | undefined` or `T | null` with a `T` that has neither: the model has no place for a second null or undefined beneath the first.

```ts
export function voidOrNull(f: () => void | null): number { return f() === null ? 1 : 0 }
```

## Expressions

### TSL-E200: Loose equality is outside the verified subset

Instead: Use strict equality (`===` / `!==`). `x == null` is lowered where the type of `x` has `null` or `undefined`; with both, `x` has to be a local or a field of one.

```ts
export function looseEqual(a: number, b: number | string): boolean { return a == b }
```

### TSL-E201: The `in` operator is outside the verified subset

Instead: Test the property with a record field access or `Object.hasOwn`.

```ts
export function inRecord(o: { readonly a: number }, k: string): boolean { return k in o }
export function e201(o: { readonly a: number }, k: string): boolean { return k in o }
```

### TSL-E203: The `void` operator is outside the verified subset

Instead: Use `undefined` directly.

```ts
export function voids(n: number): undefined { return void n }
```

### TSL-E204: The comma operator is outside the verified subset

Instead: Split into separate statements.

```ts
export function comma(a: number): number { return (numeric(), a) }
```

### TSL-E205: Constructor call is outside the registry

Instead: Only `new Map(...)`, `new Set(...)`, and `new Error(...)` and the NativeErrors with no argument or one string message, are supported in v0.

```ts
export function newArray(n: number): number { return new Array<number>(n).length }
export function classExpression(): number { return new (class { readonly a = 1 })().a }
export function newSetString(s: string): number { return new Set(s).size }
export function boxUsed(n: number): number { return new Box(n).value }
export function newWeakRef(p: P): number { return new WeakRef(p).deref()?.a ?? 0 }
```

### TSL-E206: Tagged template literals are outside the verified subset

Instead: Use an untagged template literal or a function call.

```ts
export function tagged(n: number): number { return tag`a${n}` }
```

### TSL-E207: Object.is is outside the verified subset

Instead: Use strict equality; NaN comparisons go through the numeric model.

```ts
export function objectIs(a: number): boolean { return Object.is(a, 1) }
```

### TSL-E209: eval is outside the verified subset

Instead: Refactor to direct calls.

```ts
export function evals(): string { eval("1"); return "a" }
```

### TSL-E210: The `arguments` object is outside the verified subset

Instead: Use a rest parameter (`...args: T[]`).

```ts
export function functionArguments(n: number): number { return arguments.length + n }
```

### TSL-E211: `this` outside a method is outside the verified subset

Instead: Pass the receiver as an explicit parameter.

```ts
export function thisOutside(this: { readonly a: number }): number { return this.a }
export class Reads extends Methods { read(): () => number { return super.twice } }
```

### TSL-E212: The model has no such operation on operands of these types

Instead: Make both operands numbers, or convert explicitly with String(...) or Number(...).

```ts
export function bigint(a: bigint): bigint { return a * 2n }
export function bigintAdd(a: bigint): bigint { return a + 2n }
export function bigintLess(a: bigint): boolean { return a < 2n }
export function bigintSubtract(a: bigint, b: bigint): bigint { return a - b }
```

### TSL-E213: This name stands for no value of the program or the model

Instead: Declare the value in the function or at module level, or write the call or the constant of the standard library that you need in terms of what the model has.

```ts
export function importedNamespace(): number { return other.one }
export function namespaceValue(): number { return Values.v }
export function enumMember(): Colour { return Colour.Red }
export function enumConst(): string { return Fixed.A }
export function libraryConstantOut(): number { return Number.MAX_VALUE }
export function instanceOf(x: unknown): boolean { return x instanceof Date }
export function yields(): Generator<number> { return (function* () { yield 1 })() }
export function catchUses(n: number): string { try { return `${throws(n)}` } catch (e) { return e instanceof Error ? e.message : "" } }
export function callsMethod(x: Plain): number { return x.half() }
export function classUsed(n: number): number { return new Fields(n).doubled() }
export class Calls { readonly a: number = 1; twice(): number { return this.a * 2 } four(): number { return this.twice() + 2 } }
export class Heritage extends Methods { override twice(): number { return super.twice() } }
export function mathComputed(k: string, a: number): number { return (Math as unknown as Readonly<Record<string, (n: number) => number>>)[k]!(a) }
```

### TSL-E214: This expression form is outside the verified subset

Instead: Restructure the expression with supported forms.

```ts
export function sparse(): number { return [1, , 2].length }
export function computedKey(k: string): Readonly<Record<string, number>> { return { [k]: 1 } }
export function getter(): { readonly a: number } { return { get a() { return 1 } } }
export function spreadArgument(xs: readonly number[]): number { return Math.max(...xs) }
export function deletes(o: { a?: number }): number { delete o.a; return 1 }
export function bitwiseNot(n: number): number { return ~n }
export function bitwise(a: number): number { return a & 1 }
export function importMeta(): string { return typeof import.meta }
export function newTarget(): boolean { return new.target === undefined }
export function method(): { readonly m: () => number } { return { m() { return 1 } } }
export function dateToString(d: Date): string { return d.toISOString() }
export function newDateParts(y: number): number { return new Date(y, 1).getTime() }
export function shifts(a: number): number { return (a << 1) | 0 }
export function clockInLoop(n: number): number { let t = 0; for (let i = 0; i < n; i++) t = Date.now(); return t }
export function newDateUnion(v: string | number): number { return new Date(v).getTime() }
export function element(): JSX.Element { return <b c={1}></b> }
export function selfClosing(): JSX.Element { return <b /> }
```

### TSL-E215: Assignment or update whose value is used, or on a non-number place

Instead: Write the update as its own statement (`x++;`, `x += e;`, also in a `for` update), on a `number` place.

```ts
export function writesBinding(): void { written = 2 }
export function prefixValue(xs: readonly number[]): number { let i = 0; return (xs[++i] ?? 0) + i }
export function postfixValue(xs: readonly number[]): number { let i = 0; return (xs[i++] ?? 0) + i }
export function assignValue(n: number): number { let a = 0; return (a = n) + a }
export function swaps(a: number, b: number): number { let x = a; let y = b; [x, y] = [y, x]; return x - y }
export function share(): void { shared = 1 }
```

### TSL-E216: An object spread source cannot be merged exactly

Instead: Spread a record whose optional keys are declared without `| undefined`, or write the override as an explicit property.

```ts
export function e216(a: { readonly k: number }, b: { readonly k?: number | undefined }): number { const c = { ...a, ...b }; return c.k ?? 0 }
```

### TSL-E217: This declaration depends on a declaration that is not extracted

Instead: Make the callee or constant extractable (it is refused for its own reason), or inline what this declaration needs from it.

```ts
export function ambientUsed(): number { return ambient }
export function reads(): number { return state.length }
```

### TSL-E218: A numeric literal is not a finite double

Instead: Write `Infinity` or `-Infinity`: JavaScript reads a literal past the double range (`1e999`, `2e308`) as an infinity, but the checker cannot answer a query about the type of such a literal, so the declaration that spells it is refused.

```ts
export function tooLarge(): number { return 1e999 }
```

### TSL-E219: Implicit ToString of a non-primitive operand

Instead: Convert the operand explicitly to a string (a field that is a string or number, a `join` you write out, or a formatting function), so the concatenation reads only primitives.

```ts
export function templateObject(o: { readonly a: number }): string { return `${o}` }
export function addMixed(a: string, b: P): string { return a + b }
```

## Statements, declarations and contracts

### TSL-E230: This statement form is outside the verified subset

Instead: Restructure with the supported statement forms (let/const, if, switch, loops, try).

```ts
export function overloaded(x: string): string
export function ofPattern(xs: ReadonlyMap<string, number>): number { let s = 0; for (const [, v] of xs) s += v; return s }
export function debugs(n: number): number { debugger; return n }
export function restPattern(p: { readonly a: number; readonly b: number }): number { const { a, ...r } = p; return a + r.b }
export abstract class Abstract { abstract a(): number }
```

### TSL-E231: A `var`, or a variable of the module that changes

Instead: Use `let` in a function, or `const` when never reassigned; a function takes what changes as a parameter and returns it.

```ts
export let written = 1
export function variableVar(n: number): number { var a = n; return a }
export let shared = 0
```

### TSL-E232: Function declaration inside a block

Instead: Declare at module level or bind an arrow to a const.

```ts
export function inner(n: number): number { if (n > 0) { function f(): number { return 1 } return f() } return 0 }
```

### TSL-E233: for…in is outside the verified subset

Instead: Collect the keys you store explicitly and iterate them with for…of.

```ts
export function forIn(o: Readonly<Record<string, number>>): number { let s = 0; for (const k in o) s += k.length; return s }
```

### TSL-E234: `with` statements are outside the verified subset

Instead: Read the properties through explicit field accesses.

```ts
// a.ts
export function f(o: { readonly a: number }): number { with (o) { return 1 } }
```

### TSL-E235: This `switch` clause or its label is outside the verified subset

Instead: End every clause that has a body, except the last one, with break, continue, return or throw (clauses without a body share the next one's), and write each label as a literal; for other tests use `if`/`else if`.

```ts
export function fallsThrough(k: "a" | "b"): number { let n = 0; switch (k) { case "a": n = 1; case "b": n += 2 } return n }
export function switchTrue(n: number): number { switch (true) { case n > 1: return 1; default: return 0 } }
export function switchConst(n: number): number { const one = 1; switch (n) { case one: return 1; default: return 0 } }
```

### TSL-E236: Label does not mark an in-scope loop

Instead: Label only loops, and break/continue the label of the innermost labeled loop.

```ts
export function labelledBlock(n: number): number { spot: { if (n > 0) break spot; return 1 } return 0 }
```

### TSL-E238: yield outside a registered generator block

Instead: Generator bodies are adapter-owned (P5); use a plain function returning values.

```ts
export function* generator(): Generator<number> { yield 1 }
```

### TSL-E239: catch binds an unknown-thrown value without rethrowing

Instead: Leave the call that may throw anything outside the `try`, so that the caller gets its error, and check what can go wrong before the call.

```ts
export function e239(n: number, tag: string): string { try { return n.toLocaleString(tag) } catch { return "" } }
```

### TSL-E240: Function throws values of several distinct types

Instead: v0 requires a single thrown type per function (no throw sum is modelled); `Error` and the NativeErrors are one type.

```ts
export function throwsTwo(n: number): number { if (n < 0) throw "a"; if (n > 9) throw 1; return n }
```

### TSL-E242: Module-level code the model does not run

Instead: Move the statement into a function the program calls, or delete it: a statement, a namespace body, `export default <expression>` or a top-level `using` runs when the module loads, outside every extracted declaration.

```ts
namespace Values { export const v = 1 }
@decorate
export class Decorated { readonly a = 1 }
export default 1 + 2
if (state.length > 1) state = []
```

### TSL-E243: An ambient declaration has no value in the program

Instead: Define the value in the program (a `const` with an initializer, a function with a body), or pass it in as a parameter: a `declare` value is the host's, if anyone's.

```ts
declare function ticks(): number
```

### TSL-E244: Module state that code the model does not run can change

Instead: Keep the state out of reach of the unmodelled code (the message names it), or make that code extractable: its writes are invisible to the model.

```ts
export const cells: { n: number } = { n: 0 }
```

### TSL-E245: `using` / `await using` in a function body

Instead: Use a `const` and call the disposal yourself: `using` disposes its value (and `await using` awaits the disposal) when the block ends, and the model does not run that.

```ts
export function using(n: number): number { using a = null; return a === null ? n : 0 }
```

### TSL-E246: A construct rests on a checker type that `noUncheckedIndexedAccess` or `exactOptionalPropertyTypes` off weakens

Instead: Turn the flag on, or write the read so its use takes `undefined` (`xs[i] ?? d`, an annotation `T | undefined`), or observe a declared field's value instead of its key's presence (ADR-EL-006 clause (e)).

```ts
// tsconfig.json: {"noUncheckedIndexedAccess":false}
// a.ts
export function f(xs: readonly number[]): number { return xs[0] }
```

### TSL-E247: A regular expression uses a construct the modelled engine does not carry

Instead: Rewrite the pattern within the model (EL-COMP-012 §6.1): no lookbehind, named groups, `\p{…}`, flags `d`/`y`/`v`, `i` with `u`, back-references under `i`, or Annex B legacy escapes; or use string methods.

```ts
export function regexNamed(s: string): boolean { return /(?<y>\d)/.test(s) }
```

### TSL-E248: The project takes a module of Node that can change any running code (`node:inspector`, `node:repl`, `node:ffi`)

Instead: Keep that file out of the project (`exclude`), or import only its types: a debugger can change the locals of a running function, so nothing beside it is verified.

```ts
// a.ts
import { Session } from "node:inspector"
export function f(n: number): number { return n }
export const open = Session
// n.d.ts
declare module "node:inspector" { export const Session: number }
```

### TSL-E249: A value of another module is read before it exists, on an import cycle or above the import

Instead: Move what both modules need into a third one that imports neither, read the value in a function that is called later, or put the import at the top.

```ts
// a.ts
import { b } from "./b.ts"
export const a: number = b + 1
// b.ts
import "./a.ts"
export const b: number = 1
```

### TSL-E251: Generator function is not owned by a registered block entry

Instead: Generators lower only as arguments of registered block owners (e.g. Effect.gen).

```ts
export const e251 = (n: number): number => { const g = function* (): Generator<number> { return 1 }; return n }
```

### TSL-E252: Bare yield is outside v0 generator blocks

Instead: Use `yield*` on an owned Effect value.

```ts
export const yieldsBare = (): Effect.Effect<number> => Effect.gen(function* () { yield Effect.succeed(1) as never; return 1 })
export const e252 = (): Effect.Effect<number> => Effect.gen(function* () { yield Effect.succeed(1) as never; return 1 })
```

### TSL-E253: The program writes the name of a function, a class or a constant

Instead: Declare a `let` for what changes. A comment that silences the error of TypeScript does not stop the write.

```ts
export function e253(): number {
  const n = 1
  // @ts-ignore TypeScript reports the write. JavaScript throws here when it runs.
  n = 2
  return n
}
```

### TSL-E254: A comment silences an error of TypeScript that says the types are wrong

Instead: Repair what TypeScript reports without the comment. What is said of the program rests on its types.

```ts
export function e254(width: bigint): string {
  // @ts-ignore TypeScript reports the argument. JavaScript throws here when it runs.
  return "ab".padEnd(width)
}
```

### TSL-E255: A built-in that Node 22 does not have

Instead: The message names what to write instead. ts-lean supports Node from 22.12 on, and refuses it whatever the project's `engines` say.

```ts
// tsconfig.json: {"lib":["esnext"]}
// a.ts
export function f(text: string): string { return RegExp.escape(text) }
```

### TSL-E260: A contract cannot be read

Instead: Write `//@ requires <condition>`, `//@ ensures <condition on __result and the parameters>` or `//@ exact <parameter>`.

```ts
//@ require n > 0
export function e260(n: number): number { return n }
```

### TSL-E261: A contract stands above no function that is verified

Instead: Put the `//@` lines directly above the function, and see that the function itself is not refused.

```ts
export function e261(n: number): number {
  //@ requires n > 0
  return n
}
```

### TSL-E262: The expression of a contract has a type error, or uses something that is refused

Instead: Write a condition over the parameters and `__result` with their own types, in forms that a function body can have too.

```ts
//@ ensures __result > "a"
export function e262(n: number): number { return n }
```

### TSL-E263: A function with a contract has a parameter with the name `__result`

Instead: Give the parameter another name: `__result` is the result in an `ensures`.

```ts
//@ ensures __result > 0
export function e263(__result: number): number { return __result }
```

## Shared and changing values

### TSL-E300: A place is mutated after its root escaped (or after a move)

Instead: Mutate before the value escapes, or allocate a fresh copy after the escape.

```ts
export function handedOut(): { n: number } { let o = { n: 1 }; try { return o } finally { o.n = 9 } }
```

### TSL-E302: A closure mutates a captured local, or the capture is observed through another path

Instead: Return the accumulated value from the callback instead of mutating the capture.

```ts
export function arrowWrites(xs: readonly number[]): number { let n = 0; xs.forEach((x) => { n += x }); return n }
```

### TSL-E303: `===`/`!==` on a non-primitive-typed operand

Instead: Compare a primitive key (an id field), or restructure the check.

```ts
export function objectEqual(a: P, b: P): boolean { return a === b }
export function unionLiteralObject(x: "a" | { readonly a: number }): number { return x === "a" ? 0 : x.a }
```

### TSL-E304: Object-valued `Map`/`Set` keys or `includes`/`indexOf` membership

Instead: Key collections by a primitive field of the record.

```ts
export function e304(xs: readonly { readonly a: number }[], x: { readonly a: number }): boolean { return xs.includes(x) }
```

### TSL-E305: A reflective operation on a value that is not exact

Instead: Narrow to an exact record (validate at the boundary) before reflecting.

```ts
export function spreadLast(p: P): P { return { b: 1, ...p } }
export function keysOfRecord(p: P): number { return Object.keys(p).length }
export function jsonStringify(p: P): string { return JSON.stringify(p) }
```

### TSL-E306: The iterated array is mutated inside its own loop

Instead: Iterate a copy, or collect the mutations and apply them after the loop.

```ts
export function writtenInItsLoop(): number { let o = { xs: [1, 2], n: 0 }; for (const x of o.xs) { o.n = x } return o.n }
```

### TSL-E308: Shared mutable state is live across an `await` boundary

Instead: Pass the value as a parameter, or read it before the async call and hand the copy in: an async function that awaits uses no module-level `let`/`var`.

```ts
export async function e308(n: number): Promise<number> { const a = shared; await awaited(n); return a + shared }
```

### TSL-E309: A call hands a value that can be written to code that the model does not hold

Instead: Pass a fresh copy (`[...xs]`, `{ ...o }`), or keep the external call outside the verified code; a function value whose body is not in the program counts as such an external.

```ts
// a.ts
import { take } from "pkg"
export function f(xs: number[]): number { take(xs); return xs.length }
```

### TSL-E310: A data type requires an accessor or `valueOf` observable by the model

Instead: Use a plain field of the exact record shape.

```ts
export function besideFields(p: { readonly a: number }): number { return new Proxy(p, { get: (t, k) => (k === "a" ? t.a : 0) }).a }
export function newProxy(p: P): number { return new Proxy(p, {}).a }
```

### TSL-E313: A built-in changes a value in place where the model has no update for it

Instead: Build a new value instead (`[...xs, v]`, `new Map([...m, [k, v]])`, `[...xs].sort()`, a `reduce` accumulator), or update a new local that only this function uses, and hand it out with `return` at the end.

```ts
export function pushesParameter(xs: number[]): number { xs.push(1); return xs.length }
export function dateSetParameter(d: Date): number { return d.setUTCDate(1) }
export function reversesTuple(t: [number, number]): number { t.reverse(); return t[0] }
```

### TSL-E314: An interior assignment (`o.f = v`, `xs[i] = v`, `xs.length = n`) updates a value other names may hold

Instead: Rebuild the value instead (`o = { ...o, f: v }`, `xs = [...xs.slice(0, i), v, ...xs.slice(i + 1)]`).

```ts
export function interiorAssign(o: { a: number }): number { o.a = 1; return o.a }
export function elementWrite(xs: number[]): number { xs[0] = 1; return xs.length }
```

## Promises and Effect

### TSL-E401: Effect API outside the admitted surface

Instead: Use a row of EL-COMP-011 §4 in its data-first form (Effect.succeed, fail, sync, map, flatMap, catchTag, catch, result, option, gen, all over a tuple), or a `Match` in the form of its §4.1.

```ts
export const e401 = (): Effect.Effect<never> => Effect.die("boom")
```

### TSL-E402: A Layer construction is dependency-injection wiring: recognized, never verified

Instead: Keep Layer wiring outside the verified functions: verified code reaches a port only through `yield*`, and proofs quantify over the services record.

```ts
export const e402: Layer.Layer<Clock> = Layer.succeed(Clock, { now: () => Effect.succeed(1) })
```

### TSL-E403: A service port is used outside its admitted shape

Instead: Declare ports with Context.Service (const or class form) and reach them through `yield* Tag`, a static accessor defined with `Tag.use`, or `Tag.use`/`Tag.useSync`.

```ts
export const e403 = (): string => Clock.key
```

### TSL-E404: `throw` or `try` inside an Effect.gen body is outside v0

Instead: Fail on the typed channel with `return yield* Effect.fail(e)`: a JavaScript exception there is a defect, and try/finally interacts with generator finalization. Move exception handling into a plain function.

```ts
export const e404 = (flag: boolean): Effect.Effect<number> => Effect.gen(function* () { if (flag) throw new Error("boom"); return 1 })
```

### TSL-E405: The channels of a composed Effect do not embed

Instead: Make the error type of every composed effect `never` or a sub-union of the enclosing one, catch a tag only on a `_tag` union that has it, and keep a handler's success type equal to the protected effect's.

```ts
export const e405 = (ea: Effect.Effect<number, Solo>): Effect.Effect<number> => Effect.catchTag(ea, "Solo", () => Effect.succeed(0))
```

### TSL-E406: A Promise is used outside `await`

Instead: Await every call of an async function where it is created (`const x = await f(a)`, `return await f(a)`), and run independent calls with `await Promise.all([f(a), g(b)])` over async functions that do not await; declare async functions at module level, not as lambdas or methods.

```ts
export async function awaitsHeld(n: number): Promise<number> { const p = helper(n); return await p }
export async function ofAwait(xs: readonly number[]): Promise<number> { let s = 0; for await (const x of xs) s += x; return s }
```

### TSL-E407: A scheduling operation the sequential model does not run

Instead: Await calls of async functions instead of `Promise.race`/`any`/`allSettled`/`resolve`, `then`/`catch`/`finally`, `new Promise`, timers or event listeners: only `await` and `Promise.all` are modelled. Give a member of an object that can be a function another name than `then`: Node calls it when an async function gives the object back.

```ts
export async function awaitsResolved(n: number): Promise<number> { return await Promise.resolve(n) }
export function promiseStatic(): Promise<number> { return Promise.race([helper(1)]) }
```

### TSL-E408: An Effect declaration comes from an `effect` version outside the governed range

Instead: Install an `effect` version inside the governed range of EL-COMP-001 (major 4, `4.0.0-rc.*` included); a new major is a controlled change of the adapter matrix, never recognised by the major-4 rows.

```ts
// a.ts
import { Effect } from "effect"
export const f = (): Effect.Effect<number> => Effect.succeed(1)
```

## What the translator cannot write in Lean

### TSL-E500: The translator has no Lean form for this

Instead: Write it with a form that the page of the constructs calls modelled: for a tuple, read its members by their index, and for `...(t && { k })` with a `t` of a type parameter, write `...(t ? { k } : {})`.

```ts
export function tupleMap(t: readonly [number, number]): readonly number[] { return t.map((x) => x + 1) }
export function e500(t: readonly [number, number]): number { return t.map((x) => x + 1).length }
function keyBehind<T>(t: T, a: number): { readonly a?: number } { return { ...(t && { a }) } }
  export const requiredKey = (s: string): { readonly a?: number } => keyBehind<string>(s, 1)
```

### TSL-E502: The value of a module constant is computed by something that can fail

Instead: Give the constant a value without a loop or an operation that can fail, or make it a function.

```ts
export const e502 = whiles(3)
```

### TSL-E504: `return`, `break` or `continue` in a `finally` block

Instead: Return, break or continue after the `try` statement, not in its `finally` block.

```ts
export function finallyReturns(n: number): number { try { return throws(n) } finally { return 0 } }
export function e504(n: number): number { try { return whiles(n) } finally { return 0 } }
```

### TSL-E506: A `break` leaves a `switch` case from a place that cannot be restructured

Instead: End the case with its `break`, and put what decides it into an `if`.

```ts
export function breaksInTry(k: "a" | "b", n: number): number { let r = 0; switch (k) { case "a": try { if (n > 1) break; r = 1 } catch { r = 2 } r += 1; break; default: r = 3 } return r }
export function e506(k: "a" | "b", n: number): number { let r = 0; switch (k) { case "a": try { if (n > 1) break; r = 1 } catch { r = 2 } r += 1; break; default: r = 3 } return r }
```

### TSL-E507: The declaration uses one that the translator refused

Instead: Repair the declaration that the message names.

```ts
export function e507(n: number): number { return e504(n) }
```

### TSL-E508: A variable is declared without a value, and its type has no `undefined`

Instead: Give the variable a value where it is declared, or a type with `undefined`.

```ts
export function e508(n: number): number { let b: Box; if (n > 0) b = { a: 1 }; else b = { a: 2 }; return b.a }
```

### TSL-E509: The type of a thrown value has no form in a report

Instead: Throw an `Error`, a string, a number or a plain record.

```ts
export function e509(n: number): number { if (n > 0) throw null; return n }
```

### TSL-E510: The path of a file gives no name of a Lean module

Instead: Give the file and its folders names that begin with a letter and have letters and digits only.

```ts
// a+b.ts
export function f(n: number): number { return n }
```

### TSL-E511: Two modules that import one another both need the other in Lean

Instead: Put the declarations that need one another into one module.

```ts
// a.ts
import { odd } from "./b.ts"
export function even(n: number): boolean { return n <= 0 ? true : odd(n - 1) }
// b.ts
import { even } from "./a.ts"
export function odd(n: number): boolean { return n <= 0 ? false : even(n - 1) }
```

### TSL-E512: A value flows into a declared type that it cannot be converted to

Instead: Build a value of the declared type, with an object literal or `map`, instead of passing the other one on.

```ts
export function tupleToArray(t: readonly [number, number]): readonly number[] { return t }
export function e512(): boolean { return isList([undefined, null, one]) }
```

## The legacy effect-lean dialect

What follows is about the original effect-lean pipeline (`E0xx` codes), which stays until the cut-over phase removes it.

Fail-closed posture: anything the dialect cannot represent is a located
diagnostic (`E0xx line:col`) — the extraction refuses, the module is not
mis-compiled. The normative rule table is
[spec/subset/002-supported-subset-v1.md](../spec/subset/002-supported-subset-v1.md);
this guide is the tour.

### Language

| Refused | Diagnostic | Because |
|---|---|---|
| `let` (any position) | E030 | no reassignment in the dialect |
| uncalled `let`-style mutation, `while`/`for` | E033 | loops are recursion only |
| `Promise`/`await`, classes, regex, spread-after-element, … | E026/E033/E044 | outside the subset (R-1/R-2) |
| `!` on non-undefined-narrowing | E025 | boolean negation is `x === false` |
| method calls beyond `.find/.map/.filter` on lists | E020 | only list combinators + svc-0 port calls |
| string `+` | E024-adjacent | use template literals (lower to `++`) |
| `===`/`!==` on object-typed operands | E027 | JS compares references, the model's `=` is structural — compare primitives or a literal (`undefined`/`null`/tag strings), or test identity via a primitive key (CCR-EL-112) |

### Types

| Refused | Diagnostic |
|---|---|
| non-string literal unions, non-`T \| undefined` unions | E011 |
| generic type references other than `Effect.Effect`/arrays | E012 |
| missing parameter/return annotations | E042 |

### Numbers — `number` is `Nat` (declared assumption)

`number` is not refused, but it is not modelled exactly either: every
`number` lowers to Lean `Nat` (SUB-R-018). That erasure is a **declared
assumption**, `ASM-NUM-NAT` (CCR-EL-110), carried by every verification
report whose fixture uses `number` — an honest scope statement, not a
silent approximation:

| Accepted | Lowers to | Limit (EV-04) |
|---|---|---|
| `number` fields, parameters, returns | `Nat` | non-negative integers only; subtraction saturates at 0 — TS can overdraw an account to −2 where the model yields 0 |
| fractions, `NaN`, `±Infinity` | outside the model | no `Nat` value represents them; every theorem over `Nat` silently excludes these inputs |

`Number.isInteger`/`isFinite`/`isNaN` guards lower to constants for the
same reason (see `proof/Proof/NumberGuardErasure.lean`). The
checked-arithmetic replacement is the JsNum model (P1/P2).

### Effect surface (svc-0 boundary)

| Refused | Diagnostic |
|---|---|
| unrecognized `yield*` targets | E035 |
| `Context.Service` without the interface type argument | E046 |
| ports-consuming function returning no error channel | E047 |
| Layer composition, scoped `provide`, memoized services, `Context.Reference` defaults | E020/E044 (located) |
| fibers, concurrency, interruption | out of the sequential-deterministic model (PRD §25) |

Effect rows, scoped resources, and reified program reasoning are **v1 by
design** — entry criteria recorded in EL-COUNCIL-07-SVC's follow-up register.

### Spec-layer gate (not extraction, but refusal-shaped)

An `effect-lean check` proof file that declares `def <Svc>.Spec` without a
proven `*<svc>*_spec` witness blocks the gate (CCR-EL-045) — an
unsatisfiable contract proves anything.
