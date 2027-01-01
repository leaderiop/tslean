import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import * as nodeModule from "node:module"
import { afterAll, describe, expect, it } from "vitest"
import { extractTypeValid } from "../src/extract.ts"
import { REALM_ASSUMPTIONS, REALM_FIVE } from "../src/ownership/realm.ts"
import { programConfig } from "./support/program-config.ts"

/** T-P6-312, EL-COMP-007 §10: Node throws a `RangeError` when the stack is full and the model never does. A `try` that makes a result of that
 * error gives another answer in Node, and has an entry `a:realm.5.<name>.<n>`. */

// The types of Node in this repository have it not yet.
const { stripTypeScriptTypes } = nodeModule as unknown as { readonly stripTypeScriptTypes: (code: string) => string }

const scratch: string[] = []
afterAll(() => {
  for (const dir of scratch) rmSync(dir, { recursive: true, force: true })
})

async function judged(text: string) {
  const dir = mkdtempSync(join(tmpdir(), "tsl-caught-overflow-"))
  scratch.push(dir)
  writeFileSync(join(dir, "tsconfig.json"), programConfig({ compilerOptions: { target: "es2024", lib: ["ES2024"], strict: true, types: [], module: "esnext", moduleResolution: "bundler" }, include: ["*.ts"] }))
  writeFileSync(join(dir, "a.ts"), text)
  const { program, outcomes, realmReliances } = await extractTypeValid(join(dir, "tsconfig.json"), { repoRoot: dir })
  return {
    refused: outcomes.filter(({ status }) => status === "refused").map(({ decl }) => decl),
    entries: program.modules.flatMap(({ assumptions }) => assumptions).filter(({ id }) => id.startsWith(`${REALM_FIVE}.`)),
    reliances: realmReliances.filter(({ assumption }) => assumption === REALM_FIVE),
  }
}

const DOWN = "const down = (n: number): number => (n <= 0 ? 0 : 1 + down(n - 1))\n"
/** Deeper than the stack of any run of the tests. */
const DEEP = 1e6

