// T-P6-345: where a failed proof comes from. The Lean text is read once: a quoted name, a string and a comment are each one thing.
import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterAll, describe, expect, it } from "vitest"
import type { ModuleSourceMap } from "@ts-lean/translate"
import { indexMaps, locateLean } from "../src/pipeline/locate.ts"
import type { ProjectLayout } from "../src/pipeline/layout.ts"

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
  [map("a.ts", "TsLeanCorpus.A", [...PLAIN, ...QUOTED], ["Shape"]), map("b.ts", "TsLeanCorpus.B", ["plain", "only"]), map("lib/a.ts", "TsLeanCorpus.Lib.A", ["deep"])],
  new Map([["a.ts", "TsLeanCorpus.A"], ["b.ts", "TsLeanCorpus.B"], ["lib/a.ts", "TsLeanCorpus.Lib.A"]]),
)
const layout = { leanRoot: "TsLeanCorpus", sourceRoot: "." } as unknown as ProjectLayout

/** What is found for an error in the line that has `HERE`, which is a comment's text and names nothing. */
const at = (...lines: string[]) => {
  const text = lines.join("\n")
  writeFileSync(join(dir, "P.lean"), text)
  const line = Math.max(1, lines.findIndex((l) => l.includes("HERE")) + 1)
  const { theorem, ts } = locateLean(index, dir, { file: "P.lean", line, column: 1 }, layout)
  return { theorem, decls: ts.map(({ decl }) => decl.slice(2)) }
}
const A = "import TsLeanCorpus.A"
/** The declarations that the statement `text` names. */
const named = (text: string): string[] => at(A, `theorem t : ${text} := by simp -- HERE`).decls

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
    expect(at(A, "theorem t : plain 1 = 2 := by -- after HERE", "  simp")).toEqual({ theorem: "t", decls: ["a.ts#plain"] })
    expect(at(A, "theorem t : plain 1 = 2 /- after", " after /- after -/ after", "-/ := by simp -- HERE")).toEqual({ theorem: "t", decls: ["a.ts#plain"] })
    expect(named("plain /- \" -/ 1 = after")).toEqual(["a.ts#after", "a.ts#plain"])
  })

  it("a name that only contains one, a field, a number and a type are none", () => {
    for (const text of ["plains 1", "xplain 1", "x.plain", "(x).plain", "f.1.plain", "0xafter", "1e3", "«plain» 1 = «plai»n", "Shape", "TsLeanCorpus.A.Shape.mk"]) {
      expect(named(`${text} = 1`), text).toEqual(text.startsWith("«plain»") ? ["a.ts#plain"] : [])
    }
    expect(named("(λplain => plain) = 1")).toEqual(["a.ts#plain"])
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
    ["none opened that is seen", "-- nothing", ["a.ts#plain", "b.ts#plain"]],
  ])("%s", (_, line, expected) => {
    for (const imports of [both, [...both].reverse()]) expect(at(...imports, line, "theorem t : plain 1 = 2 := rfl -- HERE").decls).toEqual(expected)
  })

  it("what is opened below the failed proof does not decide", () => {
    expect(at(...both, "theorem t : plain 1 = 2 := rfl -- HERE", "open TsLeanCorpus.B").decls).toEqual(["a.ts#plain", "b.ts#plain"])
  })

  it("its whole name decides, whatever is open", () => {
    expect(at(...both, "open TsLeanCorpus.B", "theorem t : TsLeanCorpus.A.plain 1 = 2 := rfl -- HERE").decls).toEqual(["a.ts#plain"])
    expect(at(...both, "open TsLeanCorpus.A", "theorem t : only 1 = 2 := rfl -- HERE").decls).toEqual(["b.ts#only"])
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
    expect(at(A, "theorem before : after = 1 := rfl", `${head} := by`, "  simp -- HERE", "theorem behind : last' = 1 := rfl")).toEqual({ theorem, decls: ["a.ts#plain"] })
  })

  it("a line of a comment or of a string that looks like one starts none", () => {
    expect(at(A, "theorem t : plain 1 = 2 := by", "/- as in", "theorem other : after = 1", "-/", "  simp -- HERE")).toEqual({ theorem: "t", decls: ["a.ts#plain"] })
    expect(at(A, "theorem t : plain \"", "def other := after", "\" = 2 := by", "  simp -- HERE")).toEqual({ theorem: "t", decls: ["a.ts#plain"] })
  })

  it("an import in a comment is none", () => {
    expect(at("/-", A, "-/", "theorem t : plain 1 = 2 := rfl -- HERE").decls).toEqual([])
  })
})
