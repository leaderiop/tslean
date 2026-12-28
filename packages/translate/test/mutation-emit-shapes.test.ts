import { createHash } from "node:crypto"
import { describe, expect, it } from "vitest"
import type { TsirExpr, TsirModule, TsirType, TsirTypeDecl } from "@ts-lean/tsir"
import { collectExternalSignatures, externalSignature, renderExternalsFile } from "../src/externals.ts"
import { DEFAULT_LEAN_ROOT, leanNames } from "../src/lean-names.ts"
import type { LeanNames } from "../src/lean-names.ts"
import { indexProgram } from "../src/program.ts"
import { canonicalShape, collectShapes, derivable, programShapes, renderShapesFile, shapeOfRecord, sharedType } from "../src/shapes.ts"
import { translate } from "../src/translation.ts"
import type { TypeDecls } from "../src/types.ts"
import { functionOf, moduleOf } from "./support/translate-one.ts"

/** In-process coverage of the structural record shapes (`src/shapes.ts`, T-P2-09-F4) and the signature-keyed externals
 * (`src/externals.ts`, T-P2-09-F2) for the Stryker run of the `emit` area (T-P2-76). Each case states a rule of the
 * module's header:
 * - a record's shape is its fields sorted by name with their canonical Lean types (an enum is `JsString`, an alias its
 *   target, a nested record its own shape, an optional field `Option` once); the name is `Shape_<stem>_<8 hex of the
 *   SHA-256 of the key>`; a record that mentions a union, recurses or names a declaration outside the table stays nominal;
 * - `deriving Repr, BEq` only when every field's type is derivable, a recursive or union type never;
 * - `collectShapes` orders shapes dependencies first, then by name; `Shapes.lean` declares them in that order;
 * - an external's name is `ext_<id stem>_<8 hex of the SHA-256 of its signature>`; a module-local type is a universe
 *   variable `α<n>` numbered by first occurrence; the receiver is the first parameter, an optional-chain receiver its
 *   payload; `External.lean` declares each distinct signature once, sorted by name. */

const NUM: TsirType = { k: "num" }
const STR: TsirType = { k: "str" }
const BOOL: TsirType = { k: "bool" }
const P = "p.ts"
const tid = (name: string, path = P): string => `t:${path}#${name}`
const ref = (name: string, path = P): TsirType => ({ k: "ref", decl: tid(name, path) }) as TsirType
type RecordDecl = Extract<TsirTypeDecl, { k: "record" }>
const record = (name: string, fields: readonly [string, TsirType, boolean?][], path = P): RecordDecl =>
  ({ k: "record", id: tid(name, path), name, fields: fields.map(([n, type, optional]) => ({ name: n, type, optional: optional === true })), exact: true }) as unknown as RecordDecl
const alias = (name: string, target: TsirType): TsirTypeDecl => ({ k: "alias", id: tid(name), name, target }) as unknown as TsirTypeDecl
const enumOf = (name: string): TsirTypeDecl => ({ k: "enum", id: tid(name), name, members: ["x"] }) as unknown as TsirTypeDecl
const union = (name: string, variants: readonly [string | boolean, string][], tagField = "kind"): TsirTypeDecl =>
  ({ k: "union", id: tid(name), name, tagField, variants: variants.map(([tag, rec]) => ({ tag, record: tid(rec) })) }) as unknown as TsirTypeDecl
const typeofUnion = (name: string, members: readonly TsirType[] = [STR, NUM]): TsirTypeDecl => ({ k: "typeofUnion", id: tid(name), name, members }) as unknown as TsirTypeDecl
const array = (elem: TsirType): TsirType => ({ k: "array", elem, readonly: true }) as TsirType
const option = (some: TsirType): TsirType => ({ k: "option", some, none: "undef" }) as TsirType
const fn = (params: TsirType[], result: TsirType): TsirType => ({ k: "fn", params, result, throws: null }) as TsirType

const namesOf = (types: readonly TsirTypeDecl[]): LeanNames => leanNames(indexProgram([moduleOf(P, { types })]), DEFAULT_LEAN_ROOT)
const declsOf = (types: readonly TsirTypeDecl[]): TypeDecls => new Map(types.map((d) => [d.id as string, d]))
const hash8 = (text: string): string => createHash("sha256").update(text).digest("hex").slice(0, 8)
const S = "TsLeanCorpus.Shapes"

