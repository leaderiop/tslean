import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import nodeModule from "node:module"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { ProjectErrors, extractTypeValid } from "../../../front/src/extract.ts"
import { translate } from "../../src/translation.ts"
import { lean } from "./lean-probe.ts"
import { fractions } from "../../../../tests/support/random.ts"

/** T-P6-303: programs in which a function goes to a place that calls it, by the product of what it takes, the type it is seen at, the
 * way it gets there and the place. TypeScript lets the type show fewer parameters than the function takes, and JavaScript gives the
 * function what the place gives. Each program that has the function is refused or gives Node's value in Lean: an entry that assumes
 * something of the function is no excuse there. One whose function comes from outside has an entry that says how many arguments are
 * given and how many the type shows, or gives no more than that.
 *
 * A place of one program can be a reason to refuse another one, which would hide a fault of that one: each is a project of its own.
 *
 * Nothing here knows a rule of the front end: the number of arguments is counted in Node, where the function is wrapped in one that
 * counts them. */

type Param = "number" | "string"
/** `order` is the answer of a comparison, `index` a text that is an array index. */
type Result = "number" | "string" | "boolean" | "void" | "number[]" | "order" | "index"
const typeOf = (r: Result): string => (r === "order" ? "number" : r === "index" ? "string" : r)

/** What the function takes: its parameters, a number that tells how many arguments came, and the comparison of the second one with the
 * first, 0 where none came. */
interface Shape {
  readonly name: string
  readonly params: (p: Param) => string
  readonly tells: (p: Param) => string
  readonly order: string
}

const SHAPES: readonly Shape[] = [
  { name: "rest", params: (p) => `...xs: readonly ${p}[]`, tells: () => "xs.length", order: "(xs[1] ?? xs[0] ?? 0) - (xs[0] ?? 0)" },
  { name: "tail", params: (p) => `a: ${p}, ...xs: readonly ${p}[]`, tells: () => "xs.length + 1", order: "(xs[0] ?? a) - a" },
  { name: "default", params: (p) => `a: ${p}, i: ${p} = ${p === "number" ? "-1" : '"-"'}`, tells: (p) => (p === "number" ? "(i === -1 ? 1 : i + 10)" : '(i === "-" ? 1 : 2)'), order: "(i === -1 ? a : i) - a" },
  { name: "optional", params: (p) => `a: ${p}, i?: ${p}`, tells: (p) => `(i === undefined ? 1 : ${p === "number" ? "i + 10" : "2"})`, order: "(i === undefined ? a : i) - a" },
  { name: "two", params: (p) => `a: ${p}, b: ${p}`, tells: (p) => (p === "number" ? "a + b * 10" : "(a === b ? 2 : 3)"), order: "b - a" },
]

const BODIES: Readonly<Record<Exclude<Result, "order">, (n: string) => string>> = {
  number: (n) => n,
  string: (n) => `\`n\${${n}}\``,
  index: (n) => `\`\${20 - (${n})}\``,
  boolean: (n) => `${n} > 1`,
  "number[]": (n) => `[${n}]`,
  void: (n) => `{ if (${n} > 1) throw new Error("more") }`,
}
const KNOWN: Readonly<Record<Result, string>> = { number: "0", string: '"k"', index: '"7"', boolean: "false", "number[]": "[0]", order: "0", void: "{ }" }

/** The types that a function is seen at, or that bound the parameter it is seen at. `shows`: how many arguments a caller sees. */
const SEEN = {
  one: { shows: 1, type: (p: Param, r: Result) => `(a: ${p}) => ${typeOf(r)}` },
  two: { shows: 2, type: (p: Param, r: Result) => `(a: ${p}, b: ${p}) => ${typeOf(r)}` },
  rest: { shows: Infinity, type: (p: Param, r: Result) => `(...a: readonly ${p}[]) => ${typeOf(r)}` },
  optional: { shows: 2, type: (p: Param, r: Result) => `(a: ${p}, b?: ${p}) => ${typeOf(r)}` },
} as const
type Seen = keyof typeof SEEN
const SEEN_AT = Object.keys(SEEN) as Seen[]

