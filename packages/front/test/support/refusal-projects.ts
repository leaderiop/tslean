/** The programs of T-P6-329 that are a whole project each: a code of the loader refuses the project, and a few others need
 * more than one file, or an option. */

export interface RefusalProject {
  readonly files: Readonly<Record<string, string>>
  readonly options?: Readonly<Record<string, unknown>>
  /** Links to make: the new path, and what it points to. */
  readonly links?: Readonly<Record<string, string>>
  /** The configuration that is asked for (default `tsconfig.json`). */
  readonly ask?: string
  /** What another declaration of it is refused with. */
  readonly also?: readonly string[]
  /** Extracted without the question whether the types are right: the checker reports the program too. */
  readonly untyped?: true
}

const F = "export function f(n: number): number { return n }\n"
const g = (from: string): string => `import { v } from "${from}"\nexport function g(): number { return v }\n`

export const REFUSAL_PROJECTS: Readonly<Record<string, RefusalProject>> = {
  "TSL-E001": { files: { "a.ts": 'export function f(n: number): number { return "a" }\n' } },
  "TSL-E002": { files: { "a.ts": F }, options: { strict: false, exactOptionalPropertyTypes: false } },
  "TSL-E003": { files: { "a.ts": F }, ask: "missing.json" },
  "TSL-E005": { files: { "app/tsconfig.json": "", "app/a.ts": g("../../outside.ts"), "../outside.ts": "export const v = 1\n" }, ask: "app/tsconfig.json" },
  "TSL-E006": { files: { "a.ts": `export function f(n: number): number { return ${"(".repeat(300)}n${")".repeat(300)} }\n` } },
  "TSL-E007": { files: { "a.ts": g("./b.js"), "b.js": "export const v = 1\n" }, options: { allowJs: true } },
  "TSL-E008": { files: { "a.ts": `// @ts-nocheck\n${F}` } },
  "TSL-E009": { files: { "a.ts": g("./b.ts"), "b.ts": "export const v = 1\n" }, links: { "c.ts": "b.ts" } },
  "TSL-E010": { files: { "package.json": '{ "type": "module", "imports": { "#v": { "types": "./v1.ts", "default": "./v2.ts" } } }', "v1.ts": "export const v = 1\n", "v2.ts": "export const v = 2\n", "a.ts": g("#v") } },
  "TSL-E011": { files: { "g.ts": "const v = 1\n", "a.ts": "export function f(): number { return v }\n" }, options: { module: "esnext", moduleResolution: "bundler" } },
  "TSL-E012": { files: { "a.ts": "export function net(): number {\n  const price = {\n    net: 1,\n    // @ts-ignore TypeScript reports the second name. JavaScript drops the first value without a word.\n    net: 2,\n  }\n  return price.net\n}\n" } },
  "TSL-E013": { files: { "a.ts": 'import type { v } from "./b.ts"\nexport const f = (): string =>\n  // @ts-ignore TypeScript reports the use of v, which is not there when the program runs.\n  typeof v\n', "b.ts": "export const v = 1\n" } },
  "TSL-E014": { files: { "a.ts": 'import { v } from "./b.ts" with { type: "json" }\nexport function g(): number { return v }\n', "b.ts": "export const v = 1\n" } },
  "TSL-E015": { files: { "a.ts": "class Price {\n  accessor net = 1\n}\nexport const f = (): number => new Price().net\n" }, options: { target: "esnext" } },
  "TSL-E016": { files: { "a.ts": 'import { rate } from "./b.ts"\nexport const now = rate\nexport const f = (n: number): number => n + 1\n', "b.ts": "export declare const rate: number\n" } },
  "TSL-E234": { files: { "a.ts": "export function f(o: { readonly a: number }): number { with (o) { return 1 } }\n" }, untyped: true },
  "TSL-E246": { files: { "a.ts": "export function f(xs: readonly number[]): number { return xs[0] }\n" }, options: { noUncheckedIndexedAccess: false } },
  "TSL-E255": { files: { "a.ts": "export function f(text: string): string { return RegExp.escape(text) }\n" }, options: { lib: ["esnext"] } },
  "TSL-E248": { files: { "a.ts": `import { Session } from "node:inspector"\n${F}export const open = Session\n`, "n.d.ts": 'declare module "node:inspector" { export const Session: number }\n' }, also: ["TSL-E213"] },
  "TSL-E249": { files: { "a.ts": 'import { b } from "./b.ts"\nexport const a: number = b + 1\n', "b.ts": 'import { a } from "./a.ts"\nexport const b: number = a + 1\n' } },
  "TSL-E309": { files: { "a.ts": 'import { take } from "pkg"\nexport function f(xs: number[]): number { take(xs); return xs.length }\n', "node_modules/pkg/package.json": '{ "name": "pkg", "version": "1.0.0", "type": "module", "types": "i.d.ts", "main": "i.js" }', "node_modules/pkg/i.d.ts": "export declare function take(xs: number[]): number\n", "node_modules/pkg/i.js": "export const take = (xs) => xs.push(1)\n" } },
  "TSL-E408": { files: { "a.ts": 'import { Effect } from "effect"\nexport const f = (): Effect.Effect<number> => Effect.succeed(1)\n', "node_modules/effect/package.json": '{ "name": "effect", "version": "3.10.0", "type": "module", "types": "i.d.ts", "main": "i.js" }', "node_modules/effect/i.d.ts": 'export * as Effect from "./Effect.js"\n', "node_modules/effect/Effect.d.ts": "export interface Effect<A, E = never, R = never> { readonly _A: A; readonly _E: E; readonly _R: R }\nexport declare const succeed: <A>(a: A) => Effect<A>\n", "node_modules/effect/i.js": "", "node_modules/effect/Effect.js": "" } },
  "TSL-E510": { files: { "a+b.ts": F } },
  "TSL-E511": { files: { "a.ts": 'import { odd } from "./b.ts"\nexport function even(n: number): boolean { return n <= 0 ? true : odd(n - 1) }\n', "b.ts": 'import { even } from "./a.ts"\nexport function odd(n: number): boolean { return n <= 0 ? false : even(n - 1) }\n' } },
}

/** The registered codes without a program, and why there is none. */
export const WITHOUT_A_PROGRAM: Readonly<Record<string, string>> = {
  ...Object.fromEntries(["TSL-E004", "TSL-E119", "TSL-E120", "TSL-E202", "TSL-E208", "TSL-E237", "TSL-E400"].map((code) => [code, "no source gives it"])),
  "TSL-E112": "a guard for an answer of the checker (an array, a map or a set without its type arguments) that no program is known to cause",
  "TSL-E241": "a failure of ts-lean itself in the front end",
  "TSL-E599": "a failure of ts-lean itself in the translator",
  // These two are about a write through a parameter, which `lower/receiver-mutation.ts` refuses before the ownership passes see it. Their own tests
  // keep them, and `fixtures/ownership/` has the programs. A field of a `let` that the function owns may be written, so `TSL-E300` and `TSL-E306` are given.
  ...Object.fromEntries(["TSL-E301", "TSL-E307"].map((code) => [code, "TSL-E313 or TSL-E314 refuses the write first"])),
  "TSL-E264": "an advisory that refuses nothing: a contract in the words of a comment is not read (`unread-contracts.test.ts`)",
  "TSL-E501": "only for a TSIR that the front end does not make",
  "TSL-E503": "only for a TSIR that the front end does not make",
  "TSL-E505": "only for a TSIR that the front end does not make",
}
