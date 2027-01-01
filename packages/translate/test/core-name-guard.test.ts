import { readFileSync, readdirSync } from "node:fs"
import { join, resolve } from "node:path"
import { describe, expect, it } from "vitest"
import type { TsirType, TsirTypeDecl } from "@ts-lean/tsir"
import { DEFAULT_LEAN_ROOT } from "../src/lean-names.ts"
import { translate } from "../src/translation.ts"
import { besideDeclarations, capturableNames, capturableSourceNames, capturableTypeNames, freeNames } from "./support/core-heads.ts"
import { readTsirGoldens } from "./support/golden-source.ts"
import { ONE_PATH, moduleOf } from "./support/translate-one.ts"

/** T-P6-211: every Lean core name the translator writes with its namespace starts at `_root_` (T-P2-55). `xs?.[0]` was
 * written `Option.bind …` and `k in v` `Option.getDM …`: beside a module `option.ts` that declares `bind`, Lean read that
 * module's function. A list of the names to check misses the next one, so both checks reject every head a module can have:
 *  - the literals of `packages/translate/src`, which see a form no test translates;
 *  - the emitted text, which sees a name the source puts together: the corpus here, every translator fixture in
 *    `name-capture.test.ts`.
 * A name written with one component (`Except`, `Repr`) needs no `_root_` when it is vocabulary: a declaration of that name is
 * renamed (T-P2-40). Every such name of a module's file is judged, in a function or a constant by `name-capture.test.ts`, in
 * the rest of the file by `capturableTypeNames`. The answers beside such modules are judged in `cross-module-ref.test.ts`. */

const REPO = resolve(import.meta.dirname, "../../..")
const SRC = join(REPO, "packages/translate/src")
const under = (dir: string): readonly string[] =>
  readdirSync(join(SRC, dir), { withFileTypes: true }).flatMap((f) => (f.isDirectory() ? under(join(dir, f.name)) : f.name.endsWith(".ts") ? [join(dir, f.name)] : []))
const sources = under("")
const read = (file: string): string => readFileSync(join(SRC, file), "utf8")
const names = (source: string): readonly string[] => capturableSourceNames(source).map((n) => n.name)

