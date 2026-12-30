import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { beforeAll, describe, expect, it } from "vitest"
import type { TsirModule } from "@ts-lean/tsir"
import { DEFAULT_LEAN_ROOT, namespacePrefix } from "../src/lean-names.ts"
import { translate } from "../src/translation.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { FALSE_GUARD, expectRejected } from "./support/rejected.ts"
import { recordings } from "./support/recorded-tsir.ts"
import { numberTerm } from "./support/value-printer.ts"

const recorded = recordings(import.meta.url)

/** T-P6-336: programs that the checker accepts and that ended the extraction of their whole project with an internal error of the walk of the flows. A
 * call of a value that is no function, where a type predicate claims one, is refused at its function; a write to a field that the variants of a union
 * have at different types is Node's. */

const DIR = "packages/translate/test/fixtures/call-of-a-claimed-function"
const REL = `${DIR}/input.ts`

let mod: TsirModule
let text: string
let js: Readonly<Record<string, (n: number) => number>>
let writes: readonly string[]

const guardFor = (name: string, n: number, value: number): string =>
  `#guard (match ((${name} (ε := Empty) ${numberTerm(n)})).run with | some (.ok v) => v == ${numberTerm(value)} | _ => false)`
const probe = (guards: readonly string[]): string => [HEADER([mod]), text, `open ${namespacePrefix(REL, DEFAULT_LEAN_ROOT)}`, ...guards].join("\n")

beforeAll(async () => {
  const { program, outcomes } = await recorded(`${DIR}/tsconfig.json`)
  expect(outcomes.filter((o) => o.decl.startsWith(`v:${DIR}/`) && o.status !== "extracted")).toEqual([])
  mod = program.modules.find((m) => m.path === REL) as TsirModule
  text = moduleText(mod).join("\n")
  // `CALLED` runs no call: its predicate answers false in Node.
  js = (await import(pathToFileURL(join(REPO, REL)).href)) as unknown as typeof js
  writes = Object.keys(js).filter((name) => name.startsWith("writes"))
}, 300_000)

describe("a program whose checker accepts what the flow walk took for impossible (T-P6-336)", () => {
  it("each call of a value that is no function is refused at its function, and nothing else is", () => {
    const refused = new Map([...translate([mod]).declarations].flatMap(([id, o]) => (o.status === "refused" ? [[id.slice(id.indexOf("#") + 1), `${o.code} ${o.detail}`] as const] : [])))
    const held: Readonly<Record<string, string>> = {
      callsParameter: "Len", callsConstant: "Len", callsOption: "Len", callsUnionOfKinds: "BooleanOrLen", callsWithList: "Len", callsAsserted: "Len", callsElement: "Len",
      callsInClosure: "Len", callsWithoutArgument: "Len", callsText: "str", callsNumber: "num", callsBoolean: "bool", callsOptionalText: "str",
      callsList: "array", callsTextConstant: "str", CALLED: "Len",
    }
    expect([...refused.keys()].sort()).toEqual([...Object.keys(held), "callsUnknown"].sort())
    expect(refused.get("callsUnknown")).toMatch(/^TSL-E500 a call of `x`, which holds an `unknown` value, has no emission/)
    for (const [name, type] of Object.entries(held)) expect(refused.get(name), name).toMatch(new RegExp(`^TSL-E500 a value stored as a \`${type}\` .*\\(\`fn\`\\) has no emission`))
  })

  it("each write gives Node's value in the real Lean compiler", { timeout: 600_000 }, async () => {
    expect(writes.length).toBe(9)
    const outcome = await lean(probe(writes.flatMap((name) => [0, 3].map((n) => guardFor(name, n, js[name]!(n))))), { name: "ClaimedFunctionProbe" })
    expect(outcome.output).not.toContain("error")
    expect(outcome.status).toBe(0)
  })

  it("a guard of a wrong value is rejected", { timeout: 300_000 }, async () => {
    expectRejected(await lean(probe([guardFor("writesNumber", 3, 4)]), { name: "ClaimedFunctionControl" }), FALSE_GUARD)
  })
})
