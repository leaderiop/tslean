import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { describe, expect, it } from "vitest"
import type { TsirField, TsirModule, TsirType, TsirTypeDecl } from "@ts-lean/tsir"
import { extractTypeValid } from "../../front/src/extract.ts"
import { DEFAULT_LEAN_ROOT } from "../src/lean-names.ts"
import type { LeanNames } from "../src/lean-names.ts"
import { jsStringTerm } from "../src/print.ts"
import { shapeOfRecord, structureFields } from "../src/shapes.ts"
import { translate } from "../src/translation.ts"
import type { Translation } from "../src/translation.ts"
import { leanType } from "../src/types.ts"
import { capturableTypeNames } from "./support/core-heads.ts"
import { HEADER, REPO, lean } from "./support/lean-probe.ts"

/** T-P6-242: a field of a Lean structure is a local name in the types of the fields after it, so a field named `Option`,
 * `List`, `Bool`, `Int`, `Unit`, `TsLean` or like the root namespace captured the type of a later field, and Lean rejected
 * the module. A type is now written around the fields before it (`shapes.ts#structureFields`), in a canonical shape and in
 * a record with a structure of its own. */

const DIR = "packages/translate/test/fixtures/field-name-capture"
const SHAPES = `${DIR}/shapes.ts`
const RECURSIVE = `${DIR}/recursive.ts`
const OTHER = `${DIR}/other.ts`

async function fixture(): Promise<readonly TsirModule[]> {
  const { program, outcomes } = await extractTypeValid(`${DIR}/tsconfig.json`, { repoRoot: REPO })
  expect(outcomes.filter((o) => o.status === "refused").map((o) => `${o.decl} ${o.codes.join(",")}`)).toEqual([])
  return program.modules
}

function programText(modules: readonly TsirModule[], translation: Translation): string {
  const files = [OTHER, SHAPES, RECURSIVE].map((path) => translation.files[translation.modules.get(path)!.file]!)
  return `${HEADER(modules)}\n${files.map((file) => file.slice(file.indexOf("namespace "))).join("\n")}`
}

const num = (v: number): string => `(TsLean.JsNum.int ${v < 0 ? `(${v})` : v})`
const boolOrNum = (v: unknown): string => (typeof v === "boolean" ? `(v == ${v})` : `decide (v = ${num(v as number)})`)

/** The functions of a number, each run on both sides of the `n > 2` the fixture tests. */
const OF_A_NUMBER: readonly (readonly [string, string, number | boolean, number | boolean])[] = [
  [SHAPES, "anOption", 1, 7],
  [SHAPES, "aList", 13, 16],
  [SHAPES, "aBool", false, true],
  [SHAPES, "aUnit", 2, 5],
  [SHAPES, "aTsLean", 1, 8],
  [SHAPES, "aRoot", 2, 20],
  [SHAPES, "notCaptured", 8, 11],
  [SHAPES, "quoted", 6, 9],
  [RECURSIVE, "tree", 224, 227],
  [RECURSIVE, "rooted", 5, 14],
  [RECURSIVE, "knot", 2, 5],
  [RECURSIVE, "late", 21, 24],
  [RECURSIVE, "ownNames", 110, 113],
  [RECURSIVE, "ownName", 53, 56],
  [RECURSIVE, "abroad", 5, 8],
  [RECURSIVE, "group", 54, 57],
  [RECURSIVE, "holds", 0, 7],
]

const field = (name: string, type: TsirType, optional = false): TsirField => ({ name, type, optional })
const written = (fields: readonly TsirField[], root = DEFAULT_LEAN_ROOT): readonly string[] =>
  structureFields(fields, root, (type, captured) => leanType(type, { names: {} as LeanNames, captured })).map((f) => f.line)

