import { readFileSync } from "node:fs"
import { Schema } from "effect"
import { describe, expect, it } from "vitest"
import { ACCEPTED_SCHEMA_VERSIONS, TsirExpr, decodeTsirModule, decodeTsirProgram } from "../src/index.ts"

/** T-P6-283: a list of fields gives a name once (EL-COMP-005 §6). Two `props` groups of a merge may give the same name. */

const FILE = "src/a.ts"
const span = { file: FILE, start: 0, end: 1, line: 3, column: 5 }
const type = { k: "ref", decl: `t:${FILE}#R` }
const num = (value: number) => ({ k: "lit", value, type: { k: "num" }, span })
const fields = (...names: readonly string[]) => names.map((name, i) => ({ name, value: num(i) }))
const base = { k: "var", ref: "l:o", type, span }
const object = (...names: readonly string[]) => ({ k: "object", decl: `t:${FILE}#R`, fields: fields(...names), type, span })
const update = (...names: readonly string[]) => ({ k: "spreadUpdate", base, fields: fields(...names), type, span })
const merge = (...sources: readonly unknown[]) => ({ k: "spreadMerge", sources, type, span })
const props = (...names: readonly string[]) => ({ k: "props", fields: fields(...names) })
const when = (then: readonly unknown[], other: readonly unknown[]) => ({ k: "when", test: { k: "lit", value: true, type: { k: "bool" }, span }, then, else: other })

const moduleWith = (value: unknown) => ({
  path: FILE,
  types: [],
  functions: [],
  constants: [{ id: `v:${FILE}#c`, name: "c", exported: true, type, value, span }],
  externals: [],
  assumptions: [],
})

const sample = JSON.parse(readFileSync(new URL("sample.tsir.json", import.meta.url), "utf8")) as { readonly modules: readonly unknown[] }
const programWith = (value: unknown) => ({ ...sample, modules: [...sample.modules, moduleWith(value)] })

const TWICE: readonly (readonly [string, unknown, string])[] = [
  ["object", object("a", "b", "a"), "object"],
  ["spreadUpdate", update("b", "b"), "spreadUpdate"],
  ["a props group", merge({ k: "spread", value: base }, props("a", "a")), "spreadMerge"],
  ["a group of the first branch", merge(when([props("a", "a")], [])), "spreadMerge"],
  ["a group of the second branch", merge(when([], [props("a", "a")])), "spreadMerge"],
  ["a literal inside another", { ...object("a"), fields: [{ name: "a", value: object("b", "b") }] }, "object"],
]

describe("a TSIR list of fields that gives a name twice (T-P6-283)", () => {
  it.each(TWICE)("%s is refused by every decoder, located", (_, value, kind) => {
    const message = new RegExp(`the ${kind} at src/a\\.ts:3:5 gives the field "[ab]" twice`)
    for (const version of ACCEPTED_SCHEMA_VERSIONS) expect(() => decodeTsirModule(version, moduleWith(value))).toThrow(message)
    expect(() => decodeTsirProgram(programWith(value))).toThrow(message)
    expect(() => Schema.decodeUnknownSync(TsirExpr)(value)).toThrow(message)
  })

  it.each([
    ["distinct names", object("a", "b")],
    ["two groups", merge(props("a", "b"), props("a"))],
    ["a group and a branch", merge(props("a"), when([props("a")], [props("a")]))],
  ])("%s decode", (_, value) => {
    expect(decodeTsirModule(ACCEPTED_SCHEMA_VERSIONS[0], moduleWith(value)).constants[0]!.value).toEqual(value)
    expect(decodeTsirProgram(programWith(value)).modules.at(-1)!.constants[0]!.value).toEqual(value)
    expect(Schema.decodeUnknownSync(TsirExpr)(value)).toEqual(value)
  })
})
