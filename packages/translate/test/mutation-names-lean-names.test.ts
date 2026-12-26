import { describe, expect, it } from "vitest"
import type { TsirModule } from "@ts-lean/tsir"
import {
  checkModuleCollision,
  declarationNames,
  declLeanName,
  declName,
  DEFAULT_LEAN_ROOT,
  EMITTER_VOCABULARY,
  isEmitterVocabulary,
  leanModuleAndFile,
  leanNames,
  leanRootProblem,
  moduleDeclarationNames,
  moduleNamespace,
  namespacePrefix,
  reservedLayer,
  reservingFresh,
  sourceLeanNames,
} from "../src/lean-names.ts"
import { indexProgram } from "../src/program.ts"
import { constant, e, fn, letStmt, lit, mod, ret, typeDecl, variable } from "./fixtures/mutation-names/harness.ts"

/** In-process coverage of `LeanNames`, the one owner of the Lean spellings (`src/lean-names.ts`, T-NAME-01, D-05) for
 * the Stryker run (T-P2-75). Each case states a rule of the module comment or of a function's contract:
 * - a root is one capitalised identifier and not a reserved one; a module path is its PascalCase segments;
 * - the vocabulary the emitted Lean uses unqualified, under the default and another root;
 * - the spelling of a declaration (`'` after a vocabulary name), of a type (`<Kind>_<name>`, `ᵤXXXX` escapes);
 * - the reserving fresh supply never returns a reserved name, a `_` prefix of one, or the vocabulary;
 * - the TSL-E510 layout problems, one per module, with their exact texts;
 * - the qualified references, the namespaces and the once-in-order hand-out of a declaration's names. */

const R = DEFAULT_LEAN_ROOT

describe("leanRootProblem", () => {
  it("accepts one capitalised identifier of letters, digits and `_`", () => {
    for (const root of ["TsLeanCorpus", "A", "Z", "A1", "A_b", "Az09_Z", "MyProj"]) expect(leanRootProblem(root), root).toBeNull()
  })

  it("refuses any other spelling, anchored at both ends", () => {
    for (const root of ["", "a", "1A", "_A", "A-b", "A b", " A", "A ", "xA", "A$", "A.B", "É"]) {
      expect(leanRootProblem(root), root).toBe(`the root namespace must be one capitalised Lean identifier ([A-Z][A-Za-z0-9_]*), got ${JSON.stringify(root)}`)
    }
  })

  it("refuses each reserved root, and only those", () => {
    const reserved = ["TsLean", "Init", "Std", "Lean", "Lake", "Type", "Prop", "Sort", "Option", "List", "Bool", "Unit", "Int", "Nat", "String", "Array", "IO", "Except", "ExceptT", "Id"]
    for (const root of reserved) {
      expect(leanRootProblem(root), root).toBe(`the root namespace ${root} is reserved (the TsLean library, a Lean toolchain root, a keyword, or a name the generated Lean uses unqualified)`)
    }
    for (const root of ["TsLeanX", "Ids", "Options", "Float", "Except_"]) expect(leanRootProblem(root), root).toBeNull()
  })

  it("leanNames throws the problem for a root that cannot be one", () => {
    expect(() => leanNames(indexProgram([]), "bad")).toThrow(new Error('the root namespace must be one capitalised Lean identifier ([A-Z][A-Za-z0-9_]*), got "bad"'))
    expect(() => leanNames(indexProgram([]), "Lean")).toThrow(/^the root namespace Lean is reserved/)
  })
})

