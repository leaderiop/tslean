import { pathToFileURL } from "node:url"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import type { TsirModule } from "@ts-lean/tsir"
import { errorTypeOf } from "../src/funs.ts"
import { indexProgram } from "../src/program.ts"
import { DEFAULT_LEAN_ROOT, namespacePrefix as prefixUnder } from "../src/lean-names.ts"
import { jsStringTerm } from "../src/print.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { FALSE_GUARD, expectRejected } from "./support/rejected.ts"
import { recordings } from "./support/recorded-tsir.ts"

const recorded = recordings(import.meta.url)

/** T-P2-82: two unions declared with a structurally identical member. A value of the SECOND union narrowed to that
 * member was typed at the FIRST union's variant record (the first claimant in declaration order), so the translator
 * found no union to narrow and emitted the member's reads as projections on the second union, which do not elaborate.
 * The narrowed member is now its own union's variant record: string and boolean tags, both declaration orders, every
 * member identical, a literal built against the second union and `Q | undefined`. Each row runs the fixture function
 * in Node (this process imports the fixture) and becomes a `#guard` on the emitted Lean, through the real compiler. */

const DIR = "packages/translate/test/fixtures/shared-member-variants"
const INPUT = `${DIR}/input.ts`
const id = (name: string): string => `t:${INPUT}#${name}`

type Field = readonly [name: string, kind: "n" | "s", optional?: true]
/** The unions of the fixture: tag field and, per tag, the payload fields (the tag is the constructor). */
const UNIONS: Readonly<Record<string, { readonly tag: string; readonly variants: Readonly<Record<string, readonly Field[]>> }>> = {
  N: { tag: "_tag", variants: { A: [["data", "n"]], B: [["error", "s"], ["note", "s", true]] } },
  L: { tag: "kind", variants: { x: [["v", "n"]], y: [["w", "s"]] } },
  U: { tag: "success", variants: { true: [["data", "n"]], false: [["error", "s"], ["code", "n"]] } },
  W: { tag: "ok", variants: { true: [["value", "n"], ["scale", "n"]], false: [["why", "s"]] } },
  Q: { tag: "tag", variants: { p: [["n", "n"]], q: [["s", "s"]] } },
  S: { tag: "_tag", variants: { A: [["data", "n"]], B: [["error", "s"]] } },
  M: { tag: "kind", variants: { x: [["v", "n"], ["extra", "n", true]], y: [["w", "s"]] } },
  T: { tag: "success", variants: { true: [["data", "n"]], false: [["error", "s"]] } },
  V: { tag: "ok", variants: { true: [["value", "n"], ["scale", "n"]], false: [["reason", "s"]] } },
  P: { tag: "tag", variants: { p: [["n", "n"]], q: [["s", "s"]] } },
}

const num = (v: number): string => `(TsLean.JsNum.int ${v < 0 ? `(${v})` : v})`
const scalar = (kind: "n" | "s", v: unknown): string => (kind === "s" ? jsStringTerm(v as string) : num(v as number))

function unionTerm(union: string, v: Record<string, unknown>): string {
  const { tag, variants } = UNIONS[union]!
  const ctor = String(v[tag])
  const fields = variants[ctor]!.map(([name, kind, optional]) => {
    const value = v[name]
    if (optional === true) return `${name} := ${value === undefined ? "none" : `(some ${scalar(kind, value)})`}`
    return `${name} := ${scalar(kind, value)}`
  })
  return `(Union_${union}.${ctor} { ${fields.join(", ")} })`
}

type Slot = "n" | "s" | `U:${string}` | `O:${string}`
const term = (slot: Slot, v: unknown): string => {
  if (slot === "n" || slot === "s") return scalar(slot, v)
  const union = slot.slice(2)
  if (slot.startsWith("O:")) return v === undefined ? `(none : Option Union_${union})` : `(some ${unionTerm(union, v as Record<string, unknown>)})`
  return unionTerm(union, v as Record<string, unknown>)
}