/** Each has a function `f` of a number. `node`: what `f(DEEP)` answers in Node, where the model answers something else or `down`'s error. */
const CAUGHT: Readonly<Record<string, { readonly text: string; readonly node: unknown; readonly ids?: readonly string[]; readonly says?: string }>> = {
  "a catch around a function that calls itself": { text: `${DOWN}export function f(n: number): number { try { return down(n) } catch { return -5 } }`, node: -5, says: "`down` can call itself" },
  "a function that calls itself below its own catch": { text: "export function f(n: number): number { try { return n <= 0 ? 0 : 1 + f(n - 1) } catch { return 0 } }", node: undefined, says: "`f` can call itself" },
  "over a function between": { text: `${DOWN}const mid = (n: number): number => down(n) + 1\nexport function f(n: number): number { try { return mid(n) } catch { return -5 } }`, node: -5, says: "`mid` leads to a function that can call itself" },
  "over a function that only names it": { text: `${DOWN}const all = (n: number): number => [n].map(down).length\nexport function f(n: number): number { try { return all(n) } catch { return -5 } }`, node: -5, says: "`all` leads to" },
  "over a constant": { text: `${DOWN}const list = [down]\nexport function f(n: number): number { try { return list.map((g) => g(n)).length } catch { return -5 } }`, node: -5, says: "`list` leads to" },
  "the first of two is named": { text: `${DOWN}const up = (n: number): number => (n <= 0 ? 0 : 1 + up(n - 1))\nexport function f(n: number): number { try { return down(n) + up(n) } catch { return -5 } }`, node: -5, says: "`down` can call itself" },
  "two functions that call each other": {
    text: "const even = (n: number): boolean => (n <= 0 ? true : !odd(n - 1))\nconst odd = (n: number): boolean => (n <= 0 ? false : !even(n - 1))\nexport function f(n: number): number { try { return even(n) ? 1 : 2 } catch { return -5 } }",
    node: -5,
  },
  "a recursion that waits": {
    text: "const down = async (n: number): Promise<number> => (n <= 0 ? 0 : 1 + (await down(n - 1)))\nexport async function f(n: number): Promise<number> { try { return await down(n) } catch { return -5 } }", node: -5,
  },
  "a finally that always leaves": { text: `${DOWN}export function f(n: number): number { try { return down(n) } finally { return -5 } }`, node: -5 },
  "handed to a function that calls it": { text: `${DOWN}export function f(n: number): number { try { return [n].map(down).length } catch { return -5 } }`, node: -5 },
  "a local arrow function": { text: `${DOWN}export function f(n: number): number { const g = (k: number): number => down(k); try { return g(n) } catch { return -5 } }`, node: -5, says: "`g` leads to" },
  "another name for it": { text: `${DOWN}export function f(n: number): number { const g = down; try { return g(n) } catch { return -5 } }`, node: -5, says: "`g` leads to" },
  "another name for it, handed on": { text: `${DOWN}export function f(n: number): number { const g = down; try { return [n].map(g)[0]! } catch { return -5 } }`, node: -5, says: "`g` leads to" },
  "a local list of functions": { text: `${DOWN}export function f(n: number): number { const o = [down]; try { return o.map((g) => g(n))[0]! } catch { return -5 } }`, node: -5, says: "`o` leads to" },
  "a local without parameters": { text: `${DOWN}export function f(n: number): number { const g = (): number => down(n); try { return g() } catch { return -5 } }`, node: -5, says: "`g` leads to" },
  "a local that is assigned": { text: `${DOWN}export function f(n: number): number { let g = (k: number): number => k; g = down; try { return g(n) } catch { return -5 } }`, node: -5, says: "`g` leads to" },
  "a function of a list that is walked": { text: `${DOWN}export function f(n: number): number { for (const g of [down]) { try { return g(n) } catch { return -5 } } return 0 }`, node: -5, says: "`g` leads to" },
  "a try in a local function": { text: `${DOWN}export function f(n: number): number { const h = (k: number): number => down(k); const g = (k: number): number => { try { return h(k) } catch { return -5 } }; return g(n) }`, node: -5, says: "`h` leads to" },
  "closures that a loop puts into each other": { text: `${DOWN}export function f(n: number): number { let g = (k: number): number => k; for (let i = 0; i < n; i++) { const h = g; g = (k) => h(k) + 1 } try { return g(0) } catch { return -5 } }`, node: -5, says: "`g` leads to" },
  "a function that is pushed": { text: `${DOWN}type F = (k: number) => number\nexport function f(n: number): number { const l: F[] = []; l.push(down); const g = l[0]!; try { return g(n) } catch { return -5 } }`, node: -5, says: "`g` leads to" },
  "the second of two that are pushed": { text: `${DOWN}type F = (k: number) => number\nexport function f(n: number): number { const l: F[] = []; l.push((k) => k, down); const g = l[1]!; try { return g(n) } catch { return -5 } }`, node: -5, says: "`g` leads to" },
  "a function put at the front of a list": { text: `${DOWN}type F = (k: number) => number\nexport function f(n: number): number { const l: F[] = []; l.unshift(down); const g = l[0]!; try { return g(n) } catch { return -5 } }`, node: -5, says: "`g` leads to" },
  "a function that takes the place of another": { text: `${DOWN}type F = (k: number) => number\nexport function f(n: number): number { const l: F[] = [(k) => k]; l.splice(0, 1, down); const g = l[0]!; try { return g(n) } catch { return -5 } }`, node: -5, says: "`g` leads to" },
  "a pushed record that holds one": { text: `${DOWN}type F = (k: number) => number\nexport function f(n: number): number { const l: { readonly run: F }[] = []; l.push({ run: down }); const g = l[0]!.run; try { return g(n) } catch { return -5 } }`, node: -5, says: "`g` leads to" },
  "a function that a Map is given": { text: `${DOWN}type F = (k: number) => number\nexport function f(n: number): number { const m = new Map<string, F>(); m.set("a", down); const g = m.get("a")!; try { return g(n) } catch { return -5 } }`, node: -5, says: "`g` leads to" },
  "a Map given a list of functions": { text: `${DOWN}type F = (k: number) => number\nexport function f(n: number): number { const m = new Map<string, readonly F[]>(); m.set("a", [down]); const g = m.get("a")![0]!; try { return g(n) } catch { return -5 } }`, node: -5, says: "`g` leads to" },
  "a list that is walked after the push": { text: `${DOWN}type F = (k: number) => number\nexport function f(n: number): number { const l: F[] = []; l.push(down); for (const g of l) { try { return g(n) } catch { return -5 } } return 0 }`, node: -5, says: "`g` leads to" },
  "closures that a loop pushes, each calling the one before": { text: `type F = (k: number) => number\nexport function f(n: number): number { const l: F[] = [(k) => k]; for (let i = 0; i < n; i++) { const h = l[i]!; l.push((k) => h(k) + 1) } const g = l[l.length - 1]!; try { return g(0) } catch { return -5 } }`, node: -5, says: "`g` leads to" },
  "closures that a loop puts into a Map": { text: `type F = (k: number) => number\nexport function f(n: number): number { const m = new Map<number, F>(); m.set(0, (k) => k); for (let i = 0; i < n; i++) { const h = m.get(i)!; m.set(i + 1, (k) => h(k) + 1) } const g = m.get(n)!; try { return g(0) } catch { return -5 } }`, node: -5, says: "`g` leads to" },
  // Each closure is made by another function, so nothing in `f` calls the one before: a local that is only given itself counts as a recursion.
  "a local that a loop wraps again and again": { text: `type F = (k: number) => number\nconst wrap = (h: F): F => (k) => h(k) + 1\nexport function f(n: number): number { let g: F = (k) => k; for (let i = 0; i < n; i++) g = wrap(g); try { return g(0) } catch { return -5 } }`, node: -5, says: "`g` leads to" },
  "a function in a Map that a loop wraps again and again": { text: `type F = (k: number) => number\nconst wrap = (h: F): F => (k) => h(k) + 1\nexport function f(n: number): number { const m = new Map<string, F>(); m.set("a", (k) => k); for (let i = 0; i < n; i++) m.set("a", wrap(m.get("a")!)); const g = m.get("a")!; try { return g(0) } catch { return -5 } }`, node: -5, says: "`g` leads to" },
  "a function in a class object": { text: `${DOWN}class C { readonly run: (k: number) => number; constructor(run: (k: number) => number) { this.run = run } }\nexport function f(n: number): number { const c = new C(down); const g = c.run; try { return g(n) } catch { return -5 } }`, node: -5, says: "`g` leads to" },
  "a function in a variant of a union": { text: `${DOWN}type U = { readonly t: "a"; readonly run: (k: number) => number } | { readonly t: "b"; readonly n: number }\nconst mk = (n: number): U => (n > 0 ? { t: "a", run: down } : { t: "b", n })\nexport function f(n: number): number { const u = mk(n); const g = u.t === "a" ? u.run : (k: number): number => k; try { return g(n) } catch { return -5 } }`, node: -5, says: "`g` leads to" },
  "a function in one kind of a value": { text: `${DOWN}interface R { readonly run: (k: number) => number }\nconst mk = (n: number): string | R => (n > 0 ? { run: down } : "a")\nexport function f(n: number): number { const u = mk(n); let g = (k: number): number => k; if (typeof u !== "string") g = u.run; try { return g(n) } catch { return -5 } }`, node: -5, says: "`g` leads to" },
  "a function that another one made": { text: `${DOWN}const mk = (): ((k: number) => number) => (k) => down(k)\nexport function f(n: number): number { const g = mk(); try { return g(n) } catch { return -5 } }`, node: -5, says: "`g` leads to" },
  "for...of over a list in a function that a recursion calls": {
    text: "const part = (n: number): number => { let r = 0; try { for (const x of [n]) r += x } catch { return -5 } return r }\nexport const f = (n: number): number => (n <= 0 ? part(1) : f(n - 1))",
    node: undefined, ids: ["a:realm.5.part.1"], says: "runs inside a function that calls itself",
  },
  "a try in a closure of such a chain": {
    text: "export function f(n: number): number { let g = (k: number): number => k; for (let i = 0; i < n; i++) { const h = g; g = (k) => { let r = 0; try { r = Math.abs(k) } catch { r = -5 } return r + h(k) } } return n > 9 ? 0 : g(0) }",
    node: undefined, says: "runs inside a function that calls itself",
  },
  "a catch in a function that a recursion calls": {
    text: "const part = (n: number): number => { try { return Math.abs(n) } catch { return -5 } }\nexport const f = (n: number): number => (n <= 0 ? 0 : part(n) + f(n - 1))",
    node: undefined, ids: ["a:realm.5.part.1"], says: "runs inside a function that calls itself",
  },
  "two in one function": {
    text: `${DOWN}export function f(n: number): number { let r = 0; try { r += down(n) } catch { r += 1 } try { r += down(n) } catch { r += 2 } return r }`,
    node: 3, ids: ["a:realm.5.f.1", "a:realm.5.f.2"],
  },
  // Closures that come to hold each other, however the program hands them on.
  "a chain that `reduce` makes": { text: `type F = (k: number) => number\nconst up = (n: number): number[] => { const xs: number[] = []; for (let i = 0; i < n; i++) xs.push(i); return xs }\nexport function f(n: number): number { const g = up(n).reduce<F>((acc, _x) => (k) => acc(k) + 1, (k) => k); try { return g(0) } catch { return -5 } }`, node: -5, says: "`g` leads to" },
  "a chain that `reduceRight` makes": { text: `type F = (k: number) => number\nconst up = (n: number): number[] => { const xs: number[] = []; for (let i = 0; i < n; i++) xs.push(i); return xs }\nexport function f(n: number): number { const g = up(n).reduceRight<F>((acc, _x) => (k) => acc(k) + 1, (k) => k); try { return g(0) } catch { return -5 } }`, node: -5, says: "`g` leads to" },
  "a chain by `reduce` and a function that wraps its argument": { text: `type F = (k: number) => number\nconst up = (n: number): number[] => { const xs: number[] = []; for (let i = 0; i < n; i++) xs.push(i); return xs }\nconst wrap = (h: F): F => (k) => h(k) + 1\nconst chain = (xs: readonly number[]): F => xs.reduce<F>((acc, _x) => wrap(acc), (k) => k)\nexport function f(n: number): number { const g = chain(up(n)); try { return g(0) } catch { return -5 } }`, node: -5, says: "`g` leads to" },
  "a list of functions that `reduce` puts together": { text: `type F = (k: number) => number\nconst up = (n: number): number[] => { const xs: number[] = []; for (let i = 0; i < n; i++) xs.push(i); return xs }\nconst pipe = (fs: readonly F[]): F => fs.reduce<F>((acc, h) => (k) => h(acc(k)), (k) => k)\nexport function f(n: number): number { const g = pipe(up(n).map((): F => (k) => k + 1)); try { return g(0) } catch { return -5 } }`, node: -5, says: "`g` leads to" },
  "a chain by `reduce` with a declared callback": { text: `type F = (k: number) => number\nconst up = (n: number): number[] => { const xs: number[] = []; for (let i = 0; i < n; i++) xs.push(i); return xs }\nconst step = (acc: F, _x: number): F => (k) => acc(k) + 1\nexport function f(n: number): number { const g = up(n).reduce<F>(step, (k) => k); try { return g(0) } catch { return -5 } }`, node: -5, says: "`g` leads to" },
  "a chain by `reduce` with a local callback": { text: `type F = (k: number) => number\nconst up = (n: number): number[] => { const xs: number[] = []; for (let i = 0; i < n; i++) xs.push(i); return xs }\nexport function f(n: number): number { const step = (acc: F, _x: number): F => (k) => acc(k) + 1; const g = up(n).reduce<F>(step, (k) => k); try { return g(0) } catch { return -5 } }`, node: -5, says: "`g` leads to" },
  "a chain by `map` in a loop": { text: `type F = (k: number) => number\nexport function f(n: number): number { let l: readonly F[] = [(k) => k]; for (let i = 0; i < n; i++) l = l.map((h): F => (k) => h(k) + 1); const g = l[0]!; try { return g(0) } catch { return -5 } }`, node: -5, says: "`g` leads to" },
  "a chain by `flatMap` in a loop": { text: `type F = (k: number) => number\nexport function f(n: number): number { let l: readonly F[] = [(k) => k]; for (let i = 0; i < n; i++) l = l.flatMap((h) => [(k: number): number => h(k) + 1]); const g = l[0]!; try { return g(0) } catch { return -5 } }`, node: -5, says: "`g` leads to" },
  "a chain that a recursion makes a part of at a time": { text: `type F = (k: number) => number\nconst mk = (n: number, h: F): F => (n <= 0 ? h : mk(n - 1, (k) => h(k) + 1))\nexport function f(n: number): number { let g: F = (k) => k; for (let i = 0; i < n; i += 1000) g = mk(1000, g); try { return g(0) } catch { return -5 } }`, node: -5, says: "`g` leads to" },
  "a chain through the field of a record": { text: `interface R { readonly run: (k: number) => number }\nexport function f(n: number): number { let o: R = { run: (k) => k }; for (let i = 0; i < n; i++) { const h = o.run; o = { run: (k) => h(k) + 1 } } const g = o.run; try { return g(0) } catch { return -5 } }`, node: -5, says: "`g` leads to" },
  "a chain through the field of a class": { text: `type F = (k: number) => number\nclass R { readonly g: F; constructor(g: F) { this.g = g } }\nexport function f(n: number): number { let o = new R((k) => k); for (let i = 0; i < n; i++) { const h = o.g; o = new R((k) => h(k) + 1) } const g = o.g; try { return g(0) } catch { return -5 } }`, node: -5, says: "`g` leads to" },
  "a chain of functions without a parameter": { text: `export function f(n: number): number { let g: () => number = () => 0; for (let i = 0; i < n; i++) { const h = g; g = () => h() + 1 } try { return g() } catch { return -5 } }`, node: -5, says: "`g` leads to" },
  "a chain of two types of function in turn": { text: `type F = (k: number) => number\ntype S = (k: string) => number\nconst fs = (h: F): S => (k) => h(k.length)\nconst sf = (h: S): F => () => h("a")\nexport function f(n: number): number { let g: F = (k) => k; for (let i = 0; i < n; i++) g = sf(fs(g)); try { return g(0) } catch { return -5 } }`, node: -5, says: "`g` leads to" },
  "a chain that starts from nothing": { text: `type F = (k: number) => number\nexport function f(n: number): number { let g: F | undefined; for (let i = 0; i < n; i++) { const h = g; g = (k) => (h === undefined ? k : h(k) + 1) } if (g === undefined) return 0; try { return g(0) } catch { return -5 } }`, node: -5, says: "`g` leads to" },
  "a chain through a second name": { text: `type F = (k: number) => number\nconst up = (n: number): number[] => { const xs: number[] = []; for (let i = 0; i < n; i++) xs.push(i); return xs }\nconst wrap = (h: F): F => { const c = h; return (k) => c(k) + 1 }\nexport function f(n: number): number { const g = up(n).reduce<F>((acc, _x) => wrap(acc), (k) => k); try { return g(0) } catch { return -5 } }`, node: -5, says: "`g` leads to" },
  "a chain through a local that is given the function later": { text: `type F = (k: number) => number\nconst up = (n: number): number[] => { const xs: number[] = []; for (let i = 0; i < n; i++) xs.push(i); return xs }\nconst wrap = (h: F): F => { let c: F = (k) => k; c = h; return (k) => c(k) + 1 }\nexport function f(n: number): number { const g = up(n).reduce<F>((acc, _x) => wrap(acc), (k) => k); try { return g(0) } catch { return -5 } }`, node: -5, says: "`g` leads to" },
  "a chain through a function that is pushed": { text: `type F = (k: number) => number\nconst up = (n: number): number[] => { const xs: number[] = []; for (let i = 0; i < n; i++) xs.push(i); return xs }\nconst box = (h: F): F[] => { const l: F[] = []; l.push((k) => h(k) + 1); return l }\nexport function f(n: number): number { const g = up(n).reduce<F>((acc, _x) => box(acc)[0]!, (k) => k); try { return g(0) } catch { return -5 } }`, node: -5, says: "`g` leads to" },
  "a chain through a list that a closure reads": { text: `type F = (k: number) => number\nconst up = (n: number): number[] => { const xs: number[] = []; for (let i = 0; i < n; i++) xs.push(i); return xs }\nconst wrap = (h: F): F => { const l: readonly F[] = [h]; return (k) => { const q = l[0]!; return q(k) + 1 } }\nexport function f(n: number): number { const g = up(n).reduce<F>((acc, _x) => wrap(acc), (k) => k); try { return g(0) } catch { return -5 } }`, node: -5, says: "`g` leads to" },
  "a chain of closures that hand the one before on": { text: `type F = (k: number) => number\nconst up = (n: number): number[] => { const xs: number[] = []; for (let i = 0; i < n; i++) xs.push(i); return xs }\nconst call = (h: F, k: number): number => h(k)\nconst wrap = (h: F): F => (k) => call(h, k) + 1\nexport function f(n: number): number { const g = up(n).reduce<F>((acc, _x) => wrap(acc), (k) => k); try { return g(0) } catch { return -5 } }`, node: -5, says: "`g` leads to" },
  "a chain through a closure that a built-in keeps in a new list": { text: `type F = (k: number) => number\nconst up = (n: number): number[] => { const xs: number[] = []; for (let i = 0; i < n; i++) xs.push(i); return xs }\nconst wrap = (h: F): F => { const l: readonly F[] = [h]; return l.with(0, (k) => h(k) + 1)[0]! }\nexport function f(n: number): number { const g = up(n).reduce<F>((acc, _x) => wrap(acc), (k) => k); try { return g(0) } catch { return -5 } }`, node: -5, says: "`g` leads to" },
  // Two types that mention each other, and only one has a function: both can hold one, whichever is asked first.
  "a type in a circle, asked after the one with the function": { text: `${DOWN}type F = (k: number) => number\ninterface A { readonly b: B | null }\ninterface B { readonly a: A | null; readonly g: F }\nexport function f(n: number): number { const b: B = { a: null, g: down }; const a: A = { b }; try { const c = a.b; if (c === null) return 0; const h = c.g; return h(n) } catch { return -5 } }`, node: -5, says: "leads to" },
  "a type in a circle, asked before the one with the function": { text: `${DOWN}type F = (k: number) => number\ninterface A { readonly b: B | null }\ninterface B { readonly a: A | null; readonly g: F }\nexport function f(n: number): number { const e: A = { b: null }; const b: B = { a: e, g: down }; try { const h = b.g; return h(n) } catch { return -5 } }`, node: -5, says: "leads to" },
  // The parameter of a callback is given what the list holds.
  "a `try` in a callback that is given the recursion": { text: `${DOWN}export function f(n: number): number { return [down].map((h) => { try { return h(n) } catch { return -5 } })[0]! }`, node: -5, says: "`h` leads to" },
}