describe("module paths", () => {
  it("each segment is PascalCase over `-`, `_` and `.`; a trailing `.ts` is dropped", () => {
    expect(moduleNamespace("apps/ledger-service.ts")).toBe("Apps.LedgerService")
    expect(moduleNamespace("a_b.c-d.ts")).toBe("ABCD")
    expect(moduleNamespace("x--y.ts")).toBe("XY")
    expect(moduleNamespace("-a.ts")).toBe("A")
    expect(moduleNamespace("abc.ts")).toBe("Abc")
    expect(moduleNamespace("ABC.ts")).toBe("ABC")
    expect(moduleNamespace("aBc")).toBe("ABc")
    expect(moduleNamespace("a.ts.ts")).toBe("ATs")
    expect(moduleNamespace("a.tsx")).toBe("ATsx")
    expect(moduleNamespace("ats")).toBe("Ats")
    expect(moduleNamespace("x.tsa/b.ts")).toBe("XTsa.B")
    expect(moduleNamespace("lib/deep/very-deep/m.ts")).toBe("Lib.Deep.VeryDeep.M")
  })

  it("the prefix and identity of a module under a root", () => {
    expect(namespacePrefix("apps/ledger-service.ts", "Root")).toBe("Root.Apps.LedgerService")
    expect(leanModuleAndFile("apps/ledger-service.ts", "Root")).toEqual({ lean: "Root.Apps.LedgerService", file: "Root/Apps/LedgerService.lean" })
    expect(leanModuleAndFile("m.ts", R)).toEqual({ lean: "TsLeanCorpus.M", file: "TsLeanCorpus/M.lean" })
  })

  it("checkModuleCollision throws for two distinct paths with one namespace, naming both", () => {
    expect(() => checkModuleCollision("a/b-c.ts", "a/b_c.ts")).toThrow(new Error('module namespace collision: "a/b-c.ts" and "a/b_c.ts"'))
    expect(() => checkModuleCollision("a/b.ts", "a/b.ts")).not.toThrow()
    expect(() => checkModuleCollision("a/b.ts", "a/c.ts")).not.toThrow()
  })
})

describe("the emitter's vocabulary", () => {
  it("is exactly the names the emitted Lean uses unqualified", () => {
    expect([...EMITTER_VOCABULARY].sort()).toEqual(["BEq", "Bool", "Except", "Int", "List", "Option", "Repr", "TsLean", "TsLeanCorpus", "Unit", "_root_", "none", "pure", "some", "throwJs", "ε"].sort())
  })

  it("the root is vocabulary under every root; the default root's spelling only under the default root", () => {
    expect(isEmitterVocabulary("TsLeanCorpus", R)).toBe(true)
    expect(isEmitterVocabulary("TsLeanCorpus", "MyProj")).toBe(false)
    expect(isEmitterVocabulary("MyProj", "MyProj")).toBe(true)
    expect(isEmitterVocabulary("MyProj", R)).toBe(false)
    for (const name of EMITTER_VOCABULARY) if (name !== R) expect(isEmitterVocabulary(name, "MyProj"), name).toBe(true)
    expect(isEmitterVocabulary("nonee", R)).toBe(false)
  })

  it("a type-name head followed by `_` is vocabulary, for each kind prefix, anchored at the start", () => {
    for (const name of ["Record_x", "Enum_x", "Alias_x", "Union_x", "Sum_x", "Shape_x", "Record_"]) expect(isEmitterVocabulary(name, R), name).toBe(true)
    for (const name of ["Record", "RecordX", "Records_x", "xRecord_x", "record_x", "Sums_x", "_Record_x"]) expect(isEmitterVocabulary(name, R), name).toBe(false)
  })
})

