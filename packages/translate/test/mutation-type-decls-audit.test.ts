import { describe, expect, it } from "vitest"
import type { TsirModule, TsirType, TsirTypeDecl } from "@ts-lean/tsir"
import { translate } from "../src/index.ts"

/** In-process coverage of the type-declaration emitter (`src/type-decls.ts`) for the cold D-15 re-run of its mutation
 * area (T-P2-112; the first pass is `mutation-type-decls.test.ts`, T-P2-65). It spawns no process. Each case states a
 * rule of the emitter's doc comment, observed through `translate()` (D-05 Decision 6): the type block's text, and the
 * line each declaration's outcome points at (its site: the line holding its name, or its refusal comment).
 * - a record that cannot take a canonical shape (it mentions a `typeof` union or a tagged union) is a nominal
 *   `structure`, which derives `Repr`/`BEq` exactly when every field type supports it;
 * - an enum's doc comment lists its members separated by ` | `; an alias is an `abbrev` of its target;
 * - every type a declaration mentions is emitted before it, inside and outside a recursive group; a reference to
 *   another module's declaration is not this module's to emit;
 * - in a `mutual` block a record's site is its `structure` line and a union's its `inductive` line (after the doc
 *   comment); an alias of a recursive group is expanded inside the members (arrays included) and emitted after it;
 * - an alias recursive through aliases and containers only (a library type's arguments included) is refused with
 *   TSL-E503 however its alias chain loops; one that reaches its group only through a record (past a map key, a
 *   function parameter, a tuple's scalar element or a library type's scalar argument) is emitted;
 * - a declaration kind the emitter does not know is an internal error naming the kind. */
const P = "m.ts"
const id = (name: string, path = P): string => `t:${path}#${name}`
const ref = (name: string, path = P): TsirType => ({ k: "ref", decl: id(name, path) }) as TsirType
const NUM: TsirType = { k: "num" }
const STR: TsirType = { k: "str" }
const array = (elem: TsirType): TsirType => ({ k: "array", elem, readonly: true }) as TsirType
const option = (some: TsirType): TsirType => ({ k: "option", some, none: "undef" }) as TsirType
const tuple = (...elems: TsirType[]): TsirType => ({ k: "tuple", elems, readonly: true }) as TsirType
const lib = (...args: TsirType[]): TsirType => ({ k: "lib", model: "lib:es/Promise#value", args }) as unknown as TsirType
const record = (name: string, fields: readonly [string, TsirType][]): TsirTypeDecl =>
  ({ k: "record", id: id(name), name, fields: fields.map(([n, type]) => ({ name: n, type, optional: false })), exact: true }) as unknown as TsirTypeDecl
const alias = (name: string, target: TsirType): TsirTypeDecl => ({ k: "alias", id: id(name), name, target }) as unknown as TsirTypeDecl
const union = (name: string, variants: readonly [string, string][]): TsirTypeDecl =>
  ({ k: "union", id: id(name), name, tagField: "kind", variants: variants.map(([tag, rec]) => ({ tag, record: id(rec) })) }) as unknown as TsirTypeDecl
const typeofUnion = (name: string, members: readonly TsirType[]): TsirTypeDecl => ({ k: "typeofUnion", id: id(name), name, members }) as unknown as TsirTypeDecl
const enumOf = (name: string, members: readonly string[]): TsirTypeDecl => ({ k: "enum", id: id(name), name, members }) as unknown as TsirTypeDecl
const moduleOf = (path: string, types: readonly TsirTypeDecl[]): TsirModule =>
  ({ path, types, functions: [], constants: [], externals: [], assumptions: [] }) as unknown as TsirModule

/** A translated module's type block (without the header) and, per declaration name, its outcome and site line. */
const emit = (types: readonly TsirTypeDecl[], others: readonly TsirModule[] = []) => {
  const t = translate([moduleOf(P, types), ...others])
  const identity = t.modules.get(P)!
  const lines = t.files[identity.file]!.split("\n")
  const block = lines.slice(lines.findIndex((l) => l.startsWith("namespace ")) + 2, lines.indexOf(`end ${identity.lean}`))
  const outcome = (name: string) => t.declarations.get(id(name))!
  const site = (name: string): string | undefined => lines[outcome(name).leanLine - 1]
  return { block, site, outcome }
}

