import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { pathToFileURL } from "node:url"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import type { TsirModule } from "@ts-lean/tsir"
import { DEFAULT_LEAN_ROOT, namespacePrefix as prefixUnder } from "../src/lean-names.ts"
import { lineCommentText } from "../src/print.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { recordings } from "./support/recorded-tsir.ts"
import { numberTerm as num } from "./support/value-printer.ts"

const recorded = recordings(import.meta.url)

const namespacePrefix = (path: string): string => prefixUnder(path, DEFAULT_LEAN_ROOT)

/** T-P2-56: no extracted declaration reads module state that code the model
 * does not run can change, and none reads a value the program does not define.
 *
 * Found by the T-P2-50 review: a top-level statement that is not a declaration
 * (`W.A = 5` through an alias, `Object.defineProperty(G, …)`) was refused on
 * its own, unlocated, while the constants it writes and their readers stayed
 * extracted (`aliasTopVal`: Lean 1, Node 5); `declare const kdi = "q"` was a
 * program constant (Lean returned, Node throws `ReferenceError`). The same
 * held for every other piece of code the model does not carry: a refused
 * initializer (`const z = bump(P)`), a refused function anyone may call, a
 * class static block, a namespace body, `export default <expr>`, top-level
 * `await`, `using`, a decorator, and code in ANOTHER module that reaches the
 * state through a named, namespace, re-exported or dynamic import. Every
 * reader is now refused, located; what no such code reaches still extracts
 * and agrees with Node in the real Lean compiler. */

const DIR = "packages/front/test/fixtures/module-statements"
const UNIVERSAL = `${DIR}/universal`
const ANY_CODE = `${DIR}-any-code`
const PROXY = `${DIR}-proxy`

type Located = readonly [file: string, code: string, line: number, column: number]

async function fixture(dir: string, onlyModule?: string) {
  const { program, outcomes } = await recorded(`${dir}/tsconfig.json`, onlyModule === undefined ? {} : { onlyModule: `${dir}/${onlyModule}` })
  const moduleOf = (file: string): TsirModule => program.modules.find((m) => m.path === `${dir}/${file}`) as TsirModule
  const status = new Map(
    outcomes.filter((o) => o.decl.includes(`${dir}/`)).map((o) => [o.decl.slice(o.decl.indexOf(`${dir}/`) + dir.length + 1), { status: o.status, codes: o.codes }]),
  )
  const located = (codes: readonly string[]): Located[] =>
    (program.diagnostics as readonly { readonly code: string; readonly span: { readonly file: string; readonly line: number; readonly column: number } }[])
      .filter((d) => d.span.file.startsWith(`${dir}/`) && codes.includes(d.code))
      .map((d): Located => [d.span.file.slice(dir.length + 1), d.code, d.span.line, d.span.column])
      .sort((a, b) => a[0].localeCompare(b[0]) || a[2] - b[2] || a[3] - b[3] || a[1].localeCompare(b[1]))
  return { program, moduleOf, status, located }
}

/** `module-statements/pkgobj` with its package installed as `node_modules/tsl-box` in a temporary
 * directory: the outcome of each declaration of `input.ts` and Node's readers at 0. */
