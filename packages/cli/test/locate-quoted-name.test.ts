// T-P6-345: where a failed proof comes from. The Lean text is read once: a quoted name, a string and a comment are each one thing.
import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterAll, describe, expect, it } from "vitest"
import type { ModuleSourceMap } from "@ts-lean/translate"
import { judgeTheorem } from "../src/claims.ts"
import type { IntrospectedDecl, IntrospectedTheorem } from "../src/lean/judge.ts"
import { entryOf, indexMaps, locateLean, namedExactly, unknownNames } from "../src/pipeline/locate.ts"
import type { ProjectLayout } from "../src/pipeline/layout.ts"
import { evidenceIn } from "../src/pipeline/verify.ts"

const dir = mkdtempSync(join(tmpdir(), "locate-quoted-name-"))
afterAll(() => rmSync(dir, { recursive: true, force: true }))

const QUOTED = ["lit__lit(\"a\")", "lit__lit(\"a -- b\")", "lit__lit(\"/- b\")", "Directory.findUser", "a b"]
const PLAIN = ["plain", "after", "x₁", "αβ", "last'", "f𝒜x", "e3"]
const map = (module: string, lean: string, names: readonly string[], types: readonly string[] = []): ModuleSourceMap =>
  ({
    module,
    refused: [],
    entries: [...names.map((name) => ["v", "function", name]), ...types.map((name) => ["t", "type", name])].map(([space, kind, name], i) => ({
      tsirId: `${space}:${module}#${name}`, kind, lean: `${lean}.${/^[\w'₁αβ𝒜]+$/u.test(name!) ? name : `«${name}»`}`, leanLine: 10 * i + 1, ts: { file: module, line: i + 1, column: 1 },
    })),
  }) as unknown as ModuleSourceMap
const index = indexMaps(
  [map("a.ts", "TsLeanCorpus.A", [...PLAIN, ...QUOTED, "twin"], ["Shape"]), map("b.ts", "TsLeanCorpus.B", ["plain", "only", "Shape"]), map("lib/a.ts", "TsLeanCorpus.Lib.A", ["deep", "twin"])],
  new Map([["a.ts", "TsLeanCorpus.A"], ["b.ts", "TsLeanCorpus.B"], ["lib/a.ts", "TsLeanCorpus.Lib.A"]]),
)
const layout = { leanRoot: "TsLeanCorpus", sourceRoot: "." } as unknown as ProjectLayout

/** What is found for an error in the line that has `HERE`, which is a comment's text and names nothing. */
const at = (...lines: string[]) => {
  const text = lines.join("\n")
  writeFileSync(join(dir, "P.lean"), text)
  const line = Math.max(1, text.split("\n").findIndex((l) => l.includes("HERE")) + 1)
  const { theorem, ts } = locateLean(index, dir, { file: "P.lean", line, column: 1 }, layout)
  return { theorem, decls: ts.map(({ decl }) => decl.slice(2)) }
}
const A = "import TsLeanCorpus.A"
const OPEN = "open TsLeanCorpus.A"
/** The declarations that the statement `text` names. */
const named = (text: string): string[] => at(A, "open TsLeanCorpus.A", `theorem t : ${text} := by simp -- HERE`).decls

