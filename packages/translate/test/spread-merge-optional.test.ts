import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { describe, expect, it } from "vitest"
import type { TsirModule, TsirType } from "@ts-lean/tsir"
import { DEFAULT_LEAN_ROOT, declName, namespacePrefix as prefixUnder } from "../src/lean-names.ts"
import { translate } from "../src/translation.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { recordings } from "./support/recorded-tsir.ts"

const recorded = recordings(import.meta.url)

/** T-OUT-08: a spread merge whose required slot meets an OPTIONAL source first (`{ ...opt, ...req }`) is a valid
 * TypeScript value (the later required source always supplies the key), and `translate()` emitted it as an exception
 * (`emitExpr: spreadMerge required field p has only an optional source`, recorded on `main` before the fix). The slot is
 * decided by the LAST source that always supplies it; an optional source after it refines the value. Every row runs the
 * fixture function in Node (this process imports the fixture) and becomes a `#guard` on the emitted Lean, through the
 * real compiler. */

const DIR = "packages/translate/test/fixtures/spread-merge-optional"
const REL = `${DIR}/input.ts`
const namespacePrefix = (path: string): string => prefixUnder(path, DEFAULT_LEAN_ROOT)

interface Row {
  readonly fn: string
  readonly args: readonly unknown[]
}

const O = (p?: number): { p?: number } => (p === undefined ? {} : { p })
const R = (p: number): { p: number } => ({ p })

const ROWS: readonly Row[] = [
  // { ...opt, ...req }: the later required source wins whatever the optional one holds
  { fn: "optReq", args: [O(5), R(2)] },
  { fn: "optReq", args: [O(), R(2)] },
  // { ...req, ...opt }: the optional source wins only when present
  { fn: "reqOpt", args: [R(1), O(5)] },
  { fn: "reqOpt", args: [R(1), O()] },
  // { ...opt1, ...opt2, ...req }
  { fn: "optOptReq", args: [O(5), O(6), R(2)] },
  { fn: "optOptReq", args: [O(), O(6), R(2)] },
  { fn: "optOptReq", args: [O(), O(), R(2)] },
  // { ...req, ...opt1, ...opt2 }: the last present source wins, else the required one
  { fn: "reqOptOpt", args: [R(1), O(2), O(3)] },
  { fn: "reqOptOpt", args: [R(1), O(2), O()] },
  { fn: "reqOptOpt", args: [R(1), O(), O(3)] },
  { fn: "reqOptOpt", args: [R(1), O(), O()] },
  // { p: 1, ...opt } and { ...opt, p: 1 }
  { fn: "propsOpt", args: [O(7)] },
  { fn: "propsOpt", args: [O()] },
  { fn: "optProps", args: [O(7)] },
  { fn: "optProps", args: [O()] },
  // an optional SLOT with optional sources (unchanged behaviour)
  { fn: "optSlot", args: [O(1), O(2)] },
  { fn: "optSlot", args: [O(1), O()] },
  { fn: "optSlot", args: [O(), O(2)] },
  { fn: "optSlot", args: [O(), O()] },
  // { ...opt, ...req, ...opt }: an optional source after the required one refines it, one before it is overwritten
  { fn: "optReqOpt", args: [O(5), R(2), O()] },
  { fn: "optReqOpt", args: [O(5), R(2), O(3)] },
  { fn: "optReqOpt", args: [O(), R(2), O(3)] },
  // a conditional spread around the optional source, then the required source
  { fn: "whenOptReq", args: [true, O(5), O(6), R(2)] },
  { fn: "whenOptReq", args: [false, O(), O(6), R(2)] },
  // a conditional spread of the optional source after the required one
  { fn: "whenReqOpt", args: [true, R(1), O(2), O()] },
  { fn: "whenReqOpt", args: [false, R(1), O(2), O()] },
  { fn: "whenReqOpt", args: [false, R(1), O(2), O(4)] },
  { fn: "whenReqOpt", args: [true, R(1), O(), O(4)] },
  // two required sources: the later one wins (reviewer addition: kills "the first always-supplying source is the base")
  { fn: "reqReq", args: [R(1), R(2)] },
  { fn: "optReqReq", args: [O(5), R(1), R(2)] },
  { fn: "optReqReq", args: [O(), R(1), R(2)] },
  // an explicit property after an optional spread overrides it
  { fn: "reqThenProps", args: [R(1), O(2)] },
  { fn: "reqThenProps", args: [R(1), O()] },
  // a conditional spread of the required source after two optional ones
  { fn: "whenOptOptReq", args: [true, O(5), O(6), R(2), R(3)] },
  { fn: "whenOptOptReq", args: [false, O(), O(), R(2), R(3)] },
]