describe("a record's canonical shape", () => {
  it("sorts the fields by name, and names the shape by its stem and the hash of the key", () => {
    const r = record("R", [["b", STR], ["a", NUM], ["B", BOOL]])
    const shape = shapeOfRecord(r, declsOf([r]), namesOf([r]))!
    const key = '"B":Bool;"a":TsLean.JsNum;"b":TsLean.JsString'
    expect(shape.name).toBe(`Shape_B_a_b_${hash8(key)}`)
    expect(shape.qualified).toBe(`${S}.${shape.name}`)
    expect(shape.lines).toEqual([`structure ${shape.name} where`, "  B : Bool", "  a : TsLean.JsNum", "  b : TsLean.JsString", "  deriving Repr, BEq"])
    expect(shape.deps).toEqual([])
  })
  it("a chain of records longer than the stack is deep has a shape at every link, and so has a ring of them", () => {
    const N = 20_000
    const links = (last: TsirType): RecordDecl[] => Array.from({ length: N }, (_, i) => record(`R${i}`, [["next", i === N - 1 ? last : ref(`R${i + 1}`)]]))
    const shaped = (types: readonly RecordDecl[]): number => {
      const shapes = programShapes(declsOf(types), namesOf(types))
      return types.filter((r) => shapeOfRecord(r, shapes.decls, shapes.names) !== undefined).length
    }
    expect([shaped(links(NUM)), shaped(links(ref("R0")))]).toEqual([N, N])
    // One that leads to a recursive record, each link told apart from the others by the one after it.
    expect(shaped([...links(option(ref("Loop"))), record("Loop", [["next", option(ref("Loop"))], ["n", NUM]])])).toBe(N + 1)
  })
  it("one shape for two declarations of the same fields in another order", () => {
    const a = record("A", [["x", NUM], ["y", STR]])
    const b = record("B", [["y", STR], ["x", NUM]])
    const decls = declsOf([a, b])
    const names = namesOf([a, b])
    expect(shapeOfRecord(a, decls, names)!.name).toBe(shapeOfRecord(b, decls, names)!.name)
  })
  it("strips non-alphanumeric characters from the stem, keeps at most 40 characters, and escapes the field", () => {
    const r = record("R", [["my-field", NUM], ["ç", STR]])
    const shape = shapeOfRecord(r, declsOf([r]), namesOf([r]))!
    expect(shape.name).toBe(`Shape_myfield__${hash8('"my-field":TsLean.JsNum;"ç":TsLean.JsString')}`)
    expect(shape.lines).toContain("  «my-field» : TsLean.JsNum")
    const long = record("L", [["a".repeat(30), NUM], ["b".repeat(30), NUM]])
    expect(shapeOfRecord(long, declsOf([long]), namesOf([long]))!.name).toMatch(new RegExp(`^Shape_${"a".repeat(30)}_${"b".repeat(9)}_[0-9a-f]{8}$`))
  })
  it("an empty record is Shape_empty with one unit field", () => {
    const r = record("E", [])
    const shape = shapeOfRecord(r, declsOf([r]), namesOf([r]))!
    expect(shape.name).toBe(`Shape_empty_${hash8("")}`)
    expect(shape.lines).toEqual([`structure ${shape.name} where`, "  unit : Unit := ()", "  deriving Repr, BEq"])
  })
  it("an optional field is an Option once; a field already an option is not wrapped again", () => {
    const r = record("R", [["a", NUM, true], ["b", option(NUM), true], ["c", option(STR)]])
    const shape = shapeOfRecord(r, declsOf([r]), namesOf([r]))!
    expect(shape.lines.slice(1, 4)).toEqual(["  a : (Option TsLean.JsNum)", "  b : (Option TsLean.JsNum)", "  c : (Option TsLean.JsString)"])
  })
  it("names an enum JsString, an alias by its target, a nested record by its own shape (a dependency)", () => {
    const inner = record("In", [["n", NUM]])
    const types = [inner, enumOf("E"), alias("A", array(STR)), alias("AR", ref("In")), record("Out", [["e", ref("E")], ["a", ref("A")], ["i", ref("In")], ["j", ref("AR")]])]
    const decls = declsOf(types)
    const names = namesOf(types)
    const innerShape = shapeOfRecord(inner, decls, names)!
    const out = shapeOfRecord(types[4] as RecordDecl, decls, names)!
    expect(out.lines.slice(1, 5)).toEqual(["  a : (List TsLean.JsString)", "  e : TsLean.JsString", `  i : ${innerShape.qualified}`, `  j : ${innerShape.qualified}`])
    expect(out.deps).toEqual([innerShape.name])
    const { byName } = programShapes(decls, names)
    expect([...byName.keys()].sort()).toEqual([innerShape.name, out.name].sort())
    expect(byName.get(innerShape.name)).toBe(innerShape)
  })
  it("lists each dependency once, sorted", () => {
    const x = record("X", [["x", NUM]])
    const y = record("Y", [["y", NUM]])
    const out = record("O", [["c", ref("Y")], ["a", ref("X")], ["b", ref("Y")], ["d", array(ref("X"))]])
    const types = [x, y, out]
    const shape = shapeOfRecord(out, declsOf(types), namesOf(types))!
    const sx = shapeOfRecord(x, declsOf(types), namesOf(types))!
    const sy = shapeOfRecord(y, declsOf(types), namesOf(types))!
    expect(shape.deps).toEqual([sx.name, sy.name].sort())
  })
  it("a function field is typed under TslValue", () => {
    const r = record("F", [["f", fn([NUM], NUM)]])
    const shape = shapeOfRecord(r, declsOf([r]), namesOf([r]))!
    expect(shape.lines).toEqual([`structure ${shape.name} where`, "  f : (TsLean.JsNum → TsLean.JsResult TsLean.TslValue TsLean.JsNum)"])
  })
  it("stays nominal when it reaches an unknown declaration or an alias that denotes no type, also around a cycle", () => {
    const v = record("V", [["n", NUM]])
    const cases: [RecordDecl, TsirTypeDecl[]][] = [
      [record("R", [["u", ref("U")]]), [v, union("U", [["a", "V"], ["b", "R"], ["c", "Missing"]])]],
      [record("R", [["u", ref("U")]]), [union("U", [["a", "Missing"]])]],
      [record("R", [["u", ref("T")], ["x", ref("Missing")]]), [typeofUnion("T", [STR, ref("R")])]],
      [record("R", [["me", ref("R"), true], ["x", ref("Missing")]]), []],
      [record("R", [["x", ref("Missing")]]), []],
      [record("R", [["a", ref("Loop")]]), [alias("Loop", array(ref("Loop")))]],
      [record("R", [["m", ref("M")]]), [record("M", [["r", ref("R")], ["x", ref("Missing")]])]],
      [record("R", [["m", ref("M")]]), [record("M", [["u", ref("T")], ["l", ref("Loop")]]), typeofUnion("T", [STR, ref("M")]), alias("Loop", array(ref("Loop")))]],
    ]
    for (const [r, others] of cases) {
      const types = [r, ...others]
      expect(shapeOfRecord(r, declsOf(types), namesOf(types))).toBeUndefined()
    }
  })
  describe("a declaration that reaches itself (T-P6-458)", () => {
    const next = (name: string, to: string, ...more: Parameters<typeof record>[1][number][]): RecordDecl => record(name, [["next", option(ref(to))], ...more])
    const nameIn = (types: readonly TsirTypeDecl[], name: string): string => canonicalShape(types.find((d) => d.name === name) as RecordDecl, declsOf(types), namesOf(types))!.name

    it("one record is a structure that names itself, and derives nothing", () => {
      const r = next("R", "R", ["n", NUM])
      const shape = shapeOfRecord(r, declsOf([r]), namesOf([r]))!
      expect(shape.name).toMatch(/^Shape_n_next_[0-9a-f]{8}$/)
      expect(shape.lines).toEqual([`structure ${shape.name} where`, "  n : TsLean.JsNum", `  next : (Option ${shape.qualified})`])
      expect(shape.deps).toEqual([])
    })
    it("those that reach each other are one mutual block, which the first of them by name holds, with the helpers after it", () => {
      const types = [record("V", [["n", NUM]]), record("R", [["u", ref("U")]]), union("U", [["a", "V"], ["b", "R"]])]
      const decls = declsOf(types)
      const names = namesOf(types)
      const [v, r, u] = [0, 1, 2].map((i) => canonicalShape(types[i] as RecordDecl, decls, names)!)
      expect(r!.lines.slice(0, 8)).toEqual(["mutual", `  structure ${r!.name} where`, `    u : ${u!.qualified}`, expect.stringContaining(u!.name), `  inductive ${u!.name} where`, `    | a (v : ${v!.qualified})`, `    | b (v : ${r!.qualified})`, "end"])
      expect(r!.lines[8]).toBe(`def ${u!.name}.tsTag : ${u!.qualified} → TsLean.JsString`)
      expect(r!.deps).toEqual([v!.name])
      expect([u!.lines, u!.deps]).toEqual([[], [r!.name]])
    })
    it("the name is what the type unrolls to: another name, another order and one round more are the same type", () => {
      const one = nameIn([next("R", "R", ["n", NUM])], "R")
      expect(nameIn([record("Q", [["n", NUM], ["next", option(ref("Q"))]])], "Q")).toBe(one)
      const rounds = [next("A", "B", ["n", NUM]), next("B", "C", ["n", NUM]), next("C", "A", ["n", NUM])]
      expect(["A", "B", "C"].map((name) => nameIn(rounds, name))).toEqual([one, one, one])
      // One that leads into the cycle and is like those on it.
      expect(nameIn([next("R", "R", ["n", NUM]), next("Into", "R", ["n", NUM])], "Into")).toBe(one)
      // A field that may be absent is an option in Lean.
      expect(nameIn([record("O", [["n", NUM], ["next", ref("O"), true]])], "O")).toBe(one)
    })
    it("one that differs anywhere on the way is another type, and so is all that reaches it", () => {
      const one = nameIn([next("R", "R", ["n", NUM])], "R")
      const types = [next("A", "B", ["n", NUM]), next("B", "C", ["n", NUM]), next("C", "A", ["n", STR])]
      const [decls, names] = [declsOf(types), namesOf(types)]
      expect(new Set([one, ...types.map((type) => canonicalShape(type, decls, names)!.name)]).size).toBe(4)
      expect(nameIn([record("L", [["n", NUM], ["next", array(ref("L"))]])], "L")).not.toBe(one)
    })
    it("the shape does not depend on what else the program declares (T-P6-119)", () => {
      const own = [record("V", [["n", NUM]]), record("R", [["u", ref("U")]]), union("U", [["a", "V"], ["b", "R"]])]
      const twins = [record("W", [["n", NUM]]), record("S", [["u", ref("T")]]), union("T", [["b", "S"], ["a", "W"]])]
      const alone = shapeOfRecord(own[1] as RecordDecl, declsOf(own), namesOf(own))
      for (const all of [[...own, ...twins], [...twins, ...own]]) expect(shapeOfRecord(own[1] as RecordDecl, declsOf(all), namesOf(all))).toEqual(alone)
    })
    it("two that differ in a type beside the cycle are two types", () => {
      const beside = (field: string): readonly RecordDecl[] => [record(`V${field}`, [[field, NUM]]), next(`R${field}`, `R${field}`, ["v", ref(`V${field}`)])]
      const types = [...beside("a"), ...beside("b")]
      // Both in one table: a class is written once, for all its declarations.
      const [decls, names] = [declsOf(types), namesOf(types)]
      const [a, b] = ["Ra", "Rb"].map((name) => canonicalShape(types.find((d) => d.name === name)!, decls, names)!.name)
      expect(a).not.toBe(b)
      expect([a, b]).toEqual(["a", "b"].map((field) => nameIn(beside(field), `R${field}`)))
    })
    it("the lines of a group do not depend on the order of its declarations", () => {
      const types = [next("A", "B", ["a", NUM]), next("B", "C", ["b", NUM]), next("C", "A", ["c", NUM])]
      const shapes = (order: readonly number[]): string => {
        const all = order.map((i) => types[i]!)
        return renderShapesFile(collectShapes([moduleOf(P, { types: all })], namesOf(all)), namesOf(all))
      }
      const text = shapes([0, 1, 2])
      for (const order of [[0, 2, 1], [1, 0, 2], [1, 2, 0], [2, 0, 1], [2, 1, 0]]) expect(shapes(order)).toBe(text)
      // The group is written once, at the first of its names; the others have no lines, and leave no gap.
      expect(text.match(/^mutual$/gm)).toHaveLength(1)
      expect(text).toMatch(/\nend\n\nend TsLeanCorpus\.Shapes\n$/)
    })
    it("an error that says nothing of shapes is no refusal of one", () => {
      // (Only what writes the text asks whether a field is optional.)
      const broken = record("R", [["next", option(ref("R"))]])
      Object.defineProperty(broken.fields[0], "optional", { get: () => { throw new Error("broken") } })
      expect(() => canonicalShape(broken, declsOf([broken]), namesOf([]))).toThrow("broken")
    })
    it("a type that repeats a part and holds the record has a name in the modules, though it has none inside the record", () => {
      const pairs = [0, 1, 2].reduce((part: TsirType) => ({ k: "tuple", elems: [part, part], readonly: true }) as TsirType, option(ref("R")))
      const types = [record("R", [["cells", pairs]])]
      const shapes = programShapes(declsOf(types), namesOf(types))
      expect(shapeOfRecord(types[0]!, shapes.decls, shapes.names)!.lines.join("\n")).not.toContain("Tuple_")
      expect(sharedType(shapes)(pairs, "E", new Set())).toMatch(/\.Tuple_2_[0-9a-f]{8}$/)
    })
    it("each record of a chain of three hundred before a cycle has its shape", () => {
      const types = [next("D0", "D0"), ...Array.from({ length: 300 }, (_, i) => record(`D${i + 1}`, [["a", ref(`D${i}`)]]))]
      const decls = declsOf(types)
      const names = namesOf(types)
      expect(new Set(types.map((d) => shapeOfRecord(d, decls, names)!.name)).size).toBe(301)
    })
  })
  it("a same-named shape with different lines is an internal error, the same lines are reused", () => {
    const r = record("R", [["a", NUM]])
    const names = namesOf([r])
    const shape = shapeOfRecord(r, declsOf([r]), names)!
    const seeded = (first: typeof shape): TypeDecls => {
      const decls = declsOf([r])
      programShapes(decls, names).byName.set(first.name, first)
      return decls
    }
    expect(() => shapeOfRecord(r, seeded({ ...shape, lines: ["structure other"] }), names)).toThrow(`ts-lean internal error: record shape name ${shape.name} denotes two different structures`)
    expect(shapeOfRecord(r, seeded(shape), names)).toBe(shape)
  })
  it("a declaration is shaped once, whatever the number of the paths to it: a chain of doublings is linear, also to a cycle", () => {
    const doubled = (depth: number, last: TsirTypeDecl[]): readonly TsirTypeDecl[] =>
      [...last, ...Array.from({ length: depth }, (_, i) => record(`D${i + 1}`, [["a", ref(`D${i}`)], ["b", array(ref(`D${i}`))]]))]
    let reads = 0
    const counted = (types: readonly TsirTypeDecl[]): TypeDecls => {
      const decls = new Map(types.map((d) => [d.id as string, d]))
      const get = decls.get.bind(decls)
      decls.get = (id) => (reads++, get(id))
      return decls
    }
    const at = (types: readonly TsirTypeDecl[]): ReturnType<typeof shapeOfRecord> => {
      reads = 0
      return shapeOfRecord(types.at(-1) as RecordDecl, counted(types), namesOf(types))
    }
    expect(at(doubled(40, [typeofUnion("D0")]))?.lines.at(-1)).toBe("  deriving Repr, BEq")
    expect(reads).toBeLessThan(1000)
    expect(at(doubled(40, [record("D0", [["next", option(ref("D0"))]])]))?.lines).toHaveLength(3)
    expect(reads).toBeLessThan(2000)
    expect(at(doubled(40, [record("D0", [["next", option(ref("D0"))], ["x", ref("Missing")]])]))).toBeUndefined()
    expect(reads).toBeLessThan(2000)
  })
  it("an alias is its target at each field it is written at, also the second time", () => {
    const types = [alias("Texts", array(STR)), record("R", [["a", ref("Texts")], ["b", ref("Texts")], ["c", option(ref("Texts"))]])]
    const lines = shapeOfRecord(types[1] as RecordDecl, declsOf(types), namesOf(types))?.lines.slice(1)
    expect(lines).toEqual(["  a : (List TsLean.JsString)", "  b : (List TsLean.JsString)", "  c : (Option (List TsLean.JsString))", "  deriving Repr, BEq"])
  })
  it("a declaration has the same answer whether it is asked for first or found on the way", () => {
    const types = [record("A", [["b", ref("B")], ["n", NUM]]), record("B", [["a", option(ref("A"))]]), record("C", [["l", ref("L")], ["b", ref("B")]]), record("L", [["n", NUM]])] as readonly RecordDecl[]
    const first = types.map((type) => shapeOfRecord(type, declsOf(types), namesOf(types))!.name)
    expect(new Set(first).size).toBe(4)
    for (const order of [[0, 1, 2, 3], [3, 2, 1, 0], [2, 0, 3, 1]]) {
      const decls = declsOf(types)
      const names = namesOf(types)
      expect(order.map((i) => shapeOfRecord(types[i]!, decls, names)!.name)).toEqual(order.map((i) => first[i]))
      expect(order.filter((i) => derivable({ k: "ref", decl: types[i]!.id } as TsirType, decls))).toEqual([3])
    }
  })
  it("a field of both nils is `TsLean.Nilable` in the shape (T-P6-56; the type mapper threw on it before)", () => {
    const r = record("R", [["o", { k: "option", some: NUM, none: "both" } as TsirType]])
    expect(shapeOfRecord(r, declsOf([r]), namesOf([r]))?.lines.join("\n")).toContain("o : (TsLean.Nilable TsLean.JsNum)")
  })
})