const NONE: Readonly<Record<string, string>> = {
  "a local function that calls a local function": `export function f(n: number): number { const a = (k: number): number => k + 1; const b = (k: number): number => a(k) * 2; try { return b(n) } catch { return -7 } }`,
  "a local function that calls a declared one by a local name": `const inc = (k: number): number => k + 1\nexport function f(n: number): number { const a = inc; const b = (k: number): number => a(k) * 2; try { return b(n) } catch { return -7 } }`,
  "a local function that reads a number from around it": `export function f(n: number): number { const m = n + 1; const b = (k: number): number => k + m; try { return b(n) } catch { return -7 } }`,
  "a local function that calls what it is given": `export function f(n: number): number { const ap = (h: (k: number) => number): number => h(n); try { return ap((k) => k + 1) } catch { return -7 } }`,
  "a callback that calls a function from around it and gives a number": `export const app = (xs: readonly number[], h: (k: number) => number): number => { try { return xs.map((x) => h(x)).length } catch { return -7 } }`,
  "a function whose callback calls what it is given, and gives a number": `const count = (xs: readonly number[], h: (k: number) => number): number => xs.map((x) => h(x)).length\nexport function f(n: number): number { try { return count([n], (k) => k) } catch { return -7 } }`,
  "each function of a list is called": `export function f(n: number): number { const fs = [(k: number): number => k, (k: number): number => k + 1]; try { return fs.map((h) => h(n))[0]! } catch { return -7 } }`,
  "`reduce` applies the functions of a list": `export function f(n: number): number { const fs = [(k: number): number => k, (k: number): number => k + 1]; try { return fs.reduce((a, h) => h(a), n) } catch { return -7 } }`,
  "`reduce` over numbers": `export function f(n: number): number { try { return [n, 2].reduce((a, b) => a + b, 0) } catch { return -7 } }`,
  "a callback that reads only the place in a list of recursions": `${DOWN}export function f(n: number): number { return [down].map((_h, i) => { try { return i + n } catch { return -7 } })[0]! }`,
  "no function calls itself": "const twice = (n: number): number => n * 2\nexport function f(n: number): number { try { return twice(n) } catch { return -5 } }",
  "a recursion without a catch": `${DOWN}export const f = (n: number): number => down(n)`,
  "the recursion is behind the try": `${DOWN}export function f(n: number): number { let r = 0; try { r = Math.abs(n) } catch { r = 1 } return r + down(n) }`,
  "the recursion is in the catch": `${DOWN}export function f(n: number): number { try { if (n > 3) throw new Error("e"); return n } catch { return down(n) } }`,
  "a finally that goes on": `${DOWN}export function f(n: number): number { let r = 0; try { r = down(n) } finally { r += 1 } return r }`,
  "a number that a recursion gave before the try": `${DOWN}export function f(n: number): number { const r = down(n); let s = r; try { s = Math.abs(r) } catch { s = 1 } return s }`,
  "a number that counts on itself": "export function f(n: number): number { let r = 0; for (let i = 0; i < n; i++) r = r + 1; try { r = Math.abs(r) } catch { r = 1 } return r }",
  "a constant that a recursion gave": `${DOWN}const K = down(3)\nexport function f(n: number): number { try { return Math.abs(n) + K } catch { return -5 } }`,
  "for...of over a list where nothing calls itself": "export function f(n: number): number { let r = 0; try { for (const x of [n]) r += x } catch { return -5 } return r }",
  "a list of numbers that a recursion gave": `${DOWN}export function f(n: number): number { const l: number[] = []; l.push(down(n)); try { return Math.abs(l[0]!) } catch { return -5 } }`,
  "a Map of numbers that a recursion gave": `${DOWN}export function f(n: number): number { const m = new Map<string, number>(); m.set("a", down(n)); try { return Math.abs(m.get("a")!) } catch { return -5 } }`,
  "a pushed function that calls nothing": `${DOWN}type F = (k: number) => number\nexport function f(n: number): number { const l: F[] = []; l.push((k) => k); const g = l[0]!; try { return g(n) } catch { return down(1) } }`,
  "a list of functions that is only read with a callback": `${DOWN}type F = (k: number) => number\nexport function f(n: number): number { const l: F[] = [(k) => k]; const r = l.map((h) => down(h(n))); try { return l.length + Math.abs(n) } catch { return r.length } }`,
  "a local of another function that has the same name": `${DOWN}export const other = (n: number): number => { const g = down; return g(n) }\nexport function f(n: number): number { const g = (k: number): number => k; try { return g(n) } catch { return -5 } }`,
  "nothing in the try calls": "export function f(n: number): number { let r = 0; try { r = n + 1 } catch { r = 1 } return n <= 0 ? r : f(n - 1) }",
}