/** The place that calls the function `e`. `member`: the row of the catalogue it stands for. */
interface Site {
  readonly name: string
  readonly param: Param
  readonly result: Result
  readonly gives: string
  readonly calls: (e: string) => string
  readonly member?: string
}

const LIST = "readonly number[]"
const call = (name: string, args: string): Site => ({ name, param: "number", result: "number", gives: "number", calls: (e) => `return ${e}(${args})` })
const member = (of: string, result: Result, gives: string, calls: (e: string) => string, variant = ""): Site => ({ name: `${of}${variant}`, param: "number", result, gives, calls: (e) => `return ${calls(e)}`, member: of })
const each = (of: string, on: string): Site => ({ name: of, param: "number", result: "void", gives: "number", calls: (e) => `${on}.forEach(${e}); return 0`, member: of })
const text = (of: string): Site => ({ name: `String.${of}`, param: "string", result: "string", gives: "string", calls: (e) => `return "ab".${of}("a", ${e})` })

/** `xs` is the list `[5, 6]`, a parameter of each function of the program: one that a library function makes could be written to by the
 * function it is handed to, which is another reason to refuse. */
export const SITES: readonly Site[] = [
  call("call of one", "3"),
  call("call of two", "3, 4"),
  call("call of a spread", "...xs"),
  call("call of one and a spread", "3, ...xs"),
  member("Array.map", "number", LIST, (e) => `xs.map(${e})`),
  member("Array.map", "number", LIST, (e) => `[...xs].map(${e})`, " of a copy"),
  member("Array.flatMap", "number[]", LIST, (e) => `xs.flatMap(${e})`),
  member("Array.filter", "boolean", LIST, (e) => `xs.filter(${e})`),
  member("Array.find", "boolean", "number", (e) => `xs.find(${e}) ?? -1`),
  member("Array.findLast", "boolean", "number", (e) => `xs.findLast(${e}) ?? -1`),
  member("Array.findIndex", "boolean", "number", (e) => `xs.findIndex(${e})`),
  member("Array.findLastIndex", "boolean", "number", (e) => `xs.findLastIndex(${e})`),
  member("Array.some", "boolean", "boolean", (e) => `xs.some(${e})`),
  member("Array.every", "boolean", "boolean", (e) => `xs.every(${e})`),
  each("Array.forEach", "xs"),
  member("Array.reduce", "number", "number", (e) => `xs.reduce(${e}, 0)`),
  member("Array.reduce", "number", "number", (e) => `xs.reduce(${e})`, " with no first value"),
  member("Array.reduceRight", "number", "number", (e) => `xs.reduceRight(${e}, 0)`),
  member("Array.sort", "order", LIST, (e) => `[...xs].sort(${e})`),
  member("Array.toSorted", "order", LIST, (e) => `xs.toSorted(${e})`),
  member("Array.from", "number", LIST, (e) => `Array.from(xs, ${e})`),
  member("Array.from", "number", LIST, (e) => `Array.from(new Set(xs), ${e})`, " of a set"),
  each("Map.forEach", "new Map([[5, 6]])"),
  each("Set.forEach", "new Set(xs)"),
  member("Map.groupBy", "number", "boolean", (e) => `Map.groupBy(xs, ${e}).has(1)`),
  member("Object.groupBy", "string", "number", (e) => `Object.keys(Object.groupBy(xs, ${e})).length`),
  member("Uint8Array.map", "number", "number", (e) => `new Uint8Array([5, 6]).map(${e}).length`),
  text("replace"),
  text("replaceAll"),
]

/** What a program gives where it finds no function. An error that it throws would be a reason to refuse it. */
const NONE: Readonly<Record<string, string>> = { number: "0", string: '""', boolean: "false", [LIST]: "[]" }