/** `S`, a `typeof` union of string and number: it has no canonical shape, so a record mentioning it is nominal. */
const SUM = typeofUnion("S", [STR, NUM])
const SUM_LINES = [
  "/-- `S`: a union of primitive members (string | number), discriminated by `typeof`; one constructor per member, named by its tag (T-P6-08). -/",
  "inductive Sum_S where",
  "  | string (v : TsLean.JsString)",
  "  | number (v : TsLean.JsNum)",
  "  deriving Repr, BEq",
  "def Sum_S.tsTypeof : TsLeanCorpus.M.Sum_S → TsLean.JsString",
  '  | .string _ => (TsLean.JsString.ofUtf16 "string")',
  '  | .number _ => (TsLean.JsString.ofUtf16 "number")',
  "def Sum_S.tsAs_string : TsLeanCorpus.M.Sum_S → Option TsLean.JsString",
  "  | .string v => some v",
  "  | _ => none",
  "def Sum_S.tsAs_number : TsLeanCorpus.M.Sum_S → Option TsLean.JsNum",
  "  | .number v => some v",
  "  | _ => none",
]
const E503 = (name: string): string[] => [
  `-- TSL-E503: type alias ${name} is recursive through aliases and containers only; that denotes no inductive family and is not emitted`,
  `opaque Alias_${name} : Type`,
]
const LIT_A: TsirType = { k: "lit", value: "a" } as TsirType

describe("nominal records", () => {
  it("a record mentioning a typeof union is a top-level structure that derives Repr and BEq when every field does", () => {
    const out = emit([SUM, record("R", [["t", ref("S")], ["n", NUM]])])
    expect(out.block).toEqual([...SUM_LINES, "structure Record_R where", "  t : TsLeanCorpus.M.Sum_S", "  n : TsLean.JsNum", "  deriving Repr, BEq"])
    expect(out.site("R")).toBe("structure Record_R where")
    expect(out.site("S")).toBe("inductive Sum_S where")
  })

  it("a nominal record with one field that cannot derive (a tagged union) derives nothing", () => {
    const out = emit([record("A", [["kind", LIT_A]]), union("U", [["a", "A"]]), record("R", [["t", ref("S")], ["u", ref("U")]]), SUM])
    expect(out.block.slice(-3)).toEqual(["structure Record_R where", "  t : TsLeanCorpus.M.Sum_S", "  u : TsLeanCorpus.M.Union_U"])
    expect(out.site("R")).toBe("structure Record_R where")
  })
})

describe("enums and aliases", () => {
  it("an enum's doc comment lists its members separated by ' | '; each site is the declaration's abbrev line", () => {
    const out = emit([enumOf("E", ["x", "y"]), alias("A", NUM)])
    expect(out.block).toEqual(["/-- `E`: a union of string literals (x | y). -/", "abbrev Enum_E := TsLean.JsString", "abbrev Alias_A := TsLean.JsNum"])
    expect(out.site("E")).toBe("abbrev Enum_E := TsLean.JsString")
    expect(out.site("A")).toBe("abbrev Alias_A := TsLean.JsNum")
  })

  it("a non-recursive tagged union's site is its inductive line, after its doc comment", () => {
    const out = emit([record("A", [["kind", LIT_A]]), union("U", [["a", "A"]])])
    expect(out.site("U")).toBe("inductive Union_U where")
  })
})

describe("dependency order", () => {
  const Q = moduleOf("q.ts", [record("Q", [["a", NUM]])])

  it("a non-recursive record that mentions another module's record is emitted alone, naming it", () => {
    const out = emit([record("R", [["o", ref("Q", "q.ts")]])], [Q])
    expect(out.block).toEqual(["structure Record_R where", "  o : TsLeanCorpus.Q.Record_Q"])
    expect(out.outcome("R")).toMatchObject({ status: "emitted" })
  })

  it("what a recursive record mentions outside its group is emitted before it, even when declared after it", () => {
    const out = emit([record("T", [["e", ref("S")], ["next", option(ref("T"))]]), SUM])
    expect(out.block).toEqual([...SUM_LINES, "structure Record_T where", "  e : TsLeanCorpus.M.Sum_S", "  next : (Option TsLeanCorpus.M.Record_T)"])
    expect(out.site("T")).toBe("structure Record_T where")
  })

  it("a recursive record that mentions another module's record is emitted alone, naming it", () => {
    const out = emit([record("T", [["q", ref("Q", "q.ts")], ["next", option(ref("T"))]])], [Q])
    expect(out.block).toEqual(["structure Record_T where", "  q : TsLeanCorpus.Q.Record_Q", "  next : (Option TsLeanCorpus.M.Record_T)"])
  })
})

