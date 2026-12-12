import { beforeEach, describe, expect, it } from "vitest"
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

describe("T-P0-54 the lowering scope ends with the function", () => {
  let x!: Extraction
  beforeEach(async () => {
    x = await extractCached(`${DIR}/tsconfig.json`, repositoryRoot())
  })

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
    // Not the `isArray` type test: a call of a local object's function-typed field (refused TSL-E214, T-CHK-42).
    expect(outcome(x, "shadow.ts", "localArray")).toMatchObject({ status: "refused", codes: ["TSL-E214"] })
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
describe("T-P0-54 silent variant: an ambient value spelled like an earlier parameter of the same type", () => {
  let x!: Extraction
  beforeEach(async () => {
    x = await extractCached(`${SILENT}/tsconfig.json`, repositoryRoot())
  })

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

/** T-P0-58: one id per binding. A bare block is spliced into its parent list,
 * so a shadowing `const x` that shared the outer id outlived the block. */
describe("T-P0-58 every binding of a declaration has its own id", () => {
  const refs = (p: TsirProgram) => scopeViolations(p).map((violation) => violation.ref)
  const whys = (p: TsirProgram) => scopeViolations(p).map((violation) => violation.why)
  const lambda = (param: string, body: TsirExpr, captures: readonly string[] = []): TsirExpr =>
    ({ k: "lambda", params: [{ id: param, name: param.slice(2), type: NUM }], body, captures, type: NUM, span: SPAN }) as unknown as TsirExpr

  it("rejects a second binding of an id in one list: the spliced bare block of the reviewer's probe", () => {
    // `const x = 5; { const x = a * 2 } return x`, spliced with one id per name.
    const p = program([letS("l:x", v("l:a")), letS("l:x", v("l:a")), ret(v("l:x"))], ["l:a"])
    expect(refs(p)).toEqual(["l:x"])
    expect(whys(p)[0]).toMatch(/bound twice in one declaration/)
  })

  it("rejects a rebinding in a nested scope, a sibling scope, a loop, a catch, a lambda, and of a parameter", () => {
    const iff = (then: TsirStmt[], els: TsirStmt[] = []): TsirStmt => ({ k: "if", cond: v("l:a"), then, else: els }) as unknown as TsirStmt
    expect(refs(program([letS("l:x", null), iff([letS("l:x", null)])], ["l:a"]))).toEqual(["l:x"])
    expect(refs(program([iff([letS("l:t", null)], [letS("l:t", null)])], ["l:a"]))).toEqual(["l:t"])
    expect(refs(program([letS("l:a", null)], ["l:a"]))).toEqual(["l:a"])
    expect(refs(program([{ k: "forOf", binding: "l:a", iterable: v("l:a"), body: [], label: null } as unknown as TsirStmt], ["l:a"]))).toEqual(["l:a"])
    expect(refs(program([{ k: "loop", kind: "for", init: [letS("l:i", null)], cond: null, update: [], body: [letS("l:i", null)], label: null } as unknown as TsirStmt]))).toEqual(["l:i"])
    expect(refs(program([{ k: "try", body: [], catchBinding: "l:a", handler: [], finalizer: null } as unknown as TsirStmt], ["l:a"]))).toEqual(["l:a"])
    expect(refs(program([ret(lambda("l:a", v("l:a")))], ["l:a"]))).toEqual(["l:a"])
    expect(refs(program([{ k: "expr", expr: lambda("l:y", v("l:y")) } as unknown as TsirStmt, ret(lambda("l:y", v("l:y")))]))).toEqual(["l:y"])
  })

  it("accepts the numbered ids the lowering issues for the same name", () => {
    const body: TsirStmt[] = [
      letS("l:x", v("l:a")),
      letS("l:x#2", v("l:x")),
      { k: "forOf", binding: "l:x#3", iterable: v("l:x#2"), body: [{ k: "expr", expr: lambda("l:x#4", v("l:x#4")) }], label: null } as unknown as TsirStmt,
      ret(v("l:x")),
    ]
    expect(scopeViolations(program(body, ["l:a"]))).toEqual([])
  })

  it("an extraction that binds an id twice fails loudly (the validator catches a regression of the lowering)", async () => {
    const run = extractProgram(`${SILENT}/tsconfig.json`, {
      repoRoot: repositoryRoot(),
      annotate: (lowered) => {
        const keep = lowered.modules.flatMap((m) => m.functions).find((f) => f.name === "keep")!
        const param = keep.params[0]!.id
        ;(keep as unknown as { body: TsirStmt[] }).body = [letS(param, v(param)), ret(v(param))]
      },
    })
    await expect(run).rejects.toThrow(/ts-lean internal error: ill-scoped TSIR[\s\S]*bound twice in one declaration/)
  })

  describe("the lowering: every shadowing shape of the Node-checked fixture", () => {
    const FIXTURE = "packages/translate/test/fixtures/shadowing"
    let x!: Extraction
    beforeEach(async () => {
      x = await extractCached(`${FIXTURE}/tsconfig.json`, repositoryRoot())
    })
    const fnOf = (name: string): TsirFunction => x.program.modules.find((m) => m.path === `${FIXTURE}/input.ts`)!.functions.find((f) => f.name === name)!
    const bindings = (value: unknown, out: string[] = []): string[] => {
      if (Array.isArray(value)) for (const item of value) bindings(item, out)
      else if (value !== null && typeof value === "object") {
        const node = value as Record<string, unknown>
        if (node["k"] === "let") out.push(String(node["id"]))
        if (node["k"] === "forOf") out.push(String(node["binding"]))
        if (node["k"] === "try" && node["catchBinding"] !== null) out.push(String(node["catchBinding"]))
        if (node["k"] === "lambda") out.push(...(node["params"] as { id: string }[]).map((p) => p.id))
        for (const key of Object.keys(node)) if (key !== "span" && key !== "type") bindings(node[key], out)
      }
      return out
    }

    it("extracts every function, well-scoped, with pairwise distinct binding ids", () => {
      expect(x.outcomes.filter((o) => o.decl.startsWith(`v:${FIXTURE}/`) && o.status !== "extracted").map((o) => o.decl)).toEqual([])
      expect(scopeViolations(x.program)).toEqual([])
      for (const f of x.program.modules.find((m) => m.path === `${FIXTURE}/input.ts`)!.functions) {
        const all = [...f.params.map((p) => p.id as string), ...bindings(f.body)]
        expect(new Set(all).size, f.name).toBe(all.length)
      }
    })

    it("bareConst: the block's `x` is `l:x#2`, the final return reads the outer `l:x`", () => {
      const body = fnOf("bareConst").body
      expect(body.map((s) => s.k)).toEqual(["let", "let", "if", "return"])
      expect(body[0]).toMatchObject({ k: "let", id: "l:x" })
      expect(body[1]).toMatchObject({ k: "let", id: "l:x#2", name: "x" })
      expect(body[2]).toMatchObject({ k: "if", then: [{ k: "return", value: { k: "var", ref: "l:x#2" } }] })
      expect(body[3]).toMatchObject({ k: "return", value: { k: "var", ref: "l:x" } })
    })

    it("blockThenOuter: the block's `y` (lowered first) is `l:y`, the outer declaration after it `l:y#2`", () => {
      const body = fnOf("blockThenOuter").body
      expect(body[0]).toMatchObject({ k: "let", id: "l:y" })
      expect(body[body.length - 2]).toMatchObject({ k: "let", id: "l:y#2" })
      expect(body[body.length - 1]).toMatchObject({ k: "return", value: { k: "var", ref: "l:y#2" } })
    })

    it("T-P0-56: facts keyed by id never merge a parameter with the binding that shadows it", () => {
      // On main at T-P0-54 `l:o` was listed both owned (the block's record)
      // and borrowed (the parameter), against spec 007 §2's disjointness.
      expect(fnOf("innerOwned").ownership).toEqual({ ownedLocals: ["l:o#2"], borrowedLocals: ["l:o", "l:k"], escapingLocals: [] })
      // A lambda-local `t` the lambda assigns is not the captured `t` (it was
      // refused TSL-E302 by name).
      expect(lambdas(fnOf("lambdaCaptureAndLocal").body)[0]!.captures).toEqual(["l:t"])
    })

    it("lambdaShadow: the lambda's parameter and its body `const` are numbered, the captures are the outer bindings", () => {
      const f = fnOf("lambdaShadow")
      expect(lambdas(f.body)[0]).toEqual({ captures: [], params: ["l:x#2"] })
      expect(bindings(f.body)).toContain("l:k#2")
      expect(localRefs(f.body.at(-1))).toEqual(new Set(["l:ys", "l:x", "l:k", "l:a", "l:b"]))
    })
  })
})

/** T-CHK-16: the environment of a statement list is copied once per list, not once per `let`. */
describe("T-CHK-16 the scope check is linear in the number of locals of a block", () => {
  it("40,000 `const`s in one function body are checked in seconds, and every one is in scope for the rest of the list", () => {
    const n = 40_000
    const body: TsirStmt[] = Array.from({ length: n }, (_, i) => letS(`l:v${i}`, i === 0 ? null : v(`l:v${i - 1}`)))
    body.push(ret(v(`l:v${n - 1}`)))
    const started = Date.now()
    expect(scopeViolations(program(body))).toEqual([])
    expect(Date.now() - started).toBeLessThan(10_000)
  })

  it("a `let` of an inner list does not leak into the outer list, however many `let`s precede it", () => {
    const iff = (then: TsirStmt[]): TsirStmt => ({ k: "if", cond: v("l:a"), then, else: [] }) as unknown as TsirStmt
    const p = program([letS("l:x", null), letS("l:y", null), iff([letS("l:inner", null), ret(v("l:inner"))]), letS("l:z", v("l:y")), ret(v("l:inner"))], ["l:a"])
    expect(scopeViolations(p).map((violation) => violation.ref)).toEqual(["l:inner"])
  })

  it("a `let` after a nested list is not visible to the nested list that came before it", () => {
    const iff = (then: TsirStmt[]): TsirStmt => ({ k: "if", cond: v("l:a"), then, else: [] }) as unknown as TsirStmt
    const p = program([letS("l:x", null), iff([ret(v("l:late"))]), letS("l:late", null)], ["l:a"])
    expect(scopeViolations(p).map((violation) => violation.ref)).toEqual(["l:late"])
  })
})