describe("a union's canonical shape (T-P6-295)", () => {
  type Shaped = Parameters<typeof canonicalShape>[0]
  const shape = (decl: TsirTypeDecl, others: readonly TsirTypeDecl[] = []): ReturnType<typeof canonicalShape> => canonicalShape(decl as Shaped, declsOf([decl, ...others]), namesOf([decl, ...others]))
  const v = record("V", [["n", NUM]])
  const w = record("W", [["n", NUM]])
  const s = record("Text", [["n", STR]])
  const types = [v, w, s]

  it("a tagged union is an inductive over the shapes of its records, by the order of its tags, with its helpers", () => {
    const sv = canonicalShape(v, declsOf(types), namesOf(types))!.name
    const st = canonicalShape(s, declsOf(types), namesOf(types))!.name
    const got = shape(union("U", [["b", "V"], ["a", "Text"]]), types)!
    expect(got.name).toBe(`Union_a_b_${hash8(JSON.stringify(["kind", ["a", `${S}.${st}`], ["b", `${S}.${sv}`]]))}`)
    expect(got.qualified).toBe(`${S}.${got.name}`)
    expect(got.deps).toEqual([sv, st].sort())
    const self = got.qualified
    expect(got.lines).toEqual([
      `/-- \`${got.name}\`: tagged union (tag \`kind\`), one constructor per variant (T-P0-29). -/`,
      `inductive ${got.name} where`,
      `  | a (v : ${S}.${st})`,
      `  | b (v : ${S}.${sv})`,
      `def ${got.name}.tsTag : ${self} → TsLean.JsString`,
      '  | .a _ => (TsLean.JsString.ofUtf16 "a")',
      '  | .b _ => (TsLean.JsString.ofUtf16 "b")',
      `def ${got.name}.tsAs_a : ${self} → Option ${S}.${st}`,
      "  | .a v => some v",
      "  | _ => none",
      `def ${got.name}.tsAs_b : ${self} → Option ${S}.${sv}`,
      "  | .b v => some v",
      "  | _ => none",
    ])
  })

  it("two tagged unions are one when the tag field, the tags and the shapes agree, whatever their names and order", () => {
    const name = (decl: TsirTypeDecl): string => shape(decl, types)!.name
    const base = name(union("U", [["a", "V"], ["b", "Text"]]))
    expect(name(union("Other", [["b", "Text"], ["a", "W"]]))).toBe(base)
    const apart = [
      union("U", [["a", "V"], ["b", "Text"]], "type"),
      union("U", [["a", "Text"], ["b", "V"]]),
      union("U", [["a", "V"], ["c", "Text"]]),
      union("U", [["a", "V"]]),
      union("U", [["true", "V"], ["false", "V"]]),
      union("U", [[true, "V"], [false, "V"]]),
    ].map(name)
    expect(new Set([base, ...apart]).size).toBe(7)
  })

  it("a typeof union is one inductive whatever the order of its members, and derives when each of them does", () => {
    const got = shape(typeofUnion("T", [NUM, STR]))!
    expect(got.name).toBe(`Sum_string_number_${hash8(JSON.stringify([["string", "TsLean.JsString"], ["number", "TsLean.JsNum"]]))}`)
    expect(shape(typeofUnion("Twin", [STR, NUM]))).toEqual(got)
    // A literal and an enum are strings in Lean.
    expect(shape(typeofUnion("Lit", [{ k: "lit", value: "x" } as TsirType, NUM]))).toEqual(got)
    expect(got.lines.slice(1, 5)).toEqual([`inductive ${got.name} where`, "  | string (v : TsLean.JsString)", "  | number (v : TsLean.JsNum)", "  deriving Repr, BEq"])
    expect(shape(typeofUnion("B", [STR, BOOL]))!.name).not.toBe(got.name)
    const holds = record("Runs", [["f", fn([], NUM)]])
    const runs = shape(typeofUnion("R", [STR, ref("Runs")]), [holds])!
    expect(runs.lines.join("\n")).not.toContain("deriving")
    expect(runs.deps).toEqual([canonicalShape(holds, declsOf([holds]), namesOf([holds]))!.name])
    const plain = shape(typeofUnion("P", [STR, ref("V")]), types)!
    expect(plain.lines.join("\n")).toContain("deriving Repr, BEq")
    expect(plain.name).not.toBe(runs.name)
  })

  it("a record that holds a union has a shape, which names the union's", () => {
    const u = union("U", [["a", "V"]])
    const t = typeofUnion("T")
    const got = shape(record("R", [["u", array(ref("U"))], ["t", option(ref("T"))]]), [u, t, ...types])!
    const [su, st] = [shape(u, types)!, shape(t)!]
    expect(got.lines).toEqual([`structure ${got.name} where`, `  t : (Option ${st.qualified})`, `  u : (List ${su.qualified})`])
    expect(got.deps).toEqual([st.name, su.name].sort())
  })

  it("the names under it do not depend on the order of the variants, also when a tag spells a helper", () => {
    const tags = ["x", "x'", "tsAs_x", "tsAs_x'", "rec", "rec'"]
    const of = (order: readonly string[]): string => shape(union("U", order.map((tag) => [tag, "V"])), types)!.lines.join("\n")
    expect(of([...tags].reverse())).toBe(of(tags))
  })

  it("the shapes of a program are collected over its modules: a record of a union of another module has its shape", () => {
    const u = { ...union("U", [["a", "V"]]) }
    const other = record("R", [["u", ref("U")]], "b.ts")
    const modules = [moduleOf(P, { types: [v, u] }), moduleOf("b.ts", { types: [other] })]
    const names = leanNames(indexProgram(modules), DEFAULT_LEAN_ROOT)
    expect(collectShapes(modules, names).map((x) => x.name.replace(/_[0-9a-f]{8}$/, ""))).toEqual(["Shape_n", "Union_a", "Shape_u"])
    // The module that holds only the record says the same.
    const text = translate(modules).files["TsLeanCorpus/B.lean"]!
    expect(text).toMatch(/^abbrev Record_R := TsLeanCorpus\.Shapes\.Shape_u_[0-9a-f]{8}$/m)
    expect(text).not.toContain("structure")
    // A union that nothing mentions has its shape too.
    expect(collectShapes([moduleOf(P, { types: [typeofUnion("T")] })], leanNames(indexProgram([moduleOf(P, { types: [typeofUnion("T")] })]), DEFAULT_LEAN_ROOT))).toHaveLength(1)
  })
})