/** The way the function gets to the place. `fn` is the function, `at` the type it is seen at, `known` one that takes what every type
 * shows; `use` calls it. `lib`: a line of the other module. */
interface Way {
  readonly name: string
  readonly write: (o: { readonly fn: string; readonly at: string; readonly known: string; readonly gives: string; readonly use: (e: string) => string }) => { readonly before?: string; readonly body: string; readonly lib?: string }
}

export const WAYS: readonly Way[] = [
  { name: "direct", write: ({ fn, use }) => ({ body: use(fn) }) },
  { name: "local", write: ({ fn, at, use }) => ({ body: `const g: ${at} = ${fn}; ${use("g")}` }) },
  { name: "constant", write: ({ fn, at, use }) => ({ before: `const c: ${at} = ${fn};`, body: use(`c`) }) },
  { name: "parameter", write: ({ fn, at, gives, use }) => ({ before: `function q(g: ${at}, xs: ${LIST}): ${gives} { ${use("g")} }`, body: `return q(${fn}, xs)` }) },
  { name: "field", write: ({ fn, at, use }) => ({ body: `const o: { readonly f: ${at} } = { f: ${fn} }; ${use("o.f")}` }) },
  { name: "read of a field", write: ({ fn, at, use }) => ({ body: `const o: { readonly f: ${at} } = { f: ${fn} }; const g = o.f; ${use("g")}` }) },
  { name: "item", write: ({ fn, at, gives, use }) => ({ body: `const l: readonly (${at})[] = [${fn}]; const g = l[0]; if (g === undefined) return ${NONE[gives]}; ${use("g")}` }) },
  { name: "choice", write: ({ fn, at, known, gives, use }) => ({ before: `function q(n: number, xs: ${LIST}): ${gives} { const g: ${at} = n > 0 ? ${fn} : ${known}; ${use("g")} }`, body: `return q(1, xs)` }) },
  { name: "fallback", write: ({ fn, at, known, gives, use }) => ({ before: `function q(u: (${at}) | undefined, xs: ${LIST}): ${gives} { const g: ${at} = u ?? ${known}; ${use("g")} }`, body: `return q(${fn}, xs)` }) },
  { name: "choice at the place", write: ({ fn, at, known, gives, use }) => ({ before: `function q(g: ${at}, n: number, xs: ${LIST}): ${gives} { ${use(`(n > 0 ? g : ${known})`)} }`, body: `return q(${fn}, 1, xs)` }) },
  { name: "fallback at the place", write: ({ fn, at, known, gives, use }) => ({ before: `function q(u: (${at}) | undefined, xs: ${LIST}): ${gives} { ${use(`(u ?? ${known})`)} }`, body: `return q(${fn}, xs)` }) },
  { name: "returned", write: ({ fn, at, use }) => ({ before: `function m(): ${at} { return ${fn} }`, body: `const g = m(); ${use("g")}` }) },
  { name: "closure", write: ({ fn, at, gives, use }) => ({ body: `const g: ${at} = ${fn}; const k = (): ${gives} => { ${use("g")} }; return k()` }) },
  { name: "import", write: ({ fn, at, use }) => ({ lib: `export const c: ${at} = ${fn}`, body: use(`c`) }) },
  { name: "generic", write: ({ fn, at, use }) => ({ body: `const g = same<${at}>(${fn}); ${use("g")}` }) },
]

/** The function comes from a caller that the program does not show: `p` takes it. */
const OUTSIDE = "outside"

export interface Combination {
  readonly shape: Shape
  readonly seen: Seen
  /** The bound of the type parameter that the place sees the function at; `undefined`: the place sees it at `seen`. */
  readonly bound: Seen | undefined
  readonly way: Way | undefined
  readonly site: Site
}

