import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { describe, expect, it } from "vitest"
import type { TsirModule } from "@ts-lean/tsir"
import { withBlocks } from "../src/program.ts"
import { translate } from "../src/translation.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { recordings } from "./support/recorded-tsir.ts"
import { scalarTerm } from "./support/scalar-terms.ts"

/** T-P6-766: `precision?: number | null` was refused (TSL-E123), as one `Option` has no place for both the missing key and `null`. The field is a
 * `TsLean.Nilable`. Each function of the fixture takes the number of a case (no key, `null`, 5, 0) and runs in Node and in the real Lean. */

const DIR = "packages/translate/test/fixtures/optional-field-with-null"
const FILES = ["input", "spreads"] as const
const CASES = [0, 1, 2, 3] as const
const recorded = recordings(import.meta.url)
const programOf = async () => (await recorded(`${DIR}/tsconfig.json`)).program
type Run = { readonly file: string; readonly fn: string; readonly k: number; readonly value: string | number | boolean }

async function runs(modules: readonly TsirModule[]): Promise<readonly Run[]> {
  const all: Run[] = []
  for (const file of FILES) {
    const node = (await import(pathToFileURL(join(REPO, `${DIR}/${file}.ts`)).href)) as Readonly<Record<string, (k: number) => Run["value"]>>
    const names = modules.find((m) => m.path === `${DIR}/${file}.ts`)!.functions.map((f) => f.name).filter((name) => name in node)
    expect([...names].sort(), file).toEqual(Object.keys(node).sort())
    for (const fn of names) for (const k of CASES) all.push({ file, fn, k, value: node[fn]!(k) })
  }
  return all
}

/** The text of the two modules, and a guard for each run: the emitted function gives this value. */
function textOf(modules: readonly TsirModule[], all: readonly Run[]): string {
  const { declarations } = translate(modules)
  const guards = all.map(({ file, fn, k, value }) => {
    const emitted = declarations.get(`v:${DIR}/${file}.ts#${fn}`)!
    if (emitted.status !== "emitted") throw new Error(`${fn} is ${emitted.status}`)
    return `#guard (match (${emitted.lean} (ε := Empty) ${scalarTerm(k)}).run with | some (.ok v) => v == ${scalarTerm(value as string)} | _ => false) -- ${fn} ${k}`
  })
  const kept = FILES.map((file) => modules.find((m) => m.path === `${DIR}/${file}.ts`)!)
  return [HEADER(kept), ...kept.flatMap((m) => moduleText(m)), ...guards].join("\n") + "\n"
}

describe("an optional field that also admits null (T-P6-766)", () => {
  it("is Node's in the real Lean: read, tested, written, spread and converted", { timeout: 900000 }, async () => {
    const { modules } = await programOf()
    const all = await runs(modules)
    expect(all).toHaveLength(45 * CASES.length)
    // Each function tells two of the cases apart.
    expect([...new Set(all.map((r) => r.fn))].filter((fn) => new Set(all.filter((r) => r.fn === fn).map((r) => r.value)).size === 1)).toEqual(["missing"])
    const outcome = await lean(textOf(modules, all), { name: "OptionalFieldWithNull" })
    expect(outcome.output).not.toContain("error")
    expect(outcome.status).toBe(0)
  })

  it("control: Lean rejects null where the key is missing, and the other way round", { timeout: 900000 }, async () => {
    const { modules } = await programOf()
    const all = (await runs(modules)).filter((r) => r.value === "absent" || r.value === "null").map((r) => ({ ...r, value: r.value === "null" ? "absent" : "null" }))
    expect(all.length).toBeGreaterThan(20)
    const outcome = await lean(textOf(modules, all), { name: "OptionalFieldWithNullControl" })
    expect(outcome.output.match(/did not evaluate to `true`/g)).toHaveLength(all.length)
  })

  it("the encoder leaves a missing key out, as Node's record does", async () => {
    const { modules } = await programOf()
    const { files } = translate(modules)
    const text = Object.entries(files).find(([path]) => path.endsWith("/OptionalFieldWithNull/Input.lean"))![1]
    expect(text).toContain('(match x.precision with | TsLean.Nilable.undef => [] | given => [("precision", (TsLean.Oracle.encNilable TsLean.Oracle.encNum) given)])')
  })

  it("the search for the blocks of a body passes a `null` label of a `switch`, where it ended in an error of its own", () => {
    const node = { k: "switch", cases: [{ labels: [null], body: [{ k: "break" }] }] }
    expect(withBlocks(node, (block) => block)).toBe(node)
    expect(withBlocks(node, () => [])).toEqual({ k: "switch", cases: [{ labels: [null], body: [] }] })
  })

  it("leaves refused what has no meaning in the model, each with its reason", async () => {
    const { modules, diagnostics } = await programOf()
    const { declarations } = translate(modules)
    const reason = (fn: string): string => {
      const found = declarations.get(`v:${DIR}/refused.ts#${fn}`)
      return found?.status === "refused" ? JSON.stringify(found) : `${found?.status}`
    }
    expect(reason("twoFields")).toContain("with anything but `null` or `undefined` has no emission")
    expect(reason("typeOf")).toContain("the type test `typeof` on a `option` value")
    expect(reason("inText")).toContain("has no exact ToString in the model")
    const loose = diagnostics.filter((d) => d.code === "TSL-E200")
    expect(loose).toHaveLength(3)
  })
})
