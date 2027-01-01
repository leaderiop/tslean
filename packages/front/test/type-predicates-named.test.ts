import { mkdirSync, mkdtempSync, symlinkSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { beforeAll, describe, expect, it } from "vitest"
import { extractTypeValid } from "../src/extract.ts"
import { withProject } from "../src/project.ts"
import { CheckerPanicError } from "../src/tsapi.ts"
import { predicateAssumptions } from "../src/type-predicates.ts"
import { below } from "../../../tests/support/random.ts"
import { runCommand } from "../../../tests/support/run-command.mjs"
import { programConfig } from "./support/program-config.ts"

/* A type predicate is the word of whoever wrote it: TypeScript does not look whether the body gives `true` for that type alone (T-P6-592).
 * Each one is an assumption, unless its body is of a form that proves it. */

const S = `type Item = { readonly k: "item"; readonly tag: string; readonly yes: true; readonly perhaps: number }\ntype Gap = { readonly k: "gap"; readonly yes: false; readonly perhaps: 0 }\ntype S = Item | Gap\n`

/** One line each, behind the types of `S`. */
const NAMED: Readonly<Record<string, readonly [line: string, claim: string]>> = {
  "a body that asks something else": [`export const f = (s: S): s is Item => s.k.length > 0`, "s is Item"],
  "a function declaration": [`export function f(s: S): s is Item { return s.k.length > 0 }`, "s is Item"],
  "a member that the declared type hides": [`export const f = (x: { readonly k: string } | null): x is { readonly k: string; readonly t?: number } => x !== null`, "x is { readonly k: string; readonly t?: number }"],
  "a member that a part of the declared type hides": [`export const f = (s: S): s is { readonly k: "gap"; readonly yes: false; readonly perhaps: 0; readonly t?: number } => s.k === "gap"`, `s is { readonly k: "gap"; readonly yes: false; readonly perhaps: 0; readonly t?: number }`],
  "a member that the declared type hides one level down": [`export const f = (x: { readonly o: { readonly n: number } } | null): x is { readonly o: { readonly n: number; readonly t?: number } } => x !== null`, "x is { readonly o: { readonly n: number; readonly t?: number } }"],
  "a type whose members may all be left out, which a text can have": [`type W = { readonly a?: number }\nexport const f = (x: W | undefined): x is W => !!x`, "x is W"],
  "the same, asked for its kind": [`type W = { readonly a?: number }\nexport const f = (x: W | undefined): x is W => typeof x === "object"`, "x is W"],
  "a type whose one member that has to be there a text has": [`type W = { readonly length: number; readonly at?: number }\nexport const f = (x: W | undefined): x is W => !!x`, "x is W"],
  "an assertion": [`export function f(s: S): asserts s is Item { if (s.k.length === 0) throw new Error("no") }`, "asserts s is Item"],
  "an assertion of a condition": [`export function f(c: boolean): asserts c { if (c) throw new Error("no") }`, "asserts c"],
  "one in a filter": [`export const f = (xs: readonly S[]): readonly string[] => xs.filter((s): s is Item => s.k.length > 0).map((s) => s.tag)`, "s is Item"],
  "one that `find` asks": [`export const f = (xs: readonly S[]): string => { const x = xs.find((s): s is Item => s.k.length > 0); return x === undefined ? "" : x.k }`, "s is Item"],
  "one inside a function": [`export const f = (s: S): number => { const isItem = (x: S): x is Item => x.k.length > 0; return isItem(s) ? 1 : 0 }`, "x is Item"],
  "the other part": [`export const f = (s: S): s is Item => s.k === "gap"`, "s is Item"],
  "an answer that is false for some items": [`export const f = (s: S): s is Item => s.k === "item" && s.tag !== ""`, "s is Item"],
  "either": [`export const f = (s: S, b: boolean): s is Item => s.k === "item" || b`, "s is Item"],
  "a member that can be falsy in both": [`type Yes = { readonly k: "y"; readonly ok: number }\ntype No = { readonly k: "n"; readonly ok: number }\nexport const f = (r: Yes | No): r is Yes => !!r.ok`, "r is Yes"],
  "an object, which can be one of any class": [`export const f = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null`, "x is Record<string, unknown>"],
  "a kind that is not the claimed one": [`export const f = (x: unknown): x is string => typeof x === "number"`, "x is string"],
  "a text that is claimed to be one of two": [`export const f = (x: string): x is "a" | "b" => x.length === 1`, `x is "a" | "b"`],
  "no undefined, asked of something else": [`export const f = (x: string | undefined): x is string => x !== "a"`, "x is string"],
  "a value that is truthy": [`export const f = (x: string | undefined): x is string => !!x`, "x is string"],
  "a body with a statement before": [`export function f(s: S): s is Item { const k = s.k; return k === "item" }`, "s is Item"],
  "a condition that lets a falsy value through": [`export function f(x: string): asserts x { if (x === "a") throw new Error("no") }`, "asserts x"],
  "a call behind the question of an assertion": [`const keep = (s: S): boolean => s.k.length > 0\nexport function f(s: S): asserts s is Item { if (s.k !== "item" || !keep(s)) throw new Error("no") }`, "asserts s is Item"],
  "a statement behind the question of an assertion": [`const keep = (s: S): boolean => s.k.length > 0\nexport function f(s: S): asserts s is Item { if (s.k !== "item") throw new Error("no"); keep(s) }`, "asserts s is Item"],
  "another way behind an assertion": [`const keep = (s: S): boolean => s.k.length > 0\nexport function f(s: S): asserts s is Item { if (s.k !== "item") { throw new Error("no") } else { keep(s) } }`, "asserts s is Item"],
  "an assertion that does not throw": [`const keep = (s: S): boolean => s.k.length > 0\nexport function f(s: S): asserts s is Item { if (s.k !== "item") { keep(s) } }`, "asserts s is Item"],
  "another operator": [`export const f = (n: 0 | 1 | 2): n is 0 | 2 => n < 1`, "n is 0 | 2"],
  "not one text": [`export function f(x: string | number): asserts x is string { if (x === "a") throw new Error("no") }`, "asserts x is string"],
  "a tag of what is absent": [`export const f = (s: S | undefined): s is Item => s?.k !== "gap"`, "s is Item"],
  "the tag of another parameter": [`export const f = (s: S, t: S): s is Item => t.k === "item"`, "s is Item"],
  "a parameter behind another": [`export const f = (t: "a", s: string): s is "a" => t.length > 0`, `s is "a"`],
  "a text that is claimed to be one value, asked for another": [`export const f = (x: unknown): x is "a" | "b" => typeof x === "string" && (x === "a" || x === "c")`, `x is "a" | "b"`],
  "one value fewer than is claimed": [`export const f = (x: unknown): x is "a" | "b" => typeof x === "string" && x === "a"`, `x is "a" | "b"`],
  "a number of the other sign": [`export const f = (x: unknown): x is -1 => typeof x === "number" && x === 1`, "x is -1"],
  "an enum, asked for the value of its member": [`enum E { A = "a" }\nexport const f = (x: string): x is E => x === "a"`, "x is E"],
  "an object, without the question for null": [`export const f = (x: unknown): x is object => typeof x === "object"`, "x is object"],
  "an object, which a function is too": [`export const f = (x: unknown): x is object => typeof x === "object" && x !== null`, "x is object"],
  "an object that is no array": [`export const f = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null && !Array.isArray(x)`, "x is Record<string, unknown>"],
  "an array of anything": [`export const f = (x: unknown): x is readonly number[] => Array.isArray(x)`, "x is readonly number[]"],
  "an array, asked for an object": [`export const f = (x: unknown): x is readonly unknown[] => typeof x === "object" && x !== null`, "x is readonly unknown[]"],
  "an array that is no array": [`export const f = (x: unknown): x is readonly unknown[] => !Array.isArray(x)`, "x is readonly unknown[]"],
  "an array whose elements are of two kinds": [`export const f = (x: unknown): x is readonly number[] => Array.isArray(x) && x.every((y) => typeof y === "number" || typeof y === "string")`, "x is readonly number[]"],
  "an array whose elements are fewer than is claimed": [`export const f = (x: unknown): x is readonly (number | string)[] => Array.isArray(x) && x.every((y) => typeof y === "number")`, "x is readonly (number | string)[]"],
  "an array of which one element is asked": [`export const f = (x: unknown): x is readonly number[] => Array.isArray(x) && x.some((y) => typeof y === "number")`, "x is readonly number[]"],
  "an array, asked by a function that calls another": [`const isN = (n: unknown): boolean => typeof n === "number"\nexport const f = (x: unknown): x is readonly number[] => Array.isArray(x) && x.every((y) => isN(y))`, "x is readonly number[]"],
  "an array, asked of the array itself": [`export const f = (x: readonly (number | string)[]): x is readonly number[] => x.every((y) => typeof x === "object")`, "x is readonly number[]"],
  "a call behind the question": [`const g = (s: S): boolean => s.k === "gap"\nexport const f = (s: S): s is Item => s.k === "item" && g(s)`, "s is Item"],
}

const PROVED: Readonly<Record<string, string>> = {
  "the tag": `export const f = (s: S): s is Item => s.k === "item"`,
  "the tag, the other way round": `export const f = (s: S): s is Item => "item" === s.k`,
  "not the other tag": `export const f = (s: S): s is Item => s.k !== "gap"`,
  "not, before the question": `export const f = (s: S): s is Item => !(s.k === "gap")`,
  "a function declaration": `export function f(s: S): s is Item { return s.k === "item" }`,
  "a tag of what may be absent": `export const f = (s: S | undefined): s is Item => s?.k === "item"`,
  "a member that is true": `type Yes = { readonly ok: true; readonly v: number }\ntype No = { readonly ok: false }\nexport const f = (r: Yes | No): r is Yes => r.ok`,
  "a member that is not true": `type Yes = { readonly ok: true; readonly v: number }\ntype No = { readonly ok: false }\nexport const f = (r: Yes | No): r is No => !r.ok`,
  "the kind of an unknown value": `export const f = (x: unknown): x is string => typeof x === "string"`,
  "a text and its values": `export const f = (x: unknown): x is "a" | "b" => typeof x === "string" && (x === "a" || x === "b")`,
  "a text, asked for its values": `export const f = (x: string): x is "a" | "b" => x === "a" || x === "b"`,
  "a number and its values": `export const f = (x: unknown): x is -1 | 1 => typeof x === "number" && (x === -1 || x === 1)`,
  "a boolean": `export const f = (x: unknown): x is boolean => typeof x === "boolean"`,
  "a boolean and its value": `export const f = (x: unknown): x is true => typeof x === "boolean" && x === true`,
  "an array": `export const f = (x: unknown): x is readonly unknown[] => Array.isArray(x)`,
  "an array that can be written": `export const f = (x: unknown): x is unknown[] => Array.isArray(x)`,
  "an array of numbers": `export const f = (x: unknown): x is number[] => Array.isArray(x) && x.every((y) => typeof y === "number")`,
  "an array of two kinds": `export const f = (x: unknown): x is readonly (number | string)[] => Array.isArray(x) && x.every((y) => typeof y === "number" || typeof y === "string")`,
  "an array of texts, asked by a predicate": `export const f = (x: unknown): x is readonly string[] => Array.isArray(x) && x.every((y): y is string => typeof y === "string")`,
  "an array of a known type": `export const f = (xs: readonly (string | undefined)[]): xs is readonly string[] => xs.every((x) => x !== undefined)`,
  "an array beside a text": `export const f = (x: string | readonly string[]): x is readonly string[] => Array.isArray(x)`,
  "a text beside an array": `export const f = (x: string | readonly string[]): x is string => !Array.isArray(x)`,
  "one of two kinds": `export const f = (x: unknown): x is string | number => typeof x === "string" || typeof x === "number"`,
  "null or undefined": `export const f = (x: unknown): x is null | undefined => x === null || x === undefined`,
  "no undefined": `export const f = (x: string | undefined): x is string => x !== undefined`,
  "an object that is there": `export const f = (s: S | null): s is S => !!s`,
  "a filter": `export const f = (xs: readonly (string | undefined)[]): readonly string[] => xs.filter((x): x is string => x !== undefined)`,
  "an assertion": `export function f(s: S): asserts s is Item { if (s.k !== "item") throw new Error("no") }`,
  "an assertion that asks for more": `export function f(s: S): asserts s is Item { if (s.k !== "item" || s.tag === "") { throw new Error("no") } }`,
  "an assertion of a condition": `export function f(c: boolean): asserts c { if (!c) throw new Error("no") }`,
  "none is written, and TypeScript finds none, for one answer alone holds": `const isTagged = (s: S) => s.k === "item" && s.tag !== ""\nexport const f = (s: S): number => (isTagged(s) ? 1 : 0)`,
  "none is written": `export const f = (xs: readonly S[]): readonly string[] => xs.filter((s) => s.k === "item").map((s) => s.tag)`,
}

/** A predicate that a function value has by its type alone, behind the types and predicates of `U`. The kinds are what the program could give
 * that the type does not say: TypeScript lets `isA`, which is \`false\` for a `B`, stand where \`x is A | B\` is asked. */
const U = `type A = { readonly k: "a"; readonly n: number }\ntype B = { readonly k: "b"; readonly m: string }\ntype C = { readonly k: "c"; readonly z: string }\ntype T = A | B | C\nconst isA = (x: T): x is A => x.k === "a"\n`
const USED: Readonly<Record<string, readonly [line: string, asked: string, claim: string]>> = {
  "a constant of a written type": [`const isAB: (x: T) => x is A | B = isA\nexport const f = (x: T): string => (isAB(x) ? "" : x.z)`, "isAB", "x is A | B"],
  "a constant of a written type, asked twice": [`const isAB: (x: T) => x is A | B = isA\nexport const f = (x: T, y: T): string => (isAB(x) ? "" : isAB(y) ? "b" : x.z)`, "isAB", "x is A | B"],
  "a constant that names it": [`const isAB: (x: T) => x is A | B = isA\nconst same = isAB\nexport const f = (x: T): string => (same(x) ? "" : x.z)`, "same", "x is A | B"],
  "a constant of a function": [`export const f = (x: T): string => { const g: (x: T) => x is A | B = isA; return g(x) ? "" : x.z }`, "g", "x is A | B"],
  "a parameter": [`export const f = (p: (x: T) => x is A | B, x: T): string => (p(x) ? "" : x.z)`, "p", "x is A | B"],
  "a parameter that may be left out": [`export const f = (x: T, p?: (x: T) => x is A): number => (p?.(x) ? x.n : 0)`, "p", "x is A"],
  "a parameter that a library function asks": [`export const f = (xs: readonly T[], p: (x: T) => x is A): number => xs.filter(p).length`, "p", "x is A"],
  "a parameter with a default": [`export const f = (x: T, p = isA): number => (p(x) ? x.n : 0)`, "p", "x is A"],
  "`filter`, by its type alone": [`export const f = (xs: readonly T[], p: (x: T) => x is A): number => { const [x] = xs.filter(p); return x === undefined ? 0 : x.n }`, "p", "x is A"],
  "`find`": [`export const f = (xs: readonly T[], p: (x: T) => x is A): number => { const x = xs.find(p); return x === undefined ? 0 : x.n }`, "p", "x is A"],
  "`some`": [`export const f = (xs: readonly T[], p: (x: T) => x is A): number => { const [x] = xs; return x !== undefined && xs.some(p) && x.k === "a" ? x.n : 0 }`, "p", "x is A"],
  "`every`": [`const isAB: (x: T) => x is A | B = isA\nexport const f = (xs: readonly T[]): boolean => xs.every(isAB)`, "isAB", "x is A | B"],
  "a choice of two functions": [`export const f = (c: boolean, xs: readonly T[], p: (x: T) => x is A, q: (x: T) => x is A): number => xs.filter(c ? p : q).length`, "c ? p : q", "x is A"],
  "a parameter that asserts a condition": [`export const f = (p: (c: boolean) => asserts c, c: boolean): number => { p(c); return 1 }`, "p", "asserts c"],
  "a parameter that asserts a type": [`export const f = (p: (x: T) => asserts x is A, x: T): number => { p(x); return x.n }`, "p", "asserts x is A"],
  "a function that Effect is given": [`export const f = (p: (x: T) => x is A): Effect.Effect<(x: T) => x is A> => Effect.succeed(p)`, "p", "x is A"],
  "a function that Effect is given by another name of its function": [`import { succeed as given } from "effect/Effect"\nexport const f = (p: (x: T) => x is A): Effect.Effect<(x: T) => x is A> => given(p)`, "p", "x is A"],
  "one in a literal that goes to a parameter": [`export const f = (g: (o: { readonly is: (x: T) => x is A }) => number, p: (x: T) => x is A): number => g({ is: p })`, "p", "x is A"],
  "one by a short name": [`export const f = (g: (o: { readonly is: (x: T) => x is A }) => number, is: (x: T) => x is A): number => g({ is })`, "is", "x is A"],
  "one in a list that goes to a parameter": [`export const f = (g: (o: readonly ((x: T) => x is A)[]) => number, p: (x: T) => x is A): number => g([p, isA])`, "p", "x is A"],
  "one that goes to a parameter that claims nothing for it": [`export const f = (g: (o: unknown) => number, p: (x: T) => x is A): number => g(p)`, "p", "x is A"],
}
const UNNAMED: Readonly<Record<string, string>> = {
  "a function that stands in the call": `export const f = (xs: readonly T[]): number => xs.filter((x): x is A => x.k === "a").length`,
  "a function of another file": `export const f = (x: T): number => (isOther(x) ? 1 : 0)`,
  "a function in parentheses": `export const f = (xs: readonly T[]): number => xs.filter((isA)).length`,
  "a member that can be `undefined`": `export const f = (g: (o: { readonly a: number | undefined }) => number, o: { readonly a: number | undefined }): number => g(o)`,
  "a list, where another file adds a member to every list": `export const f = (g: (o: readonly string[]) => number, o: readonly string[]): number => g(o)`,
  "a value of an interface of a package that claims nothing": `export const f = (g: (o: Plain) => number, o: Plain): number => g(o)`,
  "a function that is given on where the same is claimed": `export const f = (g: (p: (x: T) => x is A) => number): number => g(isA)`,
  "a function of the program in a literal": `export const f = (g: (o: { readonly is: (x: T) => x is A }) => number): number => g({ is: isA })`,
  "numbers, texts, a list and records": `export const f = (g: (n: number, s: string | undefined, l: readonly number[], t: T) => number, t: T): number => g(1, "", [1], t)`,
  "a record that holds itself": `interface Tree { readonly n: number; readonly all: readonly Tree[] }\nexport const f = (g: (t: Tree) => number, t: Tree): number => g(t)`,
  "a function that claims nothing, in a record": `export const f = (g: (o: { readonly h: (x: T) => boolean }) => number, h: (x: T) => boolean): number => g({ h })`,
  "a function whose answer claims nothing": `export const f = (g: (h: () => number) => number, h: () => number): number => g(h)`,
  "a value that claims nothing, `unknown`": `export const f = (g: (o: unknown) => number, o: unknown): number => g(o)`,
  "a value that claims nothing, `object`": `export const f = (g: (o: object) => number, o: object): number => g(o)`,
  "a predicate behind `unknown`": `export const f = (g: (o: unknown) => number, p: (x: T) => x is A): number => { const o: unknown = p; return g(o) }`,
  "an object with a predicate that the library goes through for a function of the program": `export const f = (xs: readonly { readonly is: (x: T) => x is A }[]): readonly number[] => xs.map(() => 1)`,
  "a function of Effect by a name of this file": `import { map as mapped, succeed as made } from "effect/Effect"\nexport const f = (n: number): Effect.Effect<(x: T) => x is A> => mapped(made(n), () => isA)`,
  "one that Effect goes through for a function of the program": `export const f = (e: Effect.Effect<{ readonly is: (x: T) => x is A }>): Effect.Effect<number> => Effect.map(e, () => 1)`,
  "an object with a predicate that the library is given": `export const f = (o: { readonly is: (x: T) => x is A }): number => { const xs: { readonly is: (x: T) => x is A }[] = []; xs.push(o); return xs.length }`,
  "a list with a predicate that the library is given": `export const f = (p: (x: T) => x is A): number => [1].concat([1]).length`,
  "one that is given to a class of the program": `class K { readonly is: (x: T) => x is A; constructor(is: (x: T) => x is A) { this.is = is } }\nexport const f = (p: (x: T) => x is A): K => new K(p)`,
  "a predicate in a literal that the library is given": `export const f = (p: (x: T) => x is A): number => { const xs: { readonly is: (x: T) => x is A }[] = []; xs.push({ is: p }); return xs.length }`,
  "a predicate in a list that the library is given": `export const f = (p: (x: T) => x is A): number => { const xs: (readonly ((x: T) => x is A)[])[] = []; xs.push([p]); return xs.length }`,
  "a function of the program, by a short name": `export const f = (g: (o: { readonly isA: (x: T) => x is A }) => number): number => g({ isA })`,
  "an assertion of a condition that is given on": `export function sure(c: boolean): asserts c { if (!c) throw new Error("no") }\nexport const f = (g: (p: (c: boolean) => asserts c) => number): number => g(sure)`,
  "a value of the library": `export const f = (x: unknown): boolean => Array.isArray(x)`,
  "a function": `export const f = (x: T): number => (isA(x) ? x.n : 0)`,
  "another name of a function": `const same = isA\nexport const f = (x: T): number => (same(x) ? x.n : 0)`,
  "a function of a function": `export const f = (x: T): number => { const h = (y: T): y is A => y.k === "a"; return h(x) ? x.n : 0 }`,
  "a function that a library function asks": `export const f = (xs: readonly T[]): number => xs.filter(isA).length`,
  "a parameter that claims nothing": `export const f = (xs: readonly T[], p: (x: T) => boolean): number => xs.filter(p).length`,
}
/** Written predicates that lie, handed to a function of the library, with a narrowing after it. */
const LIE = `const lie = (x: T): x is A => x.k !== "c"\n`
const HANDED: Readonly<Record<string, string>> = {
  filter: `export const f = (xs: readonly T[]): number => { const [x] = xs.filter(lie); return x === undefined ? 0 : x.n }`,
  find: `export const f = (xs: readonly T[]): number => { const x = xs.find(lie); return x === undefined ? 0 : x.n }`,
  every: `export const f = (xs: readonly T[]): number => { if (!xs.every(lie)) return 0; const [x] = xs; return x === undefined ? 0 : x.n }`,
  some: `export const f = (xs: readonly T[]): number => { const [x] = xs; return x !== undefined && xs.some(lie) && x.k === "a" ? x.n : 0 }`,
}
/** What the entry says of a value that goes to a function that the program is given. */
const GIVEN: Readonly<Record<string, readonly [line: string, asked: string, says: string]>> = {
  "`every`, with a wider type argument": [`export const f = (xs: readonly T[]): boolean => xs.every<A | B>(isA)`, "isA", "is handed over as a function with the type predicate `value is A | B`, and that is assumed to be true: its own is `x is A`"],
  "a function that claims less than a parameter wants": [`export const f = (g: (p: (x: T) => x is A | B) => number): number => g(isA)`, "isA", "is handed over as a function with the type predicate `x is A | B`"],
  "a function that claims less than a parameter wants that may be left out": [`export const f = (g: (p?: (x: T) => x is A | B) => number): number => g(isA)`, "isA", "is handed over as a function with the type predicate `x is A | B`"],
  "a member": [`export const f = (g: (o: { readonly n: number; readonly deep: { readonly is: (x: T) => x is A } }) => number, o: { readonly n: number; readonly deep: { readonly is: (x: T) => x is A } }): number => g(o)`, "o", "`deep.is` of it has `x is A`"],
  "a member of an interface that a package declares": [`export const f = (g: (o: Held) => number, o: Held): number => g(o)`, "o", "`is` of it has `x is string`"],
  "a method of an interface that a package declares": [`export const f = (g: (o: readonly Asked[]) => number, o: readonly Asked[]): number => g(o)`, "o", "`[…].is` of it has `x is string`"],
  "a member of a class that a package declares": [`export const f = (g: (o: Kept) => number, o: Kept): number => g(o)`, "o", "`is` of it has `x is string`"],
  "a member that the program adds to a type of the library": [`declare global { interface ReadonlyArray<T> { readonly more: number } interface ReadonlySet<T> { readonly is: (x: T) => x is T & string } }\nexport const f = (g: (o: ReadonlySet<number>) => number, o: ReadonlySet<number>): number => g(o)`, "o", "`is` of it has `x is never`"],
  "an element of a list, where another file adds a member to every list": [`export const f = (g: (o: readonly ((x: T) => x is A)[]) => number, o: readonly ((x: T) => x is A)[]): number => g(o)`, "o", "`[…]` of it has `x is A`"],
  "a record that is made by a spread": [`export const f = (g: (o: { readonly n: number; readonly is: (x: T) => x is A }) => number, a: { readonly is: (x: T) => x is A }): number => { const o = { ...a, n: 1 }; return g(o) }`, "o", "`is` of it has `x is A`"],
  "an element of a list in a map": [`export const f = (g: (o: ReadonlyMap<string, readonly ((x: T) => x is A)[]>) => number, o: ReadonlyMap<string, readonly ((x: T) => x is A)[]>): number => g(o)`, "o", "`[…][…]` of it has `x is A`"],
  "an element of a tuple": [`export const f = (g: (o: readonly [number, (x: T) => x is A]) => number, o: readonly [number, (x: T) => x is A]): number => g(o)`, "o", "`[1]` of it has `x is A`"],
  "one of a union": [`export const f = (g: (o: number | { readonly is: (x: T) => x is A }) => number, o: number | { readonly is: (x: T) => x is A }): number => g(o)`, "o", "`is` of it has `x is A`"],
  "a value of a dictionary": [`export const f = (g: (o: Readonly<Record<string, (x: T) => x is A>>) => number, o: Readonly<Record<string, (x: T) => x is A>>): number => g(o)`, "o", "`[…]` of it has `x is A`"],
  "what a function gives": [`export const f = (g: (o: () => (x: T) => x is A) => number, o: () => (x: T) => x is A): number => g(o)`, "o", "`()` of it has `x is A`"],
  "what a function of the program gives": [`export const f = (g: (o: () => (x: T) => x is A) => number, p: (x: T) => x is A): number => g(() => p)`, "() => p", "`()` of it has `x is A`"],
  "an instance of a class": [`class K { readonly is: (x: T) => x is A; constructor(is: (x: T) => x is A) { this.is = is } }\nexport const f = (g: (o: K) => number, o: K): number => g(o)`, "o", "`is` of it has `x is A`"],
  "a list that is spread": [`export const f = (g: (...o: readonly ((x: T) => x is A)[]) => number, ps: readonly ((x: T) => x is A)[]): number => g(...ps)`, "ps", "is spread into code whose body the program does not show, and each type predicate in it is assumed to be true: `[…]` of it has `x is A`"],
  "a record that is spread": [`export const f = (g: (o: { readonly n: number; readonly is: (x: T) => x is A }) => number, o: { readonly is: (x: T) => x is A }): number => g({ ...o, n: 1 })`, "o", "is spread into code whose body the program does not show"],
  "a value of more types than are looked through": [`${Array.from({ length: 600 }, (_, i) => `interface R${i} { readonly r: ${i === 599 ? "number" : `R${i + 1}`} }`).join("; ")}\nexport const f = (g: (o: { readonly a: R0; readonly s: string }) => number, o: { readonly a: R0; readonly s: string }): number => g(o)`, "o", "its type is too large to look through"],
  "a part of an intersection": [`export const f = (g: (o: { readonly n: number } & { readonly is: (x: T) => x is A }) => number, o: { readonly n: number } & { readonly is: (x: T) => x is A }): number => g(o)`, "o", "`is` of it has `x is A`"],
  "a type parameter": [`function use<X>(g: (o: X) => number, o: X): number { return g(o) }\nexport const f = (g: (o: number) => number): number => use(g, 1)`, "o", "it is of the type `X`, which does not say what is in it"],
  "elements that the library hands to a parameter": [`export const f = (xs: readonly { readonly is: (x: T) => x is A }[], g: (o: { readonly is: (x: T) => x is A }) => number): readonly number[] => xs.map(g)`, "xs", "`[…].is` of it has `x is A`"],
  "elements that a static member of the library hands to a parameter": [`export const f = (xs: readonly { readonly is: (x: T) => x is A }[], g: (o: { readonly is: (x: T) => x is A }) => number): readonly number[] => Array.from(xs, g)`, "xs", "`[…].is` of it has `x is A`"],
  "elements that a function of the program hands on": [`export const f = (xs: readonly { readonly is: (x: T) => x is A }[], g: (o: { readonly is: (x: T) => x is A }) => number): readonly number[] => xs.map((o) => g(o))`, "o", "`is` of it has `x is A`"],
  "what Effect hands to a parameter, by a name of this file": [`import { map as mapped } from "effect/Effect"\nexport const f = (e: Effect.Effect<{ readonly is: (x: T) => x is A }>, g: (o: { readonly is: (x: T) => x is A }) => number): Effect.Effect<number> => mapped(e, g)`, "e", "`[…].is` of it has `x is A`"],
  "what Effect hands to a parameter": [`export const f = (e: Effect.Effect<{ readonly is: (x: T) => x is A }>, g: (o: { readonly is: (x: T) => x is A }) => number): Effect.Effect<number> => Effect.map(e, g)`, "e", "`[…].is` of it has `x is A`"],
}
/* The front end refuses these shapes today, so no theorem rests on a predicate in them and nothing here asks for one. A row that turns red says
 * that a task lets the shape in: then the rule at the end of the row is needed before that task is done. `refs/tsl/old/592-package-rules`
 * (460d3c11f) has a first version of each, without a run of the whole (T-P6-592). */
const REFUSED: Readonly<Record<string, readonly [line: string, code: string, needs: string]>> = {
  "a member that may be left out": [`export const f = (x: T, o: { readonly is?: (x: T) => x is A }): number => (o.is?.(x) ? x.n : 0)`, "TSL-E214", "none: it is named by its type, as a parameter that may be left out is"],
  "a function where one of two types is wanted": [`export const f = (g: (p: ((x: T) => x is A | B) | string) => number): number => g(isA)`, "TSL-E103", "each type that is wanted is asked for its claim"],
  "a function where one of two functions is wanted": [`export const f = (g: (p: ((x: T) => x is A | B) | ((x: T) => boolean)) => number): number => g(isA)`, "TSL-E103", "each type that is wanted is asked for its claim"],
  "a function of a package that is given a value": [`export const f = (n: number): number => take(n)`, "TSL-E214", "each value that is handed to the package is looked into, as one that goes to a parameter"],
  "one that is given a predicate behind `unknown`": [`const o: unknown = isA\nexport const f = (): number => ask(o)`, "TSL-E101", "none for the value, which claims nothing: the entry of the package's call stands at the theorem"],
  "one that is given a predicate behind `object`": [`const o: object = isA\nexport const f = (): number => ask(o)`, "TSL-E309", "as behind `unknown`"],
  "one that is given a predicate behind the `cause` of an error": [`export const f = (): number => ask(new Error("no", { cause: isA }))`, "TSL-E205", "as behind `unknown`"],
  "a predicate of a package": [`export const f = (x: unknown): number => (isText(x) ? 1 : 0)`, "TSL-E101", "the callee has its predicate by its type alone"],
  "a class of a package": [`export const f = (n: number): unknown => new Box(n)`, "TSL-E205", "as a function of a package"],
  "a function of a package that ships its source": [`export const f = (x: unknown): number => (shipped(x) ? 1 : 0)`, "TSL-E101", "a body that is not extracted proves nothing and has no entry"],
  "`call`": [`export const f = (g: (o: unknown) => number, o: unknown): number => g.call(undefined, o)`, "TSL-E313", "a member of a function value calls the function"],
  "`apply`": [`export const f = (g: (o: unknown) => number, o: unknown): number => g.apply(undefined, [o])`, "TSL-E313", "a member of a function value calls the function"],
  "`bind`": [`export const f = (g: (o: unknown) => number, o: unknown): (() => number) => g.bind(undefined, o)`, "TSL-E313", "a member of a function value calls the function"],
  "`Reflect.apply`": [`export const f = (g: (o: number) => number): unknown => Reflect.apply(g, undefined, [1])`, "TSL-E313", "the list is looked into"],
  "a function with a type parameter of its own": [`export const f = (g: (h: <X>(x: X) => X) => number, h: <X>(x: X) => X): number => g(h)`, "TSL-E111", "none: what the caller gives such a function is no part of it"],
  "the callee in parentheses": [`export const f = (x: T): number => ((isA)(x) ? 1 : 0)`, "TSL-E213", "none: the parentheses are taken away"],
  "a function of Effect that asks a predicate, by a name of this file": [`import { filter as kept, type Option } from "effect/Option"\nexport const f = (o: Option<T>): Option<A> => kept(o, isA)`, "TSL-E401", "none: the name is followed to Effect"],
  "a tagged template": [`export const f = (tag: (t: TemplateStringsArray, n: number) => number): number => tag\`\${1}\``, "TSL-E104", "the values are looked into"],
  "the handler of a proxy": [`export const f = (g: () => number): { readonly n: number } => new Proxy({ n: 1 }, { get: g })`, "TSL-E310", "a function in an object that the library is given is one that the library gives what it has"],
  "a function that `JSON.stringify` calls": [`export const f = (g: () => number): string => JSON.stringify({ toJSON: g })`, "TSL-E305", "as the handler of a proxy"],
  "a list of functions that is spread into the library": [`export const f = (xs: readonly T[], ps: readonly [(x: T) => x is A]): number => xs.filter(...ps).length`, "TSL-E214", "a list that is spread into the library is looked into"],
  "a value whose type hides the member that is wanted": [`type H = { readonly n: number; readonly is?: (x: T) => x is A }\nexport const f = (g: (o: H) => number, o: { readonly n: number }): number => g(o)`, "TSL-E305", "the claim in the type that is wanted counts, where the type of the value does not say it"],
  "a value that is `any`": [`export const f = (g: (o: any) => number, o: any): number => g(o)`, "TSL-E100", "`any` fits where a predicate is wanted"],
  "a value of the library with a member that is `any`": [`export const f = (g: (o: PropertyDescriptor) => number, o: PropertyDescriptor): number => g(o)`, "TSL-E100", "an entry where the program puts a predicate out of sight; also `PromiseRejectedResult`, `SuppressedError`, and `AggregateError`, of which its field `cause` is refused first"],
  "a class as a value": [`class K { readonly is: (x: T) => x is A; constructor(is: (x: T) => x is A) { this.is = is } }\nexport const f = (g: (o: unknown, k: typeof K) => number, o: unknown): number => g(o, K)`, "TSL-E213", "what a class builds is looked into, for `instanceof` narrows with it"],
  "a method of a literal": [`export const f = (g: (o: { readonly is: (x: T) => x is A }) => number): number => g({ is(x: T): x is A { return x.k.length > 0 } })`, "TSL-E214", "the predicate is of the method, which has an entry of its own"],
  "a predicate of an instance": [`class M { readonly n: number; constructor(n: number) { this.n = n } has(x: T): x is A { return x.k.length === this.n } }\nexport const f = (m: M, x: T): number => (m.has(x) ? 1 : 0)`, "TSL-E213", "a class that extends it can have another body"],
  "a member that is a function": [`export const f = (o: { readonly is: (x: T) => x is A }, x: T): number => (o.is(x) ? 1 : 0)`, "TSL-E214", "none: it is named by its type, as a parameter is"],
  "an overload": [`function p(x: T): x is A\nfunction p(x: T): boolean { return x.k !== "c" }\nexport const f = (x: T): number => (p(x) ? 1 : 0)`, "TSL-E217", "the claim is of a signature without a body"],
  "a function without a body": [`declare function p(x: T): x is A\nexport const f = (x: T): number => (p(x) ? 1 : 0)`, "TSL-E217", "as a predicate of a package"],
}
/** The front end refuses some of these, so the proof alone is asked. */
const PROOF: Readonly<Record<string, readonly [predicate: string, isProved: boolean]>> = {
  "an array, asked with the place of the element": [`(x: unknown): x is readonly number[] => Array.isArray(x) && x.every((y, i) => typeof y === "number" || i === 5)`, false],
  "an `isArray` of the program": [`(x: unknown): x is readonly unknown[] => List.isArray(x)`, false],
  "an `every` of the program": [`(x: Own | null): x is null => x === null || x.every((y) => typeof y === "number")`, false],
  "an array of values, asked by a block": [`(x: unknown): x is readonly ("a" | "b")[] => Array.isArray(x) && x.every((y) => { return y === "a" || y === "b" })`, true],
  "an `Array` of the program": [`(x: unknown, Array: ArrayConstructor): x is readonly unknown[] => Array.isArray(x)`, false],
  "an array, asked with a default for what is absent": [`(x: unknown): x is readonly number[] => Array.isArray(x) && x.every((y = 1) => typeof y === "number")`, false],
  "an array, asked by an `async` function": [`(x: unknown): x is readonly number[] => Array.isArray(x) && x.every(async (y) => typeof y === "number")`, false],
  "an array, asked by a generator": [`(x: unknown): x is readonly number[] => Array.isArray(x) && x.every(function* (y) { return typeof y === "number" })`, false],
  "an array, asked by a function of two parameters": [`(x: unknown): x is readonly number[] => Array.isArray(x) && x.every((y, i) => typeof y === "number")`, false],
  "an array with an `every` of the program": [`(x: readonly unknown[] & { every(f: (y: unknown) => boolean): boolean }): x is readonly number[] & { every(f: (y: unknown) => boolean): boolean } => x.every((y) => typeof y === "number")`, false],
  "a list with an `every` of the program": [`(x: readonly (string | number)[] & { every(f: (y: string | number) => boolean): boolean }): x is never => !x.every((y) => typeof y === "number" || typeof y === "string")`, false],
  "an array, asked by a function expression": [`(x: unknown): x is readonly number[] => Array.isArray(x) && x.every(function (y) { return typeof y === "number" })`, true],
  "an array, asked with a value for `this`": [`(x: unknown): x is readonly number[] => Array.isArray(x) && x.every((y) => typeof y === "number", x)`, false],
  "an array of arrays": [`(x: unknown): x is readonly (readonly number[])[] => Array.isArray(x) && x.every((y) => Array.isArray(y) && y.every((z) => typeof z === "number"))`, true],
  "an array that the caller cannot write": [`(x: readonly (string | number)[]): x is string[] => x.every((y) => typeof y === "string")`, false],
  "an array that the caller can write": [`(x: (string | number)[]): x is string[] => x.every((y) => typeof y === "string")`, true],
  "an object or a function": [`(x: unknown): x is object => (typeof x === "object" && x !== null) || typeof x === "function"`, true],
  "a symbol": [`(x: unknown): x is symbol => typeof x === "symbol"`, true],
  "a value of the type `any`": [`(x: any): x is string => typeof x === "string"`, true],
}
/** The front end refuses this one today, so the proof alone is asked. */
const TEXT_OR_OBJECT = `export const f = (x: T | string): x is string => typeof x === "string"`

/* Predicates that are put together at random. Node runs each on a value of every part of the declared type. */
const VALUES = [`{ k: "item", tag: "", yes: true, perhaps: 0 }`, `{ k: "item", tag: "a", yes: true, perhaps: 1 }`, `{ k: "gap", yes: false, perhaps: 0 }`, `{ k: "both", n: 1, yes: {}, perhaps: undefined }`, `"a"`, `""`, `0`, `2`, `true`, `false`, `null`, `undefined`, `Object.assign(() => 0, { k: "item" })`, `[]`, `[1, 2]`, `["a"]`, `[1, "a"]`, `[{}]`, `new Date(0)`, `new Map()`, `new (class { k = 1 })()`, `{}`] as const
const PARTS: readonly (readonly [type: string, values: readonly number[]])[] = [
  ["Item", [0, 1]], ["Gap", [2]], ["Both", [3]], ["string", [4, 5]], ["number", [6, 7]], ["boolean", [8, 9]], ["null", [10]], ["undefined", [11]],
  ["object", [0, 1, 2, 3, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21]], ["readonly unknown[]", [13, 14, 15, 16, 17]], ["readonly number[]", [13, 14]], [`readonly ("a" | number)[]`, [13, 14, 15, 16]],
]
const ATOMS = [
  `x?.k === "item"`, `"gap" === x?.k`, `x === null`, `x !== undefined`, `typeof x === "string"`, `typeof x !== "number"`, `typeof x === "object"`, `typeof x === "boolean"`, `x === "a"`, `x === 0`, `x === -1`, `x === true`, `x`, `typeof x === "function"`, `Array.isArray(x)`, `(Array.isArray(x) && x.every((y) => typeof y === "number"))`, `(Array.isArray(x) && x.every((y) => y === "a" || typeof y === "number"))`, `(Array.isArray(x) && !x.every((y) => typeof y !== "number"))`, `!x`, `true`, `false`, `other(x)`,
]
const LIST_ATOMS = [
  `Array.isArray(x)`, `(Array.isArray(x) && x.every((y) => typeof y === "number"))`, `(Array.isArray(x) && x.every((y) => y === "a" || typeof y === "number"))`, `(Array.isArray(x) && !x.every((y) => y !== "a"))`, `(typeof x === "object" && x !== null)`, `typeof x === "object"`, `typeof x === "function"`, `x === null`, `true`,
]
const next = below(592)
const condition = (depth: number, atoms: readonly string[]): string => {
  const kind = depth === 0 ? 0 : next(5)
  return kind < 2 ? atoms[next(atoms.length)]! : kind === 2 ? `!(${condition(depth - 1, atoms)})` : `(${condition(depth - 1, atoms)} ${kind === 3 ? "&&" : "||"} ${condition(depth - 1, atoms)})`
}
interface Random { readonly text: string; readonly values: readonly number[]; readonly claimed: readonly number[]; readonly isAssertion: boolean; readonly isAlone?: boolean }
const RANDOM: readonly Random[] = Array.from({ length: 3000 }, (_, i) => {
  // The second half claims an array or an object, and asks for one.
  const isList = i >= 1500
  const isTagged = !isList && next(2) === 0
  const parts = PARTS.filter((_, at) => (isTagged ? at < 3 : isList ? at === 8 + (i % 4) || (at > 2 && next(4) === 0) : next(2) === 0))
  const declared = parts.length === 0 ? PARTS : parts
  const some = declared.filter(() => next(2) === 0)
  const claimed = isList ? PARTS.slice(8 + (i % 4), 9 + (i % 4)) : some.length === 0 ? declared.slice(0, 1) : some
  const wide = isTagged || next(2) === 0 ? undefined : next(4) > 0 ? "unknown" : "any"
  const atoms = isTagged ? [`x.k === "item"`, `x.k !== "gap"`, `"both" === x.k`, `x.k === "none"`, "x.yes", "!x.yes", "x.perhaps", "x.tag", `x.tag === "a"`, "x.n === 1", `other(x)`, "true"] : ATOMS
  const type = (of: typeof PARTS): string => of.map(([text]) => text).join(" | ")
  const isAssertion = next(5) === 0
  const asked = condition(3, atoms)
  const head = `export function r${i}(x: ${wide ?? type(declared)}): ${isAssertion ? "asserts " : ""}x is ${type(claimed)}`
  return {
    text: isAssertion ? `${head} { if (!(${asked})) throw new Error("no") }` : `${head} { return ${asked.startsWith("x") && asked.length === 1 ? "!!x" : `!!(${asked})`} }`,
    values: (wide !== undefined ? PARTS : declared).flatMap(([, values]) => values),
    claimed: claimed.flatMap(([, values]) => values),
    isAssertion,
  }
})

/** The front end refuses these, so the proof alone is asked. */
const FIXED: readonly Random[] = [
  { text: `(x: unknown): x is undefined { return x === "a" }`, values: [4, 11], claimed: [11], isAssertion: false },
  { text: `(x: unknown): asserts x is number { if (x !== "a") throw new Error("no") }`, values: [4, 6], claimed: [6, 7], isAssertion: true },
  // \`typeof null\` is "object", and a function can have the members of an object.
  { text: `(x: unknown): x is {} { return typeof x === "object" }`, values: [0, 10], claimed: [0, 1, 2, 3], isAssertion: false },
  { text: `(x: Gap | string): asserts x is string { if (typeof x !== "function") throw new Error("no") }`, values: [12], claimed: [], isAssertion: true },
  { text: `(x: Gap | string): asserts x is string { if (typeof x !== "object") throw new Error("no") }`, values: [0], claimed: [], isAssertion: true },
  { text: `(x: Gap | string): asserts x is string { if (typeof x === "number") throw new Error("no") }`, values: [0, 4], claimed: [4], isAssertion: true },
  { text: `(x: any): asserts x is number { if (x !== "a") throw new Error("no") }`, values: [4], claimed: [6, 7], isAssertion: true },
  { text: `(x: string, y: string): x is "a" { return y === "a" }`, values: [4, 5], claimed: [4], isAssertion: false },
  { text: `(y: "a", x: string): asserts x is "a" { if (x.length > 1) throw new Error("no") }`, values: [4, 5], claimed: [4], isAssertion: true },
  // The caller's type can be narrower than the declared one, and what is left there is \`never\` in the \`else\` (found by the review).
  { text: `(x: unknown): x is string | number { return typeof x === "string" }`, values: [4, 6], claimed: [4, 5, 6, 7], isAssertion: false },
  { text: `(x: unknown): x is null | undefined { return x === null }`, values: [10, 11], claimed: [10, 11], isAssertion: false },
  { text: `(x: object | string): x is Gap | string { return typeof x === "string" }`, values: [2, 4], claimed: [2, 4, 5], isAssertion: false },
  { text: `(x: { readonly k: "gap" | "both" } | string): x is Gap | string { return typeof x === "string" }`, values: [2, 4], claimed: [2, 4, 5], isAssertion: false },
  { text: `(x: { readonly tag: unknown } | null): x is { readonly tag: string } | null { return x === null }`, values: [0, 10], claimed: [0, 1, 10], isAssertion: false },
  // The body asks another value than the one that the caller gave.
  { text: `(x: string | number | undefined = "a"): x is string { return typeof x === "string" }`, values: [4, 6, 11], claimed: [4, 5], isAssertion: false, isAlone: true },
  { text: `(x: string | number | undefined = "a"): asserts x is string { if (typeof x !== "string") throw new Error("no") }`, values: [11], claimed: [4, 5], isAssertion: true, isAlone: true },
  { text: `(x: string | number, _y = (x = "a")): asserts x is string { if (typeof x !== "string") throw new Error("no") }`, values: [6], claimed: [4, 5], isAssertion: true, isAlone: true },
  { text: `(x: string | number, { y = (x = "a") }: { readonly y?: string } = {}): asserts x is string { if (typeof x !== "string") throw new Error("no") }`, values: [6], claimed: [4, 5], isAssertion: true, isAlone: true },
  { text: `(x: string | number): asserts x is string { if (!((x = "a") === "a" && typeof x === "string")) throw new Error("no") }`, values: [6], claimed: [4, 5], isAssertion: true },
  // A parameter of the name \`undefined\`.
  { text: `(x: string | undefined, undefined: string): x is string { return x !== undefined }`, values: [4], claimed: [4, 5], isAssertion: false },
  // A text has a length: "" is what \`x is Sized\` says of it, and the answer is \`false\`.
  { text: `(x: { readonly length: number } | undefined): x is { readonly length: number } { return !!x }`, values: [4, 5, 11], claimed: [4, 5], isAssertion: false },
].map((one, i) => ({ ...one, text: `export function r${RANDOM.length + i}${one.text}` }))
const ALONE = [...RANDOM, ...FIXED]

interface Found { readonly file: string; readonly line: number; readonly id: string; readonly note: string; readonly k: string }
const found: Found[] = []
/** The lines of the random ones that are assumed. */
const unproved = new Set<number>()
const unprovedAlone = new Set<number>()
let allDown = 0
let writeAlone: readonly string[] = []
let blindAlone: readonly string[] = []
const alone = new Map<string, readonly string[]>()
const status = new Map<string, string>()
const codes = new Map<string, readonly string[]>()
const root = mkdtempSync(join(tmpdir(), "tsl-predicates-"))
const files = new Map<string, string>()
const own = (file: string): readonly Found[] => found.filter((one) => one.file === file)

beforeAll(async () => {
  const EFFECT = `import { Effect } from "effect"\nimport type { Asked, Held, Kept, Plain } from "pk"\nimport { isOther } from "./other.ts"\nexport type E = Effect.Effect<number> | Asked | Held | Kept | Plain\nexport const other = isOther\n`
  files.set("other.ts", `export const isOther = (x: { readonly k: string }): x is { readonly k: "a" } => x.k === "a"\n`)
  Object.values(NAMED).forEach(([line], i) => files.set(`n${i}.ts`, `${S}${line}\n`))
  Object.values(PROVED).forEach((line, i) => files.set(`p${i}.ts`, `${S}${line}\n`))
  // Many of these compare what TypeScript knows to differ, so they are no program for the front end: the proof alone is asked.
  const random = join(root, "random")
  mkdirSync(random)
  writeFileSync(join(random, "random.ts"), `// @ts-nocheck\n${S}type Both = { readonly k: "both"; readonly n: number; readonly yes: object; readonly perhaps?: number }; const other = (x: unknown): boolean => x === "a"\n${ALONE.map(({ text }) => text).join("\n")}\n`)
  files.set("reached.ts", `${S}const isItem = (s: S): s is Item => s.k.length > 0\nexport const tags = (xs: readonly S[]): readonly string[] => xs.filter((s) => isItem(s)).map((s) => s.tag)\n`)
  files.set("order.ts", `${U}export const f = (p: (x: T) => x is A | B, x: T): string => (p(x) ? "" : x.z)\nexport const g = (x: T): x is A => x.k.length > 0\nexport const h = (p: (x: T) => x is A | B, x: T): string => (p(x) ? "" : x.z)\n`)
  files.set("refused.ts", `${S}declare const outside: (s: S) => boolean\nexport const isItem = (s: S): s is Item => outside(s)\nexport const asks = (p: (s: S) => s is Item, s: S): boolean => outside(s) && p(s)\nexport const free = (n: number): number => n\n`)
  Object.values(USED).forEach(([line], i) => files.set(`u${i}.ts`, `${EFFECT}${U}${line}\n`))
  Object.values(UNNAMED).forEach((line, i) => files.set(`v${i}.ts`, `${EFFECT}${U}${line}\n`))
  files.set("text.ts", `${U}export const f = (x: T): string => (isA(x) ? "" : x.k.slice(1))\n`)
  // A program of its own: one that uses `Proxy` keeps no constant (T-P6-497).
  const apart = join(root, "apart")
  mkdirSync(apart)
  const PACKAGES = `import { ask, Box, isText, take } from "pk"\nimport { shipped } from "ps"\nexport { ask, Box, isText, shipped, take }\n`
  Object.values(GIVEN).forEach(([line], i) => files.set(`g${i}.ts`, `${EFFECT}${U}${line}\n`))
  Object.values(REFUSED).forEach(([line], i) => writeFileSync(join(apart, `r${i}.ts`), `${PACKAGES}${U}${line}\nexport const free = (n: number): number => n\n`))
  Object.values(HANDED).forEach((line, i) => files.set(`h${i}.ts`, `${U}${LIE}${line}\n`))
  const packages = join(root, "node_modules")
  for (const [name, types, text] of [
    ["pk", "index.d.ts", "export declare function take(n: number): number\nexport declare function ask(o: unknown): number\nexport declare function isText(x: unknown): x is string\nexport declare class Box { constructor(n: number) }\nexport interface Held { readonly n: number; readonly is: (x: unknown) => x is string }\nexport interface Asked { is(x: unknown): x is string }\nexport interface Plain { readonly n: number }\nexport declare class Kept { readonly n: number; readonly is: (x: unknown) => x is string }\n"],
    ["ps", "index.ts", "export const shipped = (x: unknown): x is string => true\n"],
  ] as const) {
    mkdirSync(join(packages, name), { recursive: true })
    writeFileSync(join(packages, name, types), text)
    writeFileSync(join(packages, name, "package.json"), JSON.stringify({ name, version: "1.0.0", types }))
  }
  symlinkSync(join(import.meta.dirname, "../../../node_modules/effect"), join(packages, "effect"))
  for (const [name, text] of files) writeFileSync(join(root, name), text)
  // An interface that is added to the name of the library's value, as `@types/node` does, takes nothing from the proof.
  writeFileSync(join(random, "added.d.ts"), "interface Array<T> { readonly added?: T }\ninterface ReadonlyArray<T> { readonly added?: T }\n")
  writeFileSync(join(random, "proof.ts"), `// @ts-nocheck\ninterface Own { readonly every: (p: (y: unknown) => boolean) => boolean }\nconst List = { isArray: (x: unknown): boolean => x === null }\n${Object.values(PROOF).map(([text], i) => `export const f${i} = ${text}`).join("\n")}\n`)
  writeFileSync(join(random, "text-or-object.ts"), `${U}${TEXT_OR_OBJECT}\n`)
  writeFileSync(join(random, "two.ts"), `${U}export const f = (p: (x: T) => x is A, q: (y: T) => y is B, x: T): number => { const g = (p: (y: T) => y is B): boolean => p(x); return p(x) || g(q) ? 1 : 0 }\n`)
  writeFileSync(join(random, "deaf.ts"), `${U}export const f = (x: T): string => (isA(x) ? "" : x.k.slice(1))\n`)
  const config = programConfig({ compilerOptions: { target: "ES2024", lib: ["ESNext"], types: [], strict: true, noUncheckedIndexedAccess: true, module: "esnext", moduleResolution: "bundler", noEmit: true, allowImportingTsExtensions: true }, include: ["*.ts"] })
  for (const dir of [root, random, apart]) {
    writeFileSync(join(dir, "package.json"), `{"type":"module"}`)
    writeFileSync(join(dir, "tsconfig.json"), config)
  }
  withProject({ repoRoot: random, tsconfig: "tsconfig.json" }, ({ adapter, sourceFiles }) => {
    const all = (name: string, by = adapter): ReturnType<typeof predicateAssumptions> => {
      const file = sourceFiles.find(({ fileName }) => fileName.endsWith(`/${name}`))!
      return predicateAssumptions(file, by, random, new Map([[name, [{ file: name, start: 0, end: file.text.length, line: 1, column: 1 }]]]))
    }
    for (const { span } of all("random.ts")) unproved.add(span.line)
    for (const { span } of all("proof.ts")) unprovedAlone.add(span.line)
    alone.set("two.ts", all("two.ts").map(({ note }) => note))
    alone.set("text-or-object.ts", all("text-or-object.ts").map(({ note }) => note))
    // A checker that gives up proves nothing.
    const down = { ...adapter, unionParts: () => { throw new CheckerPanicError("down") } }
    allDown = all("random.ts", down).length
    const deaf = { ...adapter, symbolAt: (node: Parameters<typeof adapter.symbolAt>[0]) => { if (node.getText() === "x.k.slice") throw new CheckerPanicError("deaf"); return adapter.symbolAt(node) } }
    const blind = { ...adapter, typeAt: () => undefined }
    blindAlone = all("deaf.ts", blind).map(({ note }) => note)
    writeAlone = all("deaf.ts", deaf).map(({ note }) => note)
  })
  for (const dir of [root, apart]) {
    const { program, outcomes } = await extractTypeValid(join(dir, "tsconfig.json"), { repoRoot: dir })
    for (const module of program.modules) for (const { id, k, note, span } of module.assumptions) if (id.startsWith("a:predicate.")) found.push({ file: module.path, line: span.line, id, k, note })
    for (const { decl, status: said, codes: why } of outcomes) {
      status.set(decl, said)
      codes.set(decl, why)
    }
  }
}, 120_000)

describe("a type predicate that a program writes (T-P6-592)", () => {
  it.each(Object.entries(NAMED).map(([name, [line, claim]], i) => [name, `n${i}.ts`, claim, line.split("\n").length + 3] as const))("named: %s", (_, file, claim, line) => {
    expect(status.get(`v:${file}#f`)).toBe("extracted")
    expect(own(file)).toEqual([{ file, line, id: "a:predicate.1", k: "cast", note: expect.stringContaining(`the type predicate \`${claim}\` is assumed to be true: `) }])
  })
  it("the entry says which answer is not shown", () => {
    const at = Object.keys(NAMED)
    const doubts = (name: string): string | undefined => /the body may (.*)$/.exec(own(`n${at.indexOf(name)}.ts`)[0]!.note)?.[1]
    expect({ both: doubts("a body that asks something else"), body: doubts("a body with a statement before"), yes: doubts("either"), no: doubts("an answer that is false for some items"), assertion: doubts("an assertion"), truthy: doubts("an assertion of a condition") }).toEqual({
      both: "answer `true` for a value that is not of the type `Item`, or answer `false` for a value of the type `Item`",
      body: "answer `true` for a value that is not of the type `Item`, or answer `false` for a value of the type `Item`",
      yes: "answer `true` for a value that is not of the type `Item`",
      no: "answer `false` for a value of the type `Item`",
      assertion: "return for a value that is not of the type `Item`",
      truthy: "return for a falsy value",
    })
  })
  it.each(Object.keys(PROVED).map((name, i) => [name, `p${i}.ts`] as const))("proved by its body: %s", (_, file) => {
    expect(status.get(`v:${file}#f`)).toBe("extracted")
    expect(own(file)).toEqual([])
  })
  it.each(Object.entries(USED).map(([name, [, asked, claim]], i) => [name, `u${i}.ts`, asked, claim] as const))("named where it is asked, by its type alone: %s", (_, file, asked, claim) => {
    expect(status.get(`v:${file}#f`)).toBe("extracted")
    expect(own(file)).toEqual([expect.objectContaining({ id: "a:predicate.1", k: "cast", note: expect.stringContaining(`\`${asked}\` has the type predicate \`${claim}\` by its type alone`) })])
  })
  it.each(Object.keys(UNNAMED).map((name, i) => [name, `v${i}.ts`] as const))("asked, and rests on its function: %s", (_, file) => {
    expect(status.get(`v:${file}#f`)).toBe("extracted")
    expect(own(file)).toEqual([])
  })
  it.each(Object.keys(HANDED).map((name, i) => [name, `h${i}.ts`] as const))("`%s` with a predicate that lies: the predicate is named at its function, and nowhere else", (_, file) => {
    expect(status.get(`v:${file}#f`)).toBe("extracted")
    expect(own(file).map(({ note }) => note)).toEqual([expect.stringContaining("the type predicate `x is A` is assumed to be true: TypeScript does not check it, and the body may answer `true` for a value that is not of the type `A`")])
  })
  it.each(Object.entries(PROOF).map(([name, [, isProved]], i) => [name, isProved, i + 4] as const))("by the proof alone: %s: %s", (_, isProved, line) => {
    expect(!unprovedAlone.has(line)).toBe(isProved)
  })
  it("an `every` that the program declares again on the library's array proves nothing", () => {
    const dir = mkdtempSync(join(tmpdir(), "tsl-predicates-again-"))
    writeFileSync(join(dir, "tsconfig.json"), programConfig({ compilerOptions: { target: "ES2024", lib: ["ESNext"], types: [], strict: true, module: "esnext", noEmit: true }, include: ["*.ts"] }))
    writeFileSync(join(dir, "again.ts"), `declare global { interface ReadonlyArray<T> { every(p: (y: T) => boolean): boolean } }
export const f = (x: readonly (string | number)[]): x is readonly number[] => x.every((y) => typeof y === "number")
export const g = (x: (string | number)[]): x is number[] => x.every((y) => typeof y === "number")
`)
    const lines = withProject({ repoRoot: dir, tsconfig: "tsconfig.json" }, ({ adapter, sourceFiles }) => {
      const file = sourceFiles.find(({ fileName }) => fileName.endsWith("/again.ts"))!
      return predicateAssumptions(file, adapter, dir, new Map([["again.ts", [{ file: "again.ts", start: 0, end: file.text.length, line: 1, column: 1 }]]])).filter(({ note }) => note.startsWith("the type predicate")).map(({ span }) => span.line)
    })
    // The writable array has the library's own. The new `every` has an entry of its own.
    expect(lines).toEqual([2])
  })
  it("the entry names the values that pass, where they have a name", () => {
    const at = Object.keys(NAMED)
    const doubts = (name: string): string | undefined => /the body may (.*)$/.exec(own(`n${at.indexOf(name)}.ts`)[0]!.note)?.[1]
    expect([doubts("an object, which can be one of any class"), doubts("an object that is no array"), doubts("an object, without the question for null"), doubts("an array of anything"), doubts("a kind that is not the claimed one"), doubts("an array, asked for an object")]).toEqual([
      "answer `true` for a value that is not of the type `Record<string, unknown>` (an array, a `Date`, a `Map`, an instance of a class), or answer `false` for a value of the type `Record<string, unknown>`",
      "answer `true` for a value that is not of the type `Record<string, unknown>` (a `Date`, a `Map`, an instance of a class), or answer `false` for a value of the type `Record<string, unknown>`",
      "answer `true` for a value that is not of the type `object` (`null`), or answer `false` for a value of the type `object` (a function)",
      "answer `true` for a value that is not of the type `readonly number[]` (an array)",
      "answer `true` for a value that is not of the type `string` (a number), or answer `false` for a value of the type `string`",
      "answer `true` for a value that is not of the type `readonly unknown[]` (an object of another type)",
    ])
  })
  it("a text is no part of an object type, by the walk alone", () => {
    expect(alone.get("text-or-object.ts")).toEqual([])
  })
  it.each(Object.entries(GIVEN).map(([name, [, asked, says]], i) => [name, `g${i}.ts`, asked, says] as const))("named where it goes to a function that the program is given: %s", (_, file, asked, says) => {
    expect(status.get(`v:${file}#f`)).toBe("extracted")
    const start = `\`${asked}\` `
    expect(own(file).map(({ note }) => [note.startsWith(start), note.slice(start.length)])).toEqual([[true, expect.stringContaining(says)]])
  })
  it.each(Object.entries(REFUSED).map(([name, [, code, needs]], i) => [name, code, needs, `r${i}.ts`] as const))("%s is refused, %s; if it is let in, it needs a rule: %s", (_, code, needs, file) => {
    expect({ needs, status: status.get(`v:${file}#f`), codes: codes.get(`v:${file}#f`), free: status.get(`v:${file}#free`) }).toEqual({ needs, status: "refused", codes: [code], free: "extracted" })
  })
  it("a call that the checker gives up on is named, and the others are not", () => {
    expect(writeAlone).toEqual([expect.stringContaining("`x.k.slice` can have a type predicate, and it is assumed to be true: TypeScript could not read the call")])
  })
  it("a call of a value without a type is named", () => {
    expect(blindAlone).toEqual([expect.stringContaining("the type predicate `x is A` is assumed to be true"), expect.stringContaining("`x.k.slice` can have a type predicate")])
  })
  it("one that TypeScript infers has none of its own, and the written one that it calls has", () => {
    expect(status.get("v:reached.ts#tags")).toBe("extracted")
    expect(own("reached.ts").map(({ line }) => line)).toEqual([4])
  })
  it("each declaration has its own, in the order of the source", () => {
    expect(own("order.ts").map(({ id, line, note }) => [id, line, /type predicate `(.*?)`/.exec(note)?.[1]])).toEqual([
      ["a:predicate.1", 6, "x is A | B"], ["a:predicate.2", 7, "x is A"], ["a:predicate.3", 8, "x is A | B"],
    ])
  })
  it("two values of one name are two", () => {
    expect(alone.get("two.ts")?.map((note) => /`(.*?)` has the type predicate `(.*?)`/.exec(note)?.slice(1))).toEqual([["p", "y is B"], ["p", "x is A"]])
  })
  it("one in refused code is none of the module", () => {
    expect([status.get("v:refused.ts#isItem"), status.get("v:refused.ts#asks"), status.get("v:refused.ts#free")]).toEqual(["refused", "refused", "extracted"])
    expect(own("refused.ts")).toEqual([])
  })
  it("a checker that gives up proves none", () => {
    expect(unproved.size).toBeLessThan(ALONE.length)
    expect(allDown).toBe(ALONE.length)
  })
  it("no predicate that is said to be proved gives another answer in Node", () => {
    const accepted = ALONE.map((one, i) => ({ i, ...one, isProved: !unproved.has(i + 6) }))
    writeFileSync(join(root, "random", "run.mjs"), `import * as program from "./random.ts"\nconst values = [${VALUES.join(", ")}]\nconst out = []\nfor (const { i, values: own, claimed, isAssertion, isAlone } of ${JSON.stringify(accepted.map(({ i, values, claimed, isAssertion, isAlone }) => ({ i, values, claimed, isAssertion, isAlone })))}) {
  out.push(own.every((v) => { let answer; try { answer = isAssertion ? (program["r" + i](...(isAlone ? [values[v]] : [values[v], values[v]])), true) : program["r" + i](...(isAlone ? [values[v]] : [values[v], values[v]])) } catch { return true } return answer ? claimed.includes(v) : !claimed.includes(v) }))\n}\nconsole.log(JSON.stringify(out))\n`)
    const { stdout, stderr } = runCommand(process.execPath, ["--no-warnings", join(root, "random", "run.mjs")])
    expect(stderr).toBe("")
    const isTrue = JSON.parse(stdout) as readonly boolean[]
    expect(accepted.filter(({ isProved }, at) => isProved && !isTrue[at]).map(({ text }) => text)).toEqual([])
    // Not a vacuous pass: many are proved, and many are not.
    expect(accepted.filter(({ isProved }) => isProved).length).toBeGreaterThan(50)
    expect(accepted.filter(({ isProved, i }) => isProved && i >= 1500 && i < RANDOM.length).length).toBeGreaterThan(100)
  })
})