export const nameOf = ({ shape, seen, bound, way, site }: Combination): string => `${shape.name} at ${seen}${bound === undefined ? "" : ` in F extends ${bound}`}, ${way?.name ?? OUTSIDE}, ${site.name}`

/** The whole product; the programs that TypeScript refuses are still in it. */
export const COMBINATIONS: readonly Combination[] = SHAPES.flatMap((shape) =>
  SEEN_AT.flatMap((seen) => [undefined, ...SEEN_AT].flatMap((bound) => [...WAYS, undefined].flatMap((way) => SITES.map((site) => ({ shape, seen, bound, way, site }))))),
)

/** `Object.keys` of groups whose keys are array indices, which JavaScript lists first and in rising order: each function at a type that shows both
 * arguments. Beside the product, whose sample they do not change. */
export const INDEX_KEYS: readonly Combination[] = SHAPES.map((shape) => ({
  shape,
  seen: "two",
  bound: undefined,
  way: WAYS.find((way) => way.name === "local"),
  site: { name: "Object.groupBy, index keys", param: "number", result: "index", gives: "readonly string[]", calls: (e) => `return Object.keys(Object.groupBy(xs, ${e}))` },
}))

/** Checks projects, each in a directory of its own, below one that it removes. */
async function inProject<T>(use: (check: (files: Readonly<Record<string, string>>) => ReturnType<typeof extractTypeValid>) => Promise<T>): Promise<T> {
  const root = mkdtempSync(join(tmpdir(), "hidden-arguments-"))
  const options = { strict: true, noUncheckedIndexedAccess: true, exactOptionalPropertyTypes: true, noEmit: true, allowImportingTsExtensions: true, module: "nodenext", moduleResolution: "nodenext", target: "esnext", lib: ["esnext"], skipLibCheck: true, types: [] }
  try {
    let made = 0
    return await use((files) => {
      const dir = join(root, String(made++))
      mkdirSync(dir)
      for (const [name, written] of Object.entries(files)) writeFileSync(join(dir, name), written)
      writeFileSync(join(dir, "tsconfig.json"), JSON.stringify({ compilerOptions: options, files: Object.keys(files) }))
      return extractTypeValid(join(dir, "tsconfig.json"), { repoRoot: dir })
    })
  } finally {
    rmSync(root, { recursive: true, force: true })
  }
}

/** The combinations that TypeScript takes. It is asked of each pair of the parts: may the function stand at the type, does the type
 * satisfy the bound, may the place call the bound? `#` is the number of the line. */
export async function wellTyped(): Promise<readonly Combination[]> {
  const lines = new Map<string, string>()
  const partsOf = ({ shape, seen, bound, way, site }: Combination): readonly string[] => {
    const type = (of: Seen): string => SEEN[of].type(site.param, site.result)
    const parts = [`const v#: ${type(seen)} = ${functionOf(shape, site)}`, `function f#(f: ${type(seen)}, xs: ${LIST}): ${site.gives} { ${site.calls("f")} }`]
    // A function that is written at the place has its own type there.
    if (bound === undefined && way?.name === "direct") return [...parts, `function f#(xs: ${LIST}): ${site.gives} { ${site.calls(functionOf(shape, site))} }`]
    return bound === undefined ? parts : [parts[0]!, `function f#<F extends ${type(bound)}>(f: F, xs: ${LIST}): ${site.gives} { ${site.calls("f")} }; type T# = B<${type(seen)}, ${type(bound)}>`]
  }
  for (const part of COMBINATIONS.flatMap(partsOf)) if (!lines.has(part)) lines.set(part, part.replaceAll("#", String(lines.size)))
  const wrong = await inProject(async (check) => {
    try {
      await check({ "parts.ts": ["export type B<T extends U, U> = T", ...lines.values()].join("\n") })
      return new Set<string>()
    } catch (error) {
      if (!(error instanceof ProjectErrors)) throw error
      const parts = [...lines.keys()]
      return new Set(error.errors.map((e) => parts[e.span.line - 2]!))
    }
  })
  return COMBINATIONS.filter((of) => !partsOf(of).some((part) => wrong.has(part)))
}