describe("the declarations that a failed proof names", () => {
  it.each(QUOTED)("a quoted name: «%s»", (name) => {
    expect(named(`TsLeanCorpus.A.«${name}» 1 = TsLeanCorpus.A.after`)).toEqual([`a.ts#${name}`, "a.ts#after"].sort())
    expect(named(`«${name}» = 1`)).toEqual([`a.ts#${name}`])
  })

  it.each(PLAIN)("a name with each letter that Lean allows: %s", (name) => {
    expect(named(`TsLeanCorpus.A.${name} = 1`)).toEqual([`a.ts#${name}`])
    expect(named(`(@_root_.TsLeanCorpus.A.${name}) = 1`)).toEqual([`a.ts#${name}`])
  })

  it.each([
    ["the mark of a comment", String.raw`"a -- b"`],
    ["the mark of a block comment", String.raw`"a /- b"`],
    ["an escaped quote", String.raw`"a \" -- b"`],
    ["an escaped backslash at its end", String.raw`"a \\"`],
    ["a name", `"TsLeanCorpus.A.last' last'"`],
    ["a quoted name that does not end", `"«"`],
    ["a raw string", `r"a \\"`],
    ["a raw string with a quote", `r#"a " -- last' "#`],
    ["a character that is a quote", `'"'`],
    ["a character that is an escaped quote", String.raw`'\''`],
  ])("a string or a character with %s names nothing and hides nothing", (_, text) => {
    expect(named(`TsLeanCorpus.A.plain ${text} = TsLeanCorpus.A.after`)).toEqual(["a.ts#after", "a.ts#plain"])
  })

  it("a comment names nothing: to the end of the line, over lines, and one in another", () => {
    expect(at(A, OPEN, "theorem t : plain 1 = 2 := by -- after HERE", "  simp")).toEqual({ theorem: "t", decls: ["a.ts#plain"] })
    expect(at(A, OPEN, "theorem t : plain 1 = 2 /- after", " after /- after -/ after", "-/ := by simp -- HERE")).toEqual({ theorem: "t", decls: ["a.ts#plain"] })
    expect(named("plain /- \" -/ 1 = after")).toEqual(["a.ts#after", "a.ts#plain"])
  })

  it("a name that only contains one, a field, a number and a type are none", () => {
    for (const text of ["plains 1", "xplain 1", "x.plain", "(x).plain", "f.1.plain", "0xafter", "1e3", "«plain» 1 = «plai»n", "Shape", "TsLeanCorpus.A.Shape.mk"]) {
      expect(named(`${text} = 1`), text).toEqual(text.startsWith("«plain»") ? ["a.ts#plain"] : [])
    }
    expect(named("(λx => plain) = 1")).toEqual(["a.ts#plain"])
  })

  it("a quoted name that does not end: the reading goes on to the end of the file", () => {
    expect(named("plain 1 = 2 ∧ x.«")).toEqual(["a.ts#plain"])
  })

  it("what Lean derives from a declaration names it", () => {
    expect(named("plain.eq_1 = 1")).toEqual(["a.ts#plain"])
    expect(at(A, "theorem t : p := by", "  rw [TsLeanCorpus.A.«a b».eq_def] -- HERE").decls).toEqual(["a.ts#a b"])
  })

  it("a name written from an opened namespace", () => {
    expect(at("import TsLeanCorpus.Lib.A", "open TsLeanCorpus", "theorem t : Lib.A.deep = A.deep := rfl -- HERE").decls).toEqual(["lib/a.ts#deep"])
  })
})

describe("a short name that two imported modules have", () => {
  const both = [A, "import TsLeanCorpus.B"]
  it.each([
    ["open A", "open TsLeanCorpus.A", ["a.ts#plain"]],
    ["open B", "open TsLeanCorpus.B", ["b.ts#plain"]],
    ["the namespace of A", "namespace TsLeanCorpus.A", ["a.ts#plain"]],
    ["open among others", "open TsLean TsLeanCorpus.A", ["a.ts#plain"]],
    ["only a comment that opens B", "open TsLeanCorpus.A -- open TsLeanCorpus.B", ["a.ts#plain"]],
    ["both opened", "open TsLeanCorpus.A TsLeanCorpus.B", ["a.ts#plain", "b.ts#plain"]],
    ["none opened: it is Lean's, or another file's", "-- nothing", []],
    ["open over two lines", "open TsLeanCorpus.A\n  TsLeanCorpus.B", ["a.ts#plain", "b.ts#plain"]],
  ])("%s", (_, line, expected) => {
    for (const imports of [both, [...both].reverse()]) expect(at(...imports, line, "theorem t : plain 1 = 2 := rfl -- HERE").decls).toEqual(expected)
  })

  it("what is opened below the failed proof does not decide", () => {
    expect(at(...both, "theorem t : plain 1 = 2 := rfl -- HERE", "open TsLeanCorpus.B").decls).toEqual([])
  })

  it("its whole name decides, whatever is open", () => {
    expect(at(...both, "open TsLeanCorpus.B", "theorem t : TsLeanCorpus.A.plain 1 = 2 := rfl -- HERE").decls).toEqual(["a.ts#plain"])
    expect(at(...both, "open TsLeanCorpus.A", "theorem t : only 1 = 2 := rfl -- HERE").decls).toEqual([])
  })
})

