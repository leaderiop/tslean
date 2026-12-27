import { readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import type { TsirType } from "@ts-lean/tsir"
import { variantNarrowing } from "../src/expr/narrowing.ts"
import { DEFAULT_LEAN_ROOT, leanNames } from "../src/lean-names.ts"
import { indexProgram } from "../src/program.ts"
import { translate } from "../src/translation.ts"
import { unionOf } from "../src/unions.ts"
import { REPO } from "./support/lean-probe.ts"
import { FALSE_GUARD, expectRejected } from "./support/rejected.ts"
import { probeScope } from "./support/probe-scope.ts"
import { recordings } from "./support/recorded-tsir.ts"
import { runsAsNode } from "./support/runs-as-node.ts"

/** T-P6-398: a member of two unions told apart by different properties has a record for each, and each record holds the tag that the
 * other leaves out. The translator refused a value read at the other record (TSL-E500), and a union where one told apart by another
 * property is expected (TSL-E512). The union a value goes to decides its tag. */

const recorded = recordings(import.meta.url)
const DIR = "packages/translate/test/fixtures/tag-of-the-target"
const BOTH = ["param", "callback", "contra", "co", "map", "opt", "nul", "hold", "tuple", "pred", "preds", "cast", "castOne", "tern", "alone", "nested", "widerField", "holdsItself", "someOfItself", "listedOfItself"]
const RUN = {
  user: ["narrowed", "optional", "converted", "rebuilt", "switched", "switchedNil", "filtered", "inField"],
  shared: ["test1", "test2", "call1", "call2", "spread1", "spread2", "cross1", "cross2", "list1", "field1", "opt1"],
  three: ["r1", "r2", "r3", "r4"],
  forward: BOTH,
  backward: BOTH,
}

const declarations = (name: string): readonly string[] =>
  readFileSync(join(REPO, DIR, `${name}.ts`), "utf8").split("\n").filter((line) => line !== "" && !line.startsWith("//"))

describe("the union a value goes to decides its tag (T-P6-398)", () => {
  it("every function agrees with Node in the real Lean compiler, and a wrong answer is rejected", { timeout: 600000 }, async () => {
    const { program, outcomes } = await recorded(`${DIR}/tsconfig.json`)
    expect(outcomes.filter((o) => o.status === "refused")).toEqual([])
    const modules = program.modules.filter((m) => m.path !== `${DIR}/claims.ts`)
    const { ran, agrees, wrong } = await runsAsNode(modules, DIR, ["members", "user", "shared", "three", "forward", "backward"], RUN)
    expect(ran).toHaveLength(63)
    expect(agrees.output).not.toContain("error")
    expect(agrees.status).toBe(0)
    expectRejected(wrong, FALSE_GUARD)
    expect(wrong.output.match(/error/g)).toHaveLength(1)
  })

  it("the two orders are one list of declarations, and every function runs", () => {
    expect(declarations("backward")).toEqual([...declarations("forward")].reverse())
    for (const [name, functions] of Object.entries(RUN)) {
      const exported = declarations(name).flatMap((line) => /^export function (\w+)\(n: number\): (?:number|boolean) /.exec(line)?.[1] ?? [])
      expect([...functions].sort(), name).toEqual(exported.sort())
    }
  })

  it("a claim of a tag the value does not say is refused, and the reference run finds a wrong claim where Lean does", async () => {
    const { program } = await recorded(`${DIR}/tsconfig.json`)
    const { declarations: declared } = translate([program.modules.find((m) => m.path === `${DIR}/claims.ts`)!])
    const of = (name: string): unknown => declared.get(`v:${DIR}/claims.ts#${name}`)
    // The variant holds `"io" | "net"`: nothing checks that its value is `"io"`, which a reader of the record claimed would take.
    for (const name of ["claimed", "third"]) expect(of(name), name).toMatchObject({ status: "refused", code: "TSL-E500", detail: expect.stringContaining("(an intersection of its `false` member with a record the union does not hold, as a type predicate narrows it) has no emission") })
    // A read of what the variant has asks nothing of the claim.
    expect(of("claimedE")).toMatchObject({ status: "emitted" })
    for (const name of ["wrongUnion", "wrongList"]) expect(of(name), name).toMatchObject({ status: "refused", code: "TSL-E502", detail: expect.stringContaining("(a value narrowed to a type it does not have)") })
    for (const name of ["rightUnion", "rightList"]) expect(of(name), name).toMatchObject({ status: "emitted" })
  })

  it("a variant of another union whose record says no tag of the union is none of its variants", async () => {
    const { program } = await recorded(`${DIR}/tsconfig.json`)
    const module = program.modules.find((m) => m.path === `${DIR}/claims.ts`)!
    const index = indexProgram([{ ...module, constants: [], functions: module.functions.filter((f) => f.name === "loose") }])
    const scope = probeScope(index, leanNames(index, DEFAULT_LEAN_ROOT), `v:${DIR}/claims.ts#loose`)
    const resultOf = (name: string): TsirType => module.functions.find((f) => f.name === name)!.result
    const [byOk, byKind] = [unionOf(resultOf("loose"), index.facts.types)!, unionOf(resultOf("q"), index.facts.types)!]
    const net: TsirType = { k: "ref", decl: byKind.variants.find((v) => v.tag === "net")!.record }
    expect(variantNarrowing(byKind, net, scope)).toMatchObject({ tag: "net" })
    expect(variantNarrowing(byOk, net, scope)).toBeUndefined()
  })
})