describe("a Lean core name is written from `_root_` (T-P6-211)", () => {
  it("no literal of the translator's sources writes a name a module can capture", () => {
    expect(sources.length).toBeGreaterThan(30)
    expect(sources.some((f) => f.startsWith("adapters"))).toBe(true)
    expect(sources.flatMap((f) => capturableSourceNames(read(f)).map((n) => `${f}:${n.line}: ${n.name}`))).toEqual([])
  })

  it("no file the corpus is translated to holds one", () => {
    const { files } = translate(readTsirGoldens(join(REPO, "fixtures/golden/tsir")).modules)
    expect(Object.keys(files).length).toBeGreaterThan(80)
    expect(Object.entries(files).flatMap(([file, text]) => capturableNames(text, DEFAULT_LEAN_ROOT).map((n) => `${file}: ${n}`))).toEqual([])
  })

  it("a name with one component that a type declaration or a codec reads is vocabulary, so no enclosing module declares it", () => {
    const translation = translate(readTsirGoldens(join(REPO, "fixtures/golden/tsir")).modules)
    const paths = [...translation.modules.keys()]
    const read = new Set(paths.flatMap((path) => freeNames(besideDeclarations(translation, path))))
    // `Option`, `some` and `none` are read by the helpers of a union, which are in `Shapes.lean` for each union of the corpus
    // (T-P6-458). The next row has them in a module.
    expect([...read]).toEqual(expect.arrayContaining(["Except", "pure"]))
    expect(paths.flatMap((path) => capturableTypeNames(translation, path).map((name) => `${path}: ${name}`))).toEqual([])
  })

  it("the same in every kind of type declaration, most of which the corpus holds in no module", () => {
    const ref = (name: string): TsirType => ({ k: "ref", decl: `t:${ONE_PATH}#${name}` }) as TsirType
    const decl = (k: TsirTypeDecl["k"], name: string, parts: object): TsirTypeDecl => ({ k, id: `t:${ONE_PATH}#${name}`, name, ...parts }) as unknown as TsirTypeDecl
    const record = (name: string, ...fields: readonly TsirType[]): TsirTypeDecl => decl("record", name, { exact: true, fields: fields.map((type, i) => ({ name: `f${i}`, type, optional: i === 1 })) })
    const str: TsirType = { k: "str" }
    const num: TsirType = { k: "num" }
    const types = [
      record("Plain", str, num),
      record("Empty"),
      decl("enum", "Mode", { members: ["a", "b"] }),
      decl("typeofUnion", "Prim", { members: [str, num, { k: "bigint" }, { k: "bool" }] }),
      decl("typeofUnion", "Listed", { members: [str, { k: "array", elem: str, readonly: true }] }),
      decl("typeofUnion", "WithRecord", { members: [str, ref("Plain")] }),
      record("Holder", ref("Prim"), { k: "bigint" }, { k: "option", some: { k: "bool" }, none: "undef" }, { k: "array", elem: num, readonly: true }, { k: "tuple", elems: [str, { k: "undef" }], readonly: true }),
      record("Containers", ref("Prim"), { k: "void" }, { k: "map", key: str, value: num } as TsirType, { k: "set", elem: num } as TsirType, { k: "fn", params: [num], result: str, throws: null } as TsirType),
      decl("union", "Tagged", { tagField: "_tag", variants: [{ tag: "A", record: `t:${ONE_PATH}#Plain` }, { tag: "Node", record: `t:${ONE_PATH}#Node` }] }),
      record("Node", ref("Tagged"), ref("Node"), ref("Endless")),
      decl("alias", "Named", { target: { k: "option", some: ref("Prim"), none: "undef" } }),
      decl("alias", "Endless", { target: { k: "array", elem: ref("Endless"), readonly: true } }),
    ]
    const translation = translate([moduleOf(ONE_PATH, { types })])
    const text = besideDeclarations(translation, ONE_PATH)
    for (const line of [/^mutual$/m, /^ {2}structure /m, /^ {2}inductive /m, /^abbrev /m, /^opaque /m, /^def \S+\.tsTag/m, /^export /m]) expect(text).toMatch(line)
    expect(new Set(freeNames(text))).toEqual(new Set(["TsLean", "Option", "some", "none", "Except", "pure"]))
    expect(capturableTypeNames(translation, ONE_PATH)).toEqual([])
    const { file } = translation.modules.get(ONE_PATH)!
    const deriving = { ...translation, files: { ...translation.files, [file]: translation.files[file]!.replace(/^mutual$/m, "deriving instance Hashable for M.N\nmutual") } }
    expect(capturableTypeNames(deriving, ONE_PATH)).toContain("Hashable")
    // The line that allows more depth holds no such name (T-P6-273); any other option does, and so does that line elsewhere.
    const withLine = (line: string, at: RegExp) => capturableTypeNames({ ...translation, files: { ...translation.files, [file]: translation.files[file]!.replace(at, (found) => found.slice(0, -1) + line) } }, ONE_PATH)
    const below = /^(?:import .*\n)+\n/
    expect(withLine("set_option maxRecDepth 1536\n", below)).toEqual([])
    expect(withLine("set_option maxHeartbeats 1536\n", below)).toEqual(["set_option", "maxHeartbeats"])
    expect(withLine("set_option maxRecDepth 1536 in\n", below)).toEqual(["set_option", "maxRecDepth", "in"])
    expect(withLine("set_option maxRecDepth 1536\nset_option maxRecDepth 1536\n", below)).toEqual(["set_option", "maxRecDepth"])
    expect(withLine("\nset_option maxRecDepth 1536\n", /^namespace .*\n/m)).toEqual(["set_option", "maxRecDepth"])
    // So is the line that gives a codec more work (T-P6-450): with its own number, in front of a codec or a `mutual` block, and nowhere else.
    const codec = /^namespace .*\n(?= +-- codecs of)(?: +--.*\n)*/m
    for (const at of [codec, /\n(?= *mutual$)/m]) expect(withLine("\n  set_option maxHeartbeats 1000000 in\n", at)).toEqual([])
    expect(withLine("\n  set_option maxHeartbeats 2000000 in\n", codec)).toEqual(["set_option", "maxHeartbeats", "in"])
    expect(withLine("\n  set_option maxHeartbeats 1000000\n", codec)).toEqual(["set_option", "maxHeartbeats"])
    expect(withLine("\n  set_option maxRecDepth 1000000 in\n", codec)).toEqual(["set_option", "maxRecDepth", "in"])
    expect(withLine("\nset_option maxHeartbeats 1000000 in\n", /^namespace .*\n/m)).toEqual(["set_option", "maxHeartbeats", "in"])
  })

  it("the one-component check: what a declaration reads, and what it declares or binds", () => {
    expect(freeNames("abbrev Union_U := M.U\nnamespace Union_U\nexport M.U (some later «a b» tsTag)\nend Union_U\nabbrev Alias_A := Later")).toEqual(["Later"])
    expect(freeNames("import TsLean.Value\nopen TsLean\nnamespace M.N\nmutual\n  structure Record_R where\n    f0 : (Option Later)\n    «at» : M.N.T\n    unit : Unit := ()\n    deriving Repr, Hashable\nend\nend M.N")).toEqual(["TsLean", "Option", "Later", "Unit", "Repr", "Hashable"])
    expect(freeNames("/-- `Doc` -/\ninductive Sum_S where\n  | string (v : TsLean.JsString)\n  | Eq (v : Foo)\n  deriving DecidableEq -- Note\nabbrev Alias_A := Bool\nopaque Alias_B : Type")).toEqual(["Foo", "DecidableEq", "Bool"])
    expect(freeNames("def Sum_S.tsAs_x : M.Sum_S → Option Foo\n  | .x v => some v\n  | Later k => k\n  | _ => none")).toEqual(["Option", "Foo", "some", "Later", "none"])
    expect(freeNames('def dec_R (v : Later T.U) : Except E.F M.R := do\n    let f0 ← A.b "q" v\n    pure ({ n := f0 } : M.R)\n  partial def enc_T : T.U → X.Y\n    | .A r => fun k => id (g (ε := Empty) r k v x.«a b»)')).toEqual(["Later", "Except", "pure", "id", "g", "Empty", "v"])
  })

  it("each `_root_.` name of the sources is one the check reports without its `_root_`", () => {
    const rooted = sources.flatMap((f) => [...read(f).matchAll(/_root_\.(?=[A-Z]\w*\.)/g)].map((m) => ({ f, at: m.index })))
    const reported = rooted.filter(({ f, at }) => {
      const source = read(f)
      return names(source.slice(0, at) + source.slice(at + "_root_.".length)).length > 0
    })
    expect(reported.length).toBeGreaterThan(30)
    // The others are prose: a comment, or a message's backticks.
    const missed = rooted.filter((r) => !reported.includes(r)).map(({ f, at }) => read(f).slice(read(f).lastIndexOf("\n", at) + 1, at))
    expect(missed.filter((line) => !/^\s*(?:\/?\*|\/\/)|\/\/ /.test(line))).toEqual([])
  })

  it("the source check: what is a Lean name, and what is not", () => {
    // Any position a literal can be in, a name completed by a substitution, a namespace Lean core does not have today.
    expect(names('app(ident("Option.bind"), x)')).toEqual(["Option.bind"])
    expect(names("raw(`(Option.${op} ${arg(o)})`)")).toEqual(["Option.□"])
    expect(names("raw(`(f ${g(`Nat.succ ${n}`)} List.map)`)")).toEqual(["Nat.succ", "List.map"])
    expect(names('f({ fn: "Std.HashMap.get?", args: [] })')).toEqual(["Std.HashMap"])
    expect(names('const t = b ? "Later.name" : "x"')).toEqual(["Later.name"])
    expect(names("const q = /[\"'`]/.test(s) ? 'Int.repr' : a / b")).toEqual(["Int.repr"])
    // A form id is a JavaScript name only where a form is asked for.
    expect(names('ident("Array.map")')).toEqual(["Array.map"])
    expect(names('noEmission("Array.map", "why")')).toEqual([])
    expect(names('noEmission("Option.map", "why")')).toEqual(["Option.map"])
    expect(names('const rows = { "Array.map": row, "Array.at": row }')).toEqual([])
    // Rooted, the library's, a projection, a program type, a quoted JavaScript name, a file, a comment.
    expect(names('f("_root_.Option.bind", "TsLean.Array.map", "x.Foo.bar", "Union_U.tsTag", "`Array.isArray` of a value", "Oracle.lean") // "Option.map"')).toEqual([])
  })

  it("the emitted-text check: what is a Lean name, and what is not", () => {
    const found = (text: string): readonly string[] => capturableNames(text, "App")
    expect(found("return (Option.bind xs f)")).toEqual(["Option.bind"])
    expect(found("let x ← Option.getDM (Int.repr n) y")).toEqual(["Option.getDM", "Int.repr"])
    expect(found('-- Option.map\n/- List.map\nList.map -/ f "a \\" Int.repr" (_root_.Option.map g o) TsLean.Array.map App.M.«Dir.find» x.Foo.bar Union_U.tsTag')).toEqual([])
    expect(found("Option.«a.b» x")).toEqual(["Option.«»"])
    expect(found("f «x -- Option.map» Option.map")).toEqual(["Option.map"])
    expect(capturableNames("LIMIT.getDM (Option.map f LIMIT)", "App", new Set(["LIMIT"]))).toEqual(["Option.map"])
    expect(found("TsLeanCorpus.Apps.f")).toEqual(["TsLeanCorpus.Apps"])
  })
})
