import { readFileSync, readdirSync } from "node:fs"
import { join, resolve } from "node:path"
import { describe, expect, it } from "vitest"
import { catalogueOwners, catalogueRows, FORM_IDS } from "../packages/tsir/src/builtins/index.ts"

/* T-TRK-51, T-TRK-52, T-TRK-58 (C03.1, D-03): a fact about a call form lives on its row in `packages/tsir/src/builtins/`, and a consumer reads
 * it through the row. A set of form ids, or a branch on one id, is such a fact kept elsewhere: every new form of its kind
 * would edit the consumer too. This is a text scan of `packages/<pkg>/src`: line by line, comments included, and, for the
 * lists of form ids whatever their type says (`new Set<string>([…])`), over the literals of each `Set` or `Map` list.
 * A list of built-in members, or of their owners, is such a fact too: every array literal of two or more string literals (or
 * of pairs that start with one) is judged by its entries. Not seen: a list of one, the keys of an object literal, names in
 * one string (`"pop shift".split(" ")`), and a list built from another (`[...XS, "pop"]`). */

const REPO = resolve(import.meta.dirname, "..")

/** The catalogue, the one home of the facts. */
const CATALOGUE = "packages/tsir/src/builtins/"

const LINE_PATTERNS = {
  "a set of form ids": /Set<\s*FormId\s*>/,
  "a branch on one form id": /\bform\??\.id\s*[!=]==?(?!=)|[!=]==?\s*(?:\w+\??\.)*form\??\.id\b/,
  "a form compared with a literal": /\bform\s*[!=]==?\s*["'`]|["'`]\s*[!=]==?\s*(?:\w+\??\.)*form\b(?!\??\.)/,
} as const satisfies Record<string, RegExp>
const KEY_LIST = "a key list of form ids"
const MEMBER_LIST = "a list of built-in members"
const OWNER_LIST = "a list of built-in owners"
type Pattern = keyof typeof LINE_PATTERNS | typeof KEY_LIST | typeof MEMBER_LIST | typeof OWNER_LIST

/** The packages a line pattern scans, where it is not every one: the translator's rows and its reference run have their own
 * guard (`translate-form-guard.test.ts`, T-TRK-54). */
const SCOPE: Partial<Record<Pattern, string>> = { "a form compared with a literal": "packages/front/src/" }

/** The matches that stay, by file and matched text, each with its reason. Each must still name exactly one line. */
const EXEMPT: readonly { readonly file: string; readonly text: string; readonly reason: string }[] = [
  { file: "packages/front/src/adapters/effect-types.ts", text: '.some((p) => p.form === "class")', reason: 'the form of an Effect service port ("const" | "class"), not a FormId' },
  { file: "packages/front/src/adapters/effect.ts", text: 'if (port.form === "class" && ', reason: 'the form of an Effect service port ("const" | "class"), not a FormId' },
  { file: "packages/front/src/adapters/effect.ts", text: "functions: new Map([", reason: "the functions of Effect's module `Record` whose code was read (T-P6-467), not members of a built-in" },
  { file: "packages/front/src/adapters/effect-types.ts", text: '["record", new Set([', reason: "the functions of Effect's module `Record` that run nothing of the program (T-P6-801), not members of a built-in" },
  { file: "packages/front/src/lower/built-in-source.ts", text: "export const HANDLERS: ", reason: "the functions of `Object` and `Reflect` that `Changes` follows by name, each by code of its own (T-P6-490)" },
  { file: "packages/front/src/lower/built-in-unshown.ts", text: "const ACCESSORS: ", reason: "the functions that put an accessor on what they are called on, which the catalogue has no row for (T-P6-490)" },
  { file: "packages/front/src/lower/built-in-unshown.ts", text: "const TO_THE_RECEIVER: ", reason: "asked of a name alone, where no origin says which row it is; `shown-target.test.ts` watches Node (T-P6-490)" },
  { file: "packages/front/src/lower/built-in-unshown.ts", text: "const TO_WHAT_IT_MAKES: ", reason: "as TO_THE_RECEIVER" },
  { file: "packages/front/src/lower/built-in-unshown.ts", text: "const MAKERS_OF_CODE: ", reason: "functions of the global object, not members of a built-in (T-P6-490)" },
  { file: "packages/front/src/lower/built-in-writes.ts", text: "const READERS: ", reason: "what a call does to a built-in object that it is given, where the rows say what it does to an object of the program (T-P6-490)" },
  { file: "packages/front/src/lower/built-in-writes.ts", text: "const COPIES: ", reason: "as READERS" },
  { file: "packages/front/src/lower/built-in-writes.ts", text: "const INHERITS_FROM: ", reason: "as READERS, with the argument that is the base" },
  { file: "packages/front/src/lower/built-in-writes.ts", text: "const GIVES_NO_BASE: ", reason: "no row says which function gives an object its base; a name too few only adds an assumption to the report (T-P6-653)" },
  { file: "packages/front/src/lower/built-in-writes.ts", text: "const MAKERS: ", reason: "the two objects whose functions can give an object its base: a fact of the object, and no row is of one (T-P6-653)" },
  { file: "packages/front/src/lower/built-in-writes.ts", text: "const GIVES_RECEIVER: ", reason: "as READERS, for a member that runs on a built-in object" },
  { file: "packages/front/src/lower/changed-built-in.ts", text: '"toLocaleString", "toJSON"', reason: "the names that the language reads without a name in the source; `changed-built-in.test.ts` watches Node read them (T-P6-490)" },
  { file: "packages/front/src/lower/exports-object.ts", text: "const MAKES_PRIMITIVE = ", reason: "the methods that the language runs to make a primitive of an object, without a name in the source (ECMA-262 §7.1.1): the catalogue has a row for a member, none for who runs it (T-P6-609)" },
  { file: "packages/front/src/lower/shown-value.ts", text: "const ASKS_ITS_CALLBACK: ", reason: "only the forms of four of the seven say that the callback is a test, and none of a typed array; a name too few leaves a place not shown (T-P6-574)" },
  { file: "packages/front/src/lower/syntax-shape.ts", text: "export const CALLERS: ", reason: "the three functions that run the one they are called on, which `Unshown` takes apart by code of its own (T-P6-490)" },
  { file: "packages/front/src/lower/loads-the-project.ts", text: "const CALLS: ", reason: "the two words after a function that run it at once, in the text of a package, where nothing says what a name is (T-P6-862)" },
  { file: "packages/front/src/lower/receiver-mutation.ts", text: 's.init.form === "Map.new" && s.init.args.length === 0', reason: "the rewrite matches one construction, `const m = new Map()`: the shape of an owned local builder, not a fact of the form" },
  { file: "packages/front/src/lower/visited-set.ts", text: 'seenLet.init.form !== "Set.new" || seenLet.init.args.length > 0', reason: "the idiom matches one construction, `const seen = new Set()`: the shape of a visited set, not a fact of the form" },
  { file: "packages/front/src/node-syntax.ts", text: "const OF_STRICT_CODE: ", reason: "the two names that strict code cannot bind (ECMA-262 §13.1.1): a rule of the syntax, not members of a built-in (T-P6-821)" },
  { file: "packages/front/src/ownership/exact.ts", text: '["message", "cause", "stack"]', reason: "the own properties an `Error` value has beyond its declared type: names of properties, not of members to call" },
  { file: "packages/front/src/lower/visible-calls.ts", text: "const RUNS_ITS_RECEIVER: ", reason: "which operand a call runs, for a filter that only refuses (EL-COMP-005 §2.1): a name too few claims nothing" },
  { file: "packages/front/src/lower/visible-calls.ts", text: "const RUNS_ITS_FIRST: ", reason: "as RUNS_ITS_RECEIVER, of `Reflect`" },
  { file: "packages/front/src/lower/visible-calls.ts", text: "const DEFINES: ", reason: "calls that give an object a member by a text, for the same filter" },
  { file: "packages/front/src/lower/visible-calls.ts", text: "const PLAIN_LIBRARY: ", reason: "library objects that are no function, so none of their members leads to Function: a fact of the object, and no row is of one" },
  { file: "packages/front/src/lower/module-init.ts", text: "const PLAIN_TRAPS: ", reason: "the names of functions that the program writes in the handler of a `Proxy` (EL-COMP-016): no member of a built-in, and a name too few refuses" },
  { file: "packages/front/src/lower/text-makers.ts", text: "const PURE_METHODS: ", reason: "methods that the search for a text runs itself on literals of the source: no fact about a member, and a name too few leaves a place open" },
  { file: "packages/front/src/lower/text-makers.ts", text: "const PUTS_TOGETHER: ", reason: "which calls put texts together (EL-COMP-005 §2.1): it only turns an open place into a refusal" },
  { file: "packages/translate/src/facade.ts", text: "const DATE_GETTERS: ", reason: "Lean terms: each member is a function `TsLean.JsDate.<member>`, which stays in the translator (D-03)" },
  { file: "packages/translate/src/facade.ts", text: "const DATE_SETTER_OPTIONALS: ", reason: "Lean terms, as DATE_GETTERS, with the arity of each Lean function" },
  { file: "packages/translate/src/facade.ts", text: "const DATE_LOCAL_GETTERS: ", reason: "Lean terms, as DATE_GETTERS" },
  { file: "packages/translate/src/facade.ts", text: "const DATE_LOCAL_SETTER_OPTIONALS: ", reason: "Lean terms, as DATE_SETTER_OPTIONALS" },
]

interface Hit {
  readonly file: string
  readonly line: number
  readonly pattern: Pattern
  readonly text: string
}

const FORMS: ReadonlySet<string> = new Set(FORM_IDS)
/** Every member of every catalogue owner: a list that mixes owners (`["get", "at"]`, of `Map` and `Array`) is a fact kept by name. */
const MEMBERS: ReadonlySet<string> = new Set(catalogueRows().filter((row) => row.ref.placement !== "constructor").map((row) => row.ref.member))
const OWNERS: ReadonlySet<string> = new Set(catalogueOwners().map(({ owner }) => owner))

/** The entries of the array literal that opens at `at` (just inside its `[`), when they are all string literals, or all pairs
 * that start with one (then those); `undefined` for any other array. Comments are skipped. */
function entriesOf(source: string, at: number): readonly string[] | undefined {
  const strings: string[] = []
  const pairs: string[] = []
  const token = /\/\/[^\n]*|\/\*[\s\S]*?\*\/|"(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'|`(?:[^`\\]|\\.)*`|[[\](){},]|[^\s,[\](){}"'`/]+|\//g
  token.lastIndex = at
  let depth = 1
  let first = false // just inside a pair's `[`
  for (let m = token.exec(source); m !== null; m = token.exec(source)) {
    const t = m[0]
    if (t.startsWith("//") || t.startsWith("/*")) continue
    const literal = /^["'`]/.test(t)
    if ("])}".includes(t)) {
      depth -= 1
      if (depth === 0) return pairs.length === 0 ? strings : strings.length === 0 ? pairs : undefined
    } else if (depth === 1) {
      if (literal) strings.push(t.slice(1, -1))
      else if (t === "[") first = true
      else if (t !== ",") return undefined
    } else if (depth === 2 && first) {
      if (!literal) return undefined
      pairs.push(t.slice(1, -1))
      first = false
    }
    if ("[({".includes(t)) depth += 1
  }
  return undefined
}

/** The keys of the literal list that opens at `at` (just inside its `[`): the string literals of a `Set` list, the first
 * literal of each pair of a `Map` list. Comments are skipped; a list that never closes ends with the source. */
function keysOf(source: string, at: number, kind: "Set" | "Map"): readonly string[] {
  const keys: string[] = []
  const token = /\/\/[^\n]*|\/\*[\s\S]*?\*\/|"(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'|`(?:[^`\\]|\\.)*`|[[\](){},]/g
  token.lastIndex = at
  let depth = 1
  let first = false // just inside a pair's `[`
  for (let m = token.exec(source); m !== null && depth > 0; m = token.exec(source)) {
    const t = m[0]
    if (t.startsWith("//") || t.startsWith("/*")) continue
    if ("[({".includes(t)) {
      depth += 1
      first = t === "[" && depth === 2
    } else if ("])}".includes(t)) depth -= 1
    else if (t === ",") first = false
    else if (kind === "Set" ? depth === 1 : depth === 2 && first) keys.push(t.slice(1, -1))
  }
  return keys
}

function hitsOf(file: string, source: string): readonly Hit[] {
  if (file.startsWith(CATALOGUE)) return []
  const lines = source.split("\n")
  const byLine = lines.flatMap((text, i) =>
    (Object.keys(LINE_PATTERNS) as (keyof typeof LINE_PATTERNS)[])
      .filter((p) => file.startsWith(SCOPE[p] ?? "") && LINE_PATTERNS[p].test(text))
      .map((pattern): Hit => ({ file, line: i + 1, pattern, text: text.trim() })))
  // The type arguments may hold a function type (`new Map<FormId, (x: number) => string>([…])`), and no other parenthesis.
  const lists = [...source.matchAll(/\bnew\s+(Set|Map)\s*(?:<(?:[^()]|\([^()]*\)\s*=>)*?>)?\s*\(\s*\[/g)].flatMap((m): readonly Hit[] => {
    const keys = keysOf(source, m.index + m[0].length, m[1] as "Set" | "Map")
    if (keys.length === 0 || !keys.every((k) => FORMS.has(k))) return []
    const line = source.slice(0, m.index).split("\n").length
    return [{ file, line, pattern: KEY_LIST, text: lines[line - 1]!.trim() }]
  })
  const members = [...source.matchAll(/\[/g)].flatMap((m): readonly Hit[] => {
    const entries = entriesOf(source, m.index + 1)
    if (entries === undefined || entries.length < 2) return []
    const pattern = entries.every((e) => MEMBERS.has(e)) ? MEMBER_LIST : entries.every((e) => OWNERS.has(e)) ? OWNER_LIST : undefined
    const line = source.slice(0, m.index).split("\n").length
    return pattern === undefined ? [] : [{ file, line, pattern, text: lines[line - 1]!.trim() }]
  })
  return [...byLine, ...lists, ...members]
}

const exempt = (hit: Hit): boolean => EXEMPT.some((e) => e.file === hit.file && hit.text.includes(e.text))

function sources(): readonly string[] {
  const roots = readdirSync(join(REPO, "packages"), { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => `packages/${e.name}/src`)
  return roots.flatMap((root) => {
    try {
      return readdirSync(join(REPO, root), { recursive: true, encoding: "utf8" }).filter((f) => /\.[cm]?[jt]sx?$/.test(f)).map((f) => `${root}/${f}`)
    } catch (e) {
      if ((e as NodeJS.ErrnoException).code === "ENOENT") return [] // a directory of packages/ without a src/
      throw e
    }
  }).sort()
}

describe("the facts of a call form and of a built-in member live on its catalogue row (T-TRK-51, T-TRK-52, T-TRK-58)", () => {
  const files = sources()
  const hits = files.flatMap((file) => hitsOf(file, readFileSync(join(REPO, file), "utf8")))

  it("scans every package's src, nested directories included", () => {
    for (const file of ["packages/front/src/lower/expr/call.ts", "packages/front/src/ownership/exact.ts", "packages/translate/src/facade.ts", "packages/smt/src/encode.ts", "packages/drt/src/run.ts", "packages/cli/src/commands/verify.ts", "packages/tsir/src/schema.ts"]) {
      expect(files).toContain(file)
    }
  })

  it("no source outside the catalogue keeps a set of form ids or branches on one, or lists built-in members", () => {
    expect(hits.filter((h) => !exempt(h)).map((h) => `${h.file}:${h.line}: ${h.pattern}: ${h.text}`)).toEqual([])
  })

  it("every exemption still names exactly one line", () => {
    for (const e of EXEMPT) expect(hits.filter((h) => h.file === e.file && h.text.includes(e.text)).length, `${e.file}: ${e.text} (${e.reason})`).toBe(1)
  })

  // Planted lines: what the three tasks removed, and the spellings next to them.
  const planted: readonly (readonly [Pattern, string])[] = [
    ["a set of form ids", "const RECORD_OBJECT_FORMS: ReadonlySet<FormId> = RECORDS"],
    ["a set of form ids", 'const RECORD_OBJECT_FORMS = new Set<FormId>(RECORD_IDS)'],
    ["a branch on one form id", 'if (selected.form.id === "Array.isArray") {'],
    ["a branch on one form id", 'if (selected.form.id !== "Array.isArray") return undefined'],
    ["a branch on one form id", 'if (selected?.form?.id === "Array.isArray") {'],
    ["a branch on one form id", 'if ("Array.isArray" === selected.form.id) {'],
    ["a form compared with a literal", 'if (expr.k === "libCall" && expr.form === "Object.entries:record") return []'],
    ["a form compared with a literal", 'if (form === "Date.new:parse") return text'],
    ["a form compared with a literal", 'if (e.form !== "Array.filter") return false'],
    ["a form compared with a literal", "if (e.form == 'Array.filter') return false"],
    ["a form compared with a literal", 'if ("Array.filter" === e.form) return false'],
    ["a key list of form ids", 'const LOCAL_TIME_FORMS: ReadonlySet<string> = new Set(["Date.getLocal", "Date.setLocal", "Date.new:parse", "Date.parse"])'],
    ["a key list of form ids", 'const CLOCK_FORMS = new Set<string>(["Date.now", "Date.new:now"])'],
    ["a key list of form ids", "const ONE = new Set(['Map.new'])"],
    ["a key list of form ids", 'const ONE = new Set(["Map.new"]), other = keep(["a", "b"])'],
    ["a key list of form ids", 'const NAMES: ReadonlyMap<string, string> = new Map([["Date.now", "now"], ["Date.new:now", "date"]])'],
    ["a key list of form ids", 'const NAMES = new Map<string, { readonly n: number }>([["Date.now", { n: 1 }]])'],
    ["a key list of form ids", 'const RULES = new Map<string, () => void>([["Date.now", rule]])'],
    ["a key list of form ids", 'const RULES = new Map<string, (n: number) => string>([["Array.map", (n) => "a"], ["Array.filter", rule]])'],
    // The seven tables of T-TRK-58.
    ["a list of built-in members", 'const KEY_PRESENCE_STATIC: ReadonlySet<string> = new Set(["keys", "values", "entries", "hasOwn", "getOwnPropertyNames", "getOwnPropertyDescriptor", "getOwnPropertyDescriptors", "assign"])'],
    ["a list of built-in members", 'const KEY_PRESENCE_INSTANCE: ReadonlySet<string> = new Set(["hasOwnProperty", "propertyIsEnumerable"])'],
    ["a list of built-in members", 'const ELEMENT_READS: ReadonlySet<string> = new Set(["get", "at", "find", "findLast"])'],
    ["a list of built-in members", 'const CONTAINER_READS = new Set(["get", "has", "at", "find", "findLast", "findIndex", "findLastIndex", "indexOf", "lastIndexOf", "includes", "keys", "values", "entries", "forEach", "map", "filter", "flatMap", "some", "every", "reduce", "reduceRight", "slice", "concat", "join", "toSorted", "toReversed", "toSpliced", "with"])'],
    ["a list of built-in owners", 'const STATIC_OWNERS: ReadonlySet<string> = new Set(["Object", "Reflect", "Atomics"])'],
    ["a list of built-in members", 'export const REBINDABLE_MEMBERS = { Array: ["push", "unshift", "pop", "shift", "splice"] }'],
    ["a list of built-in members", '  Map: ["set", "delete", "clear"],'],
    ["a list of built-in members", '  Date: ["setTime", "setUTCFullYear", "setFullYear"],'],
    ["a list of built-in members", 'export const TAKING_MEMBERS = { Array: ["pop", "shift"] }'],
    ["a list of built-in members", 'const HOLDER_LIST_MEMBERS: ReadonlySet<string> = new Set(["push", "unshift", "pop", "shift"])'],
    ["a list of built-in members", 'const DATE_LOCAL_TIME_MEMBERS: ReadonlySet<string> = new Set(["getYear", "setYear"])'],
    ["a list of built-in members", 'const MEMBERS = new Set(["now", "parse"])'],
    ["a list of built-in members", "const TERMS = new Map([['pop', 'List.dropLast'], ['shift', 'List.tail']])"],
    ["a list of built-in members", 'const ARITY = new Map([["pop", { n: [0] }], ["shift", { n: [0] }]])'],
    ["a list of built-in members", 'if (["pop", "shift"].includes(member)) return true'],
  ]
  it.each(planted)("%s is red: %s", (pattern, line) => {
    const found = hitsOf("packages/front/src/lower/planted.ts", `const before = 1\n${line}\n`)
    expect(found.map((h) => [h.pattern, h.line])).toEqual([[pattern, 2]])
    expect(found.some(exempt)).toBe(false)
  })

  it("plants a line for every pattern", () => {
    expect([...new Set(planted.map(([p]) => p))].sort()).toEqual([...Object.keys(LINE_PATTERNS), KEY_LIST, MEMBER_LIST, OWNER_LIST].sort())
  })

  it("reads a key list over several lines, with comments, at the line of its `new`", () => {
    const source = 'const A = 1\nconst B: ReadonlySet<string> = new Set([\n  // the clock\'s "other" reads\n  "Date.now", /* and "this" */\n  "Date.new:now",\n])\n'
    expect(hitsOf("packages/tsir/src/planted.ts", source)).toEqual([{ file: "packages/tsir/src/planted.ts", line: 2, pattern: KEY_LIST, text: "const B: ReadonlySet<string> = new Set([" }])
  })

  it("an empty set before a key list does not take the list's place", () => {
    const source = 'const seen = new Set<string>()\nconst S = new Set<string>(["Date.now"])\n'
    expect(hitsOf("packages/tsir/src/planted.ts", source).map((h) => [h.pattern, h.line])).toEqual([[KEY_LIST, 2]])
  })

  it("scans every package for a key list, and front alone for a compared literal", () => {
    expect(hitsOf("packages/smt/src/planted.ts", 'const S = new Set(["Date.now"])').map((h) => h.pattern)).toEqual([KEY_LIST])
    expect(hitsOf("packages/translate/src/planted.ts", 'if (form === "Date.now") return')).toEqual([])
  })

  it("reads a member list over several lines, with comments, at the line of its `[`", () => {
    const source = 'const A = 1\nconst B = [\n  // takes "an element"\n  "pop", /* the "first" */\n  "shift",\n]\n'
    expect(hitsOf("packages/smt/src/planted.ts", source)).toEqual([{ file: "packages/smt/src/planted.ts", line: 2, pattern: MEMBER_LIST, text: "const B = [" }])
  })

  it("an exemption holds in its own file only, and the catalogue is not scanned", () => {
    const line = 'if (s.init.form === "Map.new" && s.init.args.length === 0) maps.add(s.id)'
    expect(hitsOf("packages/front/src/lower/receiver-mutation.ts", line).map(exempt)).toEqual([true])
    expect(hitsOf("packages/front/src/lower/expr.ts", line).map(exempt)).toEqual([false])
    expect(hitsOf("packages/tsir/src/builtins/forms.ts", `${line}\nconst S = new Set(["Map.new"])`)).toEqual([])
  })

  it("leaves a read through the row alone", () => {
    for (const line of ["if (selected.form.typeTest !== undefined) {", "arms.push({ member, form: selected.form.id })", "const position = formById(form.id as FormId).callback?.arg", "const ids = new Set<string>()", 'if (outcome.form.k === "raw") return e', 'if (formById(e.form).unknownOperands === "inspected") return e', 'const MIXED = new Set(["Date.now", "now"])', 'const TERMS = new Map([["now", "Date.now"]])', 'const NESTED = new Set([idOf("Date.now")])',
      'const ONE = ["pop"]', 'const NAMES = ["pop", "mine"]', 'const MIXED_KINDS = ["Reflect", "push"]', 'const OPEN = ["pop", "shift", other]', 'const COMPUTED = ["pop", shift()]', 'const HALF = ["pop", ["shift", 1], ["push", 1]]', 'const PAIRS = new Map([[_pop_, 1], ["shift", 1]])', 'const VALUES = new Map([["a", "pop"], ["b", "shift"]])', 'const at = xs["at"]', 'const CUT = ["pop", "shift"']) {
      expect(hitsOf("packages/front/src/lower/planted.ts", line)).toEqual([])
    }
  })
})
