import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { describe, expect, it } from "vitest"
import type { TsirModule } from "@ts-lean/tsir"
import { translate } from "../src/translation.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { recordings } from "./support/recorded-tsir.ts"
import { scalarTerm } from "./support/scalar-terms.ts"

/** T-P6-339: the JSON text of a union of texts or of scalars is that of the value it holds. A parameter or a field of such a type was refused,
 * and the text of a mixed one was an external of which nothing is known. */

const DIR = "packages/translate/test/fixtures/stringify-union-of-scalars"
const FILE = `${DIR}/input.ts`
const CASES = [0, 1, 2, 3, 4, 5] as const
const recorded = recordings(import.meta.url)

type Answer = { readonly fn: string; readonly k: number; readonly threw: boolean; readonly text: string }

async function inNode(): Promise<readonly Answer[]> {
  const node = (await import(pathToFileURL(join(REPO, FILE)).href)) as Readonly<Record<string, (k: number) => string>>
  return Object.entries(node).flatMap(([fn, run]) => CASES.map((k) => {
    try {
      return { fn, k, threw: false, text: run(k) }
    } catch (error) {
      return { fn, k, threw: true, text: error as string }
    }
  }))
}

function textOf(modules: readonly TsirModule[], answers: readonly Answer[]): string {
  const { declarations } = translate(modules)
  const mod = modules.find((m) => m.path === FILE)!
  const guards = answers.map(({ fn, k, threw, text }) => {
    const emitted = declarations.get(`v:${FILE}#${fn}`)!
    if (emitted.status !== "emitted") throw new Error(`${fn} is ${emitted.status}`)
    const arm = threw ? "some (.error (.thrown (.str v)))" : "some (.ok v)"
    return `#guard (match (show TsLean.JsResult TsLean.TslValue _ from ${emitted.lean} ${scalarTerm(k)}).run with | ${arm} => v == ${scalarTerm(text)} | _ => false) -- ${fn} ${k}`
  })
  return [HEADER([mod]), ...moduleText(mod), ...guards].join("\n") + "\n"
}

describe("`JSON.stringify` of a union of scalars (T-P6-339)", () => {
  it("calls no external", async () => {
    const { program, outcomes } = await recorded(`${DIR}/tsconfig.json`)
    expect(outcomes.filter((o) => o.decl.startsWith("v:") && o.status !== "extracted")).toEqual([])
    expect(JSON.stringify(program.modules)).not.toContain('"extCall"')
  })

  it("is Node's in the real Lean", { timeout: 900000 }, async () => {
    const { program } = await recorded(`${DIR}/tsconfig.json`)
    const answers = await inNode()
    // Each function tells two of the cases apart.
    expect([...new Set(answers.map((a) => a.fn))].filter((fn) => new Set(answers.filter((a) => a.fn === fn).map((a) => a.text)).size === 1)).toEqual([])
    expect(answers.filter((a) => a.threw).map((a) => `${a.fn} ${a.k} ${a.text}`)).toEqual([])
    const outcome = await lean(textOf(program.modules, answers), { name: "StringifyUnionOfScalars" })
    expect(outcome.output).not.toContain("error")
    expect(outcome.status).toBe(0)
  })

  it("control: Lean rejects another value", { timeout: 900000 }, async () => {
    const { program } = await recorded(`${DIR}/tsconfig.json`)
    const answers = (await inNode()).filter((a) => ["texts", "edges", "three"].includes(a.fn)).map((a) => ({ ...a, text: `${a.text}x` }))
    const outcome = await lean(textOf(program.modules, answers), { name: "StringifyUnionOfScalarsControl" })
    expect(outcome.output.match(/did not evaluate to `true`/g)).toHaveLength(3 * CASES.length)
  })

  it("each kind is written by its own encoder, under one match", async () => {
    const { program } = await recorded(`${DIR}/tsconfig.json`)
    const text = moduleText(program.modules.find((m) => m.path === FILE)!).join("\n")
    expect(text).toMatch(/TsLean\.Json\.stringify \(fun \((\S+) : \S+\) => match \1 with \| \.string (\S+) => TsLean\.Json\.str \2 \| \.number \2 => TsLean\.Json\.num \2\)/)
  })
})