async function fixture(): Promise<TsirModule> {
  const { program, outcomes } = await recorded(`${DIR}/tsconfig.json`)
  expect(outcomes.filter((o) => o.decl.startsWith(`v:${REL}#`) && o.status !== "extracted")).toEqual([])
  return program.modules.find((m) => m.path === REL) as TsirModule
}

/** The Lean term of a JavaScript value at a TSIR type. */
function term(v: unknown, type: TsirType, mod: TsirModule): string {
  switch (type.k) {
    case "num":
      return `(TsLean.JsNum.int ${(v as number) < 0 ? `(${v})` : v})`
    case "bool":
      return v ? "true" : "false"
    case "option":
      return v === undefined ? "none" : `(some ${term(v, type.some, mod)})`
    case "ref": {
      const decl = mod.types.find((t) => t.id === type.decl)
      if (decl === undefined || decl.k !== "record") throw new Error(`not a record: ${type.decl}`)
      const record = v as Record<string, unknown>
      const fields = decl.fields.map((f) => `${f.name} := ${f.optional && f.type.k !== "option" ? term(record[f.name], { k: "option", some: f.type, none: "undef" }, mod) : term(record[f.name], f.type, mod)}`)
      return `({ ${fields.join(", ")} } : ${declName(type.decl, "record")})`
    }
    default:
      throw new Error(`no Lean term at ${type.k}`)
  }
}

/** `v` equals the Node value `node`: record by field (the emitted records derive no `DecidableEq`). */
function equal(node: unknown, type: TsirType, mod: TsirModule): string {
  const decl = type.k === "ref" ? mod.types.find((t) => t.id === type.decl) : undefined
  if (decl === undefined || decl.k !== "record") throw new Error("the rows return records")
  const record = node as Record<string, unknown>
  const field = (f: (typeof decl.fields)[number]): string =>
    `decide (v.${f.name} = ${f.optional && f.type.k !== "option" ? term(record[f.name], { k: "option", some: f.type, none: "undef" }, mod) : term(record[f.name], f.type, mod)})`
  return decl.fields.length === 0 ? "true" : decl.fields.map(field).join(" && ")
}

/** The functions whose error type is generic (`{ε : Type}`): called at `Empty`. */
function genericFunctions(mod: TsirModule): ReadonlySet<string> {
  const translation = translate([mod])
  return new Set(mod.functions.filter((f) => {
    const o = translation.declarations.get(f.id as string)
    return o?.status === "emitted" && o.errorType === "generic"
  }).map((f) => f.name))
}

async function guardsOf(mod: TsirModule): Promise<string[]> {
  const exports = (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, (...xs: unknown[]) => unknown>
  const generic = genericFunctions(mod)
  return ROWS.map((row) => {
    const fn = mod.functions.find((f) => f.name === row.fn)!
    const node = exports[row.fn]!(...row.args)
    const params = fn.params.map((p, i) => term(row.args[i], p.type, mod))
    const call = `(${row.fn}${generic.has(row.fn) ? " (ε := Empty)" : ""} ${params.join(" ")})`
    return `-- ${row.fn}(${row.args.map((a) => JSON.stringify(a)).join(", ")}) — Node: ${JSON.stringify(node)}\n#guard (match ${call}.run with | some (.ok v) => ${equal(node, fn.result, mod)} | _ => false)`
  })
}

describe("a spread merge with an optional source over a required slot, in the real Lean compiler against fresh Node runs (T-OUT-08)", () => {
  it("translate() returns an outcome for every declaration of the fixture (no emitExpr throw), none refused", async () => {
    const mod = await fixture()
    const translation = translate([mod])
    for (const f of mod.functions) expect(translation.declarations.get(f.id as string)?.status, f.name).toBe("emitted")
    expect(translation.projectRefusals).toEqual([])
  })

  it("every row agrees with Node: the last always-supplying source decides, optional sources after it refine", { timeout: 900000 }, async () => {
    const mod = await fixture()
    const guards = await guardsOf(mod)
    const emitted = moduleText(mod).join("\n")
    const text = [HEADER([mod]), emitted, `open ${namespacePrefix(REL)}`, ...guards].join("\n")
    const result = await lean(text)
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
    expect(guards.length).toBe(ROWS.length)
    // Every function of the fixture is exercised by at least one row.
    expect(new Set(ROWS.map((r) => r.fn))).toEqual(new Set(mod.functions.map((f) => f.name)))
  })
})
