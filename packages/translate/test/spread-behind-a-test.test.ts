import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { describe, expect, it } from "vitest"
import type { TsirModule } from "@ts-lean/tsir"
import { translate } from "../src/translation.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { recordings } from "./support/recorded-tsir.ts"
import { scalarTerm } from "./support/scalar-terms.ts"

/** T-P6-790: `...(a && b)` in an object literal has the value of Node, wherever it stands and whatever falsy value `a` has. As the
 * first source it gave Lean that does not compile, and after another one it was refused. */

const DIR = "packages/translate/test/fixtures/spread-behind-a-test"
const FILE = `${DIR}/input.ts`
const CASES = [0, 1, 2, 3] as const
const recorded = recordings(import.meta.url)

/** What a function gives in Node: its text, or the message of the error that it throws. */
type Answer = { readonly fn: string; readonly k: number; readonly threw: boolean; readonly text: string }

async function inNode(): Promise<readonly Answer[]> {
  const node = (await import(pathToFileURL(join(REPO, FILE)).href)) as Readonly<Record<string, (k: number) => string>>
  return Object.entries(node).flatMap(([fn, run]) => CASES.map((k) => {
    try {
      return { fn, k, threw: false, text: run(k) }
    } catch (error) {
      return { fn, k, threw: true, text: (error as Error).message }
    }
  }))
}

function textOf(modules: readonly TsirModule[], answers: readonly Answer[]): string {
  const { declarations } = translate(modules)
  const mod = modules.find((m) => m.path === FILE)!
  const guards = answers.map(({ fn, k, threw, text }) => {
    const emitted = declarations.get(`v:${FILE}#${fn}`)!
    if (emitted.status !== "emitted") throw new Error(`${fn} is ${emitted.status}`)
    const arm = threw ? "some (.error (.thrown (.recV [(_, _), (_, .str v)])))" : "some (.ok v)"
    return `#guard (match (${emitted.lean}${emitted.errorType === "generic" ? " (ε := Empty)" : ""} ${scalarTerm(k)}).run with | ${arm} => v == ${scalarTerm(text)} | _ => false) -- ${fn} ${k}`
  })
  return [HEADER([mod]), ...moduleText(mod), ...guards].join("\n") + "\n"
}

describe("the spread of `a && b` in an object literal (T-P6-790)", () => {
  it("is Node's in the real Lean, with the error that is thrown first", { timeout: 900000 }, async () => {
    const { program, outcomes } = await recorded(`${DIR}/tsconfig.json`)
    expect(outcomes.filter((o) => o.decl.startsWith(`v:${FILE}#`) && o.status !== "extracted")).toEqual([])
    const answers = await inNode()
    expect(answers).toHaveLength(46 * CASES.length)
    // Each function tells two of the cases apart.
    expect([...new Set(answers.map((a) => a.fn))].filter((fn) => new Set(answers.filter((a) => a.fn === fn).map((a) => a.text)).size === 1)).toEqual([])
    expect([...new Set(answers.filter((a) => a.threw).map((a) => `${a.fn} ${a.text}`))]).toEqual(["testThrows first", "order test", "order side", "orderLate test"])
    const outcome = await lean(textOf(program.modules, answers), { name: "SpreadBehindATest" })
    expect(outcome.output).not.toContain("error")
    expect(outcome.status).toBe(0)
  })

  it("control: Lean rejects another value and another error", { timeout: 900000 }, async () => {
    const { program } = await recorded(`${DIR}/tsconfig.json`)
    const answers = (await inNode()).filter((a) => ["first", "last", "order"].includes(a.fn)).map((a) => ({ ...a, text: `${a.text}x` }))
    const outcome = await lean(textOf(program.modules, answers), { name: "SpreadBehindATestControl" })
    expect(answers).toHaveLength(3 * CASES.length)
    expect(outcome.output.match(/did not evaluate to `true`/g)).toHaveLength(answers.length)
  })

  it("is refused where the test would be thrown away, where a key may hold `undefined`, and where the `&&` is not seen", async () => {
    const { program, outcomes } = await recorded(`${DIR}/tsconfig.json`)
    const named = Object.fromEntries(outcomes.filter((o) => o.decl.startsWith(`v:${DIR}/refused.ts#`) && o.status === "refused").map((o) => [o.decl.split("#")[1]!, o.codes]))
    expect(named).toEqual({ neverFalsyCall: ["TSL-E214"], explicitUndefined: ["TSL-E216"] })
    expect(program.diagnostics.filter((d) => d.code === "TSL-E214").map((d) => d.message)).toEqual([expect.stringContaining("an `a` whose type is never falsy")])
    expect(translate(program.modules).declarations.get(`v:${DIR}/refused.ts#behindSatisfies`)).toMatchObject({ status: "refused", code: "TSL-E500", detail: "the spread of a value that may be no record has no emission: write the test in the spread, `...(c ? x : {})`" })
  })

  it("is refused where a falsy `a` that the checker's type leaves out would take a key away that the literal must have", async () => {
    const node = (await import(pathToFileURL(join(REPO, `${DIR}/refused.ts`)).href)) as Readonly<Record<string, (k: number) => object>>
    const { program } = await recorded(`${DIR}/tsconfig.json`)
    const { declarations } = translate(program.modules)
    const falsy = Object.keys(node).filter((fn) => fn.startsWith("falsy"))
    expect(falsy).toHaveLength(10)
    const missing = "TSL-E500: an object literal whose type requires the key `m`, which a conditional spread may leave out, has no emission: JavaScript makes an object without it — write `...(t ? { m: … } : {})`"
    const why = new Map([...declarations].flatMap(([id, d]) => (d.status === "refused" ? [[id.split("#")[1]!, `${d.code}: ${d.detail}`]] : [])))
    for (const fn of falsy) {
      expect(Object.keys(node[fn]!(0)), fn).toEqual(["j"])
      const own = why.get(fn) ?? ""
      const callee = /^TSL-E507: uses (\S+),/.exec(own)?.[1]
      expect(callee === undefined ? own : why.get(callee), fn).toBe(missing)
    }
    expect(why.get("anything")).toBe("TSL-E500: the truthiness of a `lib` value is not decided by its static type")
  })
})
