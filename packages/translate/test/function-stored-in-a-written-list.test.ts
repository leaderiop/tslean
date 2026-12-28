import { pathToFileURL } from "node:url"
import { join } from "node:path"
import { beforeAll, describe, expect, it } from "vitest"
import type { TsirModule } from "@ts-lean/tsir"
import { DEFAULT_LEAN_ROOT, namespacePrefix } from "../src/lean-names.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { FALSE_GUARD, expectRejected } from "./support/rejected.ts"
import { recordings } from "./support/recorded-tsir.ts"
import { ENDS, numberTerm, thrownTest } from "./support/value-printer.ts"

const recorded = recordings(import.meta.url)

/** T-P6-270: a local function stored in a list, a map or another local that is written later is emitted at a type Lean can
 * elaborate. Every row runs the fixture function in Node and becomes a `#guard` on the emitted Lean (the value, or that it
 * throws), through the real compiler. */

const DIR = "packages/translate/test/fixtures/function-stored-in-a-written-list"
const REL = `${DIR}/input.ts`

type Js = (...args: readonly unknown[]) => unknown
type Observed = { readonly value: number } | { readonly thrown: unknown }

const NUMBERS = [0, 1, 2, 7]

let mod: TsirModule
let text: string
let js: Readonly<Record<string, Js>>

const parameters = (name: string): TsirModule["functions"][number]["params"] => mod.functions.find((f) => f.name === name)!.params

function observe(name: string, n: number): Observed {
  try {
    return { value: js[name]!(...parameters(name).map((p) => (p.type.k === "fn" ? (x: number) => x : n))) as number }
  } catch (thrown) {
    return { thrown }
  }
}

function guardFor(name: string, n: number, node: Observed): string {
  const call = [name, ...parameters(name).map((p) => (p.type.k === "fn" ? "(fun n => pure n)" : numberTerm(n)))].join(" ")
  const arm = "thrown" in node ? `| ${ENDS.throws(thrownTest(node.thrown, mod.functions.find((f) => f.name === name)!.throws, mod))}` : `| some (.ok v) => v == ${numberTerm(node.value)}`
  return `#guard (match ((${call} : TsLean.JsResult TsLean.TslValue TsLean.JsNum)).run with ${arm} | _ => false)`
}

const probe = (guards: readonly string[]): string => [HEADER([mod]), text, `open ${namespacePrefix(REL, DEFAULT_LEAN_ROOT)}`, ...guards].join("\n")

/** The locals of `fn` whose `let` names a function type, in source order. */
function ascribed(fn: string): readonly string[] {
  const body = new RegExp(`^def ${fn} [\\s\\S]*?(?=^(?:def|end|theorem) |(?![\\s\\S]))`, "m").exec(text)![0]
  return [...body.matchAll(/^ *let (?:mut )?(\w+) : (.*?) := /gm)].filter((m) => m[2]!.includes("JsResult")).map((m) => m[1]!)
}

beforeAll(async () => {
  const { program, outcomes } = await recorded(`${DIR}/tsconfig.json`)
  expect(outcomes.filter((o) => o.decl.startsWith(`v:${DIR}/`) && o.status !== "extracted")).toEqual([])
  mod = program.modules.find((m) => m.path === REL) as TsirModule
  text = moduleText(mod).join("\n")
  js = (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, Js>
}, 300000)

describe("a function stored in a local that is written later (T-P6-270)", () => {
  it("every row agrees with Node in the real Lean compiler, for every function of the fixture", { timeout: 900000 }, async () => {
    const names = Object.keys(js)
    expect(names.length).toBeGreaterThan(75)
    const observed = names.flatMap((name) => NUMBERS.map((n) => ({ name, n, node: observe(name, n) })))
    // Both outcomes occur, so neither arm of the guard is idle.
    expect(new Set(observed.map((o) => "thrown" in o.node))).toEqual(new Set([true, false]))
    const outcome = await lean(probe(observed.map((o) => guardFor(o.name, o.n, o.node))), { name: "FunctionStoredProbe" })
    expect(outcome.output).not.toContain("error")
    expect(outcome.status).toBe(0)
  })

  it("control: guards with a wrong outcome are rejected by the same probe", { timeout: 900000 }, async () => {
    const wrong = [guardFor("pushed", 1, { value: 2 }), guardFor("mayThrow", 0, { value: 0 }), guardFor("entered", 1, { thrown: true })]
    const outcome = await lean(probe(wrong), { name: "FunctionStoredControl" })
    expectRejected(outcome, FALSE_GUARD)
    expect(outcome.output.match(/did not evaluate to `true`/g)).toHaveLength(3)
  })

  it("a function that a use gives its type keeps its text; one stored where the type is open names it", () => {
    const names = Object.keys(js).filter((name) => name.startsWith("fixed"))
    expect(names.length).toBeGreaterThan(5)
    expect(names.filter((name) => ascribed(name).includes("f"))).toEqual([])
    // One of two locals that would each wait for the other has its type; two error types that meet are both the declared one.
    const named = { pushed: ["f"], readAndCalled: ["f"], entered: ["f"], reassigned: ["f"], crossed: ["f"], crossedLists: ["fs"], laterList: ["f", "fs"], calledBeforeStore: ["f", "g"], calledBeforeStoreEarlier: ["g", "f"] }
    expect(Object.fromEntries(Object.keys(named).map((name) => [name, ascribed(name)]))).toEqual(named)
  })
})
