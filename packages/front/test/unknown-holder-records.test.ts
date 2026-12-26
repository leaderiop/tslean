import { describe, expect, it } from "vitest"
import type { TsirExpr, TsirFunction, TsirStmt } from "@ts-lean/tsir"
import { isUnknownType } from "@ts-lean/tsir"
import { extractProgram, type ExtractResult } from "../src/extract.ts"

/** T-P0-79: a HOLDER record, an anonymous record with a required field typed exactly `unknown`
 * (`{ readonly value: unknown; readonly depth: number }`, the frame of an explicit stack), maps with the carrier in that
 * field, and is admitted only while it stays inside the function: built by an object literal, held by a local (the
 * record, the record or `undefined`, a list of it), kept in a local list by an array literal or `push`/`unshift` and
 * taken out by `pop`/`shift` (`const frame = stack.pop()`, the taking call of an owned local builder), tested against
 * `undefined`, and read field by field (the `unknown` field's read is an `unknown` value, inspected as any other; a
 * `for…of` over it narrowed by `Array.isArray` binds each element as an `unknown` value). Since T-P0-46 a holder may
 * also leave the function (a parameter, a result, a call argument: its passthrough), and a named interface or alias
 * with an `unknown` field, an optional one and a nested holder map; a holder otherwise stored (a module constant, a map
 * update, an assignment, a library call) and the read of an optional `unknown` field stay `TSL-E101` (or the code of
 * the check that sees it first). Tested at `extractProgram`. */

function repositoryRoot(): string {
  return decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
}

const TSCONFIG = "packages/front/test/fixtures/unknown-holder-records/tsconfig.json"

let cached: Promise<ExtractResult> | undefined
const extracted = (): Promise<ExtractResult> => (cached ??= extractProgram(TSCONFIG, { repoRoot: repositoryRoot() }))

function outcomeOf(result: ExtractResult, file: string, name: string): { readonly status: string; readonly codes: readonly string[] } {
  const found = result.outcomes.find((o) => o.decl.endsWith(`${file}#${name}`))
  if (found === undefined) throw new Error(`no outcome for ${file}#${name}`)
  return { status: found.status, codes: found.codes.map(String) }
}

function fn(result: ExtractResult, name: string): TsirFunction {
  const found = result.program.modules.flatMap((m) => m.functions).find((f) => f.name === name)
  if (found === undefined) throw new Error(`no function ${name}`)
  return found
}

/** Every statement and expression node of a function body, depth first. */
function nodesOf(f: TsirFunction): (TsirExpr | TsirStmt)[] {
  const out: (TsirExpr | TsirStmt)[] = []
  const visit = (e: unknown): void => {
    if (e === null || typeof e !== "object") return
    if (Array.isArray(e)) return e.forEach(visit)
    const node = e as Record<string, unknown>
    if (typeof node["k"] === "string") out.push(node as unknown as TsirExpr | TsirStmt)
    for (const [key, value] of Object.entries(node)) if (key !== "type" && key !== "span") visit(value)
  }
  visit(f.body)
  return out
}

/** The message of the one error diagnostic on `line` of `file`. */
function messageAt(result: ExtractResult, file: string, line: number): string {
  const found = result.program.diagnostics.filter((d) => d.category === "error" && d.span.file.endsWith(file) && d.span.line === line)
  expect(found.map((d) => d.code), `${file}:${line}`).toHaveLength(1)
  return found[0]!.message
}

describe("a holder record kept inside the function is accepted (T-P0-79)", () => {
  it.each(["exceedsDepth", "countStrings", "lastLength", "takeEnds", "firstIsNull", "valuesAfterDrop"])("%s is extracted", async (name) => {
    expect(outcomeOf(await extracted(), "input.ts", name)).toEqual({ status: "extracted", codes: [] })
  })

  it("the frame record maps with the carrier in its `unknown` field, and the stack is a list of it", async () => {
    const result = await extracted()
    const module = result.program.modules.find((m) => m.path.endsWith("input.ts"))!
    const frame = module.types.find((d) => d.k === "record" && d.fields.some((f) => f.name === "depth"))
    expect(frame?.k).toBe("record")
    if (frame?.k !== "record") return
    expect(frame.fields.map((f) => [f.name, isUnknownType(f.type) ? "carrier" : f.type.k, f.optional])).toEqual([
      ["value", "carrier", false],
      ["depth", "num", false],
    ])
    const stack = nodesOf(fn(result, "exceedsDepth")).find((n): n is Extract<TsirStmt, { k: "let" }> => n.k === "let" && n.name === "stack")
    expect(stack?.type).toEqual({ k: "array", elem: { k: "ref", decl: frame.id }, readonly: false })
  })

  it("`frame.value` is read at the carrier, at the carrier's list where `Array.isArray` narrowed it, and bound per element by `for…of`", async () => {
    const nodes = nodesOf(fn(await extracted(), "exceedsDepth"))
    const reads = nodes.filter((n): n is Extract<TsirExpr, { k: "field" }> => n.k === "field" && n.name === "value")
    expect(reads.length).toBeGreaterThanOrEqual(4)
    for (const read of reads) expect(isUnknownType(read.type) || (read.type.k === "array" && isUnknownType(read.type.elem))).toBe(true)
    const loop = nodes.find((n): n is Extract<TsirStmt, { k: "forOf" }> => n.k === "forOf" && n.iterable.k === "field")
    expect(loop?.iterable.type).toMatchObject({ k: "array", elem: { k: "opaque", origin: { k: "lib", name: "unknown" } } })
    const item = nodes.find((n): n is Extract<TsirExpr, { k: "var" }> => n.k === "var" && n.ref === loop?.binding)
    expect(item !== undefined && isUnknownType(item.type)).toBe(true)
  })

  it("`const frame = stack.pop()` keeps the element, typed the record or `undefined`", async () => {
    const nodes = nodesOf(fn(await extracted(), "exceedsDepth"))
    const frame = nodes.find((n): n is Extract<TsirStmt, { k: "let" }> => n.k === "let" && n.name === "frame")
    expect(frame?.init).toMatchObject({ k: "extCall", ext: "x:es/Array#prototype.pop", receiver: { k: "var", ref: "l:stack" } })
    expect(frame?.type).toMatchObject({ k: "option", none: "undef", some: { k: "ref" } })
  })
})