/** One program of about a third of the pairs of a type with its bound and a place, and of the bounds and places whose function comes from outside, by a fixed seed (mulberry32). */
export function sampleOf(all: readonly Combination[], seed: number): readonly Combination[] {
  const random = fractions(seed)
  const pairs = Map.groupBy(all, ({ seen, bound, way, site }) => `${way === undefined ? OUTSIDE : seen} ${bound} ${site.name}`)
  return [...pairs.values()].filter(() => random() < 1 / 3).map((of) => of[Math.floor(random() * of.length)]!)
}

const functionOf = (shape: Shape, { param, result }: Site): string => `((${shape.params(param)}): ${typeOf(result)} => ${result === "order" ? shape.order : BODIES[result](shape.tells(param))})`

/** A program, and the same for Node, where the function counts its arguments. */
interface Program {
  readonly files: Readonly<Record<string, string>>
  readonly counted: string
}

const LIB = "export function same<X>(x: X): X { return x }"

function programOf({ shape, seen, bound, way, site }: Combination): Program {
  const { param, result, gives } = site
  const at = SEEN[seen].type(param, result)
  const fn = functionOf(shape, site)
  const known = `((a: ${param}): ${typeOf(result)} => ${KNOWN[result]})`
  const write = (hidden: string): { readonly text: string; readonly lib: string } => {
    const app = bound === undefined ? "" : `export function app<F extends ${SEEN[bound].type(param, result)}>(f: F, xs: ${LIST}): ${gives} { ${site.calls("f")} }\n`
    const use = bound === undefined ? site.calls : (e: string) => `return app<${at}>(${e}, xs)`
    if (way === undefined) return { text: `${app}export function p(g: ${at}, xs: ${LIST}): ${gives} { ${use("g")} }`, lib: "" }
    const { before, body, lib } = way.write({ fn: hidden, at, known, gives, use })
    return { text: `${app}${before === undefined ? "" : `${before}\n`}export function p(xs: ${LIST}): ${gives} { ${body} }`, lib: way.name === "generic" ? LIB : lib ?? "" }
  }
  const counted = write(`counts(${fn})`)
  const { text: input, lib } = write(fn)
  const imported = ["same", "c"].filter((name) => new RegExp(` ${name}[<:]`).test(lib))
  return {
    files: imported.length === 0 ? { "input.ts": input } : { "lib.ts": lib, "input.ts": `import { ${imported.join(", ")} } from "./lib.ts"\n${input}` },
    counted: `${counted.lib}\n${counted.text}\nreturn ${way === undefined ? `(xs) => p(counts(${fn}), xs)` : "p"}`,
  }
}

/* ---------------- Node ---------------- */

/** The types of Node that the repository has do not know it yet. */
const { stripTypeScriptTypes } = nodeModule as unknown as { readonly stripTypeScriptTypes: (code: string) => string }

interface Ran {
  /** The value as JSON, or that it throws. */
  readonly shown: string
  /** The most arguments that a call gave the function. */
  readonly given: number
}

const THROWS = "throws"

function inNode({ counted }: Program): Ran {
  let given = 0
  const counts = (f: (...args: readonly unknown[]) => unknown) => (...args: readonly unknown[]): unknown => {
    given = Math.max(given, args.length)
    return f(...args)
  }
  const code = stripTypeScriptTypes(`function program() { ${counted.replaceAll("export ", "")} }`)
  const run = (new Function("counts", `${code}\nreturn program()`) as (c: typeof counts) => (xs: readonly number[]) => unknown)(counts)
  const shown = ((): string => {
    try {
      return JSON.stringify(run([5, 6]))
    } catch (error) {
      if (error instanceof Error && error.message === "more") return THROWS
      throw error
    }
  })()
  return { shown, given }
}