describe("derivable: deriving Repr, BEq", () => {
  const v = record("V", [["n", NUM]])
  const types = [
    v,
    union("U", [["a", "V"]]),
    enumOf("E"),
    alias("A", array(NUM)),
    alias("Loop", array(ref("Loop"))),
    alias("Cyc", ref("Cyc2")),
    alias("Cyc2", ref("Cyc")),
    record("Self", [["me", ref("Self"), true]]),
    record("HasFn", [["f", fn([], NUM)]]),
    record("Outer", [["v", ref("V")]]),
    record("Mut", [["n", ref("Mut2")]]),
    record("Mut2", [["m", option(ref("Mut"))]]),
  ]
  const decls = declsOf(types)
  it.each([
    [NUM, true], [{ k: "bigint" }, true], [STR, true], [BOOL, true], [{ k: "undef" }, true], [{ k: "null" }, true], [{ k: "void" }, false], [{ k: "lit", value: 1 }, true],
    [array(NUM), true], [array(fn([], NUM)), false],
    [option(STR), true], [option(fn([], NUM)), false],
    [{ k: "tuple", elems: [NUM, STR], readonly: true }, true], [{ k: "tuple", elems: [NUM, fn([], NUM)], readonly: true }, false],
    [{ k: "map", key: STR, value: NUM }, false], [{ k: "set", elem: NUM }, false], [fn([], NUM), false], [{ k: "opaque" }, false],
    [ref("V"), true], [ref("U"), false], [ref("E"), true], [ref("A"), true], [ref("Loop"), false], [ref("Cyc"), false],
    [ref("Self"), false], [ref("HasFn"), false], [ref("Outer"), true], [ref("Mut"), false], [ref("Missing"), false],
  ] as [TsirType, boolean][])("%j → %s", (type, ok) => {
    expect(derivable(type, decls)).toBe(ok)
  })
  it("a shape with an underivable field derives nothing", () => {
    const r = record("R", [["u", ref("HasFn")]])
    const all = [...types, r]
    const shape = shapeOfRecord(record("R2", [["s", { k: "set", elem: NUM } as TsirType]]), declsOf(all), namesOf(all))!
    expect(shape.lines.at(-1)).toBe("  s : TsLean.JsSet")
  })
})