describe("declaration and type spellings", () => {
  it("a module declaration spelled like the vocabulary or the root takes a trailing `'`; any other is mangled", () => {
    expect(declLeanName("none", R)).toBe("none'")
    expect(declLeanName("ε", R)).toBe("ε'")
    expect(declLeanName("Record_A", R)).toBe("Record_A'")
    expect(declLeanName("MyProj", "MyProj")).toBe("MyProj'")
    expect(declLeanName("TsLeanCorpus", "MyProj")).toBe("TsLeanCorpus")
    expect(declLeanName("f", R)).toBe("f")
    expect(declLeanName("from", R)).toBe("«from»")
    expect(declLeanName("a b", R)).toBe("«a b»")
  })

  it("one spelled like an instance Lean derives for a type takes the `'` too, under every root; it is no vocabulary (T-P6-245)", () => {
    for (const type of ["Record_A", "Enum_A", "Alias_A", "Union_A", "Sum_A", "Shape_A"]) {
      for (const name of [`instRepr${type}`, `instBEq${type}`]) {
        expect(declLeanName(name, R)).toBe(`${name}'`)
        expect(declLeanName(name, "MyProj")).toBe(`${name}'`)
        expect(isEmitterVocabulary(name, R), name).toBe(false)
      }
    }
    for (const name of ["instRepr", "instReprA", "instReprRecordA", "instRecord_A", "instHashableRecord_A", "xinstReprRecord_A", "InstReprRecord_A", "instReprxRecord_A"]) expect(declLeanName(name, R)).toBe(name)
  })

  it("a type is `<Kind>_<name>` by its declaration kind, a record by default", () => {
    expect(declName("t:m.ts#A")).toBe("Record_A")
    expect(declName("t:m.ts#A", "record")).toBe("Record_A")
    expect(declName("t:m.ts#A", "enum")).toBe("Enum_A")
    expect(declName("t:m.ts#A", "alias")).toBe("Alias_A")
    expect(declName("t:m.ts#A", "union")).toBe("Union_A")
    expect(declName("t:m.ts#A", "typeofUnion")).toBe("Sum_A")
  })

  it("keeps [A-Za-z0-9_] and spells every other UTF-16 unit ᵤXXXX (four uppercase hex digits)", () => {
    expect(declName("t:m.ts#AZaz09_")).toBe("Record_AZaz09_")
    expect(declName("t:m.ts#a-b")).toBe("Record_aᵤ002Db")
    expect(declName("t:m.ts#a@[`{/:")).toBe("Record_aᵤ0040ᵤ005Bᵤ0060ᵤ007Bᵤ002Fᵤ003A")
    expect(declName("t:m.ts#é")).toBe("Record_ᵤ00E9")
    expect(declName("t:m.ts#ᵤ")).toBe("Record_ᵤ1D64")
    expect(declName("t:m.ts#\ud801")).toBe("Record_ᵤD801")
    expect(declName("t:m.ts#a\u0001b")).toBe("Record_aᵤ0001b")
    expect(declName("t:m.ts#x y z")).toBe("Record_xᵤ0020yᵤ0020z")
  })
})

describe("sourceLeanNames, moduleDeclarationNames, declarationNames", () => {
  it("every `l:` and `v:` id under a value, as its name and as the Lean name it spells; `t:` and library ids are not", () => {
    const value = {
      body: [letStmt("l:x#2", variable("l:y")), ret(e({ k: "call", callee: "v:m.ts#none", args: [variable("v:m.ts#from")] }))],
      types: [{ k: "ref", decl: "t:m.ts#T" }],
      lib: e({ k: "libCall", model: "lib:es/Math#abs", form: null, receiver: null, args: [] }),
    }
    expect([...sourceLeanNames(value, R)].sort()).toEqual(["from", "none", "none'", "x#2", "y", "«from»", "«x#2»"].sort())
    const out = new Set(["kept"])
    expect(sourceLeanNames(variable("l:q"), R, out)).toBe(out)
    expect([...out].sort()).toEqual(["kept", "q"])
  })

  it("the root decides a vocabulary declaration's spelling", () => {
    expect([...sourceLeanNames(variable("v:m.ts#MyProj"), "MyProj")].sort()).toEqual(["MyProj", "MyProj'"])
    expect([...sourceLeanNames(variable("v:m.ts#MyProj"), R)]).toEqual(["MyProj"])
  })

  it("a module's function, constant and type declaration names; none for no module", () => {
    const m = mod("m.ts", {
      functions: [fn("m.ts", "f", [], []), fn("m.ts", "some", [], [])],
      constants: [constant("m.ts", "K", lit(1))],
      types: [typeDecl("enum", "t:m.ts#E"), typeDecl("record", "t:m.ts#P")],
    })
    expect([...moduleDeclarationNames(m, R)].sort()).toEqual(["Enum_E", "K", "Record_P", "f", "some'"].sort())
    expect([...moduleDeclarationNames(undefined, R)]).toEqual([])
    expect([...declarationNames(variable("l:a"), m, R)].sort()).toEqual(["Enum_E", "K", "Record_P", "a", "f", "some'"].sort())
    expect([...declarationNames(variable("l:a"), undefined, R)]).toEqual(["a"])
  })
})

