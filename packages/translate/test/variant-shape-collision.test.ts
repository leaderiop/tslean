import { pathToFileURL } from "node:url"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import type { TsirModule } from "@ts-lean/tsir"
import { extractTypeValid } from "../../front/src/extract.ts"
import { translate } from "../src/translation.ts"
import { DEFAULT_LEAN_ROOT, namespacePrefix as prefixUnder } from "../src/lean-names.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"

/** T-P6-41: two unions that share a member of the same shape (declared separately, or one type literal that is a member
 * of both). A value of the SECOND union narrowed to that member is read through the second union's `tsAs_*`, never
 * projected on the union value (`Invalid field data … of type Union_…`). Each row runs the fixture function in Node
 * (this process imports the fixture) and becomes a `#guard` on the emitted Lean, through the real compiler. A shared
 * member whose two variant records are not one Lean type (discriminated by `_tag` in one union and by `kind` in the
 * other) is refused TSL-E500: a narrowing converts nothing (D-02). The DRT run over the same fixture is
 * `packages/cli/test/drt-variant-shape-collision.test.ts`. */

const REL = "packages/front/test/fixtures/variant-shape-collision/input.ts"
const TSCONFIG = "packages/front/test/fixtures/variant-shape-collision/tsconfig.json"

type Kind = "num" | "Outcome" | "OutAlt" | "Safe" | "SafeAlt" | "SF" | "SS" | "Holder" | "MaybeSS" | "BF" | "BS" | "ByTag" | "Wrap" | "WrapFirst"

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
  wrapData: { param: "Wrap", result: "num" },
  wrapFirstData: { param: "WrapFirst", result: "num" },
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
  ...WRAPS.map((arg) => ({ fn: "wrapData", arg })),
  ...WRAPS.map((arg) => ({ fn: "wrapFirstData", arg })),
]

const namespacePrefix = (path: string): string => prefixUnder(path, DEFAULT_LEAN_ROOT)
const num = (v: number): string => `(TsLean.JsNum.int ${v < 0 ? `(${v})` : v})`
const str = (v: string): string => `(TsLean.JsString.ofUnits #[${Array.from({ length: v.length }, (_, k) => v.charCodeAt(k)).join(", ")}])`

/** The Lean union each union kind is, and its constructor term for a Node value. */
const UNIONS: Readonly<Partial<Record<Kind, string>>> = {
  Outcome: "Union_Outcome", OutAlt: "Union_OutAlt", Safe: "Union_SafeParse", SafeAlt: "Union_SafeAlt",
  SF: "Union_SharedFirst", SS: "Union_SharedSecond", BF: "Union_BoolFirst", BS: "Union_BoolSecond",
  ByTag: "Union_ByTag", Wrap: "Union_Wrap", WrapFirst: "Union_WrapFirst",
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
      return o["_tag"] === "Has" ? `(${UNIONS[kind] as string}.Has { inner := ${term("Outcome", o["inner"])} })` : `(${UNIONS[kind] as string}.Empty {})`
    case "ByTag": {
      // Discriminated by `_tag`: its variant records hold `kind`.
      const { _tag: tag, ...rest } = o
      return `(Union_ByTag.${String(tag)} { ${Object.entries(rest).map(([k, x]) => `${k} := ${typeof x === "number" ? num(x) : str(x as string)}`).join(", ")} })`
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
  const { program } = await extractTypeValid(TSCONFIG, { repoRoot: REPO })
  return program.modules.find((m) => m.path === REL) as TsirModule
}

type Fn = (...args: unknown[]) => unknown

describe("a narrowed member shared with an earlier union's variant is the variant of its own union in the real Lean compiler (T-P6-41)", () => {
  it("every function is emitted, and a narrowed value of the second union is read through the second union's `tsAs_*`", async () => {
    const emitted = moduleText(await extracted()).join("\n")
    for (const fn of Object.keys(SIGNATURES)) expect(emitted, fn).toMatch(new RegExp(`^def ${fn} `, "m"))
    expect(emitted.match(/^-- TSL-E\d+: function \w+/gm)).toEqual(["-- TSL-E500: function byKindData", "-- TSL-E500: function bySuccess", "-- TSL-E500: function kindToTag", "-- TSL-E500: function wrapSecondToFirst"])
    // The member shared by declaration: the narrowed `u` of `SharedSecond` is `SharedSecond`'s `Ok` variant, and the
    // field of the holder is narrowed on its path, through `SharedSecond`'s own `tsAs_Ok`.
    expect(emitted).toMatch(/def sharedSecondData [^\n]*\n(?:[^\n]*\n)*? *let u_Ok_\d+ ← \(TsLeanCorpus\.[\w.]*\.Union_SharedSecond\.tsAs_Ok u\)\.getDM/)
    expect(emitted).toMatch(/def holderData [^\n]*\n(?:[^\n]*\n)*? *let inner_Ok_\d+ ← \(TsLeanCorpus\.[\w.]*\.Union_SharedSecond\.tsAs_Ok h\.inner\)\.getDM/)
    expect(emitted).toMatch(/def boolSecondData [^\n]*\n(?:[^\n]*\n)*? *let r_true_\d+ ← \(TsLeanCorpus\.[\w.]*\.Union_BoolSecond\.tsAs_true r\)\.getDM/)
    // No field of a variant is projected on a union value.
    expect(emitted).not.toMatch(/\b(?:u|r|h\.inner)\.(?:data|code|error)\b/)
  })

  it("a shared member whose variant records are two Lean types (discriminated by `_tag` and by `kind` or the boolean `success`; two nominal records) is refused TSL-E500, naming both unions", async () => {
    const translation = translate([await extracted()])
    const refused = [...translation.declarations.values()].flatMap((d) => (d.status === "refused" ? [d] : []))
    expect(refused.map((d) => [d.id, d.code])).toEqual([
      [`v:${REL}#byKindData`, "TSL-E500"],
      [`v:${REL}#bySuccess`, "TSL-E500"],
      [`v:${REL}#kindToTag`, "TSL-E500"],
      [`v:${REL}#wrapSecondToFirst`, "TSL-E500"],
    ])
    const detailOf = (fn: string): string | undefined => refused.find((d) => d.id === `v:${REL}#${fn}`)?.detail
    const detail = "a value of the union `ByKind` narrowed to its `x` member has no emission: the member is typed at a variant record of the union `ByTag` (a member shared by both unions), which is not the same Lean type as `ByKind`'s own variant record"
    for (const fn of ["byKindData", "kindToTag"]) expect(detailOf(fn), fn).toBe(detail)
    expect(detailOf("wrapSecondToFirst")).toBe("a value of the union `WrapSecond` narrowed to its `Has` member has no emission: the member is typed at a variant record of the union `WrapFirst` (a member shared by both unions), which is not the same Lean type as `WrapSecond`'s own variant record")
    // Discriminated by the boolean `success` in the second union: the tag is the boolean literal `true` the first union's
    // record holds (`heldTag`'s boolean arm), so the refusal names the `true` member.
    expect(detailOf("bySuccess")).toBe("a value of the union `BySuccess` narrowed to its `true` member has no emission: the member is typed at a variant record of the union `ByTagM` (a member shared by both unions), which is not the same Lean type as `BySuccess`'s own variant record")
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
    expect(result.status).not.toBe(0)
  })
})
