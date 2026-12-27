import { pathToFileURL } from "node:url"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import type { TsirModule } from "@ts-lean/tsir"
import { DEFAULT_LEAN_ROOT, namespacePrefix as prefixUnder } from "../src/lean-names.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { FALSE_GUARD, expectRejected } from "./support/rejected.ts"
import { recordings } from "./support/recorded-tsir.ts"

const recorded = recordings(import.meta.url)

/** T-P2-80: a union value reached through a property path (`o.inner`, `p.mid.inner`, `h.t.value`), not a local, and
 * narrowed there by the checker (`o.inner._tag === "Ok" ? o.inner.data : …`) is read through the union's `tsAs_<tag>`
 * projection, as a narrowed union local is (`narrow`), so the module elaborates. String and boolean tags, one and two
 * levels of path, a union inside a variant, a narrowed path passed on as the variant record, and an optional field
 * holding the union. Each row runs the fixture function in Node (this process imports the fixture) and becomes a
 * `#guard` on the emitted Lean, through the real compiler. */

const DIR = "packages/translate/test/fixtures/union-narrowing-paths"
const REL = `${DIR}/input.ts`
const TSCONFIG = `${DIR}/tsconfig.json`

type Kind = "O" | "B" | "P" | "Q" | "H" | "M"

const SIGNATURES: Readonly<Record<string, Kind>> = {
  pa: "O",
  pb: "O",
  pIf: "O",
  passOn: "O",
  ba: "B",
  bb: "B",
  deep: "P",
  deepBool: "Q",
  nested: "H",
  maybe: "M",
}

const RS: readonly Record<string, unknown>[] = [{ _tag: "Ok", data: 5 }, { _tag: "Ok", data: -3 }, { _tag: "Err", error: "bad" }, { _tag: "Err", error: "" }]
const SS: readonly Record<string, unknown>[] = [{ success: true, data: 9 }, { success: false, error: "oops" }]
const OS = RS.map((inner) => ({ inner, z: 7 }))
const BS = SS.map((inner) => ({ inner, z: 11 }))

const ROWS: { readonly fn: string; readonly arg: unknown }[] = [
  ...OS.flatMap((o) => ["pa", "pb", "pIf", "passOn"].map((fn) => ({ fn, arg: o }))),
  ...BS.flatMap((b) => ["ba", "bb"].map((fn) => ({ fn, arg: b }))),
  ...OS.map((mid) => ({ fn: "deep", arg: { mid, w: 100 } })),
  ...BS.map((mid) => ({ fn: "deepBool", arg: { mid } })),
  ...[...RS.map((value) => ({ t: { _tag: "Some", value } })), { t: { _tag: "None" } }].map((h) => ({ fn: "nested", arg: h })),
  ...[...RS.map((inner) => ({ inner, z: 2 })), { z: 4 }].map((m) => ({ fn: "maybe", arg: m })),
]

const namespacePrefix = (path: string): string => prefixUnder(path, DEFAULT_LEAN_ROOT)

const num = (v: number): string => `(TsLean.JsNum.int ${v < 0 ? `(${v})` : v})`
/** Code units, so the value is exact. */
const str = (v: string): string => `(TsLean.JsString.ofUnits #[${Array.from({ length: v.length }, (_, k) => v.charCodeAt(k)).join(", ")}])`

function r(v: Record<string, unknown>): string {
  return v["_tag"] === "Ok" ? `(Union_R.Ok { data := ${num(v["data"] as number)} })` : `(Union_R.Err { error := ${str(v["error"] as string)} })`
}
function s(v: Record<string, unknown>): string {
  return v["success"] === true ? `(Union_S.true { data := ${num(v["data"] as number)} })` : `(Union_S.false { error := ${str(v["error"] as string)} })`
}

function term(kind: Kind, v: unknown): string {
  const o = v as Record<string, unknown>
  const at = (k: string): Record<string, unknown> => o[k] as Record<string, unknown>
  switch (kind) {
    case "O":
      return `({ inner := ${r(at("inner"))}, z := ${num(o["z"] as number)} } : Record_O)`
    case "B":
      return `({ inner := ${s(at("inner"))}, z := ${num(o["z"] as number)} } : Record_B)`
    case "P":
      return `({ mid := ${term("O", o["mid"])}, w := ${num(o["w"] as number)} } : Record_P)`
    case "Q":
      return `({ mid := ${term("B", o["mid"])} } : Record_Q)`
    case "H":
      return at("t")["_tag"] === "Some" ? `({ t := Union_T.Some { value := ${r(at("t")["value"] as Record<string, unknown>)} } } : Record_H)` : "({ t := Union_T.None {} } : Record_H)"
    case "M":
      return `({ inner := ${o["inner"] === undefined ? "none" : `(some ${r(at("inner"))})`}, z := ${num(o["z"] as number)} } : Record_M)`
  }
}

