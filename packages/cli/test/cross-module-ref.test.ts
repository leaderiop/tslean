import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { pathToFileURL } from "node:url"
import { processToolchain, resolveLake } from "../src/lean/index.ts"
import { afterAll, describe, expect, it } from "vitest"
import type { TsirModule, TsirTypeDecl } from "@ts-lean/tsir"
import type { ModuleSourceMap } from "@ts-lean/translate"
import { ProjectRefused } from "../src/corpus.ts"
import { leanCorpusFiles } from "../src/pipeline/translation.ts"
import type { ProjectLayout } from "../src/pipeline/layout.ts"
import { indexMaps, locateLean } from "../src/pipeline/locate.ts"
import { expectRejected } from "../../translate/test/support/rejected.ts"
import { numberTerm } from "../../translate/test/support/scalar-terms.ts"
import { ENDS, thrownTest } from "../../translate/test/support/value-printer.ts"
import { runCommand } from "../../../tests/support/run-command.mjs"
import { jsonFrom } from "../../../tests/support/command-file.ts"
import { sharedLean } from "../../../tests/support/shared-lean.mjs"

await sharedLean("TsLean", "TsLeanJudge")

/* T-P2-55: `ts-lean verify --project` on projects whose modules refer to one
 * another. Before, a reference to another module's constant was emitted as
 * the bare name and that module was not imported (only calls were
 * followed): `Unknown identifier` when the name resolved to nothing, and —
 * silently — the wrong constant when the referring module declared one of
 * the same name (`def OTHER := LIMIT` was b.ts's 3 where JavaScript gives
 * a.ts's 64; verify passed every step). Each answer here is the Lean
 * model's, evaluated in the generated workspace, against a FRESH Node run
 * of the same sources. */

const REPO = resolve(import.meta.dirname, "../../..")
const CLI = join(REPO, "packages/cli/src/main.ts")
const ENV = (globalThis as unknown as { readonly process: { readonly env: Readonly<Record<string, string | undefined>> } }).process.env

const runCli = (args: readonly string[]) => runCommand(ENV.NODE_BINARY ?? "node", ["--experimental-strip-types", CLI, ...args], { cwd: REPO })

const scratch: string[] = []
function tempDir(prefix: string): string {
  const dir = mkdtempSync(join(tmpdir(), prefix))
  scratch.push(dir)
  return dir
}
afterAll(() => {
  for (const d of scratch) rmSync(d, { recursive: true, force: true })
})

/** A throwaway project whose imports name the `.ts` files, so Node runs the
 * very sources the front-end extracts. */
function tsProject(files: Readonly<Record<string, string>>): string {
  const dir = tempDir("tsl-xmod-project-")
  writeFileSync(join(dir, "tsconfig.json"), JSON.stringify({ compilerOptions: { target: "esnext", strict: true, module: "esnext", moduleResolution: "bundler", noEmit: true, allowImportingTsExtensions: true }, include: ["./**/*.ts"] }))
  for (const [name, text] of Object.entries(files)) {
    mkdirSync(join(dir, name, ".."), { recursive: true })
    writeFileSync(join(dir, name), text)
  }
  return dir
}

type Report = {
  verdict: string
  declarations: { id: string; extraction: { status: string }; translation: { status: string; codes: string[]; lean: string | null }; build: string; deps: string[] }[]
}

function verify(project: string): { readonly r: ReturnType<typeof runCli>; readonly ws: string; readonly report: Report } {
  const out = tempDir("tsl-xmod-out-")
  const ws = join(out, "ws")
  const r = runCli(["verify", "--project", join(project, "tsconfig.json"), "--workspace", ws, "--report", join(out, "r.json")])
  return { r, ws, report: jsonFrom<Report>(r, join(out, "r.json")) }
}

/** `lake env lean` on `text` in the generated workspace: exit status and output. */
function leanIn(ws: string, text: string): { readonly status: number | null; readonly output: string } {
  const run = processToolchain(resolveLake(), { timeoutMs: 300000 }).elaborate(ws, { name: "Probe", file: "Probe.lean", text })
  const rows = [...run.diagnostics.map((d) => `${d.file}:${d.line}:${d.column}: ${d.severity}: ${d.message}`), ...run.lines]
  const output = rows.length === 0 ? "" : `${rows.join("\n")}\n`
  return { status: run.exit, output }
}

