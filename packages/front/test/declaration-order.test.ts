import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterAll, expect, it } from "vitest"
import type { TsirProgram } from "@ts-lean/tsir"
import { translate } from "../../translate/src/index.ts"
import { extractProgram } from "../src/extract.ts"
import { analyzeExactness } from "../src/ownership/exact.ts"
import { programFreshResults, programWritableResults } from "../src/ownership/local.ts"
import { analyzeParamOwnership } from "../src/ownership/params.ts"
import { programConfig } from "./support/program-config.ts"

/** T-P6-410: what one declaration is told of the next goes through a chain of them in whatever order they are declared. Each program is a
 * chain of `N` with one fact at its end; written callers last, one round over the declarations finds it everywhere. */
const dirs: string[] = []
afterAll(() => {
  for (const dir of dirs) rmSync(dir, { recursive: true, force: true })
})
const N = 6
const range = Array.from({ length: N }, (_, i) => i)
const V = "interface V { v: number }"
const LAST = N - 1

/** `link(i, next)`: the declaration `i`, which uses `next`, or ends the chain where there is none. `rest`: what uses the first. */
const CHAINS: Readonly<Record<string, { readonly rest: readonly string[]; readonly link: (i: number, next: string | undefined) => string }>> = {
  "module state": { rest: ["export const K: number[] = [1]", "export class C { readonly v!: number; readonly n: number = K.push(1) }"], link: (i, next) => `export function f${i}(n: number): number { return ${next === undefined ? "n + K.length" : `${next}(n)`} }` },
  "an exact result": { rest: [V, "export function keys(n: number): number { return Object.keys(f0(n)).length }"], link: (i, next) => `export function f${i}(n: number): V { return ${next === undefined ? "{ v: n }" : `${next}(n)`} }` },
  "an inexact result": { rest: [V, "export function keys(n: V): number { return Object.keys(f0(n)).length }"], link: (i, next) => `export function f${i}(o: V): V { return ${next === undefined ? "o" : `${next}(o)`} }` },
  "a write": { rest: [V, "export function f(o: V): number { f0(o); return o.v }"], link: (i, next) => `export function f${i}(o: V): void { ${next === undefined ? "o.v = 1" : `${next}(o)`} }` },
  "a push": { rest: ["export function f(): number { const xs: number[] = []; f0(xs); return xs.length }"], link: (i, next) => `function f${i}(xs: number[]): void { ${next === undefined ? "xs.push(1)" : `${next}(xs)`} }` },
  "a constant without a value": { rest: ["export function r(n: number): number { return n > 0 ? r(n - 1) : 0 }", "export const K = r(3)"], link: (i, next) => `export function f${i}(n: number): number { return ${next === undefined ? "n + K" : `${next}(n)`} }` },
  "a kept value": { rest: [V, "const kept: V[] = []", "export function f(): number { const o: V = { v: 1 }; const x = f0(o); o.v = 2; return x.v }"], link: (i, next) => `function f${i}(o: V): V { return ${next === undefined ? "o" : `${next}(o)`} }` },
  "a fresh list": { rest: ["export function f(): readonly number[] { const xs = f0(); xs.push(2); return xs }"], link: (i, next) => `export function f${i}(): number[] { ${next === undefined ? "const xs: number[] = []; xs.push(1); return xs" : `return ${next}()`} }` },
  "a list that is not fresh": { rest: ["export function f(p: number[]): readonly number[] { const xs = f0(p); xs.push(2); return xs }"], link: (i, next) => `export function f${i}(p: number[]): number[] { return ${next === undefined ? "p" : `${next}(p)`} }` },
  "a sealed list": { rest: ["export function f(): readonly number[] { const xs = f0(); xs.push(2); return xs }"], link: (i, next) => `export function f${i}(): number[] { return ${next === undefined ? "Object.seal([1])" : `${next}()`} }` },
  "a throw": { rest: ["export function f(n: number): number { try { return f0(n) } catch { return 0 } }"], link: (i, next) => `export function f${i}(n: number): number { ${next === undefined ? "if (n > 1) throw new Error(\"e\"); return n" : `return ${next}(n)`} }` },
  "a refused type": { rest: ["export const f = (x: I0): number => x.n"], link: (i, next) => `export interface I${i} { readonly n: number; ${next === undefined ? "readonly s: symbol; get(this: Date): number" : `readonly next: ${next.replace("f", "I")}`} }` },
  "a type without an encoding": { rest: ["export function f(x: I0): number { if (x.n > 1) throw x; return x.n }"], link: (i, next) => `export interface I${i} { readonly n: number; ${next === undefined ? "readonly s: () => number" : `readonly next: ${next.replace("f", "I")}`} }` },
}