describe("reservedLayer and reservingFresh", () => {
  it("a layer holds its names and every `_` prefix of them, not the names' other prefixes", () => {
    const layer = reservedLayer(new Set(["a_b_c", "_x_y", "p__q"]))
    expect(["a_b_c", "_x_y", "p__q"].map((n) => layer.has(n))).toEqual([true, true, true])
    expect(["a", "a_b", "p", "p_"].map((n) => layer.hasPrefix(n))).toEqual([true, true, true, true])
    // A leading `_` heads no prefix: `_x_y` holds no empty prefix, and `_x` only after the head `_x`.
    expect(["a_b_c", "a_", "_", "", "_x_y", "x", "b", "a_b_"].map((n) => layer.hasPrefix(n))).toEqual([false, false, false, false, false, false, false, false])
    expect(["a", "a_b", "x"].map((n) => layer.has(n))).toEqual([false, false, false])
  })

  it("a layer over a parent holds the parent's names and prefixes too", () => {
    const parent = reservedLayer(new Set(["m_1"]))
    const layer = reservedLayer(new Set(["d"]), parent)
    expect([layer.has("d"), layer.has("m_1"), layer.has("m"), layer.has("z")]).toEqual([true, true, false, false])
    expect([layer.hasPrefix("m"), layer.hasPrefix("d"), layer.hasPrefix("z")]).toEqual([true, false, false])
  })

  /** A fresh supply that hands out `candidates` in order. */
  const scripted = (candidates: readonly string[]): ((base: string) => string) => {
    let i = 0
    return () => candidates[i++] ?? "exhausted"
  }

  it("skips a reserved name, a `_` prefix of one and the vocabulary set; records what it hands out", () => {
    const generated = new Set<string>()
    const supply = reservingFresh(scripted(["a", "b", "none", "TsLeanCorpus", "ok_1", "ok_2"]), new Set(["a", "b_7"]), R, generated)
    expect(supply("t")).toBe("ok_1")
    expect(supply("t")).toBe("ok_2")
    expect([...generated]).toEqual(["ok_1", "ok_2"])
  })

  it("takes a Reserved layer as well as a set, and works without a record", () => {
    const supply = reservingFresh(scripted(["m_1", "m", "fine"]), reservedLayer(new Set(["d"]), reservedLayer(new Set(["m_1_x"]))), R)
    expect(supply("t")).toBe("fine")
  })

  it("the vocabulary follows the root: the root is skipped, the default root's spelling is not under another root", () => {
    expect(reservingFresh(scripted(["MyProj", "TsLeanCorpus"]), new Set(), "MyProj")("t")).toBe("TsLeanCorpus")
    expect(reservingFresh(scripted(["TsLeanCorpus", "MyProj"]), new Set(), R)("t")).toBe("MyProj")
  })

  it("the type-name pattern is not refused (the module's own types are in the reserved set)", () => {
    expect(reservingFresh(scripted(["Record_X_1"]), new Set(), R)("t")).toBe("Record_X_1")
  })
})