/** One value to compare: a constant, or a function applied to numbers. */
interface Probe {
  readonly file: string
  readonly name: string
  readonly args?: readonly number[]
  /** The function is generic in its error type (`(ε := Empty)`). */
  readonly generic?: boolean
}

async function nodeValue(project: string, p: Probe): Promise<{ readonly value: number } | { readonly thrown: unknown }> {
  const exports = (await import(pathToFileURL(join(project, p.file)).href)) as Record<string, unknown>
  const value = exports[p.name]
  if (p.args === undefined) return { value: value as number }
  try {
    return { value: (value as (...xs: number[]) => number)(...p.args) }
  } catch (thrown) {
    return { thrown }
  }
}

const leanName = (p: Probe): string => `TsLeanProject.${p.file.replace(/\.ts$/, "").split("/").map((s) => s.charAt(0).toUpperCase() + s.slice(1)).join(".")}.${p.name}`

/** A `#guard` per probe that holds exactly when Lean computes Node's answer;
 * returns the Node answers too. */
async function guards(project: string, probes: readonly Probe[]): Promise<{ readonly lines: readonly string[]; readonly node: readonly (number | { readonly throws: unknown })[] }> {
  const lines: string[] = []
  const node: (number | { readonly throws: unknown })[] = []
  for (const p of probes) {
    const v = await nodeValue(project, p)
    node.push("thrown" in v ? { throws: v.thrown } : v.value)
    if (p.args === undefined) {
      lines.push(`#guard ${leanName(p)} == ${numberTerm("value" in v ? v.value : undefined)}`)
      continue
    }
    const call = `(${leanName(p)}${p.generic === false ? "" : " (ε := Empty)"}${p.args.map((a) => ` ${numberTerm(a)}`).join("")})`
    const ok = "thrown" in v ? `| ${ENDS.throws(thrownTest(v.thrown, null))}` : `| some (.ok v) => decide (v = ${numberTerm(v.value)})`
    lines.push(`#guard (match ${call}.run with ${ok} | _ => false)`)
  }
  return { lines, node }
}

const importsOf = (probes: readonly Probe[]): string => [...new Set(probes.map((p) => `import ${leanName(p).slice(0, leanName(p).lastIndexOf("."))}`))].join("\n")

