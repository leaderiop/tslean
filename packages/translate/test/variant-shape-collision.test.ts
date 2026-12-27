import { pathToFileURL } from "node:url"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import type { TsirModule } from "@ts-lean/tsir"
import { translate } from "../src/translation.ts"
import { DEFAULT_LEAN_ROOT, namespacePrefix as prefixUnder } from "../src/lean-names.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { FALSE_GUARD, expectRejected } from "./support/rejected.ts"
import { recordings } from "./support/recorded-tsir.ts"

const recorded = recordings(import.meta.url)

/** T-P6-41: two unions that share a member of the same shape (declared separately, or one type literal that is a member
 * of both). A value of the SECOND union narrowed to that member is read through the second union's `tsAs_*`, never
 * projected on the union value (`Invalid field data … of type Union_…`). Each row runs the fixture function in Node
 * (this process imports the fixture) and becomes a `#guard` on the emitted Lean, through the real compiler. A shared
 * member whose two variant records are not one Lean type (discriminated by `_tag` in one union and by `kind` in the
 * other) is rebuilt with the one tag for the other (T-P6-398). The DRT run over the same fixture is
 * `packages/cli/test/drt-variant-shape-collision.test.ts`. */

const REL = "packages/front/test/fixtures/variant-shape-collision/input.ts"
const TSCONFIG = "packages/front/test/fixtures/variant-shape-collision/tsconfig.json"

type Kind = "num" | "Outcome" | "OutAlt" | "Safe" | "SafeAlt" | "SF" | "SS" | "Holder" | "MaybeSS" | "BF" | "BS" | "ByTag" | "ByKind" | "BySuccess" | "Wrap" | "WrapFirst" | "WrapSecond"

const SIGNATURES: Readonly<Record<string, { readonly param: Kind; readonly result: Kind }>> = {
  outcomeData: { param: "Outcome", result: "num" },
  altData: { param: "OutAlt", result: "num" },
  outcomeToAlt: { param: "Outcome", result: "OutAlt" },
  altToOutcome: { param: "OutAlt", result: "Outcome" },
  viaAlt: { param: "Outcome", result: "num" },
  safeData: { param: "Safe", result: "num" },
  safeAltData: { param: "SafeAlt", result: "num" },
  safeToAlt: { param: "Safe", result: "SafeAlt" },
  altToSafe: { param: "SafeAlt", result: "Safe" },
  sharedFirstData: { param: "SF", result: "num" },
  sharedSecondData: { param: "SS", result: "num" },
  holderData: { param: "Holder", result: "num" },
  maybeSecond: { param: "MaybeSS", result: "num" },
  secondToFirst: { param: "SS", result: "SF" },
  boolFirstData: { param: "BF", result: "num" },
  boolSecondData: { param: "BS", result: "num" },
  boolSecondToFirst: { param: "BS", result: "BF" },
  byTagData: { param: "ByTag", result: "num" },
  byKindData: { param: "ByKind", result: "num" },
  kindToTag: { param: "ByKind", result: "ByTag" },
  bySuccess: { param: "BySuccess", result: "num" },
  wrapData: { param: "Wrap", result: "num" },
  wrapFirstData: { param: "WrapFirst", result: "num" },
  wrapSecondToFirst: { param: "WrapSecond", result: "WrapFirst" },
}

const OUTCOMES = [{ _tag: "Ok", data: 5 }, { _tag: "Ok", data: -3 }, { _tag: "Err", error: "abc" }]
const ALTS = [{ _tag: "Ok", data: 7 }, { _tag: "Bad", code: 2 }]
const SAFES = [{ success: true, data: 9 }, { success: false, error: "bad" }]
const SAFE_ALTS = [{ success: true, data: 4 }, { success: false, code: 6 }]
const FIRSTS = [{ _tag: "Ok", data: 11 }, { _tag: "Err", error: "e" }]
const SECONDS = [{ _tag: "Ok", data: 12 }, { _tag: "Ok", data: 0 }, { _tag: "Bad", code: 13 }]
const BOOL_FIRSTS = [{ success: true, data: 8 }, { success: false, error: "xy" }]
const BOOL_SECONDS = [{ success: true, data: 3 }, { success: false, code: 5 }]
const WRAPS = [{ _tag: "Has", inner: { _tag: "Ok", data: 2 } }, { _tag: "Has", inner: { _tag: "Err", error: "ab" } }, { _tag: "Empty" }]
const BY_TAGS = [{ _tag: "A", kind: "x", data: 4 }, { _tag: "B", kind: "x", code: 6 }]
const BY_KINDS = [{ _tag: "A", kind: "x", data: 4 }, { _tag: "A", kind: "y", note: "abc" }]
const BY_SUCCESSES = [{ _tag: "A", success: true, data: 4 }, { _tag: "A", success: false, note: "abcd" }]