describe("recursive groups", () => {
  it("a record and a union in one mutual block: the record's site is its structure line, the union's its inductive line", () => {
    const out = emit([record("A", [["kind", LIT_A], ["u", option(ref("U"))]]), union("U", [["a", "A"]])])
    expect(out.block.slice(0, 8)).toEqual([
      "mutual",
      "  structure Record_A where",
      "    kind : TsLean.JsString",
      "    u : (Option TsLeanCorpus.M.Union_U)",
      "  /-- `U`: tagged union (tag `kind`), one constructor per variant (T-P0-29). -/",
      "  inductive Union_U where",
      "    | a (v : TsLeanCorpus.M.Record_A)",
      "end",
    ])
    expect(out.site("A")).toBe("  structure Record_A where")
    expect(out.site("U")).toBe("  inductive Union_U where")
  })

  it("an alias on a single recursive record is emitted after it; each site is its own first line", () => {
    const out = emit([record("T", [["x", ref("X")]]), alias("X", array(ref("T")))])
    expect(out.block).toEqual(["structure Record_T where", "  x : (List TsLeanCorpus.M.Record_T)", "abbrev Alias_X := (List TsLeanCorpus.M.Record_T)"])
    expect(out.site("T")).toBe("structure Record_T where")
    expect(out.site("X")).toBe("abbrev Alias_X := (List TsLeanCorpus.M.Record_T)")
  })

  it("an alias is expanded inside an array field of a member", () => {
    const out = emit([record("T", [["k", array(ref("X"))]]), alias("X", array(ref("T")))])
    expect(out.block).toEqual(["structure Record_T where", "  k : (List (List TsLeanCorpus.M.Record_T))", "abbrev Alias_X := (List TsLeanCorpus.M.Record_T)"])
  })

  it("an alias-only recursive alias on a record's group stays a reference to its opaque placeholder, emitted first", () => {
    const out = emit([record("T", [["j", ref("J")]]), alias("J", tuple(ref("J"), ref("T")))])
    expect(out.block).toEqual([...E503("J"), "structure Record_T where", "  j : TsLeanCorpus.M.Alias_J"])
    expect(out.outcome("J")).toMatchObject({ status: "refused", code: "TSL-E503" })
    expect(out.outcome("T")).toMatchObject({ status: "emitted" })
  })
})

describe("alias-only recursion (TSL-E503)", () => {
  it("three aliases whose chain loops through a pair before reaching the first are all refused", () => {
    const out = emit([alias("A", tuple(ref("B"))), alias("B", tuple(ref("C"))), alias("C", tuple(ref("B"), ref("A")))])
    expect(out.block).toEqual([...E503("A"), ...E503("B"), ...E503("C")])
  })

  it("an alias reaching itself through a library type's second argument is refused", () => {
    const out = emit([alias("J", lib(NUM, ref("J")))])
    expect(out.block).toEqual(E503("J"))
    expect(out.outcome("J")).toMatchObject({ status: "refused", code: "TSL-E503" })
  })

  const throughRecord: Record<string, [TsirType, string]> = {
    "a map whose key is a string": [{ k: "map", key: STR, value: ref("T") } as TsirType, "(TsLean.JsMap TsLeanCorpus.M.Record_T)"],
    "a function whose parameter is a number": [
      { k: "fn", params: [NUM], result: ref("T"), throws: null } as TsirType,
      "(TsLean.JsNum → TsLean.JsResult TsLean.TslValue TsLeanCorpus.M.Record_T)",
    ],
    "a tuple whose second element is a number": [tuple(ref("T"), NUM), "(TsLeanCorpus.M.Record_T × TsLean.JsNum)"],
    "a library type whose first argument is a number": [lib(NUM, ref("T")), "TsLean.TslValue"],
  }
  for (const [where, [target, lean]] of Object.entries(throughRecord)) {
    it(`an alias reaching its group through a record via ${where} is emitted, not refused`, () => {
      const out = emit([record("T", [["x", ref("X")]]), alias("X", target)])
      expect(out.block).toEqual(["structure Record_T where", `  x : ${lean}`, `abbrev Alias_X := ${lean}`])
      expect(out.outcome("X")).toMatchObject({ status: "emitted" })
    })
  }
})

describe("unknown declaration kinds", () => {
  it("is an internal error naming the kind", () => {
    expect(() => emit([{ k: "bogus", id: id("Z"), name: "Z" } as unknown as TsirTypeDecl])).toThrow(
      'ts-lean internal error: no emission for TSIR type declaration "bogus"',
    )
  })
})
