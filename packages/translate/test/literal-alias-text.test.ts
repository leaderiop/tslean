import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { describe, expect, it } from "vitest"
import type { TsirModule } from "@ts-lean/tsir"
import { DEFAULT_LEAN_ROOT, namespacePrefix } from "../src/lean-names.ts"
import { jsStringTerm, lineCommentText } from "../src/print.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { recordings } from "./support/recorded-tsir.ts"

const recorded = recordings(import.meta.url)

/** T-P2-78: a string literal, a template literal or an identifier expression
 * whose text equals a type alias name was typed as that alias by the front
 * (`mapType`'s lookup by reference-site text), and the tag `"A"` beside the
 * record alias `A` made the translator refuse `mk` with TSL-E512. The TSIR side
 * is pinned by `packages/front/test/literal-alias-text.test.ts` on the same
 * fixture; this file translates it and compares it with Node in the real Lean
 * compiler (`#guard` rows, so the guards are judged by Lean). It lives in the
 * translator's tests because it reaches the Lean probe: the front mutation run
 * then keeps no Lean-probe file (stryker.config.vitest.mjs). */

const DIR = "packages/front/test/fixtures/literal-alias-text"
const INPUT = `${DIR}/input.ts`

async function fixture(): Promise<TsirModule> {
  const { program } = await recorded(`${DIR}/tsconfig.json`)
  return program.modules.find((m) => m.path === INPUT) as TsirModule
}

describe("a literal or expression named like a type alias translates by its own type (T-P2-78)", () => {
  it("the translation agrees with Node in the real Lean compiler", { timeout: 600000 }, async () => {
    const module = await fixture()
    const node = (await import(pathToFileURL(join(REPO, INPUT)).href)) as Record<string, (...args: never[]) => unknown>
    const ns = namespacePrefix(INPUT, DEFAULT_LEAN_ROOT)
    const num = (v: number): string => `(TsLean.JsNum.int ${v < 0 ? `(${v})` : v})`
    const term = (v: unknown): string => (typeof v === "string" ? jsStringTerm(v) : typeof v === "boolean" ? (v ? "true" : "false") : num(v as number))
    const guards: string[] = []
    const guard = (label: string, call: string, value: unknown): void => {
      guards.push(`-- ${lineCommentText(label)} — Node: ${lineCommentText(JSON.stringify(value))}\n#guard (match ${call}.run with | some (.ok v) => decide (v = ${term(value)}) | _ => false)`)
    }
    const call = node as unknown as Record<string, (...args: unknown[]) => unknown>
    for (const s of ["x", "y", "X", ""]) {
      guard(`g(${JSON.stringify(s)})`, `(${ns}.g (ε := Empty) ${jsStringTerm(s)})`, call.g!(s))
      guard(`tpl(${JSON.stringify(s)})`, `(${ns}.tpl (ε := Empty) ${jsStringTerm(s)})`, call.tpl!(s))
    }
    for (const n of [-1, 0, 1, 2]) {
      guard(`ret(${n})`, `(${ns}.ret (ε := Empty) ${num(n)})`, call.ret!(n))
      guard(`kindOf(${n})`, `(${ns}.kindOf (ε := Empty) ${num(n)})`, call.kindOf!(n))
      guard(`useT(${n})`, `(${ns}.useT (ε := Empty) ${num(n)})`, call.useT!(n))
      guard(`viaLocal(${n})`, `(${ns}.viaLocal (ε := Empty) ${num(n)})`, call.viaLocal!(n))
      guard(`localT(${n})`, `(${ns}.localT (ε := Empty) ${num(n)})`, call.localT!(n))
      guard(`pickT(${n}, "s")`, `(${ns}.pickT (ε := Empty) ${num(n)} ${jsStringTerm("s")})`, call.pickT!(n, "s"))
    }
    // `mk` itself: its kind is read back through `kindOf` above, and its result
    // is the variant whose tag Node reports.
    for (const n of [0, 1]) {
      const kind = (call.mk!(n) as { readonly kind: string }).kind
      guards.push(`-- mk(${n}).kind — Node: ${JSON.stringify(kind)}\n#guard (match (${ns}.mk (ε := Empty) ${num(n)}).run with | some (.ok (.${MK_VARIANT[kind]!} _)) => true | _ => false)`)
    }
    expect(guards.length).toBe(4 * 2 + 4 * 6 + 2)
    const emitted = moduleText(module).join("\n")
    expect(emitted).not.toMatch(/TSL-E5\d\d/)
    const result = await lean(`${HEADER([module])}\n${emitted}\n${guards.join("\n")}\n`)
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
  })
})

/** The constructor of `S`'s variant per tag (the variant names T-P2-51 synthesizes). */
const MK_VARIANT: Readonly<Record<string, string>> = { a: "a", A: "A" }
