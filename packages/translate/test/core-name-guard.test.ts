import { readFileSync, readdirSync } from "node:fs"
import { join, resolve } from "node:path"
import { describe, expect, it } from "vitest"
import { DEFAULT_LEAN_ROOT, isEmitterVocabulary } from "../src/lean-names.ts"
import { translate } from "../src/translation.ts"
import { capturableNames, capturableSourceNames, freeCodecNames } from "./support/core-heads.ts"
import { readTsirGoldens } from "./support/golden-source.ts"

/** T-P6-211: every Lean core name the translator writes with its namespace starts at `_root_` (T-P2-55). `xs?.[0]` was
 * written `Option.bind …` and `k in v` `Option.getDM …`: beside a module `option.ts` that declares `bind`, Lean read that
 * module's function. A list of the names to check misses the next one, so both checks reject every head a module can have:
 *  - the literals of `packages/translate/src`, which see a form no test translates;
 *  - the emitted text, which sees a name the source puts together: the corpus here, every translator fixture in
 *    `name-capture.test.ts`. The answers beside such modules are judged in `cross-module-ref.test.ts`. */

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

  it("a name with one component that a codec reads is vocabulary, so no enclosing module declares it", () => {
    const { files, modules } = translate(readTsirGoldens(join(REPO, "fixtures/golden/tsir")).modules)
    const free = new Set([...modules.values()].flatMap((m) => freeCodecNames(files[m.file]!, `${m.lean}.Codec`)))
    expect([...free]).toContain("Except")
    expect([...free].filter((name) => !isEmitterVocabulary(name, DEFAULT_LEAN_ROOT))).toEqual([])
    const codec = (body: string): string => `x\nnamespace M.Codec\n  ${body}\nend M.Codec\n`
    expect(freeCodecNames(codec('def dec_R (v : Later T.U) : Except E.F M.R := do\n    let f0 ← A.b "q" v\n    pure ({ n := f0 } : M.R)\n  def enc_T : T.U → X.Y\n    | .A r => fun k => id (r k v x.«a b»)'), "M.Codec")).toEqual(["Later", "Except", "pure", "id", "v"])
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
