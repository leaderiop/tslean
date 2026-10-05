import { join } from "node:path"
import { describe, expect, it } from "vitest"
import type { TsirModule, TsirType } from "@ts-lean/tsir"
import { readTsirGoldens } from "./support/golden-source.ts"
import { DEFAULT_LEAN_ROOT, translate } from "../src/index.ts"
import type { DeclarationOutcome } from "../src/index.ts"
import { emissionLog } from "../src/translation.ts"
import { REPO } from "./support/lean-probe.ts"
import { functionOf, moduleOf } from "./support/translate-one.ts"

/** The translator's interface (D-05 Decision 1, 5; T-OUT-01): `translate(modules, { root })` returns every generated
 * file, one outcome per declaration, each module's Lean identity and imports, the project refusals and the oracle
 * table. These tests pin that interface; the translator's behaviour is pinned through it in the other files. */

const NUM: TsirType = { k: "num" }
const STR: TsirType = { k: "str" }
const SPAN = { file: "p.ts", start: 0, end: 0, line: 1, column: 1 }
const num = (value: number) => ({ k: "lit", value, type: NUM, span: SPAN })
const ret = (value: unknown) => ({ k: "return", value })
const callOf = (callee: string, args: readonly unknown[] = []) => ({ k: "call", callee, args, type: NUM, span: SPAN })
const varOf = (ref: string, type: TsirType = NUM) => ({ k: "var", ref, type, span: SPAN })

const fn = (path: string, name: string, body: readonly unknown[], params: Readonly<Record<string, TsirType>> = {}, throws: TsirType | null = null) =>
  functionOf(path, name, { params, result: NUM, body: body as never, throws })

/** The program the golden corpus is built from: the `apps/` modules of the committed TSIR goldens. */
function corpus(): readonly TsirModule[] {
  return readTsirGoldens(join(REPO, "fixtures/golden/tsir")).modules.filter((m) => m.path.startsWith("apps/"))
}

/** A two-module program: `a.ts` has a self-recursive function, a constant, a refused function and a record; `b.ts`
 * calls a.ts's function. */
function small(): readonly TsirModule[] {
  const refused = fn("a.ts", "bad", [ret({ k: "libCall", model: "lib:es/Math#nope", form: null, receiver: null, args: [], type: NUM, span: SPAN })])
  const loop = fn("a.ts", "loop", [ret(callOf("v:a.ts#loop", [varOf("l:n")]))], { n: NUM })
  const record = { k: "record", id: "t:a.ts#R", name: "R", exact: true, fields: [{ name: "n", type: NUM, optional: false }] }
  const limit = { id: "v:a.ts#LIMIT", name: "LIMIT", exported: true, type: NUM, value: num(3), span: SPAN }
  const a = moduleOf("a.ts", { types: [record] as never, functions: [refused, loop], constants: [limit] as never })
  const b = moduleOf("b.ts", { functions: [fn("b.ts", "useLoop", [ret(callOf("v:a.ts#loop", [num(1)]))])] })
  return [a, b]
}

const emitted = (o: DeclarationOutcome | undefined) => {
  expect(o?.status).toBe("emitted")
  return o as Extract<DeclarationOutcome, { status: "emitted" }>
}