interface Signature { readonly params: readonly Slot[]; readonly result: Slot }
const SIGNATURES: Readonly<Record<string, Signature>> = {
  sData: { params: ["U:S"], result: "n" },
  nData: { params: ["U:N"], result: "n" },
  nError: { params: ["U:N"], result: "s" },
  mV: { params: ["U:M"], result: "n" },
  lV: { params: ["U:L"], result: "n" },
  lW: { params: ["U:L"], result: "s" },
  tData: { params: ["U:T"], result: "n" },
  uData: { params: ["U:U"], result: "n" },
  uCode: { params: ["U:U"], result: "n" },
  vValue: { params: ["U:V"], result: "n" },
  wValue: { params: ["U:W"], result: "n" },
  pN: { params: ["U:P"], result: "n" },
  qN: { params: ["U:Q"], result: "n" },
  qS: { params: ["U:Q"], result: "s" },
  mkN: { params: ["n"], result: "U:N" },
  mkU: { params: ["n"], result: "U:U" },
  mkQ: { params: ["n"], result: "U:Q" },
  viaQ: { params: ["U:Q"], result: "n" },
  maybeQ: { params: ["O:Q"], result: "n" },
  mixQ: { params: ["U:Q"], result: "n" },
  inlineN: { params: ["U:N"], result: "n" },
}

const VALUES: Readonly<Record<string, readonly Record<string, unknown>[]>> = {
  S: [{ _tag: "A", data: 4 }, { _tag: "B", error: "e" }],
  N: [{ _tag: "A", data: 4 }, { _tag: "A", data: -2 }, { _tag: "B", error: "e" }, { _tag: "B", error: "f", note: "n" }],
  M: [{ kind: "x", v: 3 }, { kind: "x", v: 5, extra: 1 }, { kind: "y", w: "w" }],
  L: [{ kind: "x", v: 3 }, { kind: "y", w: "w" }],
  T: [{ success: true, data: 9 }, { success: false, error: "bad" }],
  U: [{ success: true, data: 9 }, { success: false, error: "bad", code: 7 }],
  V: [{ ok: true, value: 2, scale: 3 }, { ok: false, reason: "r" }],
  W: [{ ok: true, value: 2, scale: 3 }, { ok: false, why: "y" }],
  P: [{ tag: "p", n: 6 }, { tag: "q", s: "s" }],
  Q: [{ tag: "p", n: 6 }, { tag: "p", n: -1 }, { tag: "q", s: "s" }],
}

const ROWS: readonly { readonly fn: string; readonly args: readonly unknown[] }[] = Object.entries(SIGNATURES).flatMap(([fn, { params }]) => {
  const slot = params[0]!
  if (slot === "n") return [0, 1, -3].map((n) => ({ fn, args: [n] }))
  const union = slot.slice(2)
  const values: unknown[] = [...VALUES[union]!, ...(slot.startsWith("O:") ? [undefined] : [])]
  return values.map((v) => ({ fn, args: [v] }))
})

async function extracted(): Promise<{ readonly mod: TsirModule; readonly outcomes: readonly { readonly decl: string; readonly status: string }[] }> {
  const { program, outcomes } = await recorded(`${DIR}/tsconfig.json`)
  return { mod: program.modules.find((m) => m.path === INPUT) as TsirModule, outcomes }
}