const ROWS: readonly { readonly fn: string; readonly arg: unknown }[] = [
  ...OUTCOMES.flatMap((arg) => ["outcomeData", "outcomeToAlt", "viaAlt"].map((fn) => ({ fn, arg }))),
  ...ALTS.flatMap((arg) => ["altData", "altToOutcome"].map((fn) => ({ fn, arg }))),
  ...SAFES.flatMap((arg) => ["safeData", "safeToAlt"].map((fn) => ({ fn, arg }))),
  ...SAFE_ALTS.flatMap((arg) => ["safeAltData", "altToSafe"].map((fn) => ({ fn, arg }))),
  ...FIRSTS.map((arg) => ({ fn: "sharedFirstData", arg })),
  ...SECONDS.flatMap((arg) => ["sharedSecondData", "secondToFirst"].map((fn) => ({ fn, arg }))),
  ...SECONDS.map((inner) => ({ fn: "holderData", arg: { inner } })),
  ...[...SECONDS, undefined].map((arg) => ({ fn: "maybeSecond", arg })),
  ...BOOL_FIRSTS.map((arg) => ({ fn: "boolFirstData", arg })),
  ...BOOL_SECONDS.flatMap((arg) => ["boolSecondData", "boolSecondToFirst"].map((fn) => ({ fn, arg }))),
  ...BY_TAGS.map((arg) => ({ fn: "byTagData", arg })),
  ...BY_KINDS.flatMap((arg) => ["byKindData", "kindToTag"].map((fn) => ({ fn, arg }))),
  ...BY_SUCCESSES.map((arg) => ({ fn: "bySuccess", arg })),
  ...WRAPS.map((arg) => ({ fn: "wrapData", arg })),
  ...WRAPS.map((arg) => ({ fn: "wrapFirstData", arg })),
  ...[...WRAPS.slice(0, 2), { _tag: "Gone", why: "w" }].map((arg) => ({ fn: "wrapSecondToFirst", arg })),
]

const namespacePrefix = (path: string): string => prefixUnder(path, DEFAULT_LEAN_ROOT)
const num = (v: number): string => `(TsLean.JsNum.int ${v < 0 ? `(${v})` : v})`
const str = (v: string): string => `(TsLean.JsString.ofUnits #[${Array.from({ length: v.length }, (_, k) => v.charCodeAt(k)).join(", ")}])`

/** The Lean union each union kind is, and its constructor term for a Node value. */
const UNIONS: Readonly<Partial<Record<Kind, string>>> = {
  Outcome: "Union_Outcome", OutAlt: "Union_OutAlt", Safe: "Union_SafeParse", SafeAlt: "Union_SafeAlt",
  SF: "Union_SharedFirst", SS: "Union_SharedSecond", BF: "Union_BoolFirst", BS: "Union_BoolSecond",
  ByTag: "Union_ByTag", ByKind: "Union_ByKind", BySuccess: "Union_BySuccess", Wrap: "Union_Wrap", WrapFirst: "Union_WrapFirst", WrapSecond: "Union_WrapSecond",
}

function term(kind: Kind, v: unknown): string {
  const o = v as Record<string, unknown>
  const payload = (): string => {
    const fields = Object.entries(o).filter(([k]) => k !== "_tag" && k !== "success")
    return `{ ${fields.map(([k, x]) => `${k} := ${typeof x === "number" ? num(x) : str(x as string)}`).join(", ")} }`
  }
  switch (kind) {
    case "num":
      return num(v as number)
    case "Holder":
      return `({ inner := ${term("SS", o["inner"])} } : Record_SecondHolder)`
    case "MaybeSS":
      return v === undefined ? "(none : Option Union_SharedSecond)" : `(some ${term("SS", v)})`
    case "Wrap":
    case "WrapFirst":
    case "WrapSecond":
      if (o["_tag"] === "Gone") return `(Union_WrapSecond.Gone { why := ${str(o["why"] as string)} })`
      return o["_tag"] === "Has" ? `(${UNIONS[kind] as string}.Has { inner := ${term("Outcome", o["inner"])} })` : `(${UNIONS[kind] as string}.Empty {})`
    case "ByTag":
    case "ByKind":
    case "BySuccess": {
      // The variant records hold every field but the constants of the type.
      const tagField = { ByTag: "_tag", ByKind: "kind", BySuccess: "success" }[kind]
      const rest = Object.entries(o).filter(([k]) => !["_tag", "kind", "success"].includes(k))
      return `(${UNIONS[kind] as string}.${String(o[tagField])} { ${rest.map(([k, x]) => `${k} := ${typeof x === "number" ? num(x) : str(x as string)}`).join(", ")} })`
    }
    default: {
      const tag = "_tag" in o ? String(o["_tag"]) : String(o["success"])
      return `(${UNIONS[kind] as string}.${tag} ${payload()})`
    }
  }
}