async function packageObjectFixture(): Promise<{ readonly status: Readonly<Record<string, string>>; readonly hVal: number; readonly vVal: number; readonly wVal: number }> {
  const source = join(REPO, DIR, "pkgobj")
  const dir = mkdtempSync(join(tmpdir(), "tsl-pkgobj-"))
  try {
    mkdirSync(join(dir, "node_modules/tsl-box"), { recursive: true })
    writeFileSync(join(dir, "node_modules/tsl-box/package.json"), JSON.stringify({ name: "tsl-box", version: "1.0.0", type: "module", types: "index.d.ts", main: "index.js" }))
    for (const file of ["index.d.ts", "index.js"]) writeFileSync(join(dir, "node_modules/tsl-box", file), readFileSync(join(source, file), "utf8"))
    for (const file of ["input.ts", "tsconfig.json"]) writeFileSync(join(dir, file), readFileSync(join(source, file), "utf8"))
    const { outcomes } = await recorded(join(dir, "tsconfig.json"), { root: dir })
    const status = Object.fromEntries(outcomes.map((o) => [o.decl.split("#")[1], `${o.status}:${o.codes.join("+")}`]))
    const js = (await import(pathToFileURL(join(dir, "input.ts")).href)) as Readonly<Record<"hVal" | "vVal" | "wVal", (n: number) => number>>
    return { status, hVal: js.hVal(0), vVal: js.vVal(0), wVal: js.wVal(0) }
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

/** Load the whole fixture program in Node, every module that writes first,
 * the way an application that imports them all runs it. */
async function node(file: string): Promise<Record<string, unknown>> {
  return (await import(pathToFileURL(join(REPO, DIR, file)).href)) as Record<string, unknown>
}

/** The readers the rule refuses, with the value Node computes at 0 and the
 * value the model computed from the initializers alone before T-P2-56. */
const READERS: readonly (readonly [file: string, fn: string, nodeAt0: number, modelAt0: number])[] = [
  ["alias.ts", "aliasTopVal", 5, 1], // `W.A = 5` through the alias `W = M`
  ["define.ts", "definedGetter", -1, 0], // `Object.defineProperty(G, "A", { get: () => "p" })`
  ["init.ts", "initVal", 3, 1], // `init()` writes `R.count`
  ["init.ts", "loopVal", 4, 1], // a top-level `for` loop
  ["paraminit.ts", "paramInitVal", 7, 1], // `const z = bump(P)`: a refused initializer
  ["classes.ts", "staticBlockVal", 6, 1], // a class `static {}` block
  ["classes.ts", "defaultVal", 8, 1], // `export default (DF.n = 8)`
  ["enums.ts", "nmVal", 3, 1], // a namespace body
  ["tla.ts", "taVal", 4, 1], // `await setup()` at top level
  ["victim.ts", "readV", 2, 1], // a named import, written in attacker.ts
  ["victim.ts", "readV2", 3, 1], // `import * as vic`, `vic.V2.n = 3`
  ["victim.ts", "readV3", 4, 1], // re-exported through hub.ts
  ["victim.ts", "readV4", 9, 1], // handed to `poke` (helper.ts) at top level
  ["dynvictim.ts", "readDV", 7, 1], // `await import("./dynvictim.ts")` in dyn.ts
  ["keys.ts", "constKeyVal", 1, 0], // a computed key `[KO.first]`, read at compile time
]

describe("module-level statements and ambient declarations (T-P2-56)", () => {
  it("refuses every declaration that unmodelled code can change and every reader, located", { timeout: 600000 }, async () => {
    const { program, status, located } = await fixture(DIR)
    // The refusal message names the reader by its source name (T-OUT-05: `idName`, not a slice of the id).
    const messages = (program.diagnostics as readonly { readonly code: string; readonly message: string }[]).filter((d) => d.code === "TSL-E217").map((d) => d.message)
    expect(messages.some((m) => m.endsWith(`: aliasTopVal uses v:${DIR}/alias.ts#M, and it is refused (TSL-E244)`))).toBe(true)
    const refused = [...status].filter(([, s]) => s.status === "refused").map(([id, s]) => [id, s.codes] as const).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    expect(refused).toEqual([
      // `W.A = 5` writes `M` through `W`
      ["alias.ts#M", ["TSL-E244"]],
      ["alias.ts#W", ["TSL-E244"]],
      ["alias.ts#aliasTopVal", ["TSL-E217"]],
      ["alias.ts#top-level@3", ["TSL-E242"]],
      // `declare const kdi = "q"`, `declare function hostF`: no value in the program
      ["ambient.ts#ambientFn", ["TSL-E217"]],
      ["ambient.ts#ambientVal", ["TSL-E217"]],
      ["ambient.ts#hostF", ["TSL-E243"]],
      ["ambient.ts#kdi", ["TSL-E243"]],
      // a `declare class` is a type (a class type is outside v0); `declare let` has no value;
      // a `declare enum`, `declare namespace` or `declare global` value does not resolve
      ["ambient2.ts#AC", ["TSL-E107"]],
      ["ambient2.ts#acVal", ["TSL-E213"]],
      ["ambient2.ts#aeVal", ["TSL-E213"]],
      ["ambient2.ts#al", ["TSL-E243"]],
      ["ambient2.ts#alVal", ["TSL-E217"]],
      ["ambient2.ts#anVal", ["TSL-E213"]],
      ["ambient2.ts#hostVal", ["TSL-E213"]],
      ["attacker.ts#top-level@6", ["TSL-E242"]],
      ["attacker.ts#top-level@7", ["TSL-E242"]],
      ["attacker.ts#top-level@8", ["TSL-E242"]],
      ["attacker.ts#top-level@9", ["TSL-E242"]],
      ["classes.ts#CS", ["TSL-E244"]],
      ["classes.ts#DF", ["TSL-E244"]],
      ["classes.ts#Holder", ["TSL-E121"]],
      ["classes.ts#default", ["TSL-E242"]],
      ["classes.ts#defaultVal", ["TSL-E217"]],
      ["classes.ts#staticBlockVal", ["TSL-E217"]],
      // a decorator runs at load (and may replace the class)
      ["decorated.ts#Tracked", ["TSL-E242"]],
      ["decorated.ts#seen", ["TSL-E244"]],
      ["decorated.ts#seenVal", ["TSL-E217"]],
      ["decorated.ts#track", ["TSL-E122"]],
      ["define.ts#G", ["TSL-E244"]],
      ["define.ts#definedGetter", ["TSL-E217"]],
      ["define.ts#top-level@2", ["TSL-E242"]],
      // `using` / `await using` dispose at the end of the module body
      ["disposal.ts#ares", ["TSL-E242"]],
      ["disposal.ts#log", ["TSL-E244"]],
      ["disposal.ts#logVal", ["TSL-E217"]],
      ["disposal.ts#res", ["TSL-E242"]],
      // a top-level `await` (T-P5-05: the async adapter refuses it, TSL-E406)
      ["dyn.ts#mod", ["TSL-E406"]],
      ["dyn.ts#top-level@3", ["TSL-E242"]],
      ["dynkey.ts#XS", ["TSL-E244"]],
      ["dynkey.ts#top-level@4", ["TSL-E242"]],
      ["dynkey.ts#xsVal", ["TSL-E217"]],
      ["dynvictim.ts#DV", ["TSL-E244"]],
      ["dynvictim.ts#readDV", ["TSL-E217"]],
      ["enums.ts#NM", ["TSL-E244"]],
      ["enums.ts#NS", ["TSL-E242"]],
      ["enums.ts#NW", ["TSL-E242"]],
      ["enums.ts#enumVal", ["TSL-E213"]],
      ["enums.ts#nmVal", ["TSL-E217"]],
      ["enums.ts#top-level@5", ["TSL-E242"]],
      // T-P6-09: the class (no fields) is admitted; its constructor, which returns another object, is refused.
      ["fresh.ts#B7.constructor", ["TSL-E121"]],
      ["fresh.ts#D7", ["TSL-E121"]],
      ["fresh.ts#F1", ["TSL-E244"]],
      ["fresh.ts#F11", ["TSL-E244"]],
      ["fresh.ts#F2", ["TSL-E244"]],
      ["fresh.ts#F3", ["TSL-E244"]],
      ["fresh.ts#F5", ["TSL-E244"]],
      ["fresh.ts#F6", ["TSL-E244"]],
      ["fresh.ts#F7", ["TSL-E244"]],
      ["fresh.ts#F8", ["TSL-E244"]],
      ["fresh.ts#F9", ["TSL-E244"]],
      // T-P6-09: the class (no fields) is admitted; its constructor, which returns another object, is refused.
      ["fresh.ts#K6.constructor", ["TSL-E121"]],
      ["fresh.ts#f11Val", ["TSL-E217"]],
      ["fresh.ts#f1Val", ["TSL-E217"]],
      ["fresh.ts#f2Val", ["TSL-E217"]],
      ["fresh.ts#f3Val", ["TSL-E217"]],
      ["fresh.ts#f5Val", ["TSL-E217"]],
      ["fresh.ts#f6Val", ["TSL-E217"]],
      ["fresh.ts#f7Val", ["TSL-E217"]],
      ["fresh.ts#f8Val", ["TSL-E217"]],
      ["fresh.ts#f9Val", ["TSL-E217"]],
      ["fresh.ts#top-level@10", ["TSL-E242"]],
      ["fresh.ts#top-level@13", ["TSL-E242"]],
      ["fresh.ts#top-level@19", ["TSL-E242"]],
      ["fresh.ts#top-level@23", ["TSL-E242"]],
      ["fresh.ts#top-level@28", ["TSL-E242"]],
      ["fresh.ts#top-level@31", ["TSL-E242"]],
      ["fresh.ts#top-level@34", ["TSL-E242"]],
      ["fresh.ts#top-level@38", ["TSL-E242"]],
      ["fresh.ts#top-level@42", ["TSL-E242"]],
      ["fresh.ts#top-level@7", ["TSL-E242"]],
      ["helper.ts#poke", ["TSL-E314"]],
      ["init.ts#L", ["TSL-E244"]],
      ["init.ts#R", ["TSL-E244"]],
      ["init.ts#init", ["TSL-E215"]],
      ["init.ts#initVal", ["TSL-E217"]],
      ["init.ts#loopVal", ["TSL-E217"]],
      ["init.ts#top-level@6", ["TSL-E242"]],
      ["init.ts#top-level@9", ["TSL-E242"]],
      // the enum `KE` and the `as const` object `KO` are written; their
      // computed-key readers leave no reference in the IR
      ["keys.ts#KO", ["TSL-E244"]],
      ["keys.ts#constKeyVal", ["TSL-E217"]],
      ["keys.ts#enumKeyVal", ["TSL-E217"]],
      ["keys.ts#top-level@12", ["TSL-E242"]],
      ["keys.ts#top-level@13", ["TSL-E242"]],
      ["keys.ts#top-level@14", ["TSL-E242"]],
      ["keys.ts#top-level@15", ["TSL-E242"]],
      // T-P0-69: COUNT is written; LOOKUP, read only for primitives, keeps its value
      ["lookup.ts#COUNT", ["TSL-E244"]],
      ["lookup.ts#top-level@6", ["TSL-E242"]],
      ["paraminit.ts#P", ["TSL-E244"]],
      ["paraminit.ts#Q", ["TSL-E244"]],
      ["paraminit.ts#R2", ["TSL-E244"]],
      ["paraminit.ts#bump", ["TSL-E314"]],
      ["paraminit.ts#g", ["TSL-E217"]],
      ["paraminit.ts#grow", ["TSL-E313"]],
      ["paraminit.ts#growVal", ["TSL-E217"]],
      ["paraminit.ts#paramInitVal", ["TSL-E217"]],
      ["paraminit.ts#s", ["TSL-E217"]],
      ["paraminit.ts#setIt", ["TSL-E215"]],
      ["paraminit.ts#setItVal", ["TSL-E217"]],
      ["paraminit.ts#z", ["TSL-E217"]],
      ["paraminit.ts#zVal", ["TSL-E217"]],
      ["resetter.ts#resetV5", ["TSL-E215"]],
      // `reset` is never called here: a client of the module may call it
      ["runtime.ts#RS", ["TSL-E244"]],
      ["runtime.ts#reset", ["TSL-E215"]],
      ["runtime.ts#rsVal", ["TSL-E217"]],
      ["tla.ts#TA", ["TSL-E244"]],
      ["tla.ts#setup", ["TSL-E215"]],
      ["tla.ts#taVal", ["TSL-E217"]],
      ["tla.ts#top-level@6", ["TSL-E242"]],
      ["victim.ts#V", ["TSL-E244"]],
      ["victim.ts#V2", ["TSL-E244"]],
      ["victim.ts#V3", ["TSL-E244"]],
      ["victim.ts#V4", ["TSL-E244"]],
      ["victim.ts#V5", ["TSL-E244"]],
      ["victim.ts#readV", ["TSL-E217"]],
      ["victim.ts#readV2", ["TSL-E217"]],
      ["victim.ts#readV3", ["TSL-E217"]],
      ["victim.ts#readV4", ["TSL-E217"]],
      ["victim.ts#readV5", ["TSL-E217"]],
    ])
    // Every refusal of the rule carries its location: the statement (E242),
    // the ambient declaration (E243), the written state (E244) and each
    // reader (E217) — the enum `KE` included, which is a type, not a value.
    expect(located(["TSL-E242", "TSL-E243", "TSL-E244", "TSL-E217"])).toEqual([
      ["alias.ts", "TSL-E244", 1, 1],
      ["alias.ts", "TSL-E244", 2, 1],
      ["alias.ts", "TSL-E242", 3, 1],
      ["alias.ts", "TSL-E217", 4, 28],
      ["ambient.ts", "TSL-E243", 1, 1],
      ["ambient.ts", "TSL-E217", 2, 27],
      ["ambient.ts", "TSL-E243", 3, 1],
      ["ambient.ts", "TSL-E217", 4, 26],
      ["ambient2.ts", "TSL-E243", 19, 1],
      ["ambient2.ts", "TSL-E217", 20, 22],
      ["attacker.ts", "TSL-E242", 6, 1],
      ["attacker.ts", "TSL-E242", 7, 1],
      ["attacker.ts", "TSL-E242", 8, 1],
      ["attacker.ts", "TSL-E242", 9, 1],
      ["classes.ts", "TSL-E244", 1, 1],
      ["classes.ts", "TSL-E217", 7, 31],
      ["classes.ts", "TSL-E244", 8, 1],
      ["classes.ts", "TSL-E242", 9, 1],
      ["classes.ts", "TSL-E217", 10, 27],
      ["decorated.ts", "TSL-E244", 2, 1],
      ["decorated.ts", "TSL-E242", 7, 1],
      ["decorated.ts", "TSL-E217", 14, 24],
      ["define.ts", "TSL-E244", 1, 1],
      ["define.ts", "TSL-E242", 2, 1],
      ["define.ts", "TSL-E217", 3, 30],
      ["disposal.ts", "TSL-E244", 2, 1],
      ["disposal.ts", "TSL-E242", 3, 1],
      ["disposal.ts", "TSL-E242", 4, 1],
      ["disposal.ts", "TSL-E217", 5, 23],
      ["dyn.ts", "TSL-E242", 3, 2],
      ["dynkey.ts", "TSL-E244", 2, 1],
      ["dynkey.ts", "TSL-E242", 4, 1],
      ["dynkey.ts", "TSL-E217", 5, 22],
      ["dynvictim.ts", "TSL-E244", 1, 1],
      ["dynvictim.ts", "TSL-E217", 2, 23],
      ["enums.ts", "TSL-E242", 5, 2],
      ["enums.ts", "TSL-E242", 8, 1],
      ["enums.ts", "TSL-E244", 12, 1],
      ["enums.ts", "TSL-E242", 13, 1],
      ["enums.ts", "TSL-E217", 16, 22],
      ["fresh.ts", "TSL-E244", 6, 1],
      ["fresh.ts", "TSL-E242", 7, 1],
      ["fresh.ts", "TSL-E217", 8, 22],
      ["fresh.ts", "TSL-E244", 9, 1],
      ["fresh.ts", "TSL-E242", 10, 1],
      ["fresh.ts", "TSL-E217", 11, 22],
      ["fresh.ts", "TSL-E244", 12, 1],
      ["fresh.ts", "TSL-E242", 13, 1],
      ["fresh.ts", "TSL-E217", 14, 22],
      ["fresh.ts", "TSL-E244", 18, 1],
      ["fresh.ts", "TSL-E242", 19, 1],
      ["fresh.ts", "TSL-E217", 20, 22],
      ["fresh.ts", "TSL-E244", 21, 1],
      ["fresh.ts", "TSL-E242", 23, 1],
      ["fresh.ts", "TSL-E217", 24, 22],
      ["fresh.ts", "TSL-E244", 25, 1],
      ["fresh.ts", "TSL-E242", 28, 1],
      ["fresh.ts", "TSL-E217", 29, 22],
      ["fresh.ts", "TSL-E244", 30, 1],
      ["fresh.ts", "TSL-E242", 31, 1],
      ["fresh.ts", "TSL-E217", 32, 22],
      ["fresh.ts", "TSL-E244", 33, 1],
      ["fresh.ts", "TSL-E242", 34, 1],
      ["fresh.ts", "TSL-E217", 35, 22],
      ["fresh.ts", "TSL-E242", 38, 1],
      ["fresh.ts", "TSL-E244", 41, 1],
      ["fresh.ts", "TSL-E242", 42, 1],
      ["fresh.ts", "TSL-E217", 43, 23],
      ["init.ts", "TSL-E244", 2, 1],
      ["init.ts", "TSL-E242", 6, 1],
      ["init.ts", "TSL-E217", 7, 24],
      ["init.ts", "TSL-E244", 8, 1],
      ["init.ts", "TSL-E242", 9, 1],
      ["init.ts", "TSL-E217", 10, 24],
      ["keys.ts", "TSL-E244", 7, 1],
      ["keys.ts", "TSL-E244", 11, 1],
      ["keys.ts", "TSL-E242", 12, 2],
      ["keys.ts", "TSL-E242", 13, 2],
      ["keys.ts", "TSL-E242", 14, 2],
      ["keys.ts", "TSL-E242", 15, 2],
      ["keys.ts", "TSL-E217", 16, 27],
      ["keys.ts", "TSL-E217", 20, 28],
      ["lookup.ts", "TSL-E244", 5, 1],
      ["lookup.ts", "TSL-E242", 6, 1],
      ["paraminit.ts", "TSL-E244", 1, 1],
      ["paraminit.ts", "TSL-E217", 6, 1],
      ["paraminit.ts", "TSL-E217", 7, 21],
      ["paraminit.ts", "TSL-E217", 8, 29],
      ["paraminit.ts", "TSL-E244", 9, 1],
      ["paraminit.ts", "TSL-E217", 14, 1],
      ["paraminit.ts", "TSL-E217", 15, 24],
      ["paraminit.ts", "TSL-E244", 16, 1],
      ["paraminit.ts", "TSL-E217", 21, 1],
      ["paraminit.ts", "TSL-E217", 22, 25],
      ["runtime.ts", "TSL-E244", 3, 1],
      ["runtime.ts", "TSL-E217", 7, 22],
      ["tla.ts", "TSL-E244", 2, 1],
      ["tla.ts", "TSL-E242", 6, 1],
      ["tla.ts", "TSL-E217", 7, 22],
      ["victim.ts", "TSL-E244", 3, 1],
      ["victim.ts", "TSL-E217", 4, 22],
      ["victim.ts", "TSL-E244", 5, 1],
      ["victim.ts", "TSL-E217", 6, 23],
      ["victim.ts", "TSL-E244", 7, 1],
      ["victim.ts", "TSL-E217", 8, 23],
      ["victim.ts", "TSL-E244", 9, 1],
      ["victim.ts", "TSL-E217", 10, 23],
      ["victim.ts", "TSL-E244", 16, 1],
      ["victim.ts", "TSL-E217", 17, 23],
    ])
  })

  it("guards real divergences: Node reads the changed state (or throws) where the model read the initializers", async () => {
    // The modules that write run first, as in an application importing them all.
    for (const writer of ["attacker.ts", "dyn.ts"]) await node(writer)
    for (const [file, fn, nodeAt0, modelAt0] of READERS) {
      const value = ((await node(file))[fn] as (n: number) => number)(0)
      expect(value, `${file}#${fn}`).toBe(nodeAt0)
      expect(value, `${file}#${fn}`).not.toBe(modelAt0)
    }
    // A client calling the refused `reset` changes what `rsVal` returns.
    const runtime = await node("runtime.ts")
    expect((runtime["rsVal"] as (n: number) => number)(0)).toBe(1)
    ;(runtime["reset"] as () => void)()
    expect((runtime["rsVal"] as (n: number) => number)(0)).toBe(0)
    // An ambient constant is defined by nothing: Node throws.
    const ambient = await node("ambient.ts")
    expect(() => (ambient["ambientVal"] as (n: number) => number)(0)).toThrow(ReferenceError)
  })

  it("keeps what no unmodelled code reaches, and it agrees with Node in the real Lean compiler", { timeout: 600000 }, async () => {
    const { moduleOf, status } = await fixture(DIR)
    const rows = [["clean.ts", "cleanVal"], ["victim.ts", "readU"], ["enums.ts", "nsVal"], ["fresh.ts", "f10Val"], ["lookup.ts", "lookupVal"]] as const
    for (const [file, fn] of rows) expect(status.get(`${file}#${fn}`), fn).toEqual({ status: "extracted", codes: [] })
    for (const writer of ["attacker.ts", "dyn.ts"]) await node(writer)
    const guards: string[] = []
    for (const [file, fn] of rows) {
      const js = (await node(file))[fn] as (n: number) => number
      for (const n of [0, 1, 2]) {
        guards.push(`-- ${lineCommentText(`${file}#${fn}(${n})`)} — Node: ${js(n)}\n#guard (match (${namespacePrefix(`${DIR}/${file}`)}.${fn} (ε := Empty) ${num(n)}).run with | some (.ok v) => decide (v = ${num(js(n))}) | _ => false)`)
      }
    }
    const modules = rows.map(([file]) => moduleOf(file))
    const emitted = modules.flatMap((m) => moduleText(m)).join("\n")
    const result = await lean(`${HEADER(modules)}\n${emitted}\n${guards.join("\n")}\n`)
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
  })

  it("refuses the same way when the census lowers one module (the writers in other modules are scanned from source)", async () => {
    const { status } = await fixture(DIR, "victim.ts")
    expect(status.get("victim.ts#readV")).toEqual({ status: "refused", codes: ["TSL-E217"] })
    expect(status.get("victim.ts#V4")).toEqual({ status: "refused", codes: ["TSL-E244"] })
    expect(status.get("victim.ts#readU")).toEqual({ status: "extracted", codes: [] })
  })

  it("counts a write through an object that only looks fresh, through a computed mutating key, and by a function of another module (review of T-P2-56)", { timeout: 600000 }, async () => {
    // Found by the T-P2-56 review (real Lean vs fresh Node, every row wrong
    // before): the exemption for "one level into an object the code
    // allocates" trusted an element of a container built from module state
    // (`[F1]`, `new Map([["k", F2]])`, `concat`, `find`, `Array.from`), a
    // `new` that returns an existing object (`Proxy`, `Object`, a constructor
    // with `return`) and `this` of a derived constructor whose base returns
    // one; `XS[PUSH](4)` wrote through a computed key unseen.
    const rows: readonly (readonly [file: string, fn: string, nodeAt0: number, modelAt0: number])[] = [
      ["fresh.ts", "f1Val", 2, 1],
      ["fresh.ts", "f2Val", 3, 1],
      ["fresh.ts", "f3Val", 4, 1],
      ["fresh.ts", "f5Val", 6, 1],
      ["fresh.ts", "f6Val", 7, 1],
      ["fresh.ts", "f7Val", 8, 1],
      ["fresh.ts", "f8Val", 9, 1],
      ["fresh.ts", "f9Val", 10, 1],
      ["fresh.ts", "f11Val", 11, 1],
      ["dynkey.ts", "xsVal", 2, 1],
    ]
    const { status } = await fixture(DIR)
    for (const [file, fn, nodeAt0, modelAt0] of rows) {
      const value = ((await node(file))[fn] as (n: number) => number)(0)
      expect([value, value === modelAt0], `${file}#${fn}`).toEqual([nodeAt0, false])
      expect(status.get(`${file}#${fn}`), `${file}#${fn}`).toEqual({ status: "refused", codes: ["TSL-E217"] })
    }
    // A key that nobody knows wrote it too; it refuses the state of its whole program, so it has one of its own (T-P6-461).
    const anyCode = await fixture(ANY_CODE)
    const ysVal = ((await import(pathToFileURL(join(REPO, ANY_CODE, "dynkey.ts")).href)) as Record<string, (n: number) => number>)["ysVal"]!
    expect(ysVal(0)).toBe(2)
    expect(Object.fromEntries([...anyCode.status].map(([decl, { codes }]) => [decl, codes]))).toEqual({
      "dynkey.ts#YS": ["TSL-E244"],
      "dynkey.ts#KEY": [],
      "dynkey.ts#ysVal": ["TSL-E217"],
      "dynkey.ts#top-level@5": ["TSL-E242"],
    })
    expect(anyCode.located(["TSL-E217", "TSL-E242", "TSL-E244"])).toEqual([["dynkey.ts", "TSL-E244", 3, 1], ["dynkey.ts", "TSL-E242", 5, 2], ["dynkey.ts", "TSL-E217", 6, 22]])
    // And a write through a Proxy, for the same reason (T-P6-497).
    const proxy = await fixture(PROXY)
    const f4Val = ((await import(pathToFileURL(join(REPO, PROXY, "proxy.ts")).href)) as Record<string, (n: number) => number>)["f4Val"]!
    expect(f4Val(0)).toBe(5)
    expect(Object.fromEntries([...proxy.status].map(([decl, { codes }]) => [decl, codes]))).toEqual({
      "proxy.ts#F4": ["TSL-E244"],
      "proxy.ts#f4Val": ["TSL-E217"],
      "proxy.ts#top-level@4": ["TSL-E242"],
    })
    expect(proxy.located(["TSL-E217", "TSL-E242", "TSL-E244"])).toEqual([["proxy.ts", "TSL-E244", 3, 1], ["proxy.ts", "TSL-E242", 4, 1], ["proxy.ts", "TSL-E217", 5, 22]])
    // Writes one level into objects the code allocates change no module state.
    expect(status.get("fresh.ts#F10")).toEqual({ status: "extracted", codes: [] })
    expect(status.get("fresh.ts#f10Val")).toEqual({ status: "extracted", codes: [] })
    // A client calling `resetV5` (another module's refused function) changes `readV5`.
    const victim = await node("victim.ts")
    expect((victim["readV5"] as (n: number) => number)(0)).toBe(1)
    ;((await node("resetter.ts"))["resetV5"] as () => void)()
    expect((victim["readV5"] as (n: number) => number)(0)).toBe(0)
    expect(status.get("victim.ts#readV5")).toEqual({ status: "refused", codes: ["TSL-E217"] })
    // The census of victim.ts alone agrees: the other modules' functions are
    // code it does not lower, scanned as unmodelled.
    const census = await fixture(DIR, "victim.ts")
    expect(census.status.get("victim.ts#readV5")).toEqual({ status: "refused", codes: ["TSL-E217"] })
    expect(census.status.get("victim.ts#V5")).toEqual({ status: "refused", codes: ["TSL-E244"] })
    expect(census.status.get("victim.ts#readU")).toEqual({ status: "extracted", codes: [] })
  })

  it("lets code built at run time through any route reach every declaration (review of T-P2-56)", async () => {
    // `Reflect.construct(Function, …)`, `globalThis.eval(…)`, a function's
    // `constructor`, and a computed key of the global object: none names the
    // state, each can import and write it.
    for (const route of ["reflect", "global", "ctor", "dynkey"]) {
      const { status } = await fixture(`${DIR}/codegen/${route}`)
      expect(status.get("code.ts#S"), route).toEqual({ status: "refused", codes: ["TSL-E244"] })
      expect(status.get("code.ts#readS"), route).toEqual({ status: "refused", codes: ["TSL-E217"] })
    }
  })

  it("lets `eval` reach every declaration, while a primitive constant cannot be written", async () => {
    const { status, located } = await fixture(UNIVERSAL)
    expect(status.get("state.ts#S")).toEqual({ status: "refused", codes: ["TSL-E244"] })
    expect(status.get("state.ts#readS")).toEqual({ status: "refused", codes: ["TSL-E217"] })
    expect(status.get("state.ts#LIMIT")).toEqual({ status: "extracted", codes: [] })
    expect(status.get("state.ts#readLimit")).toEqual({ status: "extracted", codes: [] })
    expect(located(["TSL-E242", "TSL-E244"])).toEqual([
      ["evaluator.ts", "TSL-E242", 3, 1],
      ["state.ts", "TSL-E244", 1, 1],
    ])
  })

  it("taints only what the writing code can hand to a write: a lookup table read only for primitives stays extracted and agrees with Node in the real Lean compiler (T-P0-69)", { timeout: 600000 }, async () => {
    // Found by the T-P2-56 review on qadi core: read-only `Record<Tag, true>`
    // tables were refused because a refused Effect initializer that read them
    // wrote something else (a local `Ref`, a cache entry).
    const dir = `${DIR}/tables`
    const { moduleOf, status } = await fixture(dir)
    expect(status.get("tables.ts#TABLE")).toEqual({ status: "extracted", codes: [] })
    expect(status.get("tables.ts#tableVal")).toEqual({ status: "extracted", codes: [] })
    // A list of numbers that is only read stays (T-P6-321).
    expect([status.get("tables.ts#T_ARR"), status.get("tables.ts#arrVal")]).toEqual([{ status: "extracted", codes: [] }, { status: "extracted", codes: [] }])
    // A bare lib global function is a callee user code cannot substitute (realm assumption, EL-COMP-007 §10).
    expect([status.get("tables.ts#T_STR"), status.get("tables.ts#strVal")]).toEqual([{ status: "extracted", codes: [] }, { status: "extracted", codes: [] }])
    // A member of a package namespace import is a callee user code cannot substitute (EL-COMP-007 §9).
    expect([status.get("pkg.ts#PTABLE"), status.get("pkg.ts#ptableVal")]).toEqual([{ status: "extracted", codes: [] }, { status: "extracted", codes: [] }])
    expect([status.get("pkg.ts#PSINK"), status.get("pkg.ts#psinkVal")]).toEqual([{ status: "refused", codes: ["TSL-E244"] }, { status: "refused", codes: ["TSL-E217"] }])
    const pkg = (await import(pathToFileURL(join(REPO, dir, "pkg.ts")).href)) as Record<string, (n: number) => number>
    expect([pkg.ptableVal!(0), pkg.psinkVal!(0)]).toEqual([2, 4])
    // Every table some code can hand to a write stays refused, and so does its reader (Node differs from the initializer).
    for (const [table, reader] of [["SINK", "sinkVal"], ["T_ARG", "argVal"], ["T_CB", "cbVal"], ["T_NEST", "nestVal"], ["T_W", "wVal"], ["T_C", "cVal"], ["T_D", "dVal"], ["T_P", "pVal"], ["T_DEL", "delVal"], ["T_F", "fVal"], ["T_R", "rVal"], ["T_O", "oVal"], ["T_ANY", "anyVal"], ["T_AR", "arVal"], ["T_MP", "mpVal"], ["T_KEY", "keyVal"], ["T_EH", "ehVal"], ["T_DS", "dsVal"]] as const) {
      expect(status.get(`tables.ts#${table}`), table).toEqual({ status: "refused", codes: ["TSL-E244"] })
      expect(status.get(`tables.ts#${reader}`), reader).toEqual({ status: "refused", codes: ["TSL-E217"] })
    }
    // Another name of a written table is refused with the table itself.
    for (const name of ["T_SRC", "T_AL", "alVal"]) expect(status.get(`tables.ts#${name}`), name).toEqual({ status: "refused", codes: [name === "T_SRC" ? "TSL-E244" : "TSL-E217"] })
    await import(pathToFileURL(join(REPO, dir, "ns.ts")).href)
    const js = (await import(pathToFileURL(join(REPO, dir, "tables.ts")).href)) as Record<string, (n: number) => number>
    const diverging = ["sinkVal", "argVal", "cbVal", "nestVal", "wVal", "cVal", "dVal", "pVal", "delVal", "fVal", "rVal", "oVal", "fnVal", "mdVal", "alVal", "anyVal", "arVal", "mpVal", "ehVal", "dsVal"]
    expect(diverging.map((fn) => js[fn]!(0))).toEqual([55, 5, 6, 9, 7, 8, 8, 2, 0, 3, 4, 3, 2, 3, 12, 11, 2, 3, 5, 9])
    // T_KEY (a table used as a key) is refused conservatively: Node keeps its initializer.
    expect(js.keyVal!(0)).toBe(1)
    // A table holding a function or a method is refused by the lowering today (TSL-E211, TSL-E214), and so are its readers.
    expect([status.get("tables.ts#T_FN"), status.get("tables.ts#T_MD")]).toEqual([{ status: "refused", codes: ["TSL-E211"] }, { status: "refused", codes: ["TSL-E214"] }])
    expect([status.get("tables.ts#fnVal"), status.get("tables.ts#mdVal")]).toEqual([{ status: "refused", codes: ["TSL-E217"] }, { status: "refused", codes: ["TSL-E217"] }])
    // A namespace object used as a value (ns.ts) hands every declaration of its module to the code.
    const nsv = (await import(pathToFileURL(join(REPO, dir, "nsvictim.ts")).href)) as Record<string, (n: number) => number>
    const nsv2 = (await import(pathToFileURL(join(REPO, dir, "nsvictim2.ts")).href)) as Record<string, (n: number) => number>
    expect([nsv.nsVal!(0), nsv2.ns2Val!(0)]).toEqual([4, 5])
    for (const [file, table, reader] of [["nsvictim.ts", "T_NS", "nsVal"], ["nsvictim2.ts", "T_NS2", "ns2Val"]] as const) {
      expect(status.get(`${file}#${table}`), table).toEqual({ status: "refused", codes: ["TSL-E244"] })
      expect(status.get(`${file}#${reader}`), reader).toEqual({ status: "refused", codes: ["TSL-E217"] })
    }
    // A member of a package export OBJECT (not a namespace) is user-assignable: `pkgobj` stays refused (Node: hVal(0) = 2).
    const pkgobj = await packageObjectFixture()
    expect([pkgobj.status.T_H, pkgobj.status.hVal]).toEqual(["refused:TSL-E244", "refused:TSL-E217"])
    expect(pkgobj.hVal).toBe(2)
    // A package function handed an object holding a method next to the table calls it with the table (bare and namespace-member form).
    expect([pkgobj.status.T_V, pkgobj.status.vVal, pkgobj.status.T_W, pkgobj.status.wVal]).toEqual(["refused:TSL-E244", "refused:TSL-E217", "refused:TSL-E244", "refused:TSL-E217"])
    expect([pkgobj.vVal, pkgobj.wVal]).toEqual([2, 2])
    const module = moduleOf("tables.ts")
    const guards = ["tableVal", "arrVal"].flatMap((fn) => [0, 1, 2].map((n) => `-- ${lineCommentText(`tables.ts#${fn}(${n})`)} — Node: ${js[fn]!(n)}\n#guard (match (${namespacePrefix(`${dir}/tables.ts`)}.${fn} (ε := Empty) ${num(n)}).run with | some (.ok v) => decide (v = ${num(js[fn]!(n))}) | _ => false)`))
    const result = await lean(`${HEADER([module])}\n${moduleText(module).join("\n")}\n${guards.join("\n")}\n`)
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
  })
})