/** The declaration ids a function's TSIR body names (`#S`, `#NA`, …), sorted. */
const bodyRefs = (mod: TsirModule, fn: string): readonly string[] => {
  const decl = mod.functions.find((f) => f.name === fn)
  return [...new Set(JSON.stringify(decl?.body).match(/t:[^"#]*#[A-Za-z0-9_-]+/g) ?? [])].filter((r) => mod.types.some((t) => t.id === r && t.k !== "enum")).sort()
}

/** The Lean call of a fixture function on these arguments (the error type pinned for a generic one). */
function callOf(mod: TsirModule, fn: string, args: readonly unknown[]): string {
  const index = indexProgram([mod])
  const decl = mod.functions.find((f) => f.name === fn)!
  const generic = errorTypeOf(decl, index.throws(decl.id as string)) === "generic"
  const { params } = SIGNATURES[fn]!
  return `(${prefixUnder(INPUT, DEFAULT_LEAN_ROOT)}.${fn}${generic ? " (ε := Empty)" : ""}${args.map((a, k) => ` ${term(params[k]!, a)}`).join("")})`
}

describe("a narrowed member is the variant record of its own union, not of an earlier union of the same member shape (T-P2-82)", () => {
  it("each reader's TSIR names only its own union and that union's variant records", async () => {
    const { mod, outcomes } = await extracted()
    for (const fn of Object.keys(SIGNATURES)) expect([fn, outcomes.find((o) => o.decl === `v:${INPUT}#${fn}`)?.status]).toEqual([fn, "extracted"])
    // One union per alias: `Q | undefined` is an option of `Q`, and the inline union of `mixQ` is `Q`, not a second
    // same-shape union.
    expect(mod.types.filter((t) => t.k === "union").map((t) => t.id).sort()).toEqual(Object.keys(UNIONS).map(id).sort())
    const own = (fn: string, union: string, tags: readonly string[]): void => {
      const variant = (tag: string): string => id(`${union}${tag === "true" ? "True" : tag === "false" ? "False" : tag.toUpperCase()}`)
      expect([fn, bodyRefs(mod, fn)]).toEqual([fn, [id(union), ...tags.map(variant)].sort()])
    }
    own("sData", "S", ["A"])
    own("nData", "N", ["A"])
    own("nError", "N", ["B"])
    own("mV", "M", ["x"])
    own("lV", "L", ["x"])
    own("lW", "L", ["y"])
    own("tData", "T", ["true"])
    own("uData", "U", ["true"])
    own("uCode", "U", ["false"])
    own("vValue", "V", ["true"])
    own("wValue", "W", ["true"])
    own("pN", "P", ["p"])
    own("qN", "Q", ["p"])
    own("qS", "Q", ["q"])
    own("mixQ", "Q", ["p"])
    own("inlineN", "N", ["A"])
  })

  it("Schema structs share one checker symbol: a struct no union of that symbol claims is the variant of the union of its shape, and the module elaborates", { timeout: 600000 }, async () => {
    const SCHEMA = `${DIR}/schema/input.ts`
    const { program, outcomes } = await recorded(`${DIR}/schema/tsconfig.json`)
    const mod = program.modules.find((m) => m.path === SCHEMA) as TsirModule
    for (const fn of ["ssData", "kOf"]) expect([fn, outcomes.find((o) => o.decl === `v:${SCHEMA}#${fn}`)?.status]).toEqual([fn, "extracted"])
    const param = (fn: string) => mod.functions.find((f) => f.name === fn)?.params[0]?.type
    // `SK` is a variant of `K` by its shape (its symbol is also a member of the inline union of `ssData`, which does not claim it).
    expect(param("kOf")).toEqual({ k: "ref", decl: `t:${SCHEMA}#KK` })
    // The narrowed member of the inline union is a variant record of that union.
    const ss = param("ssData")
    const union = mod.types.find((t) => ss?.k === "ref" && t.id === ss.decl)
    expect(union?.k).toBe("union")
    const variantA = union?.k === "union" ? union.variants.find((v) => v.tag === "A")?.record : undefined
    expect(bodyRefs(mod, "ssData")).toContain(variantA)
    const result = await lean(`${HEADER([mod])}\n${moduleText(mod).join("\n")}\n`, { name: "SharedMemberVariantsSchema" })
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
  })

  it("every row agrees with Node in the real Lean compiler", { timeout: 600000 }, async () => {
    const { mod } = await extracted()
    const exports = (await import(pathToFileURL(join(REPO, INPUT)).href)) as Record<string, (...xs: unknown[]) => unknown>
    const prefix = prefixUnder(INPUT, DEFAULT_LEAN_ROOT)
    const guards = ROWS.map((row) => {
      const { result } = SIGNATURES[row.fn]!
      const node = exports[row.fn]!(...row.args)
      const call = callOf(mod, row.fn, row.args)
      const enc = (value: string): string => `(TsLean.TslValue.toJson (${prefix}.Codec.enc_Union_${result.slice(2)} ${value})).compress`
      const check = result === "n" || result === "s" ? `v == ${term(result, node)}` : `${enc("v")} == ${enc(term(result, node))}`
      return `-- ${row.fn}(${row.args.map((a) => JSON.stringify(a)).join(", ")}) — Node: ${JSON.stringify(node)}\n#guard (match ${call}.run with | some (.ok v) => ${check} | _ => false)`
    })
    const emitted = moduleText(mod).join("\n")
    expect(emitted).not.toMatch(/-- TSL-E5/)
    const result = await lean(`${HEADER([mod])}\n${emitted}\nopen ${prefix}\n${guards.join("\n")}\n`, { name: "SharedMemberVariantsProbe" })
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
  })

  it("control: a guard asserting another variant's result is rejected by the same probe", { timeout: 600000 }, async () => {
    const { mod } = await extracted()
    // `nData({ _tag: "A", data: 4 })` is 4 in Node; claiming the other branch's -1 must fail, and only that guard.
    const wrong = `#guard (match ${callOf(mod, "nData", [{ _tag: "A", data: 4 }])}.run with | some (.ok v) => v == ${num(-1)} | _ => false)`
    const result = await lean(`${HEADER([mod])}\n${moduleText(mod).join("\n")}\nopen ${prefixUnder(INPUT, DEFAULT_LEAN_ROOT)}\n${wrong}\n`, { name: "SharedMemberVariantsControl" })
    expectRejected(result, FALSE_GUARD)
    expect(result.output).toContain("did not evaluate to `true`")
  })
})