describe("a holder record passed through a boundary is admitted since T-P0-46 (it was TSL-E101 under T-P0-79)", () => {
  // T-P0-46 (the passthrough slice of H-14): a plain record holding an `unknown` value, required or optional, of an
  // object type, an alias or an interface, may be a parameter, a result, a call argument, a tuple's, an option's or a
  // callback's element, and may hold another such record.
  it.each(["holderParam", "holderResult", "holderToCall", "holderNested", "holderAlias", "holderListReturned", "holderInterface", "tupleParam", "fnParam", "fnResult", "holderOptionParam"])(
    "%s is extracted",
    async (name) => {
      expect(outcomeOf(await extracted(), "refused.ts", name)).toEqual({ status: "extracted", codes: [] })
    },
  )
})

describe("a holder record moved by `Array#map` is admitted since T-P6-74 (it was TSL-E101 under T-P0-79 and T-P0-46)", () => {
  // T-P6-74: `Array#map` is a passthrough form (`unknown-uses.ts#PASSTHROUGH_FORMS`): its receiver (a local list of holder
  // records), its callback and its result are passthrough shapes, and the callback's body is judged at its own uses
  // (`f.value === null` is a nullness test, an inspection); a callback that tests truthiness stays refused
  // (`unknown-record-entries.test.ts`, `truthyKeys`).
  it("holderMapped is extracted", async () => {
    expect(outcomeOf(await extracted(), "refused.ts", "holderMapped")).toEqual({ status: "extracted", codes: [] })
  })
})

describe("a list literal that stores or copies `unknown` values is extracted since T-P6-218 (it was TSL-E101)", () => {
  it("holderSpread is extracted", async () => {
    expect(outcomeOf(await extracted(), "refused.ts", "holderSpread")).toEqual({ status: "extracted", codes: [] })
  })
})

describe("a holder record stored or used otherwise, or another stored `unknown`, stays refused (T-P0-79, T-P0-46)", () => {
  it.each([
    ["holderConst", "TSL-E101", 9, "the module constant `holderConst` holds an `unknown` value"],
    ["holderInMap", "TSL-E101", 18, "an `unknown` value used as a discarded expression statement"],
    ["holderCompared", "TSL-E303", 25, "identity comparison on non-primitive operand(s)"],
    ["holderOptional", "TSL-E101", 35, "a read of the optional `unknown` field `.value`"],
    ["holderAssigned", "TSL-E101", 47, "the value of an assignment (a stored `unknown` value)"],
    ["holderTruthy", "TSL-E101", 69, "a condition (truthiness)"],
    ["stackFromParameter", "TSL-E313", 73, "`Array#pop` mutates its receiver, the parameter `frames`"],
    ["popReturned", "TSL-E313", 79, "`Array#pop` mutates its receiver, the local `stack`"],
    ["popInExpression", "TSL-E313", 84, "`Array#pop` mutates its receiver, the local `stack`"],
    ["popInFinally", "TSL-E313", 93, "`Array#pop` mutates its receiver, the local `stack`"],
    ["popAliased", "TSL-E313", 101, "`Array#pop` mutates its receiver, the local `stack`"],
    ["holderIterated", "TSL-E101", 117, "an `unknown` value used as a `for…of` iterable"],
    ["holderSetParam", "TSL-E101", 130, "the parameter `s` holds an `unknown` value inside a set type"],
    ["holderLib", "TSL-E101", 135, "the parameter `h` holds an `unknown` value inside a lib type"],
    ["unknownListPush", "TSL-E101", 141, "an `unknown` value used as the receiver of the external `x:es/Array#prototype.push`"],
  ])("%s is refused %s at line %i", async (name, code, line, message) => {
    const result = await extracted()
    expect(outcomeOf(result, "refused.ts", name)).toEqual({ status: "refused", codes: [code] })
    expect(messageAt(result, "refused.ts", line)).toContain(message)
  })
})
