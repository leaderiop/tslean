import { pathToFileURL } from "node:url"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import type { TsirModule, TsirType } from "@ts-lean/tsir"
import { DEFAULT_LEAN_ROOT, declName, namespacePrefix as prefixUnder } from "../src/lean-names.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { NOT_RUN, expectRejected } from "./support/rejected.ts"
import { recordings } from "./support/recorded-tsir.ts"

const recorded = recordings(import.meta.url)

const namespacePrefix = (path: string): string => prefixUnder(path, DEFAULT_LEAN_ROOT)

/** T-CHK-11 (C09.9): two anonymous object types with the same field names and different field types are two
 * Lean declarations, and each function's parameter is the one its own TypeScript type denotes. Before the fix
 * both were `Record_RecordA` (the first registered won), so `sumNums` was declared over the `string[]` record
 * and Lean accepted the module (nothing in it disagreed). Each row runs the fixture function in Node (this
 * process imports the fixture) and becomes a `#guard` on the emitted Lean, through the real compiler. */

const REL = "packages/translate/test/fixtures/record-identity/input.ts"

async function fixture(): Promise<TsirModule> {
  const { program, outcomes } = await recorded("packages/translate/test/fixtures/record-identity/tsconfig.json")
  expect(outcomes.filter((o) => o.decl.startsWith(`v:${REL}#`) && o.status !== "extracted")).toEqual([])
  return program.modules.find((m) => m.path === REL) as TsirModule
}

const refId = (type: TsirType): string => {
  if (type.k !== "ref") throw new Error(`not a ref: ${JSON.stringify(type)}`)
  return type.decl
}

/** The Lean spelling of the declaration a function's first parameter refs. */
function paramRecord(mod: TsirModule, fn: string): string {
  const found = mod.functions.find((f) => f.name === fn)
  if (found === undefined) throw new Error(`no function ${fn}`)
  return declName(refId(found.params[0]!.type), "record")
}

const num = (n: number): string => `(TsLean.JsNum.int ${n < 0 ? `(${n})` : n})`
const str = (s: string): string => `(TsLean.JsString.ofUtf16 ${JSON.stringify(s)})`
const list = (xs: readonly string[]): string => `[${xs.join(", ")}]`

type Exports = Record<string, (arg: unknown) => unknown>
const importFixture = async (): Promise<Exports> => (await import(pathToFileURL(join(REPO, REL)).href)) as Exports

describe("same field names, different field types: two Lean records (T-CHK-11)", () => {
  it("every row agrees with Node, in the real Lean compiler", { timeout: 600000 }, async () => {
    const mod = await fixture()
    const exports = await importFixture()
    const numRec = paramRecord(mod, "sumNums")
    const strRec = paramRecord(mod, "joinStrs")
    expect(numRec).not.toBe(strRec)
    expect(paramRecord(mod, "sumPair")).not.toBe(paramRecord(mod, "joinPair"))
    // The unions: two unnamed unions over the tags x / y, with different payloads, are two inductives.
    const unionOf = (fn: string): string => declName(refId(mod.functions.find((f) => f.name === fn)!.params[0]!.type), "union")
    expect(unionOf("countNums")).not.toBe(unionOf("countStrs"))
    const variantRecord = (fn: string): string => {
      const id = refId(mod.functions.find((f) => f.name === fn)!.params[0]!.type)
      const union = mod.types.find((d) => d.id === id)
      if (union?.k !== "union") throw new Error("not a union")
      return declName(union.variants.find((v) => v.tag === "x")!.record, "record")
    }
    const emptyRecord = (fn: string): string => {
      const id = refId(mod.functions.find((f) => f.name === fn)!.params[0]!.type)
      const union = mod.types.find((d) => d.id === id)
      if (union?.k !== "union") throw new Error("not a union")
      return declName(union.variants.find((v) => v.tag === "y")!.record, "record")
    }

    const guard = (call: string, node: unknown, term: string, label: string): string =>
      `-- ${label} — Node: ${JSON.stringify(node)}\n#guard (match (${call}).run with | some (.ok v) => decide (v = ${term}) | _ => false)`
    const guards: string[] = []
    for (const nums of [[1, 2, 3], [], [-4, 10]]) {
      const node = exports.sumNums!({ a: nums })
      guards.push(guard(`sumNums (ε := Empty) ({ a := ${list(nums.map(num))} } : ${numRec})`, node, num(node as number), `sumNums(${JSON.stringify(nums)})`))
    }
    for (const strs of [["x", "y"], [], ["abc"]]) {
      const node = exports.joinStrs!({ a: strs })
      guards.push(guard(`joinStrs (ε := Empty) ({ a := ${list(strs.map(str))} } : ${strRec})`, node, str(node as string), `joinStrs(${JSON.stringify(strs)})`))
    }
    const pairNum = paramRecord(mod, "sumPair")
    const pairStr = paramRecord(mod, "joinPair")
    guards.push(guard(`sumPair (ε := Empty) ({ a := ${num(1)}, b := ${num(2)} } : ${pairNum})`, exports.sumPair!({ a: 1, b: 2 }), num(3), "sumPair"))
    guards.push(guard(`joinPair (ε := Empty) ({ a := ${str("p")}, b := ${num(2)} } : ${pairStr})`, exports.joinPair!({ a: "p", b: 2 }), str("p"), "joinPair"))
    for (const [fn, items, enc] of [["countNums", [1, 2], num], ["countStrs", ["a", "b", "c"], str]] as const) {
      const union = unionOf(fn)
      const present = { kind: "x", v: items }
      const absent = { kind: "y" }
      const call = (ctor: string): string => `${fn} (ε := Empty) (${union}.${ctor})`
      const xs = list((items as readonly (number | string)[]).map((i) => (enc as (v: never) => string)(i as never)))
      guards.push(guard(call(`x ({ v := ${xs} } : ${variantRecord(fn)})`), exports[fn]!(present), num(items.length), `${fn} x`))
      guards.push(guard(call(`y ({ } : ${emptyRecord(fn)})`), exports[fn]!(absent), num(fn === "countNums" ? -1 : -2), `${fn} y`))
    }
    const emitted = moduleText(mod).join("\n")
    const result = await lean(`${HEADER([mod])}\n${emitted}\nopen ${namespacePrefix(REL)}\n${guards.join("\n")}\n`)
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
    // Two structures, not one: the number record and the string record are different Lean types.
    expect(emitted).toContain(`abbrev ${numRec} :=`)
    expect(emitted).toContain(`abbrev ${strRec} :=`)
  })

  it("control: the same text with the two record types swapped is rejected by the same probe", { timeout: 600000 }, async () => {
    const mod = await fixture()
    const numRec = paramRecord(mod, "sumNums")
    const strRec = paramRecord(mod, "joinStrs")
    const swapped = `#guard (match (sumNums (ε := Empty) ({ a := ${list([num(1)])} } : ${strRec})).run with | some (.ok _) => true | _ => false)`
    const text = (guardLine: string): string => `${HEADER([mod])}\n${moduleText(mod).join("\n")}\nopen ${namespacePrefix(REL)}\n${guardLine}\n`
    const result = await lean(text(swapped))
    expectRejected(result, ["Application type mismatch", NOT_RUN])
    expect(result.output).toMatch(/mismatch|type|expected/i)
    // The unswapped line is accepted: the rejection is the swap, not the harness.
    const fine = `#guard (match (sumNums (ε := Empty) ({ a := ${list([num(1)])} } : ${numRec})).run with | some (.ok _) => true | _ => false)`
    expect((await lean(text(fine))).status).toBe(0)
  })
})