/** A union value has no `BEq`: a union result is compared through its encoding (the oracle's `enc_*`), a number directly. */
function equals(kind: Kind, actual: string, node: unknown): string {
  if (kind === "num") return `${actual} == ${term(kind, node)}`
  const enc = (value: string): string => `(TsLean.TslValue.toJson (${namespacePrefix(REL)}.Codec.enc_${UNIONS[kind] as string} ${value})).compress`
  return `${enc(actual)} == ${enc(term(kind, node))}`
}

function guardFor(row: { readonly fn: string; readonly arg: unknown }, node: unknown): string {
  const signature = SIGNATURES[row.fn] as { readonly param: Kind; readonly result: Kind }
  const call = `(${row.fn} (ε := Empty) ${term(signature.param, row.arg)})`
  return `-- ${row.fn}(${JSON.stringify(row.arg)}) — Node: ${JSON.stringify(node)}\n#guard (match ${call}.run with | some (.ok v) => ${equals(signature.result, "v", node)} | _ => false)`
}

async function extracted(): Promise<TsirModule> {
  const { program } = await recorded(TSCONFIG)
  return program.modules.find((m) => m.path === REL) as TsirModule
}

type Fn = (...args: unknown[]) => unknown

describe("a narrowed member shared with an earlier union's variant is the variant of its own union in the real Lean compiler (T-P6-41)", () => {
  it("every function is emitted, and a narrowed value of the second union is read through the second union's `tsAs_*`", async () => {
    const emitted = moduleText(await extracted()).join("\n")
    for (const fn of Object.keys(SIGNATURES)) expect(emitted, fn).toMatch(new RegExp(`^def ${fn} `, "m"))
    expect(emitted.match(/^-- TSL-E\d+: function \w+/gm)).toBeNull()
    // The member shared by declaration: the narrowed `u` of `SharedSecond` is `SharedSecond`'s `Ok` variant, and the
    // field of the holder is narrowed on its path, through `SharedSecond`'s own `tsAs_Ok`.
    expect(emitted).toMatch(/def sharedSecondData [^\n]*\n(?:[^\n]*\n)*? *let u_Ok_\d+ ← \(TsLeanCorpus\.[\w.]*\.Union_SharedSecond\.tsAs_Ok u\)\.getDM/)
    expect(emitted).toMatch(/def holderData [^\n]*\n(?:[^\n]*\n)*? *let inner_Ok_\d+ ← \(TsLeanCorpus\.[\w.]*\.Union_SharedSecond\.tsAs_Ok h\.inner\)\.getDM/)
    expect(emitted).toMatch(/def boolSecondData [^\n]*\n(?:[^\n]*\n)*? *let r_true_\d+ ← \(TsLeanCorpus\.[\w.]*\.Union_BoolSecond\.tsAs_true r\)\.getDM/)
    // No field of a variant is projected on a union value.
    expect(emitted).not.toMatch(/\b(?:u|r|h\.inner)\.(?:data|code|error)\b/)
  })

  it("a shared member whose variant records are two Lean types (discriminated by `_tag` and by `kind` or the boolean `success`) holds neither tag, so it is the variant of both (T-P6-398)", async () => {
    const translation = translate([await extracted()])
    expect([...translation.declarations.values()].filter((d) => d.status === "refused")).toEqual([])
    const emitted = moduleText(await extracted()).join("\n")
    expect(emitted).toMatch(/def kindToTag [^\n]*\n(?:[^\n]*\n)*? *let u_x_\d+ ← \(TsLeanCorpus\.[\w.]*\.Union_ByKind\.tsAs_x u\)\.getDM[^\n]*\n[^\n]*ByTag\.A u_x_\d+/)
  })

  it("every row agrees with Node", { timeout: 600000 }, async () => {
    const mod = await extracted()
    const exports = (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, Fn>
    const guards = ROWS.map((row) => guardFor(row, (exports[row.fn] as Fn)(row.arg)))
    const result = await lean(`${HEADER([mod])}\n${moduleText(mod).join("\n")}\nopen ${namespacePrefix(REL)}\n${guards.join("\n")}\n`, { name: "VariantShapeCollisionProbe" })
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
  })

  it("control: a guard asserting the other variant's result is rejected by the same probe", { timeout: 600000 }, async () => {
    const mod = await extracted()
    // `sharedSecondData({ _tag: "Ok", data: 12 })` is 12 in Node; claiming the `Bad` branch's `-code` must fail.
    const wrong = `#guard (match (sharedSecondData (ε := Empty) ${term("SS", { _tag: "Ok", data: 12 })}).run with | some (.ok v) => v == ${num(-12)} | _ => false)`
    const result = await lean(`${HEADER([mod])}\n${moduleText(mod).join("\n")}\nopen ${namespacePrefix(REL)}\n${wrong}\n`, { name: "VariantShapeCollisionControl" })
    expectRejected(result, FALSE_GUARD)
  })
})
