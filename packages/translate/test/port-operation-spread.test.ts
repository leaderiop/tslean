import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { beforeAll, describe, expect, it } from "vitest"
import type { TsirModule } from "@ts-lean/tsir"
import { DEFAULT_LEAN_ROOT, namespacePrefix } from "../src/lean-names.ts"
import { translate } from "../src/translation.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { portGuard, presentOperations } from "./support/port-run.ts"
import type { Args, Call } from "./support/port-run.ts"
import { FALSE_GUARD, expectRejected } from "./support/rejected.ts"
import { recordings } from "./support/recorded-tsir.ts"

const recorded = recordings(import.meta.url)

/** T-P6-249: the arguments of a port operation from a rest parameter on are its one list, spread arguments included, by the rule of a
 * call of a function of the program. Each function is run in Node over a port that records what it is given, and in the real Lean
 * compiler over a port that answers the same only to that. */

const DIR = "packages/translate/test/fixtures/port-operation-spread"
const a = { _tag: "A", v: 1 }
const a2 = { _tag: "A", v: 5 }
const c = { _tag: "C", v: 2 }
const b = { v: 9 }
const x = { v: 3, z: 4 }
const y = { v: 6, z: 7 }

interface Suite {
  readonly file: string
  readonly tag: string
  readonly key: string
  readonly cases: readonly (readonly [string, Args])[]
}
const SUITES: readonly Suite[] = [
  {
    file: "input.ts",
    tag: "PortTag",
    key: "t/Spread",
    cases: [
      ["alone", [[]]], ["alone", [[1, 2, 3]]], ["afterFixed", [x, [1, 2]]], ["afterFixed", [x, []]],
      ["spreadFirst", [[1, 2]]], ["spreadBetween", [5, [1, 2]]], ["spreadBetween", [5, []]], ["spreadTwice", [[1, 2], [3]]],
      ["spreadLiteral", [4]], ["spreadComputed", [[1, 2]]],
      ["betweenAll", [[x, y]]], ["betweenNull", [1, x]], ["betweenOmitted", [1]],
      ["voidedGiven", [[1, 2]]], ["voidedOmitted", []],
      ["variants", [[a, a2], c]], ["variants", [[], a]], ["records", [[x, y], b]], ["options", [[1, 2]]],
      ["fromSet", [new Set([4, 5])]], ["fromText", ["ab"]], ["textAfter", ["a\u{1F600}", "z"]],
      ["listOfLists", [[[x], [], [x, y]], [b]]], ["mutableList", [[x, y]]], ["aliasedList", [[1, 2]]], ["methodSpread", [[1, 2]]],
      ["optionalOperation", [[1, 2]]], ["used", [[1, 2]]],
      ["inOrder", [1, 2, [8]]], ["inOrder", [0, 1, [8]]], ["inOrder", [1, 0, [8]]], ["inOrder", [0, 0, []]],
    ],
  },
  { file: "accessors.ts", tag: "Svc", key: "t/Accessors", cases: [["accessorSpread", [x, [4, 5]]], ["accessorItems", [x]], ["accessorEmpty", [x]]] },
]

let modules: readonly TsirModule[]
beforeAll(async () => {
  modules = (await recorded(`${DIR}/tsconfig.json`)).program.modules
}, 600000)

describe("a spread argument of a port operation (T-P6-249)", () => {
  for (const { file, tag, key, cases } of SUITES) {
    it(`${file}: the operation is given the list Node passes, in the real Lean compiler`, { timeout: 900000 }, async () => {
      const rel = `${DIR}/${file}`
      const mod = modules.find((m) => m.path === rel)!
      const node = (await import(pathToFileURL(join(REPO, rel)).href)) as Record<string, unknown>
      expect(new Set(cases.map(([name]) => name))).toEqual(new Set(Object.keys(node).filter((name) => name !== tag)))
      expect([...translate([mod]).declarations].filter(([, d]) => d.status !== "emitted")).toEqual([])
      const emitted = moduleText(mod).join("\n")
      const port = { mod, emitted, node, tag, key }
      const seen = new Set<string>()
      const guard = (name: string, args: Args, change?: (call: Call) => Call): string => {
        const { text, calls } = portGuard(port, name, args, change)
        for (const { op } of calls) seen.add(op)
        return text
      }
      const head = [HEADER([mod]), emitted, `open ${namespacePrefix(rel, DEFAULT_LEAN_ROOT)}`]
      const outcome = await lean([...head, ...cases.map(([name, args]) => guard(name, args))].join("\n"), { name: "PortSpread", runTimeoutMs: 600000 })
      expect(outcome.output).not.toContain("error")
      expect(outcome.status).toBe(0)
      expect([...seen].sort()).toEqual([...presentOperations(port)].sort())
      // Control: the port answers only to the whole list Node passed.
      const [name, args] = cases.find(([, given]) => given.some((v) => Array.isArray(v) && v.length > 1))!
      const rejected = await lean([...head, guard(name, args, (call) => ({ ...call, args: call.args.slice(0, -1) }))].join("\n"), { name: "PortSpreadControl", runTimeoutMs: 600000 })
      expectRejected(rejected, FALSE_GUARD)
    })
  }
})