/* The reviewer's cases. A short name may give more than Lean means, and never one wrong function alone. */
describe("a short name in a file with its own names, scopes and forms of open", () => {
  const AB = [A, "import TsLeanCorpus.B", "import TsLeanCorpus.Lib.A"]
  const T = "theorem t : plain 1 = 2 := rfl -- HERE"
  const BOTH = ["a.ts#plain", "b.ts#plain"]
  it.each<readonly [string, readonly string[], readonly string[]]>([
    ["open A in, for another theorem", ["open TsLeanCorpus.A in", "theorem s : plain 1 = 2 := rfl", "open TsLeanCorpus", "open B", T], BOTH],
    ["a namespace that is closed", ["namespace TsLeanCorpus.A", "end TsLeanCorpus.A", "open TsLeanCorpus", "open B", T], BOTH],
    ["a section that is closed", ["section", "open TsLeanCorpus.A", "end", "open TsLeanCorpus", "open B", T], BOTH],
    ["hiding", ["open TsLeanCorpus.A hiding plain", "open TsLeanCorpus", "open B", T], BOTH],
    ["some names only", ["open TsLeanCorpus.A (after)", "open TsLeanCorpus", "open B", T], BOTH],
    ["renaming", ["open TsLeanCorpus.A renaming plain → other, last' → x", "theorem t : other 1 = 2 := rfl -- HERE"], ["a.ts#plain"]],
    ["open in the proof", ["theorem t : 1 = 2 := by", "  open TsLeanCorpus.B in exact plain -- HERE"], ["b.ts#plain"]],
    ["a part of a path", ["open TsLeanCorpus.Lib.A", "open TsLeanCorpus", "theorem t : A.after 1 = 2 := rfl -- HERE"], ["a.ts#after"]],
    ["a namespace opens what is above it", ["open TsLeanCorpus.Lib", "namespace TsLeanCorpus.B", "theorem t : A.twin 1 = 2 := rfl -- HERE"], ["a.ts#twin", "lib/a.ts#twin"]],
    ["the name of the theorem opens what is above it", ["theorem TsLeanCorpus.B.t : plain 1 = 2 := rfl -- HERE"], ["b.ts#plain"]],
    ["renaming over two lines", ["open TsLeanCorpus.A renaming", "  plain → other", "theorem t : other 1 = 2 := rfl -- HERE"], ["a.ts#plain"]],
    ["the root, without a definition in the file", ["open TsLeanCorpus.A", "theorem t : _root_.plain 1 = 2 := rfl -- HERE"], []],
    ["renamed below the proof", ["open TsLeanCorpus.A", "open TsLeanCorpus.B", T, "open TsLeanCorpus.B renaming only → plain"], ["a.ts#plain", "b.ts#plain"]],
    ["the root", ["def plain (n : Nat) := n", "open TsLeanCorpus.A", "theorem t : _root_.plain 1 = 2 := rfl -- HERE"], []],
    ["a definition of the file", ["private def plain (n : Nat) := n", "open TsLeanCorpus.A", T], []],
    ["one with its namespace", ["def P.plain (n : Nat) := n", "open TsLeanCorpus.A", T], []],
    ["the name of the theorem itself", ["theorem plain : TsLeanCorpus.B.only 1 = 2 := rfl -- HERE"], ["b.ts#only"]],
    ["the name of the theorem itself, in its statement", ["open TsLeanCorpus.A", "theorem plain : plain 1 = 2 := rfl -- HERE"], ["a.ts#plain"]],
    ["the whole name beside a definition of the file", ["def plain (n : Nat) := n", "theorem t : TsLeanCorpus.A.plain 1 = 2 := rfl -- HERE"], ["a.ts#plain"]],
    ["a type of A or a function of B", ["open TsLeanCorpus.A", "open TsLeanCorpus.B", "theorem t (s : Shape) : s = s := rfl -- HERE"], []],
    ["a type of A and a function of B", ["open TsLeanCorpus.A", "theorem t (s : Shape) : s = s := rfl -- HERE"], []],
  ])("%s", (_, lines, expected) => {
    expect(at(...AB, ...lines).decls).toEqual(expected)
  })

  it("a module that comes in through another import, when it is opened", () => {
    expect(at(A, "import Helpers", "open TsLeanCorpus.B", T).decls).toEqual(["b.ts#plain"])
  })

  it.each([
    "theorem t (plain : Nat) : plain = 2 := by simp -- HERE",
    "theorem t {x plain : Nat}\n    (h : x = 1) : plain = 2 := by simp -- HERE",
    "theorem t (h : (1 : Nat) = 1) (plain : Nat) : plain = 2 := by simp -- HERE",
    "variable (plain : Nat)\ntheorem t : plain = 2 := by simp -- HERE",
    "theorem t : p := by\n  intro x plain\n  exact plain -- HERE",
    "theorem t : p := by\n  rintro ⟨x, _ | plain⟩\n  exact plain -- HERE",
    "theorem t : p := by\n  obtain ⟨plain, h⟩ := h\n  exact plain -- HERE",
    "theorem t : p := by\n  have plain := h\n  exact plain -- HERE",
    "theorem t : p := by\n  cases h with\n  | inl x => exact x\n  | inr plain => exact plain -- HERE",
    "theorem t : p := match h with | .inl plain => plain -- HERE",
    "theorem t : ∀ plain : Nat, plain = plain := by simp -- HERE",
    "theorem t : ∃ x, ∀ (plain : Nat), plain = x := by simp -- HERE",
    "theorem t : p := fun plain => plain -- HERE",
    "theorem t : (λ «plain» => plain.succ) = f := rfl -- HERE",
    "theorem t : p := do let plain ← x; plain -- HERE",
    "theorem t\n    (plain : Nat) : plain = 2 := by simp -- HERE",
    "theorem t (a\n    plain : Nat) : plain = 2 := by simp -- HERE",
    "theorem t : ∃ plain, plain = 1 := by simp -- HERE",
    "theorem t : p := by\n  obtain ⟨(h : 1 = 1), plain⟩ := h\n  exact plain -- HERE",
    "theorem t : p := by\n  by_cases plain : 1 = 2\n  exact plain -- HERE",
    "theorem t : p := if plain : 1 = 2 then plain else x -- HERE",
    "theorem t : p := by\n  rename_i x plain\n  exact plain -- HERE",
    "theorem t : p := by\n  next plain => exact plain -- HERE",
    "theorem t : p := by\n  case zero plain => exact plain -- HERE",
    "theorem t : p := by\n  generalize f 1 = plain\n  exact plain -- HERE",
    "theorem t : p := by\n  generalize f (n := 1) = plain\n  exact plain -- HERE",
    "theorem t : p := by\n  generalize plain : f 1 = x at h\n  exact plain -- HERE",
    "theorem t : p := by\n  rename 1 = 2 => plain\n  exact plain -- HERE",
    "theorem t : p := by\n  suffices plain : 1 = 2 by exact plain -- HERE",
    "theorem t : p := by\n  cases plain : f 1\n  exact plain -- HERE",
    "theorem t : p := by\n  ext plain\n  exact plain -- HERE",
    "theorem t : p := by\n  replace plain := h\n  exact plain -- HERE",
    "theorem t : { plain : Nat | plain = 1 } = s := by simp -- HERE",
    "theorem t : { plain | plain = 1 } = s := by simp -- HERE",
    "theorem t : { plain ∈ s | plain = 1 } = s := by simp -- HERE",
    "theorem t : { plain // plain = 1 } = s := by simp -- HERE",
    "theorem t : p := x -- HERE\nwhere\n  plain (n : Nat) : Nat := n\n\n  last' := plain",
    "theorem t : p := x -- HERE\nwhere plain := 1",
    "theorem t : f (plain := 3) = 1 := by simp -- HERE",
    "theorem t : f { a := 1, plain := 3 } = 1 := by simp -- HERE",
    "theorem t : f { a := g (1)\n    plain := 3 } = 1 := by simp -- HERE",
  ])("a name that the proof binds: %s", (text) => {
    expect(at(A, "open TsLeanCorpus.A", ...text.split("\n")).decls).toEqual([])
  })

  it.each([
    "theorem t : (plain n : Nat) = 2 := by simp -- HERE",
    "theorem t : ∃ s, plain s = 1 := by simp -- HERE",
    "theorem t : ∀ s t, plain s = t := by simp -- HERE",
    "theorem t : 1 = plain := by simp -- HERE",
    "theorem t :\n    plain := by simp -- HERE",
    "theorem t : f { a := 1 }\n    plain := by simp -- HERE",
    "theorem t (h : 1 = plain := by simp) : p := x -- HERE",
    "theorem t : f { s with plain := 3 } = plain 1 := by simp -- HERE",
    "theorem t : f (x := plain) = 1 := by simp -- HERE",
    "theorem t : { x | plain x } = s := by simp -- HERE",
    "theorem t : p := if plain 1 = 2 then x else y -- HERE",
    "theorem t : p := by\n  generalize plain 1 = x -- HERE",
    "theorem t : p := by\n  generalize h : 1 = x at plain -- HERE",
    "theorem t : p := by\n  exact Array.ext plain -- HERE",
    "theorem t : p := x -- HERE\nwhere\n  x : Nat :=\n    plain 1",
    "theorem t : p := by\n  intro x\n  exact plain -- HERE",
    "theorem t : p := by\n  intro x; exact plain -- HERE",
    "theorem t : p := by\n  have := plain 1 -- HERE",
    "theorem t : p := by\n  have h : plain 1 = 2 := x -- HERE",
    "theorem t : p := do for x in plain do y -- HERE",
    "theorem t (h : plain 1 = 2) : p := by simp -- HERE",
    "theorem t : p := match h with | .inl x => plain -- HERE",
    "theorem t : (a || plain) = fun x => x := by simp -- HERE",
    "theorem t : |plain 1| = 2 := by simp -- HERE",
    "theorem s : p := fun plain => plain\ntheorem t : plain 1 = 2 := by simp -- HERE",
    "theorem t : plain 1 = 2 := by simp -- HERE\ntheorem s : p := fun plain => plain",
    "theorem t : plain 1 = 2 := by simp -- HERE\ndef s : Nat → Nat\n  | plain => plain",
    "theorem s (plain : Nat) : plain = 2 := by simp\ntheorem t : plain 1 = 2 := by simp -- HERE",
  ])("a name that it does not bind: %s", (text) => {
    expect(at(A, "open TsLeanCorpus.A", ...text.split("\n")).decls).toEqual(["a.ts#plain"])
  })
})