describe("translate(): files, modules and outcomes", () => {
  const translation = translate(small())

  it("returns every generated file under the default root, and nothing else", () => {
    expect(DEFAULT_LEAN_ROOT).toBe("TsLeanCorpus")
    expect(translation.root).toBe("TsLeanCorpus")
    expect(translation.projectRefusals).toEqual([])
    const files = Object.keys(translation.files).sort()
    expect(files).toEqual([
      "TsLeanCorpus.lean",
      "TsLeanCorpus/A.lean",
      "TsLeanCorpus/A/Oracle.lean",
      "TsLeanCorpus/B.lean",
      "TsLeanCorpus/B/Oracle.lean",
      "TsLeanCorpus/External.lean",
      "TsLeanCorpus/Oracle.lean",
      "TsLeanCorpus/Shapes.lean",
    ])
    expect(translation.files["TsLeanCorpus.lean"]).toBe("import TsLeanCorpus.External\nimport TsLeanCorpus.Shapes\nimport TsLeanCorpus.A\nimport TsLeanCorpus.B\n")
  })

  it("assembles a module file: header, imports, `open TsLean`, three namespace blocks", () => {
    const text = translation.files["TsLeanCorpus/B.lean"]!
    expect(text.startsWith("import TsLean\nimport TsLean.Value\nimport TsLeanCorpus.External\nimport TsLeanCorpus.Shapes\nimport TsLeanCorpus.A\n\nopen TsLean\n\nnamespace TsLeanCorpus.B\n-- generated from b.ts — do not edit\nend TsLeanCorpus.B\n\nnamespace TsLeanCorpus.B\n")).toBe(true)
    expect(text.endsWith("end TsLeanCorpus.B\n\nnamespace TsLeanCorpus.B\n-- extern signatures for b.ts (T-P2-07 regeneration)\nend TsLeanCorpus.B\n")).toBe(true)
  })

  it("says each module's Lean identity and imports", () => {
    expect([...translation.modules.keys()]).toEqual(["a.ts", "b.ts"])
    expect(translation.modules.get("b.ts")).toEqual({
      path: "b.ts",
      lean: "TsLeanCorpus.B",
      file: "TsLeanCorpus/B.lean",
      imports: ["TsLean", "TsLean.Value", "TsLeanCorpus.External", "TsLeanCorpus.Shapes", "TsLeanCorpus.A"],
    })
    expect(translation.modules.get("a.ts")!.imports).toEqual(["TsLean", "TsLean.Value", "TsLeanCorpus.External", "TsLeanCorpus.Shapes"])
  })

  it("has one outcome per module-level function, constant and type", () => {
    expect([...translation.declarations.keys()].sort()).toEqual(["t:a.ts#R", "v:a.ts#LIMIT", "v:a.ts#bad", "v:a.ts#loop", "v:b.ts#useLoop"])
  })

  it("records the Lean name, line, error type, recursion and invented names of an emitted function", () => {
    const loop = emitted(translation.declarations.get("v:a.ts#loop"))
    expect(loop).toMatchObject({ kind: "function", module: "a.ts", lean: "TsLeanCorpus.A.loop", errorType: "generic", recursive: true })
    const lines = translation.files["TsLeanCorpus/A.lean"]!.split("\n")
    expect(lines[loop.leanLine - 1]!.startsWith("def loop ")).toBe(true)
    const use = emitted(translation.declarations.get("v:b.ts#useLoop"))
    expect(use).toMatchObject({ lean: "TsLeanCorpus.B.useLoop", errorType: "generic", recursive: false })
    expect(use.invented.length).toBeGreaterThan(0)
    expect(emitted(translation.declarations.get("t:a.ts#R"))).toMatchObject({ kind: "type", lean: "TsLeanCorpus.A.Record_R", invented: [] })
    expect(emitted(translation.declarations.get("v:a.ts#LIMIT"))).toMatchObject({ kind: "constant", lean: "TsLeanCorpus.A.LIMIT" })
  })

  it("records the refusal of a declaration with its code and detail, on its refusal line", () => {
    const bad = translation.declarations.get("v:a.ts#bad")!
    expect(bad).toMatchObject({ status: "refused", kind: "function", code: "TSL-E500" })
    const line = translation.files["TsLeanCorpus/A.lean"]!.split("\n")[bad.leanLine - 1]!
    expect(line.startsWith("-- TSL-E500: function bad: ")).toBe(true)
  })

  it("names the declaration that caused a TSL-E507, and the oracle table says it too", () => {
    const user = fn("a.ts", "user", [ret(callOf("v:a.ts#bad"))])
    const program = [moduleOf("a.ts", { functions: [fn("a.ts", "bad", [ret({ k: "libCall", model: "lib:es/Math#nope", form: null, receiver: null, args: [], type: NUM, span: SPAN })]), user] })]
    const outcome = translate(program).declarations.get("v:a.ts#user")!
    expect(outcome).toMatchObject({ status: "refused", code: "TSL-E507", because: "v:a.ts#bad", detail: "uses bad, which the translator refused (TSL-E500)" })
    expect(translate(program).oracle.find((e) => e.key === "v:a.ts#user")?.refused).toContain("TSL-E507")
  })

  it("the oracle table has one entry per function and constant, keyed by id", () => {
    expect(translation.oracle.map((e) => e.key).sort()).toEqual(["v:a.ts#LIMIT", "v:a.ts#bad", "v:a.ts#loop", "v:b.ts#useLoop"])
  })
})

