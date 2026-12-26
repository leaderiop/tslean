import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { describe, expect, it } from "vitest"
import type { TsirModule } from "@ts-lean/tsir"
import { DEFAULT_LEAN_ROOT, namespacePrefix } from "../src/lean-names.ts"
import { jsStringTerm, lineCommentText } from "../src/print.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { recordings } from "./support/recorded-tsir.ts"

const recorded = recordings(import.meta.url)

/** T-P2-110: a module-level constant named like a type alias (`export const T = 3`
 * beside `export type T = { readonly q: number }`) was typed as the alias's record
 * by the front and refused TSL-E305, with its readers TSL-E217. The TSIR side is
 * pinned by `packages/front/test/constant-alias-name.test.ts` on the same fixture;
 * this file translates it and compares it with Node in the real Lean compiler
 * (`#guard` rows, so the guards are judged by Lean). It lives in the translator's
 * tests because it reaches the Lean probe: the front mutation run then keeps no
 * Lean-probe file (stryker.config.vitest.mjs). */

const DIR = "packages/front/test/fixtures/constant-alias-name"
const INPUT = `${DIR}/input.ts`

async function fixture(): Promise<TsirModule> {
  const { program } = await recorded(`${DIR}/tsconfig.json`)
  return program.modules.find((m) => m.path === INPUT) as TsirModule
}

describe("a module constant named like a type alias translates by its value (T-P2-110)", () => {
  it("the translation agrees with Node in the real Lean compiler", { timeout: 600000 }, async () => {
    const module = await fixture()
    const node = (await import(pathToFileURL(join(REPO, INPUT)).href)) as Record<string, unknown>
    const ns = namespacePrefix(INPUT, DEFAULT_LEAN_ROOT)
    const num = (v: number): string => `(TsLean.JsNum.int ${v < 0 ? `(${v})` : v})`
    const term = (v: unknown): string => (typeof v === "string" ? jsStringTerm(v) : num(v as number))
    const guards: string[] = []
    const guard = (label: string, call: string, value: unknown): void => {
      guards.push(`-- ${lineCommentText(label)} — Node: ${lineCommentText(JSON.stringify(value))}\n#guard (match ${call}.run with | some (.ok v) => decide (v = ${term(value)}) | _ => false)`)
    }
    // The constants themselves: plain values, compared directly.
    for (const name of ["T", "U", "I"]) {
      guards.push(`-- ${name} — Node: ${lineCommentText(JSON.stringify(node[name]))}\n#guard decide (${ns}.${name} = ${term(node[name])})`)
    }
    const call = node as Record<string, (...args: unknown[]) => unknown>
    for (const n of [-2, 0, 1, 5]) {
      guard(`useT(${n})`, `(${ns}.useT (ε := Empty) ${num(n)})`, call.useT!(n))
      guard(`useU(${n})`, `(${ns}.useU (ε := Empty) ${num(n)})`, call.useU!(n))
      guard(`roundT(${n})`, `(${ns}.roundT (ε := Empty) ${num(n)})`, call.roundT!(n))
    }
    for (const s of ["", "a", "i"]) guard(`useI(${JSON.stringify(s)})`, `(${ns}.useI (ε := Empty) ${jsStringTerm(s)})`, call.useI!(s))
    expect(guards.length).toBe(3 + 4 * 3 + 3)
    const emitted = moduleText(module).join("\n")
    expect(emitted).not.toMatch(/TSL-E\d\d\d/)
    const result = await lean(`${HEADER([module])}\n${emitted}\n${guards.join("\n")}\n`)
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
  })
})