describe("the declaration that holds the error", () => {
  it.each([
    ["theorem «a (b) : c» : plain 1 = 2", "«a (b) : c»"],
    ["@[simp] private theorem N.«x y».z (n : Nat) : plain 1 = 2", "N.«x y».z"],
    ["theorem x₁' : plain 1 = 2", "x₁'"],
    ["theorem «N».«x₁'» : plain 1 = 2", "N.x₁'"],
    ["theorem u.{v} (α : Type v) : plain 1 = 2", "u"],
    ["example : plain 1 = 2", null],
    ["instance : C (plain 1)", null],
  ])("its name: %s", (head, theorem) => {
    expect(at(A, OPEN, "theorem before : after = 1 := rfl", `${head} := by`, "  simp -- HERE", "theorem behind : last' = 1 := rfl")).toEqual({ theorem, decls: ["a.ts#plain"] })
  })

  it("a line of a comment or of a string that looks like one starts none", () => {
    expect(at(A, OPEN, "theorem t : plain 1 = 2 := by", "/- as in", "theorem other : after = 1", "-/", "  simp -- HERE")).toEqual({ theorem: "t", decls: ["a.ts#plain"] })
    expect(at(A, OPEN, "theorem t : plain \"", "def other := after", "\" = 2 := by", "  simp -- HERE")).toEqual({ theorem: "t", decls: ["a.ts#plain"] })
  })

  it("an import in a comment is none", () => {
    expect(at("/-", A, "-/", "theorem t : plain 1 = 2 := rfl -- HERE").decls).toEqual([])
  })
})