describe("a caught stack overflow has an entry of its own (T-P6-312)", () => {
  it.each(Object.entries(CAUGHT))("%s", async (_, { text, node, ids = ["a:realm.5.f.1"], says }) => {
    const { refused, entries, reliances } = await judged(text)
    expect(refused).toEqual([])
    expect(entries.map(({ id }) => id)).toEqual(ids)
    expect(reliances.map(({ id }) => id)).toEqual(ids)
    for (const { note, span } of entries) {
      expect(note).toContain(REALM_ASSUMPTIONS[4])
      expect(note).toContain(says ?? "can call itself")
      expect(text.slice(0, span.start)).toMatch(/try \{/)
    }
    const { f } = (await import(`data:text/javascript,${encodeURIComponent(stripTypeScriptTypes(text))}`)) as { readonly f: (n: number) => unknown }
    if (node !== undefined) expect(await f(DEEP)).toBe(node)
  })

  // The inner `try` runs inside a closure of the chain, so its first call counts. The outer one does not, and only the later name `r` counts there.
  it("numbers the entries of a function in source order, also where an outer `try` is met first", async () => {
    const { refused, entries } = await judged(`type F = (k: number) => number
export const wrap = (h: F): F => { try { const r: F = (k) => { try { return Math.abs(k) + h(k) } catch { return -5 } }; return r } catch { return h } }`)
    expect(refused).toEqual([])
    expect(entries.map(({ id }) => id)).toEqual(["a:realm.5.wrap.1", "a:realm.5.wrap.2"])
    expect(entries[0]!.note).toContain("it runs inside a function that calls itself")
    expect(entries[1]!.note).toContain("`r` leads to")
    expect(entries[0]!.span.start).toBeLessThan(entries[1]!.span.start)
  })

  it.each(Object.entries(NONE))("none: %s", async (_, text) => {
    const { refused, entries } = await judged(text)
    expect(refused).toEqual([])
    expect(entries).toEqual([])
  })

  // A function of a body that names itself. Where one is accepted some day, `caughtOverflows` finds it, since a local leads to what it is given.
  it.each([
    "const go = (m: number): number => (m <= 0 ? 0 : 1 + go(m - 1))",
    "function go(m: number): number { return m <= 0 ? 0 : 1 + go(m - 1) }",
    "let go = (m: number): number => m; go = (m) => (m <= 0 ? 0 : 1 + go(m - 1))",
    "const o = { go: (m: number): number => (m <= 0 ? 0 : 1 + o.go(m - 1)) }; const go = o.go",
  ])("refused: a function of a body that calls itself, `%s`", async (go) => {
    const { refused } = await judged(`export function f(n: number): number { ${go}; try { return go(n) } catch { return -5 } }`)
    expect(refused).toEqual(["v:a.ts#f"])
  })

  // The other ways to put a function into a local list, `Map`, `Set` or object. Where one is accepted some day, a row above has to show its entry.
  it.each([
    "const l: F[] = [(k) => k]; l[0] = down; const g = l[0]!",
    "const l: F[] = [(k) => k]; l.fill(down); const g = l[0]!",
    "const l: F[] = []; l.push(...[down]); const g = l[0]!",
    "const o = { l: [] as F[] }; o.l.push(down); const g = o.l[0]!",
    "const o: { g: F } = { g: (k) => k }; o.g = down; const g = o.g",
    "const o: Record<string, F> = {}; o.a = down; const g = o.a!",
    "const m = new Map<string, F>(); const p = m; p.set('a', down); const g = m.get('a')!",
    "const m = new Map<string, F>(); m.set('a', (k) => k).set('b', down); const g = m.get('b')!",
    "const m = new Map<string, F>(); [down].forEach((h) => { m.set('a', h) }); const g = m.get('a')!",
    "const s = new Set<F>(); s.add(down); const g = [...s][0]!",
  ])("refused: `%s`", async (put) => {
    const { refused } = await judged(`${DOWN}type F = (k: number) => number\nexport function f(n: number): number { ${put}; try { return g(n) } catch { return -5 } }`)
    expect(refused).toEqual(["v:a.ts#f"])
  })
})