describe("layoutProblems (TSL-E510)", () => {
  const problems = (paths: readonly string[], root = R) => leanNames(indexProgram(paths.map((p) => mod(p))), root).layoutProblems()
  const message = (path: string, suffix: string, why: string) => ({ code: "TSL-E510", module: path, message: `module ${path} maps to the Lean module <Root>.${suffix}, ${why}` })
  const notComponent = (bad: string) => `and ${JSON.stringify(bad)} is not a Lean module name component (a letter, then letters and digits; not a keyword): rename the file`
  const LAYOUT = "which the generated layout reserves (<Root>.External, <Root>.Shapes, <Root>.Oracle, <Root>.<M>.Oracle): rename the file"

  it("an ordinary layout has none", () => {
    expect(problems(["apps/a.ts", "lib/b-c.ts", "x/external.ts", "shapes/x.ts", "a/oracles.ts", "z9/y.ts"])).toEqual([])
  })

  it("a component that is not a letter then letters and digits, or is a keyword", () => {
    expect(problems(["1a.ts"])).toEqual([message("1a.ts", "1a", notComponent("1a"))])
    expect(problems(["a$.ts"])).toEqual([message("a$.ts", "A$", notComponent("A$"))])
    expect(problems(["ok/b$c/d.ts"])).toEqual([message("ok/b$c/d.ts", "Ok.B$c.D", notComponent("B$c"))])
    expect(problems(["a/b$.ts"])).toEqual([message("a/b$.ts", "A.B$", notComponent("B$"))])
    expect(problems(["type.ts"])).toEqual([message("type.ts", "Type", notComponent("Type"))])
    expect(problems(["a/prop.ts"])).toEqual([message("a/prop.ts", "A.Prop", notComponent("Prop"))])
    expect(problems(["sort/a.ts"])).toEqual([message("sort/a.ts", "Sort.A", notComponent("Sort"))])
    expect(problems(["types.ts", "a9.ts", "a/b1c.ts"])).toEqual([])
  })

  it("a component spelled like the root or TsLean", () => {
    const root = (path: string, suffix: string, heading: string, like: string) =>
      message(path, suffix, `whose component ${heading} is spelled like ${like}: a qualified name ${heading}.… (every reference the generated Lean makes) would resolve inside it: rename the file`)
    expect(problems(["a/my-proj.ts"], "MyProj")).toEqual([root("a/my-proj.ts", "A.MyProj", "MyProj", "the root namespace")])
    expect(problems(["ts-lean/a.ts"], "MyProj")).toEqual([root("ts-lean/a.ts", "TsLean.A", "TsLean", "the TsLean library")])
    expect(problems(["ts-lean-corpus.ts"])).toEqual([root("ts-lean-corpus.ts", "TsLeanCorpus", "TsLeanCorpus", "the root namespace")])
    expect(problems(["ts-lean-corpus.ts"], "MyProj")).toEqual([])
  })

  it("the reserved layout modules: External and Shapes alone, Oracle first or last, without case", () => {
    expect(problems(["external.ts"])).toEqual([message("external.ts", "External", LAYOUT)])
    expect(problems(["Shapes.ts"])).toEqual([message("Shapes.ts", "Shapes", LAYOUT)])
    expect(problems(["oracle/a.ts"])).toEqual([message("oracle/a.ts", "Oracle.A", LAYOUT)])
    expect(problems(["a/oracle.ts"])).toEqual([message("a/oracle.ts", "A.Oracle", LAYOUT)])
    expect(problems(["ORACLE.ts"])).toEqual([message("ORACLE.ts", "ORACLE", LAYOUT)])
    expect(problems(["a/oracle/b.ts", "a/external.ts", "external/a.ts", "a/shapes.ts"])).toEqual([])
  })

  it("two modules that map to one Lean module without case: the later path, naming the earlier", () => {
    const why = (owner: string) => `as does module ${owner} (Lean module and file names are compared without case): rename one of them`
    expect(problems(["b/x-y.ts", "b/xY.ts"])).toEqual([message("b/xY.ts", "B.XY", why("b/x-y.ts"))])
    // The key keeps the component boundaries: `a/bc.ts` and `ab/c.ts` are two Lean modules.
    expect(problems(["a/bc.ts", "ab/c.ts"])).toEqual([])
    expect(problems(["B/xy.ts", "b/XY.ts", "b/x_y.ts"])).toEqual([message("b/XY.ts", "B.XY", why("B/xy.ts")), message("b/x_y.ts", "B.XY", why("B/xy.ts"))])
  })

  it("one problem per module, the first rule that applies; sorted by path", () => {
    expect(problems(["z/type.ts", "a/oracle.ts", "m/1oracle.ts"]).map((p) => p.module)).toEqual(["a/oracle.ts", "m/1oracle.ts", "z/type.ts"])
    // A bad component that is also reserved, and a refused module that would otherwise own a key: neither owns it.
    expect(problems(["type/oracle.ts"])).toEqual([message("type/oracle.ts", "Type.Oracle", notComponent("Type"))])
    expect(problems(["a/oracle.ts", "a/Oracle.ts"]).map((p) => p.module)).toEqual(["a/Oracle.ts", "a/oracle.ts"])
    expect(problems(["a/oracle.ts", "a/Oracle.ts"]).every((p) => p.message.endsWith(LAYOUT))).toBe(true)
  })
})