describe("a name that Lean prints is found, however it is spelled (T-P6-635)", () => {
  const maps = indexMaps([map("a.ts", "M", ["plain", "Directory.findUser", "Directory"])], new Map([["a.ts", "M"]]))
  const own = { ...map("w.ts", "W", []), entries: [{ tsirId: "v:w.ts#end", kind: "function", lean: "W.«end»", leanLine: 1, ts: null }] } as unknown as ModuleSourceMap
  const words = indexMaps([own], new Map([["w.ts", "W"]]))

  it("a word that Lean keeps for itself, which it prints without the marks", () => {
    for (const lean of ["W.end", "W.«end»", "«W».end"]) expect(namedExactly(words, lean)?.tsirId, lean).toBe("v:w.ts#end")
    for (const lean of ["W.end.match_1", "W.«end».mutual"]) expect([entryOf(words, lean)?.tsirId, namedExactly(words, lean)], lean).toEqual(["v:w.ts#end", undefined])
    for (const lean of ["W", "end", "W.ends", "W.x.end"]) expect(entryOf(words, lean), lean).toBeUndefined()
  })

  it("a point inside the marks is no end of a part", () => {
    expect(entryOf(maps, "M.«Directory.findUser»")?.tsirId).toBe("v:a.ts#Directory.findUser")
    expect(entryOf(maps, "M.Directory.findUser")?.tsirId).toBe("v:a.ts#Directory")
  })

  it("a name of no declaration is unknown, unless the translator writes it beside them", () => {
    expect(unknownNames(words, ["W.end", "W.«end».match_1", "W.«end».x"])).toEqual([])
    expect(unknownNames(words, ["W.‹end›", "W.ends", "V.end", "W.x.Codec.f", "V.Codec.f"])).toEqual(["W.‹end›", "W.ends", "V.end", "W.x.Codec.f", "V.Codec.f"])
    const two = indexMaps([own], new Map([["w.ts", "Root.W"]]))
    const beside = ["Root.Shapes.Shape_a.mk", "Root.External.f", "Root.W.Codec.enc_Record_a"]
    expect(unknownNames(two, [...beside, "Root.W.Shapes.a", "Root.Shape", "Other.Shapes.a"])).toEqual(["Root.W.Shapes.a", "Root.Shape", "Other.Shapes.a"])
  })

  it("a theorem that rests on an unknown name, itself or through a function that it is about, is UNPROVEN with that name", () => {
    const decls = [{ lean: "W.«end»", present: true, deps: ["W.lost", "W.end.match_1"] }]
    const judged = (about: readonly string[], below: readonly IntrospectedDecl[] = []) => {
      const theorem = { name: "P.t", axioms: [], about } as unknown as IntrospectedTheorem
      return judgeTheorem(evidenceIn({ kernel: { ok: true, checked: 1, error: null }, decls: below }, words, false)(theorem), [])
    }
    const lost = (names: string) => ({ level: "UNPROVEN", reason: `nothing is established: it rests on ${names}, and no declaration of the program has that name in Lean` })
    expect([judged([]), judged(["W.end"])]).toEqual([{ level: "PROVEN" }, { level: "PROVEN" }])
    expect(judged(["W.end", "W.gone"])).toEqual(lost("W.gone"))
    expect(judged(["W.end"], decls)).toEqual(lost("W.lost"))
    expect(judged(["W.end", "W.gone"], decls)).toEqual(lost("W.gone, W.lost"))
    expect(judged([], decls)).toEqual({ level: "PROVEN" })
  })
})
