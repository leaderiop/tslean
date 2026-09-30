import { describe, expect, it } from "vitest"
import { SCHEMA_VERSION } from "@ts-lean/tsir"
import type { TsirExpr, TsirFunction, TsirProgram, TsirStmt } from "@ts-lean/tsir"
import { extractProgram } from "../src/lower/module.ts"
import { assertWellScoped, scopeViolations } from "../src/tsir-scope.ts"
import { extractCached } from "./support/extract-cache.ts"

function repositoryRoot(): string {
  return decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
}

const DIR = "packages/front/test/fixtures/scope"
const SILENT = "packages/front/test/fixtures/scope-silent"

type Extraction = Awaited<ReturnType<typeof extractCached>>

const outcome = (x: Extraction, file: string, name: string) => x.outcomes.find((o) => o.decl === `v:${DIR}/${file}#${name}`)
const fn = (x: Extraction, file: string, name: string): TsirFunction | undefined =>
  x.program.modules.find((m) => m.path === `${DIR}/${file}`)?.functions.find((f) => f.name === name)

/** Every `l:` id a body references (`var`, `call`, an assignment's root, a lambda's captures). */
function localRefs(value: unknown, out = new Set<string>()): Set<string> {
  if (Array.isArray(value)) {
    for (const item of value) localRefs(item, out)
  } else if (value !== null && typeof value === "object") {
    const node = value as Record<string, unknown>
    for (const key of ["ref", "callee", "local"]) if (typeof node[key] === "string" && String(node[key]).startsWith("l:")) out.add(String(node[key]))
    if (Array.isArray(node["captures"])) for (const id of node["captures"] as string[]) out.add(id)
    for (const key of Object.keys(node)) if (key !== "span" && key !== "type") localRefs(node[key], out)
  }
  return out
}

function lambdas(value: unknown, out: { captures: readonly string[]; params: readonly string[] }[] = []): typeof out {
  if (Array.isArray(value)) {
    for (const item of value) lambdas(item, out)
  } else if (value !== null && typeof value === "object") {
    const node = value as Record<string, unknown>
    if (node["k"] === "lambda") out.push({ captures: node["captures"] as string[], params: (node["params"] as { id: string }[]).map((p) => p.id) })
    for (const key of Object.keys(node)) if (key !== "span" && key !== "type") lambdas(node[key], out)
  }
  return out
}

