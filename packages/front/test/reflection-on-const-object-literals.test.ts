import { pathToFileURL } from "node:url"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import { walkExpr, walkStmts, type TsirConst, type TsirExpr, type TsirFunction, type TsirProgram } from "@ts-lean/tsir"
import { extractProgram, type ExtractResult } from "../src/extract.ts"
import { isArrayIndexKey, ownKeysInOrder } from "../src/ownership/exact.ts"

/** T-P6-24 (spec 007 §6): `Object.keys` / `values` / `entries` of a module-level `const` initialised by an object
 * literal with static keys, which no code writes, is exact (R-Exact) and extracts as the list it returns, computed
 * from the literal in ECMA-262 OrdinaryOwnPropertyKeys order (array indices ascending first, then the other strings in
 * creation order). Every list is checked against a fresh Node run of the fixture. A spread-built, retyped (`as const`),
 * parameter-held or written object stays refused. */

const REPO = decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
const DIR = "packages/front/test/fixtures/reflection-on-const-object-literals"
const TSCONFIG = `${DIR}/tsconfig.json`
const INPUT = `${DIR}/input.ts`
const REFUSED = `${DIR}/refused.ts`

let extracted: Promise<ExtractResult> | undefined
const result = (): Promise<ExtractResult> => (extracted ??= extractProgram(TSCONFIG, { repoRoot: REPO }))

const fnOf = (program: TsirProgram, path: string, name: string): TsirFunction => {
  const fn = program.modules.find((m) => m.path === path)?.functions.find((f) => f.name === name)
  if (fn === undefined) throw new Error(`${path}#${name} is not extracted`)
  return fn
}

/** The value a function body returns (the fixture's are one `return`, or an arrow's expression body). */
const returned = (fn: TsirFunction): TsirExpr => {
  const last = fn.body[fn.body.length - 1]
  if (last?.k !== "return" || last.value === null) throw new Error(`${fn.name} does not end in a return`)
  return last.value
}

type Plain = string | number | readonly Plain[]

/** Evaluates the closed TSIR the lowering emits for a list: literals, arrays, and field reads of a module constant's
 * object literal (whose fields are literals). Anything else is a test failure. */
function evaluate(expr: TsirExpr, constants: ReadonlyMap<string, TsirConst>): Plain {
  switch (expr.k) {
    case "lit":
      if (typeof expr.value !== "string" && typeof expr.value !== "number") throw new Error(`literal ${JSON.stringify(expr.value)}`)
      return expr.value
    case "array":
      return expr.items.map((item) => {
        if (item.k !== "item") throw new Error("spread item")
        return evaluate(item.value, constants)
      })
    case "field": {
      if (expr.obj.k !== "var") throw new Error(`field read of a ${expr.obj.k}`)
      const constant = constants.get(String(expr.obj.ref))
      if (constant?.value.k !== "object") throw new Error(`field read of ${String(expr.obj.ref)}, not an object-literal constant`)
      const field = constant.value.fields.find((f) => f.name === expr.name)
      if (field === undefined) throw new Error(`no field ${expr.name}`)
      return evaluate(field.value, constants)
    }
    default:
      throw new Error(`not a closed list: a ${expr.k} expression`)
  }
}

const extCallsOf = (program: TsirProgram, path: string): string[] => {
  const module = program.modules.find((m) => m.path === path)!
  const out: string[] = []
  const visitor = { expr: (e: TsirExpr) => { if (e.k === "extCall") out.push(e.ext) } }
  for (const fn of module.functions) walkStmts(fn.body, visitor)
  for (const constant of module.constants) walkExpr(constant.value, visitor)
  return out
}

const LISTED = ["mixedKeys", "mixedValues", "mixedEntries", "spelledKeys", "shortKeys", "importedKeys", "importedEntries"] as const