describe("translate(): the root option", () => {
  it("spells every file and every name under the root it is given, and under no other", () => {
    const translation = translate(small(), { root: "MyProj" })
    expect(translation.root).toBe("MyProj")
    for (const [path, content] of Object.entries(translation.files)) {
      expect(path === "MyProj.lean" || path.startsWith("MyProj/"), path).toBe(true)
      expect(content, path).not.toContain("TsLeanCorpus")
    }
    expect(translation.modules.get("b.ts")).toMatchObject({ lean: "MyProj.B", file: "MyProj/B.lean" })
    expect(emitted(translation.declarations.get("v:a.ts#loop")).lean).toBe("MyProj.A.loop")
    expect(translation.files["MyProj/B.lean"]).toContain("import MyProj.A\n")
  })

  it("throws for a root that cannot be a root namespace", () => {
    expect(() => translate(small(), { root: "lower" })).toThrow(/capitalised Lean identifier/)
    expect(() => translate(small(), { root: "TsLean" })).toThrow(/reserved/)
  })
})

describe("translate(): the project", () => {
  it("is independent of the order the modules come in", () => {
    const modules = corpus()
    const sorted = translate([...modules].sort((a, b) => (a.path < b.path ? -1 : 1)))
    const reversed = translate([...modules].sort((a, b) => (a.path < b.path ? 1 : -1)))
    expect(reversed).toEqual(sorted)
    expect(sorted.declarations.size).toBeGreaterThan(200)
  })

  it("refuses a project the layout cannot hold (TSL-E510): no files, no declarations", () => {
    const translation = translate([moduleOf("apps/ok.ts"), moduleOf("apps/2fa.ts")])
    expect(translation.projectRefusals.map((r) => [r.code, r.module])).toEqual([["TSL-E510", "apps/2fa.ts"]])
    expect(translation.files).toEqual({})
    expect([...translation.declarations]).toEqual([])
    expect([...translation.modules]).toEqual([])
    expect(translation.oracle).toEqual([])
  })

  it("refuses type declarations that import one another in a cycle (TSL-E511): no files, no declarations", () => {
    const record = (path: string, name: string, other: string) => ({ k: "record", id: `t:${path}#${name}`, name, exact: true, fields: [{ name: "next", type: { k: "option", some: { k: "ref", decl: other }, none: "undef" }, optional: false }] })
    const modules = [
      moduleOf("apps/ca.ts", { types: [record("apps/ca.ts", "P", "t:apps/cb.ts#Q")] as never }),
      moduleOf("apps/cb.ts", { types: [record("apps/cb.ts", "Q", "t:apps/ca.ts#P")] as never }),
    ]
    const translation = translate(modules)
    expect(translation.projectRefusals.map((r) => [r.code, r.module])).toEqual([["TSL-E511", "apps/ca.ts"], ["TSL-E511", "apps/cb.ts"]])
    expect(translation.files).toEqual({})
    expect([...translation.declarations]).toEqual([])
  })
})