describe("T-P0-54 the lowering scope ends with the function", async () => {
  const x = await extractCached(`${DIR}/tsconfig.json`, repositoryRoot())

  it("lists no capture of a name an earlier function bound: the lambda's own local, its own parameter", () => {
    // `first(n, role)` precedes both. The lambda of `later` binds its own `n`;
    // the lambda of `ownParam` has the parameter `role`.
    expect(lambdas(fn(x, "captures.ts", "later")?.body)).toEqual([{ captures: [], params: ["l:x"] }])
    expect(lambdas(fn(x, "captures.ts", "ownParam")?.body)).toEqual([{ captures: [], params: ["l:role"] }])
  })

  it("still lists a real capture, a shorthand property's included", () => {
    expect(lambdas(fn(x, "captures.ts", "realCapture")?.body)).toEqual([{ captures: ["l:k"], params: ["l:x"] }])
    expect(lambdas(fn(x, "captures.ts", "shorthand")?.body)).toEqual([{ captures: ["l:k"], params: [] }])
  })

  it("refuses an ambient .d.ts value after a function with a parameter of that name (the reviewer's probe)", () => {
    for (const name of ["g", "h", "lam"]) {
      expect(outcome(x, "probe.ts", name), name).toMatchObject({ status: "refused", codes: ["TSL-E213"] })
    }
    const messages = x.program.diagnostics.filter((d) => d.code === "TSL-E213" && d.span.file === `${DIR}/probe.ts`).map((d) => d.message)
    expect(messages.filter((m) => m.includes("names an ambient declaration"))).toHaveLength(3)
  })

  it("resolves NaN and Infinity after such a function as it would alone: the library constants", () => {
    expect(outcome(x, "probe.ts", "nan")).toMatchObject({ status: "extracted", codes: [] })
    expect(fn(x, "probe.ts", "nan")?.body).toMatchObject([{ k: "return", value: { k: "libConst", model: "lib:es/NaN#value" } }])
    expect(fn(x, "probe.ts", "inf")?.body).toMatchObject([{ k: "return", value: { k: "num", args: [{ k: "libConst", model: "lib:es/Infinity#value" }, { k: "lit" }] } }])
    expect(fn(x, "probe.ts", "libraryConstants")?.body).toMatchObject([
      { k: "return", value: { k: "logic", l: { args: [{ model: "lib:es/Number#MAX_SAFE_INTEGER" }, { model: "lib:es/Math#PI" }] }, r: { args: [{ model: "lib:es/NaN#value" }, { model: "lib:es/Infinity#value" }] } } },
    ])
    // A parameter spelled like a library global is the parameter.
    expect(fn(x, "probe.ts", "shadowNaN")?.body).toMatchObject([{ k: "return", value: { k: "var", ref: "l:NaN" } }])
  })

  it("never names a local its function does not bind", () => {
    for (const m of x.program.modules) {
      for (const f of m.functions) {
        const bound = new Set<string>(f.params.map((p) => p.id))
        const walk = (value: unknown): void => {
          if (Array.isArray(value)) return value.forEach(walk)
          if (value === null || typeof value !== "object") return
          const node = value as Record<string, unknown>
          if (node["k"] === "let") bound.add(String(node["id"]))
          if (node["k"] === "forOf") bound.add(String(node["binding"]))
          if (node["k"] === "try" && typeof node["catchBinding"] === "string") bound.add(node["catchBinding"])
          if (node["k"] === "lambda") for (const p of node["params"] as { id: string }[]) bound.add(p.id)
          for (const key of Object.keys(node)) walk(node[key])
        }
        walk(f.body)
        for (const id of localRefs(f.body)) expect(bound.has(id), `${f.name}: ${id}`).toBe(true)
      }
    }
    expect(scopeViolations(x.program)).toEqual([])
  })

  it("recognizes a library constant or built-in by symbol: a local, a parameter or an import of that name is not one", () => {
    expect(fn(x, "shadow.ts", "localMath")?.body).toMatchObject([{ k: "let" }, { k: "return", value: { k: "field", obj: { k: "var", ref: "l:Math" }, name: "PI" } }])
    expect(fn(x, "shadow.ts", "paramNumber")?.body).toMatchObject([{ k: "return", value: { k: "field", obj: { k: "var", ref: "l:Number" }, name: "MAX_SAFE_INTEGER" } }])
    // Not the `isArray` type test: a call of a local object's member (refused).
    expect(outcome(x, "shadow.ts", "localArray")).toMatchObject({ status: "refused", codes: ["TSL-E213"] })
    // An import from a .d.ts module is the host's value, not the library's.
    expect(outcome(x, "shadow.ts", "importedInf")).toMatchObject({ status: "refused", codes: ["TSL-E213"] })
  })

  it("scopes bindings as the TSIR does: a let not in its own initializer, a case body, a loop or catch binding", () => {
    const local = x.program.diagnostics.filter((d) => d.code === "TSL-E213" && d.message.includes("names a local outside the scope"))
    expect(outcome(x, "scoping.ts", "selfCall")).toMatchObject({ status: "refused", codes: ["TSL-E213"] })
    expect(outcome(x, "scoping.ts", "crossCase")).toMatchObject({ status: "refused", codes: ["TSL-E213"] })
    expect(local.map((d) => d.span.line).sort((a, b) => a - b)).toEqual([7, 19])
    // After the loop and after the handler, the name is the library global again.
    expect(fn(x, "scoping.ts", "afterForOf")?.body.at(-1)).toMatchObject({ k: "return", value: { args: [{ ref: "l:total" }, { k: "libConst", model: "lib:es/NaN#value" }] } })
    expect(fn(x, "scoping.ts", "afterCatch")?.body.at(-1)).toMatchObject({ k: "return", value: { args: [{ ref: "l:r" }, { k: "libConst", model: "lib:es/Infinity#value" }] } })
  })
})