function guardFor(row: { readonly fn: string; readonly arg: unknown }, node: number): string {
  const call = `(${row.fn} (ε := Empty) ${term(SIGNATURES[row.fn] as Kind, row.arg)})`
  return `-- ${row.fn}(${JSON.stringify(row.arg)}) — Node: ${node}\n#guard (match ${call}.run with | some (.ok v) => v == ${num(node)} | _ => false)`
}

async function extracted(): Promise<TsirModule> {
  const { program } = await recorded(TSCONFIG)
  return program.modules.find((m) => m.path === REL) as TsirModule
}

type Fn = (arg: unknown) => number

describe("a union value narrowed through a property path is read through its variant projection and agrees with Node in the real Lean compiler (T-P2-80)", () => {
  it("the narrowed path read is extracted through `tsAs_<tag>`, never projected on the union", async () => {
    const emitted = moduleText(await extracted()).join("\n")
    // One level, string tag: `o.inner` at `Ok` is `(Union_R.tsAs_Ok o.inner).getDM …`, its `data` read on that.
    expect(emitted).toMatch(/let (inner_Ok_\d+) ← \([^\n]*Union_R\.tsAs_Ok o\.inner\)\.getDM \(TsLean\.failModel TsLean\.ModelError\.unsupported\)\n\s+pure \1\.data/)
    // Boolean tag: the `true`/`false` variants.
    expect(emitted).toMatch(/\([^\n]*Union_S\.tsAs_true o\.inner\)\.getDM/)
    expect(emitted).toMatch(/\([^\n]*Union_S\.tsAs_false o\.inner\)\.getDM/)
    // Two levels of path.
    expect(emitted).toMatch(/\([^\n]*Union_R\.tsAs_Ok p\.mid\.inner\)\.getDM/)
    expect(emitted).toMatch(/\([^\n]*Union_S\.tsAs_true q\.mid\.inner\)\.getDM/)
    // An optional field: unwrapped first, then narrowed.
    expect(emitted).toMatch(/let (inner_some_\d+) ← m\.inner\.getDM \(TsLean\.failModel TsLean\.ModelError\.unsupported\)\n\s+let inner_Ok_\d+ ← \([^\n]*Union_R\.tsAs_Ok \1\)\.getDM/)
    // No field of a variant is projected on the union value itself.
    expect(emitted).not.toMatch(/\b(?:o|m)\.inner\.(?:data|error)\b|\bp\.mid\.inner\.(?:data|error)\b|\bh\.t\.value\b/)
  })

  it("a path narrowed to another union's structurally identical variant record (T-P2-82, front) follows the rule of a local: projected through `tsAs_<tag>` exactly when the local is", async () => {
    const { program } = await recorded(TSCONFIG)
    const shared = program.modules.find((m) => m.path === `${DIR}/shared-member.ts`) as TsirModule
    const emitted = moduleText(shared).join("\n")
    const body = (fn: string): string => emitted.slice(emitted.indexOf(`def ${fn} `), emitted.indexOf("\ndef ", emitted.indexOf(`def ${fn} `) + 1))
    // The control: the first union's own local is narrowed.
    expect(body("localS")).toMatch(/Union_SX\.tsAs_A u\)/)
    // The path read and the local read of the second union agree, whatever the front types the narrowed member at
    // (today the first union's record, so neither is projected; once T-P2-82 lands, its own, so both are).
    const local = /Union_NX\.tsAs_A u\)/.test(body("localN"))
    const path = /Union_NX\.tsAs_A h\.inner\)/.test(body("pathN"))
    expect(path).toBe(local)
    // Never projected through the union the value is not declared at.
    expect(body("pathN")).not.toMatch(/Union_SX\.tsAs_/)
  })

  it("every row agrees with Node", { timeout: 600000 }, async () => {
    const mod = await extracted()
    const exports = (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, Fn>
    const guards = ROWS.map((row) => guardFor(row, (exports[row.fn] as Fn)(row.arg)))
    const result = await lean(`${HEADER([mod])}\n${moduleText(mod).join("\n")}\nopen ${namespacePrefix(REL)}\n${guards.join("\n")}\n`, { name: "UnionNarrowingPathsProbe" })
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
  })

  it("control: a guard asserting the other variant's result is rejected by the same probe", { timeout: 600000 }, async () => {
    const mod = await extracted()
    // `pa({ inner: { _tag: "Ok", data: 5 }, z: 7 })` is 5 in Node; claiming the `else` branch's `o.z` (7) must fail.
    const wrong = `#guard (match (pa (ε := Empty) ${term("O", { inner: { _tag: "Ok", data: 5 }, z: 7 })}).run with | some (.ok v) => v == ${num(7)} | _ => false)`
    const result = await lean(`${HEADER([mod])}\n${moduleText(mod).join("\n")}\nopen ${namespacePrefix(REL)}\n${wrong}\n`, { name: "UnionNarrowingPathsControl" })
    expectRejected(result, FALSE_GUARD)
  })
})