describe("translate() over the golden corpus", () => {
  const modules = corpus()
  const translation = translate(modules)
  const ids = modules.flatMap((m) => [...m.types.map((d) => d.id as string), ...m.constants.map((c) => c.id as string), ...m.functions.map((f) => f.id as string)])
  const refusedIds = new Set([...translation.declarations.values()].filter((d) => d.status === "refused").map((d) => d.id))

  it("emits each declaration exactly once", () => {
    translate(modules)
    const calls = new Map<string, number>()
    for (const id of emissionLog) calls.set(id, (calls.get(id) ?? 0) + 1)
    const emittable = ids.filter((id) => !id.startsWith("t:"))
    expect([...calls.keys()].sort()).toEqual([...emittable].sort())
    expect([...calls.values()].filter((n) => n !== 1)).toEqual([])
  })

  it("has exactly one outcome per TSIR declaration", () => {
    expect([...translation.declarations.keys()].sort()).toEqual([...new Set(ids)].sort())
    expect(translation.declarations.size).toBe(ids.length)
  })

  it("places every declaration where its outcome says: the site name, or the refusal comment", () => {
    const lines = (module: string): string[] => translation.files[translation.modules.get(module)!.file]!.split("\n")
    for (const outcome of translation.declarations.values()) {
      const line = lines(outcome.module)[outcome.leanLine - 1]!
      if (outcome.status === "emitted") {
        const site = outcome.lean.slice(translation.modules.get(outcome.module)!.lean.length + 1)
        expect(line, outcome.id).toMatch(new RegExp(`^\\s*(?:def|structure|abbrev|opaque|inductive)\\s+${site.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![\\w'.«»])`))
      } else {
        expect(line, outcome.id).toMatch(new RegExp(`^\\s*-- ${outcome.code}: `))
      }
    }
  })

  it("names, for a TSL-E507, a declaration that is refused or absent, and for a TSL-E511 a declaration of the program", () => {
    const becauses = [...translation.declarations.values()].flatMap((d) => (d.status === "refused" && d.because !== undefined ? [d] : []))
    for (const d of becauses) {
      const cause = translation.declarations.get(d.because!)
      if (d.code === "TSL-E507") expect(cause === undefined || cause.status === "refused", `${d.id} because ${d.because}`).toBe(true)
      else expect(cause, `${d.id} because ${d.because}`).toBeDefined()
    }
    // The golden corpus refuses nothing: the same rule is pinned on a refusal below.
    expect(becauses).toEqual([])
  })

  it("records the error type and recursion of every emitted function", () => {
    const functions = [...translation.declarations.values()].flatMap((d) => (d.status === "emitted" && d.kind === "function" ? [d] : []))
    expect(functions.length).toBeGreaterThan(50)
    expect(functions.every((f) => f.errorType !== undefined && typeof f.recursive === "boolean")).toBe(true)
    expect(functions.some((f) => f.errorType === "generic")).toBe(true)
    expect(functions.some((f) => f.recursive)).toBe(true)
  })
})

describe("translate(): the same-name probes of T-BUG-04, as outcomes", () => {
  const FN_TYPE: TsirType = { k: "fn", params: [NUM], result: NUM, throws: null }
  const THUNK: TsirType = { k: "fn", params: [], result: NUM, throws: null }
  const refusedK = (path: string) => fn(path, "k", [ret({ k: "libCall", model: "lib:es/Math#nope", form: null, receiver: null, args: [varOf("l:x")], type: NUM, span: SPAN })], { x: NUM })
  const throwingF = (path: string) => fn(path, "f", [{ k: "throw", value: { k: "lit", value: "boom", type: STR, span: SPAN } }, ret(num(0))], {}, STR)

  it("a local callee beside a refused module declaration of its name does not refuse its caller", () => {
    const user = fn("p.ts", "user", [ret(callOf("l:k", [num(1)]))], { k: FN_TYPE })
    const t = translate([moduleOf("p.ts", { functions: [refusedK("p.ts"), user] })])
    expect(t.declarations.get("v:p.ts#k")).toMatchObject({ status: "refused", code: "TSL-E500" })
    expect(t.declarations.get("v:p.ts#user")?.status).toBe("emitted")
  })

  it("a local callee beside a throwing module function of its name stays generic in ε", () => {
    const user = fn("p.ts", "user", [ret(callOf("l:f"))], { f: THUNK })
    const t = translate([moduleOf("a.ts", { functions: [throwingF("a.ts")] }), moduleOf("b.ts", { functions: [fn("b.ts", "user", [ret(callOf("l:f"))], { f: THUNK })] })])
    expect(emitted(t.declarations.get("v:a.ts#f")).errorType).toBe("opaque")
    expect(emitted(t.declarations.get("v:b.ts#user")).errorType).toBe("generic")
    expect(emitted(translate([moduleOf("p.ts", { functions: [throwingF("p.ts"), user] })]).declarations.get("v:p.ts#user")).errorType).toBe("generic")
  })

  it("a lambda bound to a local of a module function's name is no recursion of it", () => {
    const body = [
      { k: "let", id: "l:f", name: "f", type: FN_TYPE, mutable: false, init: { k: "lambda", params: [{ id: "l:y", name: "y", type: NUM }], body: varOf("l:y"), captures: [], type: FN_TYPE, span: SPAN } },
      ret(callOf("l:f", [varOf("l:n")])),
    ]
    const t = translate([moduleOf("p.ts", { functions: [fn("p.ts", "f", body, { n: NUM })] })])
    expect(emitted(t.declarations.get("v:p.ts#f")).recursive).toBe(false)
    expect(t.files["TsLeanCorpus/P.lean"]).not.toContain("partial_fixpoint")
  })
})