/** The silent variant (T-P0-54 probe, 2026-09-29): same name AND type. `keep`'s
 * parameter `none: number | undefined` stayed in scope, so `ambientNone` (which
 * reads the host global `none`) lowered to `return l:none`; the translator
 * emitted `return none`, which Lean accepts as `Option.none`. With the host's
 * `globalThis.none = 7`, JavaScript returns 7 and the model `undefined`
 * (`#eval` gave `some (Except.ok none)`). It must be refused, not extracted. */
describe("T-P0-54 silent variant: an ambient value spelled like an earlier parameter of the same type", async () => {
  const x = await extractCached(`${SILENT}/tsconfig.json`, repositoryRoot())

  it("JavaScript reads the host's value", async () => {
    const host = globalThis as unknown as { none?: number }
    host.none = 7
    try {
      const m = (await import(`${repositoryRoot()}/${SILENT}/silent.ts`)) as { ambientNone: () => number | undefined; keep: (n: number | undefined) => number | undefined }
      expect(m.ambientNone()).toBe(7)
      expect(m.keep(3)).toBe(3)
    } finally {
      delete host.none
    }
  })

  it("refuses the ambient read instead of extracting a reference to `keep`'s parameter", () => {
    expect(x.outcomes.find((o) => o.decl === `v:${SILENT}/silent.ts#ambientNone`)).toMatchObject({ status: "refused", codes: ["TSL-E213"] })
    expect(x.outcomes.find((o) => o.decl === `v:${SILENT}/silent.ts#keep`)).toMatchObject({ status: "extracted" })
    expect(x.program.modules.flatMap((m) => m.functions).map((f) => f.name)).toEqual(["keep"])
  })
})

const SPAN = { file: "p.ts", start: 0, end: 0, line: 1, column: 1 }
const NUM = { k: "num" } as const
const v = (ref: string): TsirExpr => ({ k: "var", ref, type: NUM, span: SPAN }) as unknown as TsirExpr
const ret = (value: TsirExpr): TsirStmt => ({ k: "return", value }) as TsirStmt
const letS = (id: string, init: TsirExpr | null): TsirStmt => ({ k: "let", id, name: id.slice(2), type: NUM, mutable: false, init }) as unknown as TsirStmt

function program(body: readonly TsirStmt[], params: readonly string[] = [], extra: readonly TsirFunction[] = []): TsirProgram {
  const f = { id: "v:p.ts#f", name: "f", exported: true, typeParams: [], params: params.map((id) => ({ id, name: id.slice(2), type: NUM })), result: NUM, throws: null, effects: { throws: false, mutatesParams: [], mutatesCaptures: false, async: false, libEffects: [] }, ownership: null, body, span: SPAN, specs: null }
  return { schemaVersion: SCHEMA_VERSION, project: { tsconfig: "t", compilerOptions: {}, typescriptVersion: "7" }, dependencies: {}, modules: [{ path: "p.ts", types: [], functions: [f, ...extra], constants: [], externals: [], assumptions: [] }], diagnostics: [], contentHash: "0".repeat(64) } as unknown as TsirProgram
}

