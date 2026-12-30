import { readFileSync, readdirSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"

/** T-P6-427: a test that compares Lean with Node writes Node's value with `support/value-printer.ts`. A printer of its own can
 * write two values as one word (`null` and `undefined` as `none`, NaN as a fraction, a throw as any failure), and then it is green
 * where the two differ. The files that had one before are listed below: the list only gets shorter. T-P6-503 asks every file, listed
 * or not, that no answer is written as what is left over ({@link leftOvers}). */

const DIR = import.meta.dirname
/** Its name is no literal here: the types of `vitest/node` bring those of Node, and `packages` has its own. */
const { parseAst } = (await import("vitest/node" as string)) as { readonly parseAst: (source: string, options: { readonly lang: "ts"; readonly sourceType: "module" }) => unknown }
/** The printer with its small terms, and the two tests about it. */
const OWN = ["support/value-printer.ts", "support/scalar-terms.ts", "value-printer.test.ts", "value-printer-guard.test.ts"]

/** What a printer writes: a Lean number or string out of a value, a word for a nil or a number that is no integer, or a pattern
 * that takes every failure for one. A word in a table (`lean: "none"` beside `js: null`) is left out on purpose: a person wrote
 * it for that one value. */
const PRINTS = [
  // `JsNum.int ${v}`, `.int ${v}` and `"JsNum.int (" + v`. A `TslValue.int` is written of a value that the codec has encoded, digits and all.
  /(?<!TslValue)\.int \(?\$\{|JsNum\.int \(?["'`] ?\+/,
  /(?:JsNum)?\.(?:nan|frac|posInf|negInf)["`]/,
  /(?:ofUtf16|ofString) \(?\$\{|ofUnits \(?#\[\$\{|(?:ofUtf16|ofString) \(?["'`] ?\+/,
  // `none` as an answer, in a ternary before or after the colon, or in an object that is returned.
  /(?:\?|return|=>|["'`)\]}\w] :) ["'`]\(?none\b|(?:return |\? |=> \(|: )\{ (?!k:)\w+: ["'`]\(?none\b/,
  /Nilable\.(?:undef|null)["'`]/,
  /(?:\?|return|=>| :) ["'`]\(?(?:TsLean\.)?Unknown\.(?:undef|null)["'`]/,
  // A failure taken for any other of its kind, whether the pattern drops it or names it and does not read it.
  /\(\.error (?:\w+|\(\.(?:thrown|model) \w+\))\) => true|\(\.ok \w+\) => false \| _ => true|ENDS\.(?:throws\(\)|noValue\b)/,
]
const withoutComments = (source: string): string => source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "")
const prints = (source: string): boolean => PRINTS.some((each) => each.test(withoutComments(source)))

/** T-P6-528. A pattern that takes any failure of the model: the row stays green when Lean stops for another reason than the one it was written
 * for. No file is excepted but this one, which plants them. */
const ANY_FAILURE = /\.model\s+(?:_|\(_\))(?!\w)|\.model\s+[a-z]\w*\)*\s*=>|\bmodelFails\(\s*(?:undefined\s*)?\)/
const anyFailure = (source: string): boolean => ANY_FAILURE.test(withoutComments(source))
/** Every TypeScript file below a folder, but the fixtures. */
const below = (dir: string): readonly string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((entry) => (entry.isDirectory() ? (entry.name === "fixtures" ? [] : below(join(dir, entry.name))) : entry.name.endsWith(".ts") ? [join(dir, entry.name)] : []))
const TESTS = [...below(DIR), ...below(join(DIR, "../../drt/test"))]

/** T-P6-503. What a value of Node may not be written as: a word, or the constructor of a union, that is taken because the value is nothing
 * else. `v ? "true" : "false"` writes `undefined` as `false`, and `v.tag === "a" ? … : "(Union_U.b {})"` each other tag as `b`. The word of
 * one value stands behind a test for that value, and what no test names is an error. The files are parsed, so the rule is about the form. */
type Node = { readonly type: string; readonly start: number; readonly end: number } & Readonly<Record<string, unknown>>
const isNode = (x: unknown): x is Node => typeof x === "object" && x !== null && typeof (x as { type?: unknown }).type === "string"
/** `f as T`, `f!` and `(f)` are `f`. */
const bare = (node: Node): Node => (["TSAsExpression", "TSNonNullExpression", "TSSatisfiesExpression", "ParenthesizedExpression"].includes(node.type) ? bare(node["expression"] as Node) : node)
const WORD = /^(?:true|false)$|^\(?none\b|\{\s*\}|^(?:\(\)|\[\])$|^\.(?:nan|frac|posInf|negInf|null|undef)$|\bJsNum\.(?:nan|frac|posInf|negInf)\b|\b(?:Nilable|Unknown)\.(?:undef|null)\b|^\(*(?:\{ \w+ := )?(?:TsLean\.)?Union_\w+\.\w+/
/** A text that is written whatever the value is; of a template, the text between its holes. */
function isWord(node: Node): boolean {
  const e = bare(node)
  if (e.type === "Literal") return typeof e["value"] === "string" && WORD.test(e["value"])
  if (e.type !== "TemplateLiteral") return false
  const text = (e["quasis"] as readonly { readonly value: { readonly cooked: string } }[]).map((q) => q.value.cooked).join("§")
  return (text.includes("§") ? /^\(*(?:\{ \w+ := )?(?:TsLean\.)?Union_\w+\.\w+/ : WORD).test(text)
}
/** Whether a test is true (`when`), or false, of one value alone: `v === x`, `Number.isNaN(v)`, `v instanceof C`, `"k" in v`. */
function names(node: Node, when: boolean): boolean {
  const test = bare(node)
  if (test.type === "LogicalExpression") return (test["operator"] === "&&") === when && [test["left"], test["right"]].some((side) => names(side as Node, when))
  if (test.type === "CallExpression") {
    const callee = test["callee"] as Node
    return when && callee.type === "MemberExpression" && ["isNaN", "is"].includes((callee["property"] as { name?: string }).name ?? "")
  }
  if (test.type !== "BinaryExpression" || [test["left"], test["right"]].some((side) => bare(side as Node)["operator"] === "typeof")) return false
  return (when ? ["===", "instanceof", "in"] : ["!==", "in"]).includes(test["operator"] as string)
}
/** The places of a source where a word stands for what is left over. */
function leftOvers(source: string): readonly string[] {
  const found: Node[] = []
  const visit = (x: unknown, up: readonly Node[]): void => {
    if (Array.isArray(x)) for (const each of x) visit(each, up)
    if (!isNode(x)) return
    if (x.type === "ConditionalExpression") {
      const [test, then, other] = [x["test"], x["consequent"], x["alternate"]] as [Node, Node, Node]
      if ((isWord(other) && !names(test, false)) || (isWord(then) && !names(test, true))) found.push(x)
    }
    if (x.type === "LogicalExpression" && x["operator"] !== "&&" && isWord(x["right"] as Node)) found.push(x)
    if (x.type === "ReturnStatement" && isNode(x["argument"]) && isWord(x["argument"])) {
      const [inside, around] = [up.at(-1), up.at(-2)]
      const branch = inside?.type === "BlockStatement" && around?.type === "IfStatement" ? inside : x
      const test = branch === x ? inside : around
      const afterAnIf = inside?.type === "BlockStatement" && (inside["body"] as readonly Node[]).some((each) => each.type === "IfStatement" && each.start < x.start)
      const leftOver = test?.type === "IfStatement" ? !names(test["test"] as Node, test["consequent"] === branch) : afterAnIf || (inside?.type === "SwitchCase" && inside["test"] === null)
      if (leftOver) found.push(x)
    }
    for (const [key, each] of Object.entries(x)) if (key !== "type") visit(each, [...up, x])
  }
  visit(parseAst(source, { lang: "ts", sourceType: "module" }), [])
  return found.map((node) => source.slice(node.start, node.end).replace(/\s+/g, " "))
}
/** Such places that write no value of Node, and one file that another task holds. The list only gets shorter. */
const NO_VALUE: Readonly<Record<string, readonly string[]>> = {
  // The answer of a stand-in for an external, chosen by the text of its declared type.
  "external-lossy-arguments.test.ts": ['result.startsWith("(List") ? "[]" : result.startsWith("(Option") ? optionTerm(undefined) : "TsLean.JsMap.empty"'],
  // The layer of an effect, chosen by the function's name.
  "field-added-by-predicate.test.ts": ['name === "portPassed" ? SERVICES : "()"'],
  // A value of Node: T-P6-461 changes this file, and the line goes when it has landed.
  "literal-node-text.test.ts": ['v ? "true" : "false"'],
  // The output of Lean, not a value of Node.
  "oracle-post-state.test.ts": ['/\\) (true|false) \\(/.exec(line ?? "")?.[1] ?? "none"'],
  // The body of a stand-in, chosen by the declared result.
  "optional-chain-calls.test.ts": ['chain ? "none" : "()"'],
}

const filesIn = (dir: string): string[] => readdirSync(join(DIR, dir)).filter((name) => name.endsWith(".ts")).map((name) => join(dir, name))
const FILES = [...filesIn("."), ...filesIn("support")].filter((name) => !OWN.includes(name)).sort()

/** What is wrong: a printer that is not listed, and an entry whose file has none (any more). */
const wrong = (sources: ReadonlyMap<string, string>, listed: readonly string[]): readonly string[] => [
  ...[...sources].filter(([name, source]) => prints(source) && !listed.includes(name)).map(([name]) => `${name} writes Lean values itself: use support/value-printer.ts`),
  ...listed.filter((name) => !prints(sources.get(name) ?? "")).map((name) => `${name} has no printer of its own any more: take it off the list`),
]

/** The listed test files, without `.test.ts`, and files of `support/`. */
const HAND_WRITTEN_BY_WHAT_IT_HIDES: Readonly<Record<string, string>> = {
  // One word for each value of a type: a value of another type is an error there. They may still move to the one printer.
  // `null-and-undefined-option` and `flow-conversions` write by hand on purpose: the first compares the words of the two
  // nils, the second a record without the key that Lean does not hold. `mutation-expr-s06` compares the emitted text.
  "nothing": `
    array-index-callbacks array-of-nils-into-unknown clock-reads codec-block constant-calls-function
    constants-of-a-type expression-chain-depth false-theorems flow-conversions gen-type-arguments
    index-eval-order lambda-result-exactness library-callback-flows literal-keyed-lookups local-types-scope
    lone-surrogate-literals loops map-get-interpreted model-run mutation-emit-print mutation-expr-s02
    mutation-expr-s06 mutation-expr mutation-model-run-library nested-option nilable-externals
    null-and-undefined-option number-literal-unions optional-chain-calls optional-chain-tag
    optional-element-both-nils oracle-post-state port-operation-argument record-member-codec
    record-plain-map-reads shapes shared-member-variants splice-rebinding string-or-array-unions string-trim
    support/false-theorems.ts support/unsound-programs.ts unchecked-index-names
    unchecked-index-uses undefined-initialised-local union-keyed-maps unknown-constructor-match
    unknown-inspection unknown-passthrough-params unknown-record-entries
  `,
}
const namesOf = (group: string): readonly string[] => group.trim().split(/\s+/).map((name) => (name.startsWith("support/") ? name : `${name}.test.ts`))
const HAND_WRITTEN = Object.values(HAND_WRITTEN_BY_WHAT_IT_HIDES).flatMap(namesOf)

/** The rows marked `standInFails`: Node throws, and Lean fails in the model only because the test's stand-in for an external does
 * (it has no error value to throw). They do not show that Lean throws, so there are no new ones: the list only gets shorter. */
const STAND_IN_FAILS = [
  'nilable-chain-calls.test.ts: lazyExternal ["a", "a"]',
  "nilable-externals.test.ts: each [LIST]",
  "nilable-externals.test.ts: replaced [[], null]",
  "nilable-externals.test.ts: replaced [[], undefined]",
  "nilable-externals.test.ts: replaced [[], 5]",
  "optional-chain-calls.test.ts: guarded [{ a: [1] }, -1]",
  'optional-chain-calls.test.ts: lenOf [{ s: "ab" }, -1]',
]
/** The marked rows of a file. A mark written in another way than on a literal row is an entry of its own, which no list has. */
const standInRows = (name: string, source: string): readonly string[] => {
  const text = withoutComments(source)
  const rows = [...text.matchAll(/\{ fn: "(\w+)", args: ([^\n]*?), standInFails: true \}/g)].map(([, fn, args]) => `${name}: ${fn} ${args}`)
  const marks = [...text.matchAll(/(?<!\.)\bstandInFails\b(?!\?)/g)].length
  return marks === rows.length ? rows : [...rows, `${name}: a mark that is not on a literal row`]
}

describe("no test of the translator writes a printer of its own (T-P6-427)", () => {
  it("only the listed files have one, and each of them has", () => {
    expect(wrong(new Map(FILES.map((name) => [name, readFileSync(join(DIR, name), "utf8")])), HAND_WRITTEN)).toEqual([])
  })

  it("the small terms read the translator's writer of a number and nothing else, and the printer does not hand them on: a test that takes them alone does not depend on it (T-P6-745)", () => {
    const [small, printer] = ["scalar-terms", "value-printer"].map((name) => readFileSync(join(DIR, `support/${name}.ts`), "utf8"))
    /** The files that a source names in an import, an export, `import(…)` or `require(…)`; what is no text there stands as it is written. */
    const loads = (source: string): readonly string[] => {
      const found: string[] = []
      const visit = (x: unknown): void => {
        if (Array.isArray(x)) x.forEach(visit)
        if (!isNode(x)) return
        const from = x.type === "CallExpression" && (x["callee"] as { name?: string }).name === "require" ? (x["arguments"] as readonly unknown[])[0] : x["source"]
        if (isNode(from)) found.push(typeof from["value"] === "string" ? from["value"] : source.slice(from.start, from.end))
        for (const [key, each] of Object.entries(x)) if (key !== "type") visit(each)
      }
      visit(parseAst(source, { lang: "ts", sourceType: "module" }))
      return found
    }
    expect(loads('import {\n  a,\n} from "./a.ts"\nexport * from "./b.ts"\nexport { c } from "./c.ts"\nimport "./d.ts"\nvoid import("./e.ts")\nrequire("./f.ts")\nvoid import(g)\nexport const h = 1')).toEqual(["./a.ts", "./b.ts", "./c.ts", "./d.ts", "./e.ts", "./f.ts", "g"])
    expect(loads(small!)).toEqual(["../../src/print.ts"])
    expect(loads(printer!)).toContain("./scalar-terms.ts")
    const terms = [...small!.matchAll(/^export (?:const|function|class) (\w+)/gm)].map(([, name]) => name!)
    expect(terms).toContain("numberTerm")
    const handedOn = [...printer!.matchAll(/^export (?:(?:const|function|class) (\w+)|(?:type )?\{([^}]*)\}|\*)/gm)].flatMap(([whole, name, list]) => name ?? list?.split(/[,\s]+/) ?? whole)
    expect(handedOn).toContain("valuePrinter")
    expect(handedOn.filter((name) => terms.includes(name) || name.endsWith("*"))).toEqual([])
  })

  it("no file writes a value of Node as what is left over (T-P6-503)", () => {
    const found = FILES.map((name) => [name, leftOvers(readFileSync(join(DIR, name), "utf8"))] as const).filter(([, places]) => places.length > 0)
    expect(Object.fromEntries(found)).toEqual(NO_VALUE)
  })

  it("no file takes any failure of the model (T-P6-528)", () => {
    expect(TESTS.filter((file) => file !== join(DIR, "value-printer-guard.test.ts") && anyFailure(readFileSync(file, "utf8")))).toEqual([])
    // Both packages are read, and the folders in them.
    for (const seen of ["value-printer.test.ts", "support/value-printer.ts", "../../drt/test/unknown-carrier.test.ts", "../../drt/test/support/stretch.ts"]) expect(TESTS).toContain(join(DIR, seen))
  })

  it.each([
    ["the pattern", "`#guard (match ${call}.run with | some (.error (.model _)) => true | _ => false)`"],
    ["the pattern, named and not read", "`#guard (match ${call}.run with | some (.error (.model m)) => true | _ => false)`"],
    ["the pattern as an answer", '`(match ${call}.run with | some (.error (.model _)) => "model" | _ => "other")`'],
    ["the pattern with more space", "`#guard (match ${call}.run with | some (.error (.model  _)) => true | _ => false)`"],
    ["the pattern of a failure alone", "`(match failure with | .model m => true | _ => false)`"],
    ["the word without a name", "endGuard(call, ENDS.modelFails())"],
    ["the word with nothing", "endGuard(call, ENDS.modelFails(undefined))"],
  ])("sees a planted row that takes any failure of the model: %s", (_, source) => {
    expect(anyFailure(source)).toBe(true)
    for (const reason of ["unsupported", "nonIntegral"]) expect(anyFailure(source.replace(/\.model\s+\w+/, `.model .${reason}`).replace(/modelFails\(\w*\)/, `modelFails("${reason}")`))).toBe(false)
  })

  it.each([
    ["a falsy value as `false`", 'const bool = (b: boolean) => (b ? "true" : "false")'],
    ["a falsy value as `false`, by a slot", 'const term = (v: unknown, slot: string) => (slot === "b" ? (v ? "true" : "false") : num(v as number))'],
    ["any other tag as the second variant", 'const term = (o: U) => (o.level === "one" ? `(Union_TwoTags.one { n := ${num(o.n)} })` : `(Union_TwoTags.two {})`)'],
    ["any other tag as the second variant, with its field", 'const term = (o: U) => (o._tag === "Ok" ? ok(o) : `(Union_R.Err { error := ${str(o.error)} })`)'],
    ["any other tag as the second variant, after an if", 'function term(o: U) { if (o._tag === "Ok") return ok(o); return `(Union_R.Err { error := ${str(o.error)} })` }'],
    ["any other tag in an `else`", 'function term(o: U) { if (o.tag === "a") return a(o); else return "(Union_T.two {})" }'],
    ["any other tag in an `else` with braces", 'function term(o: U) { if (o.tag === "a") { return a(o) } else { return "(Union_T.two {})" } }'],
    ["any other tag after `??`", 'const term = (o: U) => WORDS[o.tag] ?? "(Union_T.two {})"'],
    ["any other tag after `||`", 'const term = (o: U) => WORDS[o.tag] || "(Union_T.two {})"'],
    ["any other tag in a `default`", 'function term(o: U) { switch (o.code) { case "a": return a(o); default: return "(Union_I.custom {})" } }'],
    ["both nils as `none`", 'const term = (v: unknown) => (v === undefined || v === null ? "none" : some(v))'],
    ["both nils as `none`, after a colon", 'const term = (v: unknown) => (v !== undefined && v !== null ? some(v) : "none")'],
    ["a truthy test for `none`", 'const term = (v: unknown) => (v ? some(v) : "none")'],
    ["what is no integer as a fraction", 'function num(v: number) { if (!Number.isInteger(v)) return "TsLean.JsNum.frac"; return int(v) }'],
    ["a type for one value of it", 'const num = (v: unknown) => (typeof v === "number" ? "TsLean.JsNum.frac" : str(v))'],
  ])("sees a word for what is left over: %s", (_, source) => {
    expect(leftOvers(source)).toHaveLength(1)
  })

  it("lets a word stand behind a test for its value", () => {
    for (const source of [
      'const term = (v: unknown) => (v === undefined ? "none" : some(v))',
      'const term = (v: unknown) => (v !== undefined ? some(v) : "none")',
      'function term(v: unknown) { if (v !== undefined) return some(v); else return "none" }',
      'function term(v: unknown) { if (v !== undefined) { return some(v) } else { return "none" } }',
      'const term = (o: object) => ("k" in o ? some(o.k) : "none")',
      'function num(v: number) { if (Number.isNaN(v)) return ".nan"; if (v === Infinity) { return ".posInf" } return int(v) }',
      'function term(o: U) { if (o._tag === "Gone") return "(Union_W.Gone {})"; if (o._tag === "Empty") return "(Union_W.Empty {})"; throw new Error("no variant") }',
    ]) expect(leftOvers(source), source).toEqual([])
  })

  it("each group is sorted, and no file is listed twice", () => {
    for (const group of Object.values(HAND_WRITTEN_BY_WHAT_IT_HIDES)) expect(namesOf(group)).toEqual([...namesOf(group)].sort())
    expect(new Set(HAND_WRITTEN).size).toBe(HAND_WRITTEN.length)
  })

  it("only the listed rows have a stand-in that fails where Node throws, and each of them has", () => {
    expect(FILES.flatMap((name) => standInRows(name, readFileSync(join(DIR, name), "utf8")))).toEqual(STAND_IN_FAILS)
  })

  it("sees a mark however it is written", () => {
    expect(standInRows("t", '{ fn: "f", args: [1], standInFails: true },')).toEqual(["t: f [1]"])
    for (const mark of ["{ ...row, standInFails: true }", '{ fn, args, standInFails: true }', "{ fn, args, standInFails }", 'row["standInFails"] = true']) expect(standInRows("t", mark)).toEqual(["t: a mark that is not on a literal row"])
    expect(standInRows("t", "readonly standInFails?: true\nif (row.standInFails === true) stop()")).toEqual([])
  })

  it.each([
    ["a number", "const num = (v: number) => `(TsLean.JsNum.int ${v})`"],
    ["NaN as a word", 'const num = (v: number) => (Number.isInteger(v) ? word(v) : "TsLean.JsNum.frac")'],
    ["a string", "const str = (v: string) => `(TsLean.JsString.ofUtf16 ${JSON.stringify(v)})`"],
    ["one word for both nils", 'const term = (v: unknown) => (v === undefined || v === null ? "none" : some(v))'],
    ["a nil of both", 'if (v === null) return "TsLean.Nilable.null"'],
    ["a number without the name of its type", "const num = (v: number) => `(.int (${v}))`"],
    ["a number put together with a plus", 'const num = (v: number) => "(TsLean.JsNum.int " + String(v) + ")"'],
    ["a string in brackets", "const str = (v: string) => `(TsLean.JsString.ofUtf16 (${JSON.stringify(v)}))`"],
    ["the nils after a colon", 'const term = (v: unknown) => (v !== undefined && v !== null ? some(v) : "none")'],
    ["the nils in an object that is returned", 'if (v === undefined || v === null) return { term: "none" }'],
    ["a nil of the carrier", 'if (v === null) return "TsLean.Unknown.null"'],
    ["any throw, named and not read", "const guard = `#guard (match ${call}.run with | some (.error (.thrown e)) => true | _ => false)`"],
    ["any failure, named and not read", "const guard = `#guard (match ${call}.run with | some (.error e) => true | _ => false)`"],
    ["any failure of the model", "const guard = `#guard (match ${call}.run with | some (.error (.model _)) => true | _ => false)`"],
    ["any failure for a throw", "const guard = `#guard (match ${call}.run with | some (.error _) => true | _ => false)`"],
    ["any throw for the one of Node", "const guard = `#guard (match ${call}.run with | some (.error (.thrown _)) => true | _ => false)`"],
    ["any throw, in the printer's word", "endGuard(call, ENDS.throws())"],
    ["anything but a value", "const guard = `#guard (match ${call}.run with | some (.ok _) => false | _ => true)`"],
  ])("is red for a planted printer: %s", (_, source) => {
    expect(wrong(new Map([["planted.test.ts", source]]), [])).toEqual(["planted.test.ts writes Lean values itself: use support/value-printer.ts"])
  })

  it("is red for an entry that is no longer needed, and for one whose file is gone", () => {
    const sources = new Map([["clean.test.ts", "// `(TsLean.JsNum.int ${v})`\nleanTerm(v, type, mod)"]])
    expect(wrong(sources, ["clean.test.ts", "gone.test.ts"])).toEqual(["clean.test.ts", "gone.test.ts"].map((name) => `${name} has no printer of its own any more: take it off the list`))
  })
})