describe("reflection on an unwritten `const` object literal (T-P6-24)", () => {
  it("extracts every listed read, and each list agrees with a fresh Node run (integer-like keys first, ascending)", async () => {
    const { program, outcomes } = await result()
    expect(outcomes.filter((o) => o.decl.startsWith(`v:${INPUT}#`) && o.status !== "extracted")).toEqual([])
    const constants = new Map(program.modules.flatMap((m) => m.constants).map((c) => [c.id as string, c] as const))
    const node = (await import(pathToFileURL(join(REPO, INPUT)).href)) as Record<string, unknown>
    for (const name of LISTED) {
      const answer = (node[name] as () => Plain)()
      expect(evaluate(returned(fnOf(program, INPUT, name)), constants), name).toEqual(answer)
    }
    // The task's case, spelled out: Node lists "1", "2" before "b", "a".
    expect((node["mixedKeys"] as () => Plain)()).toEqual(["1", "2", "b", "a"])
    // A module constant holding the list.
    const keysConstant = program.modules.flatMap((m) => m.constants).find((c) => c.name === "keysConstant")!
    expect(evaluate(keysConstant.value, constants)).toEqual(node["keysConstant"])
  })

  it("leaves no opaque `Object.keys`/`values`/`entries` behind, and drops the externals no call uses any more", async () => {
    const { program } = await result()
    expect(extCallsOf(program, INPUT)).toEqual(["x:es/ObjectConstructor#hasOwn"])
    expect(program.modules.find((m) => m.path === INPUT)!.externals.map((e) => e.id)).toEqual(["x:es/ObjectConstructor#hasOwn"])
  })

  it("the constant is an exact origin for the other reflective reads too: a spread copy and an own-key test extract (no TSL-E305)", async () => {
    const { outcomes, exactnessFindings } = await result()
    for (const name of ["copy", "hasKey"]) expect(outcomes.find((o) => o.decl === `v:${INPUT}#${name}`)?.status, name).toBe("extracted")
    expect(exactnessFindings.filter((f) => f.decl.startsWith(`v:${INPUT}#`))).toEqual([])
  })

  it.each([
    // a spread-built object: its keys are its spread source's own keys, not a literal's
    ["keysOfSpreadBuilt", ["TSL-E305"]],
    // a parameter: structural typing admits excess keys
    ["keysOfParam", ["TSL-E305"]],
    // a retyped (`as const`) initializer: R-Exact stops at the cast
    ["keysOfAsConst", ["TSL-E305"]],
    // written: the writer is refused (TSL-E313), the state it can write TSL-E244, its readers TSL-E217
    ["keysOfWritten", ["TSL-E217"]],
    ["addKey", ["TSL-E313"]],
    ["written", ["TSL-E244"]],
    // `__proto__: x` sets the prototype; a method; a module `let`: refused before R-Exact, and so their readers
    ["keysOfProto", ["TSL-E217"]],
    ["keysOfQuotedProto", ["TSL-E217"]],
    ["keysOfMethod", ["TSL-E217"]],
    ["keysOfLet", ["TSL-E217"]],
  ] as const)("refuses %s with %j", async (name, codes) => {
    const { outcomes } = await result()
    const outcome = outcomes.find((o) => o.decl === `v:${REFUSED}#${name}`)
    expect(outcome?.status).toBe("refused")
    expect(outcome?.status === "refused" ? outcome.codes : []).toEqual(codes)
  })

  it("a written constant stays TSL-E305 when the extraction keeps its writer (the test-only keepReceiverMutation)", async () => {
    const kept = await extractProgram(TSCONFIG, { repoRoot: REPO, keepReceiverMutation: true })
    expect(kept.exactnessFindings.filter((f) => f.decl === `v:${REFUSED}#keysOfWritten`).map((f) => f.code)).toEqual(["TSL-E305"])
    expect(kept.exactnessFindings.find((f) => f.decl === `v:${REFUSED}#keysOfWritten`)?.message).toContain(`reflective operation on v:${REFUSED}#written`)
  })

  it("an ownership-only extraction (the program is not final) keeps the opaque reads", async () => {
    const only = await extractProgram(TSCONFIG, { repoRoot: REPO, reportOwnershipOnly: true })
    expect(returned(fnOf(only.program, INPUT, "mixedKeys")).k).toBe("extCall")
  })

  it("a computed name the lowering fixes to a constant key is a static key: listed, and Node agrees", async () => {
    const { program } = await result()
    const node = (await import(pathToFileURL(join(REPO, REFUSED)).href)) as Record<string, () => Plain>
    const constants = new Map(program.modules.flatMap((m) => m.constants).map((c) => [c.id as string, c] as const))
    expect(evaluate(returned(fnOf(program, REFUSED, "keysOfComputed")), constants)).toEqual(node["keysOfComputed"]!())
  })

  it("a local `const` literal of two keys stays an extCall, whose operand has no key order: refused TSL-E214 (T-P6-293)", async () => {
    const { program, outcomes } = await result()
    expect(extCallsOf(program, REFUSED)).toEqual([])
    expect(outcomes.find((o) => o.decl.endsWith("#keysOfLocal"))).toMatchObject({ status: "refused", codes: ["TSL-E214"] })
  })
})

describe("the own-key order (ECMA-262 OrdinaryOwnPropertyKeys)", () => {
  const nodeOrder = (keys: readonly string[]): readonly string[] => {
    const o: Record<string, number> = {}
    for (const key of keys) o[key] = 0
    return Object.keys(o)
  }

  it.each([
    [["b", "2", "a", "1"]],
    [["10", "9", "z", "0"]],
    [["4294967295", "4294967294", "a"]],
    [["01", "1", "-1", "1.5", "1e3", " 1", "+1", "0"]],
    [["a", "b", "a", "3", "3"]],
    [["9007199254740993", "4294967296", "42"]],
    [[]],
  ])("ownKeysInOrder(%j) is Node's order", (keys) => {
    expect(ownKeysInOrder(keys)).toEqual(nodeOrder(keys))
  })

  it("isArrayIndexKey: a canonical integer string below 2^32 - 1", () => {
    expect(["0", "1", "42", "4294967294"].every(isArrayIndexKey)).toBe(true)
    expect(["4294967295", "01", "-1", "1.5", "", "1e3", " 1", "+1", "a"].some(isArrayIndexKey)).toBe(false)
  })
})