describe("ts-lean verify --project: references across modules (T-P2-55)", () => {
  it("the silent case: b.ts's own LIMIT never stands for a.ts's — Node and Lean agree (64, 65), OTHER is a.ts's LIMIT in the kernel", async () => {
    const project = tsProject({
      "a.ts": "export const LIMIT = 64\n",
      "b.ts": 'import { LIMIT as A_LIMIT } from "./a.ts"\nexport const LIMIT = 3\nexport function useA(n: number): number { return n + A_LIMIT }\nexport const OTHER = A_LIMIT\n',
    })
    const { r, ws, report } = verify(project)
    expect(r.code, `${r.stdout}${r.stderr}`).toBe(0)
    for (const s of ["extract", "translate", "build", "audit", "theorems"]) expect(r.stdout).toMatch(new RegExp(`verify: ${s}: pass`))
    expect(report.declarations.map((d) => [d.id, d.translation.status, d.build])).toEqual([
      ["v:a.ts#LIMIT", "translated", "built"],
      ["v:b.ts#LIMIT", "translated", "built"],
      ["v:b.ts#OTHER", "translated", "built"],
      ["v:b.ts#useA", "translated", "built"],
    ])
    const probes: Probe[] = [{ file: "b.ts", name: "OTHER" }, { file: "b.ts", name: "useA", args: [1] }, { file: "b.ts", name: "LIMIT" }]
    const { lines, node } = await guards(project, probes)
    expect(node).toEqual([64, 65, 3])
    // The Lean model computes Node's answers (before: OTHER = 3, useA 1 = 4).
    const values = leanIn(ws, `${importsOf(probes)}\n${lines.join("\n")}\n#eval ${leanName(probes[0]!)}\n`)
    expect(values.output).toBe("TsLean.JsNum.int 64\n")
    expect(values.status).toBe(0)
    const kernel = ["example : TsLeanProject.B.OTHER = TsLeanProject.A.LIMIT := rfl", "example : TsLeanProject.B.OTHER ≠ TsLeanProject.B.LIMIT := by decide"]
    const ok = leanIn(ws, `${importsOf(probes)}\n${kernel.join("\n")}\n`)
    expect(ok.output).not.toContain("error")
    expect(ok.status).toBe(0)
    const lean = readFileSync(join(ws, "TsLeanProject/B.lean"), "utf8")
    expect(lean).toContain("import TsLeanProject.A\n")
    expect(lean).toContain("def OTHER : TsLean.JsNum := TsLeanProject.A.LIMIT\n")
    expect(lean).toContain("let add_1 ← TsLean.JsNum.add n TsLeanProject.A.LIMIT\n")
    // Control: the probe does reject the answer the bare name gave.
    const wrong = leanIn(ws, `${importsOf(probes)}\nexample : TsLeanProject.B.OTHER = TsLeanProject.B.LIMIT := rfl\n`)
    expectRejected(wrong, "Type mismatch", { times: 1 })
  }, 900000)

  it("the loud case: a constant read from another module elaborates (it was `Unknown identifier`), every step passes, Node and Lean agree", async () => {
    const project = tsProject({
      "a.ts": "export const LIMIT = 64\nexport function twice(n: number): number { return n * 2 }\n",
      "b.ts": 'import { LIMIT, twice } from "./a.ts"\nconst LOCAL = 3\nexport const SAME = LOCAL\nexport const OTHER = LIMIT\nexport function useConst(n: number): number { return n + LIMIT }\nexport function useCall(n: number): number { return twice(n) }\n',
    })
    const { r, ws, report } = verify(project)
    expect(r.code, `${r.stdout}${r.stderr}`).toBe(0)
    for (const s of ["extract", "translate", "build", "audit", "theorems"]) expect(r.stdout).toMatch(new RegExp(`verify: ${s}: pass`))
    expect(report.declarations.every((d) => d.translation.status === "translated" && d.build === "built")).toBe(true)
    expect(report.declarations).toHaveLength(7)
    const probes: Probe[] = [{ file: "b.ts", name: "SAME" }, { file: "b.ts", name: "OTHER" }, { file: "b.ts", name: "useConst", args: [1] }, { file: "b.ts", name: "useCall", args: [5] }]
    const { lines, node } = await guards(project, probes)
    expect(node).toEqual([3, 64, 65, 10])
    const ok = leanIn(ws, `${importsOf(probes)}\n${lines.join("\n")}\n`)
    expect(ok.output).not.toContain("error")
    expect(ok.status).toBe(0)
  }, 900000)

  it("shadowed callees and a nested module: another module's function, a function value and a constant read from under another module's namespace", async () => {
    const project = tsProject({
      "a.ts": 'export const LIMIT = 64\nexport function twice(n: number): number { return n * 2 }\nexport function checked(n: number): number {\n  if (n < 0) {\n    throw "negative"\n  }\n  return n\n}\nexport function seven(): number { return 7 }\n',
      "b.ts": 'import { checked, seven, twice as aTwice } from "./a.ts"\nexport const LIMIT = 3\nexport function twice(n: number): number { return n * 3 }\nexport function viaA(n: number): number { return aTwice(n) }\nexport function viaB(n: number): number { return twice(n) }\nexport function useChecked(n: number): number { return checked(n) + 1 }\nfunction callThunk(f: () => number): number { return f() }\nexport function useSeven(): number { return callThunk(seven) }\n',
      // a/inner.ts lives in namespace TsLeanProject.A.Inner: a bare `LIMIT`
      // there is a.ts's (64); JavaScript reads b.ts's (3).
      "a/inner.ts": 'import { LIMIT as B_LIMIT } from "../b.ts"\nimport { twice } from "../a.ts"\nexport function inner(n: number): number { return twice(n) + B_LIMIT }\n',
    })
    const { r, ws, report } = verify(project)
    expect(r.code, `${r.stdout}${r.stderr}`).toBe(0)
    expect(report.declarations.every((d) => d.translation.status === "translated" && d.build === "built")).toBe(true)
    expect(readFileSync(join(ws, "TsLeanProject/A/Inner.lean"), "utf8")).toContain("import TsLeanProject.A\nimport TsLeanProject.B\n")
    const probes: Probe[] = [
      { file: "b.ts", name: "viaA", args: [5] },
      { file: "b.ts", name: "viaB", args: [5] },
      { file: "b.ts", name: "useChecked", args: [1], generic: false },
      { file: "b.ts", name: "useChecked", args: [-1], generic: false },
      { file: "b.ts", name: "useSeven", args: [] },
      { file: "a/inner.ts", name: "inner", args: [5] },
    ]
    const { lines, node } = await guards(project, probes)
    expect(node).toEqual([10, 15, 2, { throws: "negative" }, 7, 13])
    const ok = leanIn(ws, `${importsOf(probes)}\n${lines.join("\n")}\n`)
    expect(ok.output).not.toContain("error")
    expect(ok.status).toBe(0)
  }, 900000)

  it("an import cycle: the references between its modules are refused (TSL-E511), located at their declarations; the rest builds", async () => {
    const project = tsProject({
      "a.ts": 'import { g } from "./b.ts"\nexport const K = 1\nexport function f(n: number): number { return n > 0 ? g(n - 1) : 0 }\nexport function standalone(n: number): number { return n + K }\n',
      "b.ts": 'import { K, f } from "./a.ts"\nexport function g(n: number): number { return f(n) + 1 }\nexport function readK(): number { return K }\nexport function own(n: number): number { return n * 2 }\n',
    })
    const { r, ws, report } = verify(project)
    expect(r.code, `${r.stdout}${r.stderr}`).toBe(0)
    const rows = new Map(report.declarations.map((d) => [d.id, d]))
    for (const id of ["v:a.ts#f", "v:b.ts#g", "v:b.ts#readK"]) {
      expect(rows.get(id)!.translation, id).toEqual({ status: "refused", codes: ["TSL-E511"], lean: null })
    }
    for (const id of ["v:a.ts#K", "v:a.ts#standalone", "v:b.ts#own"]) expect(rows.get(id)!.build, id).toBe("built")
    expect(readFileSync(join(ws, "TsLeanProject/A.lean"), "utf8")).toContain("-- TSL-E511: function f: mentions g of b.ts: modules a.ts, b.ts import one another, and a Lean import cannot be cyclic\n")
    expect(readFileSync(join(ws, "TsLeanProject/A.lean"), "utf8")).not.toContain("import TsLeanProject.B")
    expect(readFileSync(join(ws, "TsLeanProject/B.lean"), "utf8")).not.toContain("import TsLeanProject.A")
    // Located: the refusal is at the TypeScript declaration.
    const map = JSON.parse(readFileSync(join(ws, "TsLeanProject/A.sourcemap.json"), "utf8")) as { refused: { tsirId: string; reporter: string; codes: string[]; ts: { file: string; line: number } | null }[] }
    const f = map.refused.find((x) => x.tsirId === "v:a.ts#f")
    expect([f?.reporter, f?.codes, f?.ts?.file, f?.ts?.line]).toEqual(["translator", ["TSL-E511"], "a.ts", 3])
  }, 900000)

  /** Every form in which a proof names a type of such a module: the module opened, the full name, the namespace of the module; a field,
   * a structure literal, `mk`, a pattern, a constructor of a union and its helpers. The proof imports the module, as the docs show. */
  const NAMES = `
namespace MyProofs
open TsLean TsLeanProject.M

theorem opened (m : Record_M) (h : m.next = none) : TsLeanProject.Use.depth (ε := Empty) m = pure (JsNum.int 1) := by
  rw [TsLeanProject.Use.depth]; simp [h]; rfl

def last : Record_M → JsNum
  | ⟨n, _⟩ => n
theorem built : last ({ n := .int 2, next := some (.mk (.int 1) none) } : Record_M) = .int 2 := rfl

theorem tagged (v : Record_UOne) : Union_U.tsTag (.one v) = JsString.ofUtf16 "one" ∧ Union_U.tsAs_one (.one v) = some v := ⟨rfl, rfl⟩
end MyProofs

theorem qualified (m : TsLeanProject.M.Record_M) : TsLeanProject.M.Union_U.tsAs_more (.one ⟨m⟩) = none := rfl

namespace TsLeanProject.M
theorem inside (u : Union_U) : TsLeanProject.Use.isOne (ε := Empty) u = pure (Union_U.tsTag u == TsLean.JsString.ofUtf16 "one") := rfl
end TsLeanProject.M
`

  it("a module that another imports back for a type alone: both build, a proof names the type as before, and a failure is located at it (T-P6-413)", async () => {
    const project = tsProject({
      "m.ts": `import { depth, helper } from "./use.ts"
export interface M { readonly n: number; readonly next: M | null }
export type U = { readonly k: "one"; readonly m: M } | { readonly k: "more"; readonly u: U }
export function size(m: M): number { return helper(m.n) + depth(m) }
export function atSize(n: number): number { return size({ n, next: { n: 1, next: null } }) }
`,
      "use.ts": `import type { M, U } from "./m.ts"
export function helper(n: number): number { return n + 1 }
export function depth(m: M): number { return m.next === null ? helper(0) : 1 + depth(m.next) }
export function isOne(u: U): boolean { return u.k === "one" }
`,
    })
    const { r, ws, report } = verify(project)
    expect(r.code, `${r.stdout}${r.stderr}`).toBe(0)
    expect(report.declarations.filter((d) => d.build !== "built").map((d) => d.id)).toEqual([])
    const { lines, node } = await guards(project, [{ file: "m.ts", name: "atSize", args: [5] }])
    expect(node).toEqual([8])
    const proof = `import TsLeanProject.M\n${lines.join("\n")}\n${NAMES}`
    expect(leanIn(ws, proof)).toMatchObject({ status: 0, output: expect.not.stringContaining("error") })
    const wrong = proof.replace("= .int 2 := rfl", "= .int 3 := rfl")
    expect(wrong).not.toBe(proof)
    expect(leanIn(ws, wrong).output.match(/Not a definitional equality/g)).toHaveLength(1)
    const map = JSON.parse(readFileSync(join(ws, "TsLeanProject/M.sourcemap.json"), "utf8")) as ModuleSourceMap
    const layout = { leanRoot: "TsLeanProject", sourceRoot: "." } as ProjectLayout
    const index = indexMaps([map], new Map([["m.ts", "TsLeanProject.M"]]))
    const type = map.entries.find((e) => e.tsirId === "t:m.ts#M")!
    const located = (file: string, line: number) => locateLean(index, ws, { file, line, column: 0 } as Parameters<typeof locateLean>[2], layout).ts.map((t) => t.decl)
    expect(type.leanFile).toBe("TsLeanProject/Shapes.lean")
    expect(located("TsLeanProject/Shapes.lean", type.leanLine)).toEqual(["t:m.ts#M"])
    const size = map.entries.find((e) => e.tsirId === "v:m.ts#size")!
    expect(located("TsLeanProject/M.lean", size.leanLine)).toEqual(["v:m.ts#size"])
    expect(located("TsLeanProject/M.lean", 1)).toEqual([])
  }, 900000)

  it("of equal types of two modules, a definition depends on the one that its source refers to, itself or through a call (T-P6-458)", async () => {
    const tree = (name: string): string => `{ readonly k: "leaf"; readonly v: number } | { readonly k: "node"; readonly l: ${name}; readonly r: ${name} }`
    const project = tsProject({
      "b.ts": `export type Tree = ${tree("Tree")}\n`,
      "a.ts": `import type { Tree } from "./b.ts"\nexport type Node = ${tree("Node")}\nexport interface XY { readonly x: number; readonly y: number }\nexport interface Holder { readonly t: Tree; readonly n: XY }\nexport const inA = (n: Node): number => n.k === "leaf" ? n.v : 0\n`,
      "c.ts": 'import type { Holder } from "./a.ts"\nexport const inC = (h: Holder): number => h.t.k === "leaf" ? h.t.v : h.n.x\nexport const called = (n: number): number => inC({ t: { k: "leaf", v: n }, n: { x: 0, y: 0 } })\nexport const only = (n: number): number => called(n)\n',
    })
    const { r, report } = verify(project)
    expect(r.code, `${r.stdout}${r.stderr}`).toBe(0)
    const types = (id: string): readonly string[] => report.declarations.find((d) => d.id === id)!.deps.filter((dep) => dep.startsWith("t:")).map((dep) => dep.replace(/-[0-9a-f]{12}$/, ""))
    // `RecordXY`: the type of `h.n` as `c.ts` reads it, without a name.
    expect(types("v:c.ts#inC")).toEqual(["t:a.ts#Holder", "t:a.ts#XY", "t:b.ts#Tree", "t:b.ts#TreeLeaf", "t:b.ts#TreeNode", "t:c.ts#RecordXY"])
    // It names no type: the calls lead there. (The literal in `called` has the first type of its shape, `NodeLeaf`.)
    expect(types("v:c.ts#only").filter((dep) => /#(?:Tree|TreeNode|Node|NodeNode)$/.test(dep))).toEqual(["t:b.ts#Tree", "t:b.ts#TreeNode"])
    expect(types("v:a.ts#inA")).toEqual(["t:a.ts#Node", "t:a.ts#NodeLeaf", "t:a.ts#NodeNode"])
  }, 900000)

  it("refuses a module whose Lean module name has a component spelled like the root namespace or TsLean (TSL-E510)", () => {
    const empty = (path: string): TsirModule => ({ path, types: [], functions: [], constants: [], externals: [], assumptions: [] }) as unknown as TsirModule
    let refused: unknown
    try {
      leanCorpusFiles({ refused: [] }, ["lib/tsLean/jsNum.ts", "tsLeanProject/x.ts", "apps/ok.ts"].map(empty), { prefix: "", root: "TsLeanProject" })
    } catch (error) {
      refused = error
    }
    expect(refused).toBeInstanceOf(ProjectRefused)
    expect((refused as ProjectRefused).diagnostics.map((d) => `${d.span.file}: ${d.code}: ${d.message}`)).toEqual([
      "lib/tsLean/jsNum.ts: TSL-E510: module lib/tsLean/jsNum.ts maps to the Lean module <Root>.Lib.TsLean.JsNum, whose component TsLean is spelled like the TsLean library: a qualified name TsLean.… (every reference the generated Lean makes) would resolve inside it: rename the file",
      "tsLeanProject/x.ts: TSL-E510: module tsLeanProject/x.ts maps to the Lean module <Root>.TsLeanProject.X, whose component TsLeanProject is spelled like the root namespace: a qualified name TsLeanProject.… (every reference the generated Lean makes) would resolve inside it: rename the file",
    ])
  })

  it("refuses a project whose type declarations alone import one another (TSL-E511), located at each module", () => {
    const record = (path: string, name: string, other: string): TsirTypeDecl =>
      ({ k: "record", id: `t:${path}#${name}`, name, fields: [{ name: "next", type: { k: "option", some: { k: "ref", decl: other }, none: "undef" }, optional: false }], exact: true }) as TsirTypeDecl
    const mod = (path: string, types: readonly TsirTypeDecl[]): TsirModule => ({ path, types, functions: [], constants: [], externals: [], assumptions: [] }) as unknown as TsirModule
    const modules = [mod("apps/ca.ts", [record("apps/ca.ts", "P", "t:apps/cb.ts#Q")]), mod("apps/cb.ts", [record("apps/cb.ts", "Q", "t:apps/ca.ts#P")])]
    let refused: unknown
    try {
      leanCorpusFiles({ refused: [] }, modules, { root: "TsLeanCorpus" })
    } catch (error) {
      refused = error
    }
    expect(refused).toBeInstanceOf(ProjectRefused)
    expect((refused as ProjectRefused).diagnostics.map((d) => [d.code, d.span.file, d.span.line])).toEqual([["TSL-E511", "apps/ca.ts", 1], ["TSL-E511", "apps/cb.ts", 1]])
  })
})