/* ---------------- Lean ---------------- */

/** The members as JavaScript runs them on `xs`. Lean gives the callback what its type shows, `calls`. */
const DEFINED: readonly (readonly [RegExp, (calls: (...args: readonly string[]) => string, operands: number) => string])[] = [
  [/_(?:Readonly)?Array_prototype_map_/, (f) => `p0.zipIdx.mapM fun x => ${f("x.1", ".int x.2", "p0")}`],
  [/_ArrayConstructor_from_/, (f) => `(items p0).zipIdx.mapM fun x => ${f("x.1", ".int x.2")}`],
  [/_prototype_flatMap_/, (f) => `do return (← p0.zipIdx.mapM fun x => ${f("x.1", ".int x.2", "p0")}).flatten`],
  [/_prototype_filter_/, (f) => `do return (← p0.zipIdx.mapM fun x => do return if ← ${f("x.1", ".int x.2", "p0")} then [x.1] else []).flatten`],
  [/_prototype_find_/, (f) => `do return (← p0.zipIdx.findM? fun x => ${f("x.1", ".int x.2", "p0")}).map (·.1)`],
  [/_prototype_findLast_/, (f) => `do return (← p0.zipIdx.reverse.findM? fun x => ${f("x.1", ".int x.2", "p0")}).map (·.1)`],
  [/_prototype_findIndex_/, (f) => `do return ((← p0.zipIdx.findM? fun x => ${f("x.1", ".int x.2", "p0")}).map fun x => .int x.2).getD (.int (-1))`],
  [/_prototype_findLastIndex_/, (f) => `do return ((← p0.zipIdx.reverse.findM? fun x => ${f("x.1", ".int x.2", "p0")}).map fun x => .int x.2).getD (.int (-1))`],
  [/_prototype_some_/, (f) => `p0.zipIdx.anyM fun x => ${f("x.1", ".int x.2", "p0")}`],
  [/_prototype_every_/, (f) => `p0.zipIdx.allM fun x => ${f("x.1", ".int x.2", "p0")}`],
  // What the callback gives is dropped, a `void` or not.
  [/_(?:Readonly)?Array_prototype_forEach_/, (f) => `p0.zipIdx.forM fun x => do let _ ← ${f("x.1", ".int x.2", "p0")}; return ()`],
  [/_Set_prototype_forEach_/, (f) => `(items p0).forM fun x => do let _ ← ${f("x", "x", "p0")}; return ()`],
  [/_Map_prototype_forEach_/, (f) => `do let _ ← ${f(".int 6", ".int 5", "p0")}; return ()`],
  [/_prototype_reduce_/, (f, n) => (n === 3 ? `p0.zipIdx.foldlM (fun s x => ${f("s", "x.1", ".int x.2", "p0")}) p2` : `(p0.zipIdx.drop 1).foldlM (fun s x => ${f("s", "x.1", ".int x.2", "p0")}) (p0.headD (.int 0))`)],
  [/_prototype_reduceRight_/, (f) => `p0.zipIdx.reverse.foldlM (fun s x => ${f("s", "x.1", ".int x.2", "p0")}) p2`],
  [/_MapConstructor_groupBy_/, (f) => `do return (← p0.zipIdx.foldlM (fun (m : JsMap (List JsNum)) x => do let k := JsKey.num (← ${f("x.1", ".int x.2")}); return m.set k ((m.get k).getD [] ++ [x.1])) JsMap.empty)`],
  // Its type is a `Partial`, so each list is an `Option`. `fromEntries` puts the keys that are array indices first, in rising order.
  [/_ObjectConstructor_groupBy_/, (f) => `do return JsMap.fromEntries (← p0.zipIdx.foldlM (fun (m : JsMap (Option (List JsNum))) x => do let k := JsKey.str (← ${f("x.1", ".int x.2")}); return m.set k (some ((m.get k).join.getD [] ++ [x.1]))) JsMap.empty).ownEntries`],
  // A list of two is compared once, the second with the first.
  [/_prototype_(?:sort|toSorted)_/, (f) => `do return if (← ${f(".int 6", ".int 5")}) = .int (-1) then p0.reverse else p0`],
  [/_String_prototype_replace(?:All)?_/, (f) => `do return (← ${f("p1")}) ++ TsLean.JsString.ofString "b"`],
]