describe("collectShapes and Shapes.lean", () => {
  it("collects each shape once, dependencies first, then by name", () => {
    const leaf = record("Leaf", [["z", NUM]], "a.ts")
    const top = record("Top", [["a", { k: "ref", decl: tid("Leaf", "a.ts") } as TsirType]], "a.ts")
    const twin = record("Twin", [["z", NUM]], "b.ts")
    const other = record("Other", [["b", STR]], "b.ts")
    const nominal = record("Nom", [["lost", { k: "ref", decl: tid("Nowhere", "b.ts") } as TsirType]], "b.ts")
    const modules = [moduleOf("b.ts", { types: [twin, other, nominal] }), moduleOf("a.ts", { types: [leaf, top] })]
    const names = leanNames(indexProgram(modules), DEFAULT_LEAN_ROOT)
    const shapes = collectShapes(modules, names)
    const sLeaf = shapeOfRecord(leaf, declsOf([leaf, top]), names)!
    const sTop = shapeOfRecord(top, declsOf([leaf, top]), names)!
    const sOther = shapeOfRecord(other, declsOf([other]), names)!
    expect(shapes.map((s) => s.name).filter((n) => n === sLeaf.name)).toHaveLength(1)
    expect(shapes).toHaveLength(3)
    const order = shapes.map((s) => s.name)
    expect(order.indexOf(sLeaf.name)).toBeLessThan(order.indexOf(sTop.name))
    // The roots are visited by name: a dependency that sorts after its dependant still comes first.
    const sorted = [sLeaf.name, sTop.name, sOther.name].sort()
    const expected: string[] = []
    const visit = (n: string): void => {
      if (expected.includes(n)) return
      if (n === sTop.name) visit(sLeaf.name)
      expected.push(n)
    }
    for (const n of sorted) visit(n)
    expect(order).toEqual(expected)
  })
  it("the file declares every shape in order, inside the shapes namespace", () => {
    const a = record("A", [["x", NUM]])
    const b = record("B", [["y", STR]])
    const names = namesOf([a, b])
    const shapes = collectShapes([moduleOf(P, { types: [a, b] })], names)
    const file = renderShapesFile(shapes, names)
    const body = shapes.flatMap((s) => [...s.lines, ""])
    expect(file).toBe([
      "import TsLean",
      "import TsLean.Value",
      "",
      "/-!",
      "# Canonical shapes",
      "",
      "One `structure` per structural record type (T-P2-09-F4) and one `inductive` per",
      "union (T-P6-295). TypeScript compares types by structure, so a record or a union",
      "declared in two modules (or twice in one) is one type: every module's `Record_X`,",
      "`Union_X` and `Sum_X` is an `abbrev` of the declaration here. A name ends in the",
      "first 8 hex digits of the SHA-256 of the structure (the sorted field names, tags",
      "or kinds with their canonical Lean types). Generated by",
      "`scripts/gen-corpus-lean.mjs`; do not edit.",
      "-/",
      "",
      "open TsLean",
      "",
      `namespace ${S}`,
      "",
      ...body,
      `end ${S}`,
      "",
    ].join("\n"))
    expect(renderShapesFile([], names)).toMatch(/namespace TsLeanCorpus\.Shapes\n\nend TsLeanCorpus\.Shapes\n$/)
  })
})

