import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { describe, expect, it } from "vitest"
import { DEFAULT_LEAN_ROOT, namespacePrefix } from "../src/lean-names.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { recordings } from "./support/recorded-tsir.ts"

const recorded = recordings(import.meta.url)

/** T-P6-401: what stays accepted of a predicate that says a key is never a present `undefined`, and of the spreads beside it. Each row
 * runs in Node and is `#guard`ed in Lean. The spreads that are refused: `packages/front/test/predicate-over-a-present-undefined.test.ts`. */
const DIR = "packages/translate/test/fixtures/predicate-over-a-present-undefined"
const REL = `${DIR}/input.ts`

const num = (n: number): string => `(.int ${n})`
const FULL = { n: 9, k: 0 }
const full = "{ n := .int 9, k := .int 0 }"
const FULL_T = { t: "a", n: 9, k: 0 }
const fullT = "{ t := TsLean.JsString.ofUtf16 \"a\", n := .int 9, k := .int 0 }"
/** A value of `O` or `E`: a present `undefined` and an absent key are one in Lean. */
const optional = (n: number | undefined, k: number): string => `{ n := ${n === undefined ? "none" : `some ${num(n)}`}, k := ${num(k)} }`

/** A call: the function, its arguments in Node and in Lean, and what it gives; `fails` where the claim is false and the model says so. */
const ROWS: readonly (readonly [name: string, args: readonly unknown[], lean: string, answer: "number" | "optional" | "full" | "tagged" | "marked" | "fails"])[] = [
  ...[{ n: undefined, k: 1 }, { k: 1 }, { n: 4, k: 1 }, { n: 4, k: 2 }].flatMap((x: { readonly n?: number | undefined; readonly k: number }) => [
    ["fieldRead", [x], optional(x.n, x.k), "number"] as const,
    ["backToO", [x], optional(x.n, x.k), "optional"] as const,
  ]),
  ["claimedThere", [FULL, 4], `${full} (some ${num(4)})`, "full"],
  ["claimedThere", [FULL, undefined], `${full} none`, "fails"],
  ["own", [FULL, true], `${full} true`, "full"],
  ["own", [FULL, false], `${full} false`, "full"],
  ...[0, 1, 2].map((i) => ["byTag", [FULL_T, i], `${fullT} ${num(i)}`, "tagged"] as const),
  ...[0, 1, 2].map((i) => ["claimedVariant", [FULL_T, i], `${fullT} ${num(i)}`, "tagged"] as const),
  ["sameMarker", [undefined], "none", "marked"],
  ["sameMarker", [4], `(some ${num(4)})`, "marked"],
  ["ownUnknown", [], "", "marked"],
  ["addedKey", [FULL], full, "full"],
  ...["landsBack", "landsWider", "landsByName", "landsChosen", "landsChosenByName", "landsClaimed", "landsWhole", "spreadHolder"].map((name) => [name, [4], num(4), "number"] as const),
  ...["landsChosen", "landsChosenByName"].map((name) => [name, [0], num(name === "landsChosen" ? 9 : 0), "number"] as const),
  ["answersBack", [4], num(4), "optional"],
  ["boundary", [FULL, { k: 1 }], `${full} ${optional(undefined, 1)}`, "full"],
  ["boundary", [FULL, { n: 4, k: 1 }], `${full} ${optional(4, 1)}`, "full"],
]

const said = (answer: string, value: unknown): string => {
  if (answer === "number") return num(value as number)
  const { t, m, n, k } = value as { readonly t?: string; readonly m?: number; readonly n?: number; readonly k: number }
  if (answer === "optional") return optional(n, k)
  if (answer === "marked") return `{ m := ${num(m!)}, n := ${n === undefined ? "none" : `some ${num(n)}`}, p := none, k := ${num(k)} }`
  return `{ ${t === undefined ? "" : `t := TsLean.JsString.ofUtf16 "${t}", `}n := ${num(n!)}, k := ${num(k)} }`
}

describe("a predicate over a key that may be `undefined` (T-P6-401)", () => {
  it("what is accepted gives in Lean what Node gives", { timeout: 300_000 }, async () => {
    const mod = (await recorded(`${DIR}/tsconfig.json`)).program.modules.find((m) => m.path === REL)!
    const exports = (await import(pathToFileURL(join(REPO, REL)).href)) as Readonly<Record<string, (...args: readonly unknown[]) => unknown>>
    const guards = ROWS.map(([name, args, terms, answer]) => {
      const run = `TsLean.run (ε := TslValue) (${name} ${terms})`
      return answer === "fails" ? `example : (match ${run} with | some (.ok _) => false | _ => true) = true := by rfl` : `example : ${run} = some (.ok ${said(answer, exports[name]!(...args))}) := by rfl`
    })
    const probe = [HEADER([mod]), ...moduleText(mod), `open ${namespacePrefix(mod.path, DEFAULT_LEAN_ROOT)}`, ...guards, ""].join("\n")
    const outcome = await lean(probe, { name: "PredicateOverAPresentUndefined" })
    expect(outcome.output).not.toContain("error")
    expect(outcome.status).toBe(0)
  })
})