async function extracted(source: string): ReturnType<typeof extractProgram> {
  const dir = mkdtempSync(join(tmpdir(), "tslean-order-"))
  dirs.push(dir)
  writeFileSync(join(dir, "tsconfig.json"), programConfig({ compilerOptions: { target: "esnext", strict: true, module: "nodenext", moduleResolution: "nodenext", noEmit: true, types: [] }, include: ["./*.ts"] }))
  writeFileSync(join(dir, "index.ts"), source)
  return extractProgram(join(dir, "tsconfig.json"), { repoRoot: dir })
}

async function facts(source: string): Promise<unknown> {
  const { program, outcomes } = await extracted(source)
  const sorted = (lines: readonly string[]): readonly string[] => [...lines].sort()
  return {
    outcomes: sorted(outcomes.filter((o) => /^[vt]:/.test(o.decl)).map((o) => `${o.decl} ${o.status} ${o.codes.join()}`)),
    functions: sorted(program.modules.flatMap((m) => m.functions).map((fn) => `${fn.name} ${JSON.stringify([fn.effects, fn.throws])}`)),
    emitted: sorted([...translate(program.modules).declarations.values()].map((d) => `${d.id} ${d.status} ${"code" in d ? `${d.code} ${d.detail}` : ""}`)),
    said: sorted(program.diagnostics.map((d) => `${d.code} ${d.message}`)),
  }
}

it.each(Object.entries(CHAINS))("%s", async (_, { rest, link }) => {
  const links = range.map((i) => link(i, i === LAST ? undefined : `f${i + 1}`))
  const [callersLast, callersFirst] = [await facts([...rest, ...links.toReversed()].join("\n")), await facts([...rest, ...links].join("\n"))]
  expect(callersFirst).toEqual(callersLast)
}, 60_000)

/** The same over the documents, where the order of the functions is the order the rounds go in: which functions have the fact. */
const FACTS: Readonly<Record<string, readonly [chain: string, has: boolean, of: (program: TsirProgram) => readonly string[]]>> = {
  "exact results": ["an exact result", true, (p) => analyzeExactness(p).exactResults],
  "no exact results": ["an inexact result", false, (p) => analyzeExactness(p).exactResults],
  "fresh results": ["a fresh list", true, (p) => [...programFreshResults(p)]],
  "no fresh results": ["a list that is not fresh", false, (p) => [...programFreshResults(p)]],
  "writable results": ["a fresh list", true, (p) => [...programWritableResults(p)]],
  "no writable results": ["a sealed list", false, (p) => [...programWritableResults(p)]],
}
const links = (chain: string): readonly string[] => range.map((i) => CHAINS[chain]!.link(i, i === LAST ? undefined : `f${i + 1}`))
const ordered = (program: TsirProgram, names: readonly string[]): TsirProgram => ({
  ...program,
  modules: program.modules.map((m) => ({ ...m, functions: names.map((name) => m.functions.find((fn) => fn.name === name)!) })),
})
const NAMES = range.map((i) => `f${i}`)

it.each(Object.entries(FACTS))("%s", async (_, [chain, has, of]) => {
  const { program } = await extracted([V, ...links(chain)].join("\n"))
  for (const names of [NAMES, NAMES.toReversed()]) {
    expect(of(ordered(program, names)).filter((id) => /#f\d$/.test(id)).toSorted()).toEqual(has ? NAMES.map((name) => `v:index.ts#${name}`) : [])
  }
}, 60_000)

it("a local that takes another one in a loop, before that one takes what is not exact", async () => {
  const body = (rest: string): string => `${V}\nexport function f(o: V, n: number): number {\n  let a: V = { v: 1 }\n  let b: V = { v: 1 }\n  let c: V = { v: 1 }\n  for (let i = 0; i < n; i = i + 1) { a = b; b = c; ${rest} }\n  return Object.keys(a).length\n}`
  const { outcomes } = await extracted(body("c = o"))
  expect(outcomes.filter((o) => o.status === "refused").map((o) => [o.decl, ...o.codes])).toEqual([["v:index.ts#f", "TSL-E305"]])
  expect((await extracted(body(""))).outcomes.filter((o) => o.status === "refused")).toEqual([])
}, 60_000)