describe("externalSignature", () => {
  const ID = "x:es/ReadonlyArray#prototype.find"
  it("spells the signature with primitives and containers concrete", () => {
    const sig = externalSignature("x:pkg/m#f", [NUM, { k: "bigint" } as TsirType, STR, BOOL, { k: "undef" } as TsirType, { k: "null" } as TsirType, { k: "void" } as TsirType], NUM)
    const text = "(p0 : TsLean.JsNum) (p1 : Int) (p2 : TsLean.JsString) (p3 : Bool) (p4 : Unit) (p5 : Unit /- null -/) (p6 : TsLean.JsVoid) : TsLean.JsResult ε TsLean.JsNum"
    expect(sig).toEqual({ id: "x:pkg/m#f", name: `ext_pkg_m_f_${hash8(text)}`, decl: `opaque ext_pkg_m_f_${hash8(text)} {ε : Type} ${text}` })
  })
  it("spells literals by their carrier, and every container", () => {
    const sig = externalSignature("x:pkg/m#g", [
      { k: "lit", value: "s" } as TsirType, { k: "lit", value: 1 } as TsirType, { k: "lit", value: false } as TsirType,
      array(NUM), { k: "tuple", elems: [], readonly: true } as TsirType, { k: "tuple", elems: [NUM, STR], readonly: true } as TsirType,
      option(STR), { k: "map", key: STR, value: BOOL } as TsirType, { k: "set", elem: NUM } as TsirType, fn([NUM, STR], BOOL), fn([], NUM),
    ], { k: "void" } as TsirType)
    expect(sig.decl).toBe(`opaque ${sig.name} {ε : Type} (p0 : TsLean.JsString) (p1 : TsLean.JsNum) (p2 : Bool) (p3 : (List TsLean.JsNum)) (p4 : Unit) (p5 : (TsLean.JsNum × TsLean.JsString)) (p6 : (Option TsLean.JsString)) (p7 : (TsLean.JsMap Bool)) (p8 : TsLean.JsSet) (p9 : (TsLean.JsNum → TsLean.JsString → TsLean.JsResult ε Bool)) (p10 : (Unit → TsLean.JsResult ε TsLean.JsNum)) : TsLean.JsResult ε TsLean.JsVoid`)
  })
  it("generalises every other type to a variable numbered by first occurrence, one per distinct type", () => {
    const a = ref("A")
    const b = ref("B")
    const sig = externalSignature(ID, [b, a, b, { k: "opaque" } as TsirType], array(a))
    expect(sig.decl).toBe(`opaque ${sig.name} {ε : Type} {α0 α1 α2 : Type} (p0 : α0) (p1 : α1) (p2 : α0) (p3 : α2) : TsLean.JsResult ε (List α1)`)
  })
  it("a call with no parameter has none in its declaration", () => {
    const sig = externalSignature("x:pkg/m#now", [], NUM)
    expect(sig.decl).toBe(`opaque ${sig.name} {ε : Type} : TsLean.JsResult ε TsLean.JsNum`)
    expect(sig.name).toBe(`ext_pkg_m_now_${hash8(": TsLean.JsResult ε TsLean.JsNum")}`)
  })
  it("the stem drops the x: prefix and replaces every other character by an underscore", () => {
    expect(externalSignature("x:@scope/pkg-a#b.c", [], NUM).name).toMatch(/^ext__scope_pkg_a_b_c_[0-9a-f]{8}$/)
    expect(externalSignature("y:x:a", [], NUM).name).toMatch(/^ext_y_x_a_[0-9a-f]{8}$/)
  })
  it("the receiver is the first parameter; an optional-chain receiver is its payload", () => {
    const plain = externalSignature(ID, [fn([NUM], BOOL)], option(NUM), array(NUM))
    expect(plain.decl).toBe(`opaque ${plain.name} {ε : Type} (p0 : (List TsLean.JsNum)) (p1 : (TsLean.JsNum → TsLean.JsResult ε Bool)) : TsLean.JsResult ε (Option TsLean.JsNum)`)
    const chained = externalSignature(ID, [fn([NUM], BOOL)], option(NUM), option(array(NUM)))
    expect(chained).toEqual(plain)
    const none = externalSignature(ID, [fn([NUM], BOOL)], option(NUM))
    expect(none.decl).toBe(`opaque ${none.name} {ε : Type} (p0 : (TsLean.JsNum → TsLean.JsResult ε Bool)) : TsLean.JsResult ε (Option TsLean.JsNum)`)
  })
})