describe("a field that has the name of a type the emission writes (T-P6-242)", () => {
  it("Node and the real Lean compiler agree on every record of the fixture", { timeout: 600000 }, async () => {
    const modules = await fixture()
    const translation = translate(modules)
    expect([...translation.declarations.values()].filter((d) => d.status === "refused")).toEqual([])
    const node = new Map(await Promise.all([SHAPES, RECURSIVE].map(async (path) => [path, (await import(pathToFileURL(join(REPO, path)).href)) as Record<string, (...args: unknown[]) => unknown>] as const)))
    const ref = (path: string, name: string): string => (translation.declarations.get(`v:${path}#${name}`) as { readonly lean: string }).lean
    const guard = (path: string, name: string, args: readonly (readonly [unknown, string])[], expected: number | boolean): string => {
      expect(node.get(path)![name]!(...args.map(([js]) => js)), `${name} in Node`).toBe(expected)
      return `#guard (match (${ref(path, name)} (ε := Empty) ${args.map(([, term]) => term).join(" ")}).run with | some (.ok v) => ${boolOrNum(expected)} | _ => false)`
    }
    const key = `(TsLean.JsKey.str ${jsStringTerm("k")})`
    const guards = [
      ...OF_A_NUMBER.flatMap(([path, name, low, high]) => [guard(path, name, [[1, num(1)]], low), guard(path, name, [[4, num(4)]], high)]),
      guard(SHAPES, "holder", [[
        { Option: 1, List: 2, TsLean: 3, m: new Map([["k", 1]]), s: new Set(["k"]), u: null },
        `{ Option := ${num(1)}, List := ${num(2)}, TsLean := ${num(3)}, m := TsLean.JsMap.ofEntries [(${key}, ${num(1)})], s := TsLean.JsSet.ofValues [${key}], u := TsLean.Unknown.null }`,
      ]], 26),
      guard(SHAPES, "anInt", [[{ Int: 4, z: 7n }, `{ Int := ${num(4)}, z := 7 }`]], 5),
      guard(SHAPES, "allOfThem", [[
        { BEq: true, Bool: true, Int: 1n, List: [1n, 2n], Option: "ab", Prod: [4, "x"], Repr: 5, TsLean: 6, TsLeanCorpus: { at: 7 }, Unit: undefined, _root_: [{ at: 8 }], z: [true, ["a", "b", "c"]] },
        `{ BEq := true, Bool := true, Int := 1, List := [1, 2], Option := some ${jsStringTerm("ab")}, Prod := (${num(4)}, ${jsStringTerm("x")}), Repr := ${num(5)}, TsLean := ${num(6)}, TsLeanCorpus := { «at» := ${num(7)} }, Unit := (), _root_ := [{ «at» := ${num(8)} }], z := (true, [${["a", "b", "c"].map(jsStringTerm).join(", ")}]), zz := none }`,
      ]], 141),
      guard(RECURSIVE, "runs", [[
        { TsLean: 3, Unit: 4, run: () => "ab" },
        `{ TsLean := ${num(3)}, Unit := ${num(4)}, run := fun _ => pure ${jsStringTerm("ab")} }`,
      ], [1, num(1)]], 8),
    ]
    const result = await lean(`${programText(modules, translation)}\n${guards.join("\n")}\n`)
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
  })

  it("only the types after a capturing field are written from the root, and only the names it captures", () => {
    const str: TsirType = { k: "str" }
    const list: TsirType = { k: "array", elem: str, readonly: true }
    expect(written([field("a", list, true), field("List", list, true), field("b", list, true), field("Option", list), field("c", list, true)])).toEqual([
      "a : (Option (List TsLean.JsString))",
      "List : (Option (List TsLean.JsString))",
      "b : (Option (_root_.List TsLean.JsString))",
      "Option : (_root_.List TsLean.JsString)",
      "c : (_root_.Option (_root_.List TsLean.JsString))",
    ])
    // A field is one name: one with a dot, or one that only starts like the namespace, captures nothing.
    expect(written([field("TsLean.JsString", str), field("TsLea", str), field("JsString", str), field("b", str)]).at(-1)).toBe("b : TsLean.JsString")
  })

  it("the root namespace and `_root_` are declared last, in this order; the others keep theirs", () => {
    const n: TsirType = { k: "num" }
    expect(written([field("_root_", n), field("z", n), field(DEFAULT_LEAN_ROOT, n), field("TsLean", n), field("a", n)])).toEqual([
      "z : TsLean.JsNum",
      "TsLean : TsLean.JsNum",
      "a : _root_.TsLean.JsNum",
      `${DEFAULT_LEAN_ROOT} : _root_.TsLean.JsNum`,
      "_root_ : _root_.TsLean.JsNum",
    ])
    // The root is the translation's own.
    expect(written([field("App", n), field(DEFAULT_LEAN_ROOT, n), field("z", n)], "App")).toEqual([`${DEFAULT_LEAN_ROOT} : TsLean.JsNum`, "z : TsLean.JsNum", "App : TsLean.JsNum"])
  })

  it("a reference captured at the root namespace is the own name of a declaration of the module, and rooted for another module's or where the own name is captured too", () => {
    const decls = new Map([["t:m.ts#A", { k: "record" } as TsirTypeDecl]])
    const names = { ref: (id: string) => `App.${id.slice(2, 3).toUpperCase()}.Record_${id.at(-1)!}`, site: (id: string) => `Record_${id.at(-1)!}` } as unknown as LeanNames
    const at = (id: string, ...captured: readonly string[]): string => leanType({ k: "ref", decl: id } as TsirType, { names, decls, captured: new Set(captured) })
    expect([at("t:m.ts#A"), at("t:m.ts#A", "App"), at("t:n.ts#B"), at("t:n.ts#B", "App")]).toEqual(["App.M.Record_A", "Record_A", "App.N.Record_B", "_root_.App.N.Record_B"])
    // One captured name alone leaves the other spelling: the own name is written only where it helps.
    expect([at("t:m.ts#A", "App", "Record_A"), at("t:m.ts#A", "Record_A"), at("t:m.ts#A", "App", "Record_B")]).toEqual(["_root_.App.M.Record_A", "App.M.Record_A", "Record_A"])
  })

  it("no enclosing module captures a type written by its own name: the module declares it, and the guard still sees another module's", { timeout: 60000 }, async () => {
    const translation = translate(await fixture())
    const { file } = translation.modules.get(RECURSIVE)!
    const text = translation.files[file]!
    expect(text).toContain("  _root_ : (_root_.List Record_Late)\n")
    expect(capturableTypeNames(translation, RECURSIVE)).toEqual([])
    const elsewhere = { ...translation, files: { ...translation.files, [file]: text.replace("(_root_.List Record_Late)", "(_root_.List Record_Other)") } }
    expect(capturableTypeNames(elsewhere, RECURSIVE)).toEqual(["Record_Other"])
  })

  it("a canonical shape reads an alias and an enum around the fields before them", () => {
    const decl = (k: string, name: string, parts: object): TsirTypeDecl => ({ k, id: `t:m.ts#${name}`, name, ...parts }) as unknown as TsirTypeDecl
    const ref = (name: string): TsirType => ({ k: "ref", decl: `t:m.ts#${name}` }) as TsirType
    const record = decl("record", "R", { exact: true, fields: [field("List", { k: "num" }), field("TsLean", { k: "num" }), field("a", ref("Words")), field("e", ref("Mode"))] })
    const decls = new Map([record, decl("alias", "Words", { target: { k: "array", elem: ref("Mode") } }), decl("enum", "Mode", { members: ["on"] })].map((d) => [d.id as string, d]))
    const names = { root: DEFAULT_LEAN_ROOT, shapes: `${DEFAULT_LEAN_ROOT}.Shapes` } as LeanNames
    expect(shapeOfRecord(record as Extract<TsirTypeDecl, { k: "record" }>, decls, names)?.lines.slice(1, 5)).toEqual([
      "  List : TsLean.JsNum",
      "  TsLean : TsLean.JsNum",
      "  a : (_root_.List _root_.TsLean.JsString)",
      "  e : _root_.TsLean.JsString",
    ])
  })

  it("every global name of a type is written from the root where a field captures it", () => {
    const lib = (model: string, ...args: readonly TsirType[]): TsirType => ({ k: "lib", model, args }) as unknown as TsirType
    const opaque = (name: string): TsirType => ({ k: "opaque", origin: { k: "lib", name } }) as TsirType
    const str: TsirType = { k: "str" }
    const never = lib("lib:ts/never#type")
    const types: readonly TsirType[] = [
      ...(["num", "bigint", "str", "bool", "undef", "null", "void"] as const).map((k): TsirType => ({ k })),
      ...["a", 1, true].map((value) => ({ k: "lit", value }) as TsirType),
      { k: "array", elem: str, readonly: true },
      { k: "tuple", elems: [], readonly: true },
      { k: "tuple", elems: [str, { k: "bool" }], readonly: true },
      { k: "option", some: str, none: "undef" },
      { k: "option", some: str, none: "both" },
      { k: "map", key: str, value: str },
      { k: "set", elem: str },
      { k: "fn", params: [], result: str, throws: null } as TsirType,
      { k: "fn", params: [str], result: { k: "bool" }, throws: null } as TsirType,
      lib("pkg:effect/Effect#Effect", str, never, never),
      lib("pkg:effect/Result#Result", str, never),
      lib("pkg:effect/Option#Option", str),
      lib("pkg:other/x#y"),
      never,
      ...["unknown", "es/RegExp", "es/Date", "other"].map(opaque),
    ]
    const captured = new Set(["Option", "List", "Bool", "Int", "Unit", "TsLean", "Empty"])
    const names = {} as LeanNames
    expect(types.slice(-4).map((type) => leanType(type, { names }))).toEqual(["TsLean.Unknown", "TsLean.RegExp", "TsLean.JsDate.Cell", "TsLean.TslValue"])
    for (const type of types) {
      const plain = leanType(type, { names })
      // Each global of the plain text, and nothing else, gets the prefix (`Empty` has it already).
      expect(leanType(type, { names, captured }), plain).toBe(plain.replaceAll(/(?<![\w.])(?=(?:Option|List|Bool|Int|Unit|TsLean)\b)/g, "_root_."))
    }
  })
})