/** The well-scopedness check itself (EL-COMP-005 §5.1), on hand-built bodies. */
describe("T-P0-54 TSIR well-scopedness check", () => {
  const refs = (p: TsirProgram) => scopeViolations(p).map((violation) => violation.ref)

  it("accepts parameters, earlier lets, loop, catch and lambda bindings in their scopes", () => {
    const body: TsirStmt[] = [
      letS("l:a", v("l:p")),
      { k: "forOf", binding: "l:x", iterable: v("l:a"), body: [{ k: "expr", expr: v("l:x") }], label: null } as unknown as TsirStmt,
      { k: "loop", kind: "for", init: [letS("l:i", v("l:a"))], cond: v("l:i"), update: [{ k: "assign", target: { k: "local", local: "l:i" }, value: v("l:i") }], body: [{ k: "expr", expr: v("l:i") }], label: null } as unknown as TsirStmt,
      { k: "try", body: [], catchBinding: "l:e", handler: [{ k: "expr", expr: v("l:e") }], finalizer: [] } as unknown as TsirStmt,
      ret({ k: "lambda", params: [{ id: "l:y", name: "y", type: NUM }], body: { k: "call", callee: "v:p.ts#f", args: [v("l:y"), v("l:a")], type: NUM, span: SPAN }, captures: ["l:a"], type: NUM, span: SPAN } as unknown as TsirExpr),
    ]
    expect(scopeViolations(program(body, ["l:p"]))).toEqual([])
  })

  it("rejects a local bound nowhere, or read outside the construct that binds it", () => {
    expect(refs(program([ret(v("l:q"))]))).toEqual(["l:q"])
    expect(refs(program([letS("l:f", v("l:f")), ret(v("l:f"))]))).toEqual(["l:f"])
    expect(refs(program([{ k: "forOf", binding: "l:x", iterable: v("l:x"), body: [], label: null } as unknown as TsirStmt, ret(v("l:x"))]))).toEqual(["l:x", "l:x"])
    expect(refs(program([{ k: "loop", kind: "for", init: [letS("l:i", null)], cond: null, update: [], body: [], label: null } as unknown as TsirStmt, ret(v("l:i"))]))).toEqual(["l:i"])
    expect(refs(program([{ k: "try", body: [], catchBinding: "l:e", handler: [], finalizer: [{ k: "expr", expr: v("l:e") }] } as unknown as TsirStmt]))).toEqual(["l:e"])
    expect(refs(program([{ k: "if", cond: v("l:p"), then: [letS("l:t", null)], else: [] } as unknown as TsirStmt, ret(v("l:t"))], ["l:p"]))).toEqual(["l:t"])
    expect(refs(program([{ k: "switch", scrutinee: v("l:p"), cases: [{ match: { k: "literal", values: [1] }, body: [letS("l:y", null), { k: "break", label: null }], fallsThrough: false }, { match: { k: "literal", values: [2] }, body: [ret(v("l:y"))], fallsThrough: false }], default: null } as unknown as TsirStmt], ["l:p"]))).toEqual(["l:y"])
    expect(refs(program([{ k: "assign", target: { k: "field", base: { k: "local", local: "l:o" }, name: "n" }, value: v("l:p") } as unknown as TsirStmt], ["l:p"]))).toEqual(["l:o"])
  })

  it("rejects a lambda capture its creation scope does not bind, and a lambda parameter read outside the lambda", () => {
    const lambda = { k: "lambda", params: [{ id: "l:y", name: "y", type: NUM }], body: v("l:y"), captures: ["l:k"], type: NUM, span: SPAN } as unknown as TsirExpr
    expect(refs(program([{ k: "expr", expr: lambda }, ret(v("l:y"))]))).toEqual(["l:k", "l:y"])
  })

  it("rejects a declaration reference the program does not hold, and an id of neither form", () => {
    expect(refs(program([ret({ k: "call", callee: "v:p.ts#gone", args: [], type: NUM, span: SPAN } as unknown as TsirExpr)]))).toEqual(["v:p.ts#gone"])
    expect(refs(program([ret(v("__result"))]))).toEqual(["__result"])
  })

  it("binds the reserved __result in spec expressions only", () => {
    const p = program([ret(v("l:p"))], ["l:p"])
    const f = p.modules[0]!.functions[0]! as unknown as { specs: unknown }
    f.specs = { requires: [v("l:p")], ensures: [v("l:__result")] }
    expect(scopeViolations(p)).toEqual([])
    expect(refs(program([ret(v("l:__result"))]))).toEqual(["l:__result"])
  })

  it("fails loudly: an internal error naming each violation", () => {
    expect(() => assertWellScoped(program([ret(v("l:q"))]))).toThrow(/^ts-lean internal error: ill-scoped TSIR[\s\S]*v:p\.ts#f: l:q is referenced where no enclosing scope binds it at p\.ts:1:1/)
    expect(() => assertWellScoped(program([ret(v("l:p"))], ["l:p"]))).not.toThrow()
  })

  it("runs on every extraction result: an ill-scoped program fails the extraction", async () => {
    const run = extractProgram(`${SILENT}/tsconfig.json`, {
      repoRoot: repositoryRoot(),
      annotate: (lowered) => {
        const keep = lowered.modules.flatMap((m) => m.functions).find((f) => f.name === "keep")!
        ;(keep as unknown as { body: TsirStmt[] }).body = [ret(v("l:elsewhere"))]
      },
    })
    await expect(run).rejects.toThrow(/ts-lean internal error: ill-scoped TSIR[\s\S]*l:elsewhere/)
  })
})