describe("the names of a translation", () => {
  const P = "p.ts"
  const program = (): TsirModule =>
    mod(P, {
      types: [typeDecl("enum", "t:p.ts#E"), typeDecl("alias", "t:p.ts#Al", { target: { k: "num" } })],
      constants: [constant(P, "A", lit(1)), constant(P, "none", lit(2))],
      functions: [fn(P, "f", ["x"], [ret(variable("l:x"))])],
    })
  const names = (root = R) => leanNames(indexProgram([program()]), root)

  it("the module, oracle, codec, external and shapes namespaces and files", () => {
    const n = names("Root")
    expect(n.root).toBe("Root")
    expect(n.module("a/b-c.ts")).toEqual({ lean: "Root.A.BC", file: "Root/A/BC.lean" })
    expect(n.oracleModule("a/b-c.ts")).toBe("Root.A.BC.Oracle")
    expect(n.oracleNamespace("a/b-c.ts")).toBe("Root.Oracle.A.BC")
    expect(n.codecNamespace("a/b-c.ts")).toBe("Root.A.BC.Codec")
    expect(n.oracleFile("a/b-c.ts")).toBe("A/BC/Oracle.lean")
    expect(n.oracleRoot).toBe("Root.Oracle")
    expect(n.external).toBe("Root.External")
    expect(n.shapes).toBe("Root.Shapes")
    expect(n.specResult).toBe("__result")
  })

  it("isVocabulary is the vocabulary under the translation's root, type heads included", () => {
    const n = names("Root")
    expect([n.isVocabulary("Root"), n.isVocabulary("none"), n.isVocabulary("Union_X"), n.isVocabulary("TsLeanCorpus"), n.isVocabulary("x")]).toEqual([true, true, true, false, false])
  })

  it("site: a type by its kind (given, declared, else a record); a value by its declaration name; a local by its scoped name", () => {
    const n = names()
    expect(n.site("t:p.ts#E")).toBe("Enum_E")
    expect(n.site("t:p.ts#Al")).toBe("Alias_Al")
    expect(n.site("t:p.ts#E", "union")).toBe("Union_E")
    expect(n.site("t:p.ts#Missing")).toBe("Record_Missing")
    expect(n.site("t:p.ts#A")).toBe("Record_A")
    expect(n.site("v:p.ts#none")).toBe("none'")
    expect(n.site("v:p.ts#A")).toBe("A")
    expect(n.site("l:x#2")).toBe("«x#2»")
    expect(n.site("l:none")).toBe("none")
  })

  it("ref: a module value or type qualified by its module; a local is its name", () => {
    const n = names("Root")
    expect(n.ref("v:p.ts#A")).toBe("Root.P.A")
    expect(n.ref("v:p.ts#none")).toBe("Root.P.none'")
    expect(n.ref("v:a/b.ts#from")).toBe("Root.A.B.«from»")
    expect(n.ref("t:p.ts#E")).toBe("Root.P.Enum_E")
    expect(n.ref("t:p.ts#E", "alias")).toBe("Root.P.Alias_E")
    expect(n.ref("t:q.ts#Q")).toBe("Root.Q.Record_Q")
    expect(n.ref("l:x#2")).toBe("«x#2»")
    expect(n.ref("l:y")).toBe("y")
    // An id without a module (malformed: two `#`) is not qualified.
    expect(n.ref("v:a#b#c")).toBe("c")
    expect(n.ref("t:a#b#C")).toBe("Record_C")
    expect(n.ref("t:a#b#C", "enum")).toBe("Enum_C")
  })

  it("local: a local id without `l:`, its scoped suffix kept; a declaration id by its source name", () => {
    const n = names()
    expect(n.local("l:x")).toBe("x")
    expect(n.local("l:x#2")).toBe("x#2")
    expect(n.local("v:p.ts#f")).toBe("f")
  })

  it("moduleFresh: one counter per module path, shared by every call for that path", () => {
    const n = names()
    const p = n.moduleFresh(P)
    expect([p("a"), p("b"), n.moduleFresh(P)("c"), n.moduleFresh("q.ts")("a"), p("d")]).toEqual(["a_1", "b_2", "c_3", "a_1", "d_4"])
  })

  it("forDeclaration: the exact internal errors", () => {
    const n = names()
    expect(() => n.forDeclaration("v:p.ts#missing")).toThrow(new Error("ts-lean internal error: forDeclaration(v:p.ts#missing): not a function or constant of the program"))
    expect(() => n.forDeclaration("t:p.ts#E")).toThrow(new Error("ts-lean internal error: forDeclaration(t:p.ts#E): not a function or constant of the program"))
    expect(() => n.forDeclaration("v:p.ts#f")).toThrow(
      new Error("ts-lean internal error: forDeclaration(v:p.ts#f) out of emission order (callee-first over constants and functions): v:p.ts#A is next in p.ts"),
    )
    n.forDeclaration("v:p.ts#A")
    expect(() => n.forDeclaration("v:p.ts#A")).toThrow(new Error("ts-lean internal error: forDeclaration(v:p.ts#A) called twice"))
  })

  it("forDeclaration of a constant: its value renamed for emission, its own and the module's names reserved", () => {
    const P2 = "c.ts"
    const value = e({ k: "lambda", params: [{ id: "l:none", name: "none", type: { k: "num" } }], captures: [], body: variable("l:none") })
    const m = mod(P2, { constants: [constant(P2, "K", value), constant(P2, "t_1", lit(1))], functions: [fn(P2, "u_1", [], [ret(lit(1))])] })
    const n = leanNames(indexProgram([m]), R)
    const k = n.forDeclaration("v:c.ts#K")
    expect(k.source.id).toBe("v:c.ts#K")
    expect(JSON.stringify((k.source as { value: unknown }).value)).toContain('"l:none#0"')
    expect((k.source as { name: string }).name).toBe("K")
    // `none#0` is the constant's own name now; `t_1` and `u_1` are the module's.
    expect([k.fresh("t"), k.fresh("u"), k.fresh("none#0")]).toEqual(["t_2", "u_3", "none_0_4"])
    expect([...k.invented]).toEqual(["t_2", "u_3", "none_0_4"])
    expect(k.local("l:x#2")).toBe("x#2")
  })

  it("forDeclaration of a function: its locals renamed, a candidate its own names extend refused, a fresh `invented` set per declaration", () => {
    const P3 = "f.ts"
    const body = [letStmt("l:v_2_x", lit(1)), letStmt("l:none", lit(2)), ret(variable("l:none"))]
    const m = mod(P3, { functions: [fn(P3, "g", [], [ret(lit(1))]), fn(P3, "h", ["a"], body)] })
    const n = leanNames(indexProgram([m]), R)
    const g = n.forDeclaration("v:f.ts#g")
    expect(g.fresh("v")).toBe("v_1")
    const h = n.forDeclaration("v:f.ts#h")
    expect(h.fresh("v")).toBe("v_3")
    expect([...h.invented]).toEqual(["v_3"])
    expect([...g.invented]).toEqual(["v_1"])
    const src = h.source as unknown as { body: unknown; params: { id: string }[] }
    expect(src.params.map((p) => p.id)).toEqual(["l:a"])
    expect(JSON.stringify(src.body)).toContain('"l:none#0"')
  })
})