/** How many parameters the callback of an external takes, from the line that declares it. */
const callbackOf = (line: string): { readonly name: string; readonly arity: number } | undefined => {
  const m = /\((p\d) : \(((?:[^()]|\([^()]*\))*) → TsLean\.JsResult/.exec(line)
  return m === null ? undefined : { name: m[1]!, arity: m[2]!.split(" → ").length }
}

/** `External.lean` with a definition of each member that calls a function. */
function definedExternals(written: string): string {
  return written.split("\n").filter((line) => !line.startsWith("import ") && line !== "open TsLean").map((line) => {
    if (!line.startsWith("opaque ")) return line
    const name = /^opaque (\S+)/.exec(line)![1]!
    if (/_Map_prototype_has_/.test(name)) return `${line.replace(/^opaque/, "def")} := p0.hasM (.num p1)`
    const callback = callbackOf(line)
    const define = DEFINED.find(([member]) => member.test(name))?.[1]
    if (define === undefined || callback === undefined) return line
    const { name: f, arity } = callback
    return `${line.replace(/^opaque/, "def")} := ${define((...args) => `${f} ${args.slice(0, arity).map((a) => `(${a})`).join(" ")}`, [...line.matchAll(/\(p\d : /g)].length)}`
  }).join("\n")
}

const PRELUDE = `import TsLean
open TsLean
class Items (α : Type) where items : α → List JsNum
export Items (items)
instance : Items (List JsNum) := ⟨id⟩
instance : Items JsSet := ⟨fun _ => [.int 5, .int 6]⟩
class Shown (α : Type) where shown : α → String
export Shown (shown)
instance : Shown JsNum := ⟨fun n => match n with | .int i => toString i | _ => "null"⟩
instance : Shown Bool := ⟨toString⟩
instance : Shown JsString := ⟨fun s => match s.toString? with | some t => t.quote | none => "?"⟩
instance {α} [Shown α] : Shown (List α) := ⟨fun xs => "[" ++ ",".intercalate (xs.map shown) ++ "]"⟩
def said {α} [Shown α] (r : JsResult TslValue α) : String := match TsLean.run r with | some (.ok a) => shown a | some _ => "${THROWS}" | none => "no value"`

/** The whole program as a part of one Lean text, in a namespace of its own, and the line that evaluates it. */
function leanOf(translation: ReturnType<typeof translate>, p: string, key: string): string {
  const { root, files } = translation
  const plain = (written: string): string => written.split("\n").filter((line) => !line.startsWith("import ") && line !== "open TsLean").join("\n")
  const modules = [...translation.modules.values()].sort((a, b) => a.imports.length - b.imports.length)
  const parts = [files[`${root}/Shapes.lean`] ?? "", definedExternals(files[`${root}/External.lean`] ?? ""), ...modules.map((m) => files[m.file]!)]
  return [`namespace P${key}`, ...parts.map(plain), `#eval IO.println ("ROW ${key} " ++ said (${p} [.int 5, .int 6]))`, `end P${key}`].join("\n")
}

/* ---------------- the verdict ---------------- */

export type Verdict = "refused" | "Node's value" | "nothing hidden" | "stated" | "wrong"

export interface Judged {
  readonly name: string
  readonly program: string
  readonly verdict: Verdict
  /** The code of the refusal, or what Node and Lean give and the entries say. */
  readonly why: string
}

/** Does an entry say in its words that `given` arguments are given, or a number that is not known, and that the type shows `shows`? A
 * function that lands at another type may be given as many as that one shows. */
function states(note: string, given: number, shows: number): boolean {
  const count = `${shows} parameter${shows === 1 ? "" : "s"}`
  const gives = /(?:the call|is called here) (?:gives|with) (\d+)/
  const [, exact] = gives.exec(note) ?? []
  const [, slot] = /stands where a type shows (\d+|a rest) parameter/.exec(note) ?? []
  const enough = exact !== undefined ? Number(exact) === given : slot !== undefined ? slot === "a rest" || Number(slot) >= given : /may give more/.test(note)
  return enough && note.includes(`shows ${count}`)
}

/** Judges the programs, all accepted ones in one run of Lean. */
export async function judged(all: readonly Combination[]): Promise<readonly Judged[]> {
  const pending: { readonly of: Combination; readonly program: Program; readonly node: Ran; readonly notes: readonly string[]; readonly key: number; readonly text: string }[] = []
  const out: Judged[] = []
  await inProject(async (check) => {
    const left = [...all.entries()]
    // The checker is a process of its own, which this one waits for: four at a time.
    const lane = async (): Promise<void> => {
      for (let next = left.shift(); next !== undefined; next = left.shift()) await one(...next)
    }
    const one = async (i: number, of: Combination): Promise<void> => {
      const program = programOf(of)
      const push = (verdict: Verdict, why: string): void => void out.push({ name: nameOf(of), program: Object.values(program.files).join("\n"), verdict, why })
      const node = inNode(program)
      const { program: tsir } = await check(program.files)
      const translation = translate(tsir.modules)
      const p = [...translation.declarations.values()].find((d) => d.id === "v:input.ts#p")
      const codes = [...tsir.diagnostics.map((d) => `${d.code} ${d.message}`), ...[...translation.declarations.values()].flatMap((d) => (d.status === "refused" ? [`${d.code} ${d.detail}`] : []))]
      if (p?.status !== "emitted") {
        if (codes.length === 0) throw new Error(`${nameOf(of)} is neither emitted nor refused`)
        push("refused", codes[0]!)
        return
      }
      const notes = tsir.modules.flatMap((m) => m.assumptions).filter((a) => a.id.startsWith("a:function-input.")).map((a) => a.note)
      if (of.way !== undefined) {
        pending.push({ of, program, node, notes, key: i, text: leanOf(translation, p.lean, String(i)) })
        return
      }
      const shows = SEEN[of.seen].shows
      const why = `Node gives ${node.given}, the type shows ${shows}. ${notes.join(" / ")}`
      push(node.given <= shows ? "nothing hidden" : notes.some((note) => states(note, node.given, shows)) ? "stated" : "wrong", why)
    }
    await Promise.all([lane(), lane(), lane(), lane()])
  })
  if (pending.length === 0) return out
  // The order in which they end is no part of the text, which is run once for one text.
  const texts = pending.sort((a, b) => a.key - b.key).map(({ text }) => text)
  const { output } = await lean(`${PRELUDE}\n${texts.join("\n")}\n`, { name: "HiddenArguments", runTimeoutMs: 600_000 })
  const said = new Map([...output.matchAll(/ROW (\d+) (.*)/g)].map((m) => [m[1]!, m[2]!]))
  for (const { of, program, node, notes, key } of pending) {
    const answer = said.get(String(key))
    const why = `Node ${node.shown}, given ${node.given}. Lean ${answer ?? "gives no answer"}. ${notes.join(" / ")}`
    out.push({ name: nameOf(of), program: Object.values(program.files).join("\n"), verdict: answer === node.shown ? "Node's value" : "wrong", why })
  }
  if (said.size !== pending.length) throw new Error(`${pending.length - said.size} programs have no answer:\n${output.split("\n").filter((l) => l.includes("error")).slice(0, 10).join("\n")}`)
  return out
}