describe("collectExternalSignatures and External.lean", () => {
  const SPAN = { file: P, start: 0, end: 0, line: 1, column: 1 }
  const ext = (id: string, type: TsirType, args: TsirExpr[] = []): TsirExpr => ({ k: "extCall", ext: id, args, type, span: SPAN }) as unknown as TsirExpr
  const ret = (value: TsirExpr) => [{ k: "return", value, span: SPAN }] as never
  it("one declaration per distinct signature, sorted by name, from functions and constants of every module", () => {
    const m1 = moduleOf("a.ts", {
      functions: [functionOf("a.ts", "f", { result: NUM, body: ret(ext("x:pkg/z#z", NUM)) }), functionOf("a.ts", "g", { result: NUM, body: ret(ext("x:pkg/z#z", NUM)) })],
      constants: [{ id: "v:a.ts#c", name: "c", exported: false, type: STR, value: ext("x:pkg/a#a", STR), span: SPAN } as never],
    })
    const m2 = moduleOf("b.ts", { functions: [functionOf("b.ts", "h", { result: STR, body: ret(ext("x:pkg/z#z", STR)) })] })
    const sigs = collectExternalSignatures([m1, m2])
    expect(sigs.map((s) => s.id)).toEqual(["x:pkg/a#a", "x:pkg/z#z", "x:pkg/z#z"].sort())
    expect(sigs).toHaveLength(3)
    const names = sigs.map((s) => s.name)
    expect(names).toEqual([...names].sort())
    expect(new Set(names).size).toBe(3)
    const reversed = collectExternalSignatures([m2, m1])
    expect(reversed).toEqual(sigs)
  })
  it("the file declares each signature after its id's doc comment, in the external namespace", () => {
    const names = namesOf([])
    const sigs = [externalSignature("x:pkg/m#f-/", [], NUM), externalSignature("x:pkg/m#g", [NUM], NUM)]
    const file = renderExternalsFile(sigs, names)
    expect(file).toBe([
      "import TsLean",
      "",
      "/-!",
      "# Corpus externals",
      "",
      "Declarations for the library operations the TSIR goldens call but the",
      "TsLean facade does not model (T-P2-09-F2). Generated by",
      "`scripts/gen-corpus-lean.mjs` from the call sites; do not edit.",
      "",
      "Every constant is `opaque` (never `axiom`) and keyed by its signature: the",
      "name ends in the first 8 hex digits of the SHA-256 of the signature text.",
      "The receiver of a member call (`xs.find f`) is the first parameter.",
      "Types local to a module are generalised to the variables `α0 α1 …`.",
      "-/",
      "",
      "namespace TsLeanCorpus.External",
      "",
      "/-- `x:pkg/m#f- /` -/",
      sigs[0]!.decl,
      "",
      "/-- `x:pkg/m#g` -/",
      sigs[1]!.decl,
      "",
      "end TsLeanCorpus.External",
      "",
    ].join("\n"))
  })
})

describe("more shape rules", () => {
  it("a record is derivable only when every field is", () => {
    const mixed = record("Mixed", [["n", NUM], ["s", { k: "set", elem: NUM } as TsirType]])
    expect(derivable(ref("Mixed"), declsOf([mixed]))).toBe(false)
  })
  it("the dependencies are sorted by shape name, not by field", () => {
    const z = record("Z", [["zz", NUM]])
    const y = record("Y", [["yy", NUM]])
    const out = record("O", [["a", ref("Z")], ["b", ref("Y")]])
    const types = [z, y, out]
    const shape = shapeOfRecord(out, declsOf(types), namesOf(types))!
    const sz = shapeOfRecord(z, declsOf(types), namesOf(types))!
    const sy = shapeOfRecord(y, declsOf(types), namesOf(types))!
    expect(shape.deps).toEqual([sy.name, sz.name])
  })
})
