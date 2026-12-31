import { cpSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { createRequire } from "node:module"
import { dirname, join } from "node:path"
import { pathToFileURL } from "node:url"
import fc from "fast-check"
import { exportNameOf, programTypeTable, valueCodec } from "@ts-lean/tsir"
import type { TsirFunction, TsirModule, TsirType } from "@ts-lean/tsir"
import { arbitraryFor } from "../../../drt/src/arbitrary.ts"
import { openTsRunner, type TsCall, type TsOutcome } from "../../../drt/src/tsrunner.ts"
import { type Translation, translate } from "../../src/translation.ts"
import { type ClassFields, classReader } from "./throw-free-classes.ts"
import { HEADER, REPO, lean } from "./lean-probe.ts"
import { exists } from "./recorded-program.ts"
import { type Given, type Recorded, type Rows, askedOf, callerOf, givenOf, outcomeOf, threwTest } from "./throw-free-given.ts"
import { type Edit, NotAnswered, RUNS, type Site, edited, kindPrinter, libraryOf } from "./throw-free-library.ts"
import { resultsOf } from "./throw-free-results.ts"
import { NotOfItsType } from "./scalar-terms.ts"
import { LATER, valuePrinter } from "./value-printer.ts"

/** Each way the model can stop, by its name (T-P6-528): any of them is one here, and Lean refuses the match when there is one more. */
const STOPS = ["unsafeNumber", "nonIntegral", "unsupported"]
const ANY_STOP = STOPS.map((name) => `some (.error (.model .${name}))`).join(" | ")
/** Each by its name, for {@link RUNS}. */
const NAMED_STOPS = STOPS.map((name) => `some (.error (.model .${name})) => "${["nonIntegral", "unsafeNumber"].includes(name) ? name : "model"}"`).join(" | ")

/** The functions that say they throw nothing (`throws: null`), run in Node and in Lean on values made from the types of their parameters
 * (T-P6-573).
 *
 * A `!`, a cast or a type predicate that is wrong makes such a function throw in Node. That is no false claim as long as Lean fails in the model
 * for the same call and gives no value: nothing is stated about such a call. */

export interface Options {
  readonly seed: number
  readonly cases: number
  /** Whether a function that runs out of time at every call is run once more with a longer limit: on a loaded machine the first says nothing. */
  readonly patient?: (id: string) => boolean
  /** The first limit of a call in Node and the longer one, in milliseconds. */
  readonly limits?: readonly [first: number, longer: number]
}

/** How a function was compared, or why not. */
export type How =
  /** Lean gives the value of Node, or fails in the model. */
  | { readonly k: "value" }
  /** Only whether it throws: the result holds what no comparison reads (`NO_VALUE`) or has no copy, or a library call of the function cannot be answered in Lean. */
  | { readonly k: "throw alone"; readonly why: string }
  | { readonly k: "not compared"; readonly why: string }

export interface Compared {
  readonly id: string
  readonly how: How
  /** The object of the member was made by filling its fields, and not by `new`. */
  readonly filled?: true
  /** Calls after which Lean had the value of Node; calls for which Lean failed in the model. */
  readonly same: number
  /** The calls that it makes of the library and of functions that it is given, compared with their arguments and in their order. */
  readonly calls?: number
  readonly stopped: number
  /** Calls that throw nothing in Node and nothing in Lean, whose values are not compared. */
  readonly quiet: number
  /** Calls that throw nothing in Node, or what a function that they are given throws, where Lean is not asked. */
  readonly ran: number
  /** Calls that end at the greatest size of a text in Node: every result assumes that none does (`a:realm`), and Lean goes on. */
  readonly tooLarge: number
  /** Calls that Node does not answer, by the reason. The other calls of the function are compared all the same. */
  readonly unanswered: Readonly<Record<string, number>>
  /** Each call that shows a false claim or another value. Nothing excuses one. */
  readonly faults: readonly string[]
  /** Each call that throws in Node where Lean cannot be asked whether the model fails first. */
  readonly unasked: readonly string[]
}

/** The groups of the count. "fields filled": a member of a class without code that gives its fields a value ({@link makers}), by value or for the
 * throw alone; no `new` made its object. A function for which the model fails at every call is compared, but nothing was seen of it: neither a value nor a call
 * that ends without a throw. */
export type Group = "value" | "fields filled" | "never a value" | "throw alone" | "not compared"
const sawNothing = (row: Pick<Compared, "same" | "quiet" | "ran" | "unasked">): boolean => row.same + row.quiet + row.ran + row.unasked.length === 0
export const groupOf = (row: Compared): Group => (row.how.k === "not compared" ? row.how.k : sawNothing(row) ? "never a value" : row.filled === true ? "fields filled" : row.how.k)

export const UNASKED = "throws in Node, and Lean cannot be asked"
/** A call that ends the stack on one machine can end by the clock on a slower one. */
const WITHOUT_END = "Node: does not end"

/** `new Array(-1)` says the same as a list that grew too long, so only `not-compared.json` can say which it is, function by function. */
export const LIST_LIMIT = "Node: a call ends with \"Invalid array length\""
export const TEXT_LIMIT = "Node: each call ends at the greatest size of a text"

/** What was not seen of a function and needs its place in `not-compared.json`. Beside calls that are compared only one that does not end needs none.
 * A type without a value that can be written down needs none either. */
export function reasonsOf(row: Compared): readonly string[] {
  const reasons = [...(row.unasked.length > 0 ? [UNASKED] : []), ...Object.keys(row.unanswered).filter((why) => why !== WITHOUT_END)]
  return reasons.length === 0 && row.how.k === "not compared" && row.how.why.startsWith("Node: ") ? [row.how.why] : reasons
}

export interface Judged {
  /** What is wrong, a line for each: every fault, and a reason that the list does not have for this function. */
  readonly wrong: readonly string[]
  /** The list has the function, and nothing is left to excuse. */
  readonly gone: boolean
}

/** `listed` is what the list says of the function. It excuses that reason and nothing else. */
export function judge(row: Compared, listed: string | undefined): Judged {
  const reasons = reasonsOf(row)
  const [first] = row.unasked
  return {
    wrong: [...row.faults, ...reasons.filter((reason) => reason !== listed).map((reason) => `${row.id}: ${reason}; the list ${listed === undefined ? "does not have it" : `says: ${listed}`}${reason === UNASKED ? `. The first call: ${first}` : ""}`)],
    gone: listed !== undefined && reasons.length === 0,
  }
}

/** Whether `why` can change with the load of the machine, so that a function which ended once can stay on the list. */
export const dependsOnTheLoad = (why: string): boolean => [WITHOUT_END, LIST_LIMIT, TEXT_LIMIT].includes(why)

export const NOT_COMPARED = "packages/translate/test/fixtures/throw-free-compared/not-compared.json"
export const notCompared = (): Readonly<Record<string, string>> => JSON.parse(readFileSync(join(REPO, NOT_COMPARED), "utf8")) as Record<string, string>

/** The term, or `undefined` for a value that is not of its type. */
function whole(print: () => string): string | undefined {
  try {
    return print()
  } catch (error) {
    if (error instanceof NotOfItsType) return undefined
    throw error
  }
}

/** The functions of a module that can be called from outside, are emitted, and say that they throw nothing. */
export const throwFree = (m: TsirModule, translation: Translation): readonly TsirFunction[] =>
  m.functions.filter((fn) => fn.throws === null && fn.exported && !fn.name.includes("__") && translation.declarations.get(fn.id)?.status === "emitted")

/** The parameters that the arguments of a call are for. */
const paramsOf = (fn: TsirFunction, made: MadeBy | undefined): TsirFunction["params"] => (made?.maker === undefined ? fn.params : [...made.maker.params, ...fn.params.slice(1)])

/** How the text names a library function without a body. */
const OPAQUE = ".External.ext_"
const BODILESS = "it reaches a library function without a body"
const escaped = (name: string): string => name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
/** Functions that call each other stand in a `mutual` block, which indents them. */
const DEFINITION = "^(?: {2})?(?:partial |noncomputable |private )*"

/** What the emitted text says of a definition: where it stands, whether it reads the clock, which definitions it reaches, itself among them, and
 * whether one of them calls a library function without a body. A definition that is not found counts as one that does. */
function emittedText(translation: Translation, modules: readonly TsirModule[]): { readonly readsClock: (lean: string) => boolean; readonly reached: (lean: string) => ReadonlySet<string>; readonly reachesOpaque: (lean: string) => boolean; readonly definitionOf: (id: string) => { readonly file: string; readonly at: number; readonly end: number } | undefined } {
  const bodies = new Map<string, string>()
  const places = new Map<string, { readonly file: string; readonly at: number; readonly end: number }>()
  for (const m of modules) {
    const { file, lean } = translation.modules.get(m.path)!
    const text = translation.files[file]!
    for (const d of [...m.functions, ...m.constants]) {
      const entry = translation.declarations.get(d.id)
      if (entry?.status !== "emitted") continue
      const at = text.search(new RegExp(`${DEFINITION}def ${escaped(entry.lean.slice(lean.length + 1))}[ \\n:{(]`, "m"))
      const rest = text.slice(at + 4)
      const end = rest.search(new RegExp(`${DEFINITION}(?:def|theorem|end|structure|inductive|abbrev|mutual) `, "m"))
      bodies.set(entry.lean, at < 0 ? OPAQUE : text.slice(at, end < 0 ? undefined : at + 4 + end))
      if (at >= 0) places.set(d.id, { file, at, end: end < 0 ? text.length : at + 4 + end })
    }
  }
  const named = new Map([...bodies.keys()].map((name) => [name, new RegExp(`${escaped(name)}(?![\\w.])`)] as const))
  const callees = new Map<string, readonly string[]>()
  const calleesOf = (name: string): readonly string[] => {
    const had = callees.get(name)
    if (had !== undefined) return had
    const body = bodies.get(name) ?? ""
    const own = [...named].flatMap(([other, says]) => (other !== name && body.includes(other) && says.test(body) ? [other] : []))
    callees.set(name, own)
    return own
  }
  /** From each definition anew: what one of a circle reaches is known only when the whole circle has been walked. */
  const known = new Map<string, ReadonlySet<string>>()
  const reached = (name: string): ReadonlySet<string> => {
    const had = known.get(name)
    if (had !== undefined) return had
    const all = new Set([name])
    for (const each of all) for (const other of calleesOf(each)) all.add(other)
    known.set(name, all)
    return all
  }
  const reachesOpaque = (name: string): boolean => [...reached(name)].some((each) => bodies.get(each)?.includes(OPAQUE) === true)
  return { reached, reachesOpaque, definitionOf: (id) => places.get(id), readsClock: (name) => /^.*: TsLean\.JsDate\.Clock\)/.test(bodies.get(name) ?? "") }
}

/** The program as one Lean text, each file after those it imports. */
function programText(translation: Translation, modules: readonly TsirModule[], files: Readonly<Record<string, string>> = translation.files): string {
  const byName = new Map(Object.keys(files).map((file) => [file.replace(/\.lean$/, "").replaceAll("/", "."), file]))
  const put = new Set<string>()
  // Node has to run in UTC as well ({@link compareThrowFree}).
  const zone = Object.values(files).some((text) => text.includes("TsLean.JsDate.Zone")) ? "instance : TsLean.JsDate.Zone := TsLean.JsDate.Zone.ofTable 0 []" : ""
  const out: string[] = [HEADER(modules), zone]
  const visit = (file: string): void => {
    if (put.has(file)) return
    put.add(file)
    const text = files[file]!
    for (const [, name] of text.matchAll(/^import (\S+)/gm)) {
      const imported = byName.get(name!)
      if (imported !== undefined) visit(imported)
    }
    const at = text.indexOf("namespace ")
    if (at >= 0 && file !== `${translation.root}/Shapes.lean`) out.push(text.slice(at))
  }
  for (const m of translation.modules.values()) visit(m.file)
  // Behind the program, so for the calls alone: a drawn argument is one term, and a list of lists nests it deeper than Lean's 512 allow (T-P6-632).
  out.push("set_option maxRecDepth 10000")
  return `${out.join("\n")}\n`
}

const STRIPPED_ONLY = /strip-only mode|angle-bracket syntax|Unexpected token/

const below = (folder: string, path: string): string => path.slice(folder.length).replace(/^\//, "")

/** Node takes no enum, no `<T>x` and no parameter property: a copy of the folder of the module without them, in the temporary
 * directory. Above it are links to the packages that the folder finds: those next to it, and those of the repository. */
async function plainCopy(path: string, folder = dirname(path), edits: ReadonlyMap<string, readonly Edit[]> = new Map()): Promise<{ readonly path: string; readonly remove: () => void }> {
  const vite = createRequire(import.meta.resolve("vitest")).resolve("vite")
  const { transformWithOxc } = (await import(pathToFileURL(vite).href)) as { transformWithOxc: (code: string, file: string, options: object) => Promise<{ code: string }> }
  const from = folder
  const root = mkdtempSync(join(tmpdir(), "throw-free-"))
  const to = join(root, "near", "copy")
  cpSync(from, to, { recursive: true })
  let packages = from
  while (packages !== REPO && !exists(join(packages, "node_modules"))) packages = dirname(packages)
  symlinkSync(join(packages, "node_modules"), join(root, "near", "node_modules"))
  symlinkSync(join(REPO, "node_modules"), join(root, "node_modules"))
  const plain = async (dir: string): Promise<void> => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const file = join(dir, entry.name)
      if (entry.isDirectory()) await (entry.name === "node_modules" ? undefined : plain(file))
      else if (/\.ts$/.test(entry.name) && !/\.d\.ts$/.test(entry.name)) {
        try {
          writeFileSync(file, (await transformWithOxc(edited(readFileSync(file, "utf8"), edits.get(below(REPO, from + file.slice(to.length))) ?? []), file, { lang: "ts", target: "esnext", tsconfig: false })).code)
        } catch {
          // A file that the tool cannot read either stays as it is, and Node says so when a module loads it.
        }
      }
    }
  }
  await plain(to)
  return { path: join(to, below(from, path)), remove: () => rmSync(root, { recursive: true, force: true }) }
}

interface Call {
  readonly fn: TsirFunction
  readonly args: readonly unknown[]
  readonly made?: MadeBy
  /** The functions among the arguments, which then stand in `args` as marks (T-P6-704). */
  readonly given?: Given
  /** It reaches a library function without a body in Lean, so it runs in the copy that notes those calls (T-P6-705). */
  readonly library?: true
}

/** How the object that a method or a get accessor is called on is made. By its constructor: the first arguments of the call are those of the
 * constructor. Or by its fields, in this order: the first argument is a record of them, and no code of the class runs. */
type MadeBy =
  | { readonly maker: TsirFunction; readonly args: number; readonly rest?: true; readonly filled?: undefined }
  | { readonly maker?: undefined; readonly args: 1; readonly filled: readonly string[] }

/** No call is made. Code of the class or of its bases gives its fields a value, and the front end or the translator refused it. */
export const REFUSED_MAKER = "no object: the constructor of its class, or an initialiser, is refused"
/** No call is made. The source does not show whether such code is there. */
export const UNREAD_CLASS = "no object: its class is not read from the source"

/** Node takes an object of the class for such a member and no record of its fields, so the constructor makes one on both sides, as in `drt`
 * (T-P6-610). Where no code gives the fields a value, every object of the type is as good as another, so the object is its fields filled with
 * drawn values (T-P6-657). A string: why there is no object. `undefined`: `fn` is no such member. */
function makers(modules: readonly TsirModule[], translation: Translation, fieldsOf: (path: string, name: string) => ClassFields): (fn: TsirFunction) => MadeBy | string | undefined {
  const table = programTypeTable(modules)
  const functions = new Map(modules.flatMap((m) => m.functions).map((fn) => [String(fn.id), fn] as const))
  const made = new Map(translation.oracle.flatMap((entry) => (entry.made === undefined ? [] : [[entry.made.member, entry.made] as const])))
  return (fn) => {
    const by = made.get(fn.id)
    if (by === undefined) return undefined
    const maker = functions.get(fn.id.replace(/[^.]*$/, "constructor"))
    if (maker === undefined) {
      const [path, member] = fn.id.slice("v:".length).split("#") as [string, string]
      const read = fieldsOf(path, member.slice(0, member.lastIndexOf(".")))
      if (read.k === "code") return REFUSED_MAKER
      const held = table.resolve(fn.params[0]!.type)
      const same = read.k === "bare" && held.k === "decl" && held.decl.k === "record" && held.decl.fields.length === read.fields.length && held.decl.fields.every((field, i) => field.name === read.fields[i])
      return same ? { args: 1, filled: read.fields } : UNREAD_CLASS
    }
    if (translation.declarations.get(maker.id)?.status !== "emitted") return REFUSED_MAKER
    return { maker, args: by.args, ...(by.rest === true ? { rest: true } : {}) }
  }
}

const LIMITS_MS = [1000, 10_000] as const

/** What Node says of a call. `noCopy`: it returned a value that cannot be copied out of the module, so only that is known. */
type Ran = TsOutcome & { readonly noCopy?: true; readonly recorded?: Recorded }

const hasNoCopy = (o: TsOutcome): boolean => o.k === "runner" && o.cause === "uncloneable"

async function runNode(path: string, modules: readonly TsirModule[], calls: readonly Call[], patient: (id: string) => boolean, [first, longer]: readonly [number, number], edits: ReadonlyMap<string, readonly Edit[]>): Promise<readonly Ran[]> {
  /** The copy that notes the library calls, made when it is needed. */
  let noted: Awaited<ReturnType<typeof plainCopy>> | undefined
  const madeOf = (made: MadeBy): object => (made.filled === undefined ? { args: made.args, ...(made.rest === true ? { rest: true } : {}) } : { args: made.args, filled: made.filled })
  const start = async (file: string, some: readonly Call[], drops: boolean, timeoutMs = first): Promise<readonly Ran[]> => {
    const out: Ran[] = []
    const ask = async (from: string, own: readonly number[], asked: (call: Call) => TsCall, read: (outcome: TsOutcome) => Ran): Promise<void> => {
      if (own.length === 0) return
      const runner = openTsRunner(from, { timeoutMs, isolation: "per-module", settleMs: 5 })
      try {
        for (const [k, outcome] of (await runner.run(own.map((i) => asked(some[i]!)))).entries()) out[own[k]!] = read(outcome)
      } finally {
        runner.close()
      }
    }
    const plain = some.flatMap((call, i) => (call.given === undefined ? [i] : []))
    await ask(file, plain, ({ fn, args, made }) => ({ exportName: exportNameOf(fn), kind: "function", async: fn.effects.async, args: [...args], ...(fn.params.at(-1)?.rest === true ? { rest: true } : {}), ...(made === undefined ? {} : { made: madeOf(made) as NonNullable<TsCall["made"]> }), ...(drops || fn.result.k === "void" ? { drops: true } : {}) }), (outcome) => outcome)
    for (const library of [undefined, true] as const) {
      const given = some.flatMap((call, i) => (call.given !== undefined && call.library === library ? [i] : []))
      if (given.length === 0) continue
      if (library === true) noted ??= await plainCopy(path, folderOf(path, modules), edits)
      const caller = callerOf(library === true ? noted!.path : file, modules, given.map((i) => ({ given: some[i]!.given! })))
      try {
        await ask(caller.path, given, (call) => ({ exportName: "call", kind: "function", async: false, args: [askedOf(call.fn, call.given!, call.made === undefined ? undefined : madeOf(call.made))] }), (outcome) => {
          const read = outcomeOf(outcome)
          return { ...read.outcome, ...(read.recorded === undefined ? {} : { recorded: read.recorded }) }
        })
      } finally {
        caller.remove()
      }
    }
    return out
  }
  /** A function of which Node answers no call: those that ran out of time get the longer limit, until one runs out of that as well. */
  const inTime = async (file: string): Promise<readonly Ran[]> => {
    const outcomes = [...await start(file, calls, false)]
    for (const [id, own] of Map.groupBy(calls.keys(), (i) => calls[i]!.fn.id)) {
      if (!patient(id) || own.some((i) => outcomes[i]!.k === "returned" || outcomes[i]!.k === "threw")) continue
      for (const i of own.filter((i) => outcomes[i]!.k === "timeout")) {
        const [again] = await start(file, [calls[i]!], false, longer)
        if (again!.k === "timeout") break
        outcomes[i] = again!
      }
    }
    return outcomes
  }
  const run = async (file: string): Promise<readonly Ran[]> => {
    const outcomes = await inTime(file)
    // Once more without the result, for whether it throws. A thrown value or a changed argument without a copy stays without an answer.
    const again = outcomes.flatMap((o, i) => (hasNoCopy(o) ? [i] : []))
    if (again.length === 0) return outcomes
    const second = new Map((await start(file, again.map((i) => calls[i]!), true)).map((o, k) => [again[k]!, o]))
    return outcomes.map((o, i) => {
      const other = second.get(i)
      return other === undefined ? o : other.k === "returned" ? { ...other, noCopy: true as const } : other
    })
  }
  try {
    const outcomes = await run(path)
    if (!outcomes.some((o) => o.k === "runner" && o.cause === "load" && STRIPPED_ONLY.test(o.message))) return outcomes
    const copy = await plainCopy(path)
    try {
      return await run(copy.path)
    } finally {
      copy.remove()
    }
  } finally {
    noted?.remove()
  }
}

/** The folder that holds the whole program, for a copy that notes the calls of every module; the one of `path` where they have none in common below
 * the fixtures. */
function folderOf(path: string, modules: readonly TsirModule[]): string {
  const [first, ...others] = modules.filter((m) => exists(join(REPO, m.path))).map((m) => dirname(m.path).split("/"))
  const shared = first!.slice(0, Math.min(first!.length, ...others.map((other) => other.findIndex((part, i) => part !== first![i])).map((at, i) => (at < 0 ? others[i]!.length : at))))
  const at = shared.indexOf("fixtures")
  return at >= 0 && shared.length > at + 1 ? join(REPO, ...shared) : dirname(path)
}

/** The library calls among `calls` for which Node gave another answer before, by `known`, which learns the others. Only of a program that came through
 * in Lean: the model has no two fractions, and stops before the call where the library would tell them apart. */
export const twoAnswers = (calls: Rows["answers"], known: Map<string, string>): readonly string[] => calls.flatMap(({ asked, answer, shown }) => {
  const had = known.get(asked)
  if (had === undefined) known.set(asked, answer)
  return had === undefined || had === answer ? [] : [shown]
})

const SIZE_LIMIT = /"native":"RangeError".*"message":"Invalid (array|string) length"/

const short = (value: unknown): string => {
  try {
    return (JSON.stringify(value) ?? "undefined").slice(0, 200)
  } catch {
    return "(no text)"
  }
}

/** A reason without what belongs to one function, so that equal ones are counted together. */
const general = (reason: string): string => reason.replace(/ \(at .*$/, "").replace(/type \S+ has no codec/, "a type has no codec").slice(0, 110)

interface Row {
  /** Why only the throw is compared, or why there is no value to call it with. */
  alone?: string
  noValue?: string
  filled?: true
  same: number
  calls: number
  stopped: number
  quiet: number
  ran: number
  tooLarge: number
  readonly unanswered: Map<string, number>
  readonly faults: string[]
  readonly unasked: string[]
}

/** How a function was compared, from all its calls: it is not compared only when Node answered none of them. */
function howOf(row: Row): How {
  if (row.noValue !== undefined) return { k: "not compared", why: row.noValue }
  const answered = row.same + row.stopped + row.quiet + row.ran + row.tooLarge + row.faults.length + row.unasked.length
  const [most] = [...row.unanswered].sort(([a, m], [b, n]) => n - m || (a < b ? -1 : 1))
  if (answered === 0 && most !== undefined) return { k: "not compared", why: most[0] }
  if (row.tooLarge > 0 && answered === row.tooLarge) return { k: "not compared", why: TEXT_LIMIT }
  return row.alone === undefined ? { k: "value" } : { k: "throw alone", why: row.alone }
}

/** So many distinct calls of the functions that a call hands in are compared, in their order. The table of the whole call has them all. */
const ORDERED = 8
const MISFIT = "a function that it is given gets a value that is not of its type"

/** So many calls more, with other values, for a function whose every call failed in the model. Its texts are now and then one that the module names, so
 * that a claim such as `t as "A"` is true at some call, or a date in the format that the model reads. */
const MORE_CASES = 40
const DATES = ["2020-02-29", "1999-12-31T23:59:59.999Z", "2021-06-01T12:00:00+02:00"]
const textsOf = (m: TsirModule): readonly string[] => [...DATES, ...new Set([...JSON.stringify([m.types, m.functions]).matchAll(/"value":("(?:[^"\\]|\\.){0,30}")/g)].map(([, text]) => JSON.parse(text!) as string))]

/** Every function of `modules` that says it throws nothing and is not in `done`, compared. Lean has the zone UTC, so `TZ` has to be `UTC` too. */
export async function compareThrowFree(modules: readonly TsirModule[], options: Options, done: Set<string> = new Set()): Promise<readonly Compared[]> {
  if (process.env.TZ !== "UTC") throw new Error("compareThrowFree: TZ is not UTC, the zone that Lean is given")
  const translation = translate(modules)
  const codec = valueCodec(programTypeTable(modules))
  const print = valuePrinter(modules, { later: "tslLater" })
  const printKind = kindPrinter(modules, "tslLater")
  const results = resultsOf(modules)
  const givens = givenOf(modules)
  const emitted = emittedText(translation, modules)
  const library = libraryOf(modules, translation, results, emitted.definitionOf, emitted.reached)
  /** The definitions that a call of `fn` runs. */
  const namesOf = (fn: TsirFunction, made: MadeBy | undefined): readonly string[] =>
    [fn, ...(made?.maker === undefined ? [] : [made.maker])].flatMap(({ id }) => translation.declarations.get(id) ?? []).flatMap((entry) => (entry.status === "emitted" ? [entry.lean] : []))
  const sitesOf = (names: readonly string[]): readonly Site[] | string => {
    const all = names.map(library.sites)
    return all.find((each) => typeof each === "string") ?? [...new Set(all.flatMap((each) => each as readonly Site[]))]
  }
  /** What each library call gave, by what it got: in the model it is one function. */
  const answered = new Map<string, string>()
  const madeBy = makers(modules, translation, await classReader())
  const rows = new Map<string, Row>()
  const before = new Set(done)
  await round(options, (fn) => !before.has(fn.id))
  for (const id of rows.keys()) done.add(id)
  const never = new Set([...rows].filter(([, row]) => row.stopped > 0 && sawNothing(row)).map(([id]) => id))
  if (never.size > 0) await round({ ...options, seed: options.seed + 1, cases: Math.max(MORE_CASES, options.cases) }, (fn) => {
    const made = madeBy(fn)
    return never.has(fn.id) && typeof made !== "string" && paramsOf(fn, made).length > 0
  }, true)
  return [...rows].map(([id, row]) => {
    const { same, calls, stopped, quiet, ran, tooLarge, faults, unasked } = row
    return { id, how: howOf(row), ...(row.filled === true ? { filled: true as const } : {}), same, ...(calls === 0 ? {} : { calls }), stopped, quiet, ran, tooLarge, unanswered: Object.fromEntries(row.unanswered), faults, unasked }
  })

  async function round({ seed, cases, patient = () => false, limits = LIMITS_MS }: Options, picked: (fn: TsirFunction) => boolean, named = false): Promise<void> {
    const prints: string[] = []
    const compared: TsirType[] = []
    const asked: { readonly id: string; readonly text: string; readonly node: string; readonly threw: boolean; readonly wants: "same" | "stop" | "no throw" | "call"; readonly of?: number; readonly answers?: Rows["answers"]; readonly unreached?: Rows["unreached"] }[] = []

    for (const m of modules) {
      if (!exists(join(REPO, m.path))) continue
      const calls: Call[] = []
      const texts = named ? { literals: { strings: textsOf(m) }, pool: { strings: textsOf(m) } } : {}
      for (const fn of throwFree(m, translation)) {
        if (!picked(fn)) continue
        const row: Row = rows.get(fn.id) ?? { same: 0, calls: 0, stopped: 0, quiet: 0, ran: 0, tooLarge: 0, unanswered: new Map(), faults: [], unasked: [] }
        rows.set(fn.id, row)
        const made = madeBy(fn)
        if (typeof made === "string") {
          row.unanswered.set(made, 1)
          continue
        }
        if (made?.filled !== undefined) row.filled = true
        const params = paramsOf(fn, made)
        try {
          const names = namesOf(fn, made)
          const noted = !names.some(emitted.readsClock) && names.some(emitted.reachesOpaque) && typeof sitesOf(names) !== "string"
          if (!fn.effects.async && (noted || params.some((p) => givens.holds(p.type)))) {
            for (const given of givens.draw(params.map((p) => p.type), { seed, numRuns: params.length === 0 ? 1 : cases })) calls.push({ fn, args: given.args, given, ...(noted ? { library: true as const } : {}), ...(made === undefined ? {} : { made }) })
            continue
          }
          const sets = params.length === 0 ? [[]] : fc.sample(fc.tuple(...params.map((p) => arbitraryFor(p.type, codec, { maxDepth: 2, maxLength: 3, ...texts }))), { seed, numRuns: cases })
          for (const args of sets) calls.push({ fn, args, ...(made === undefined ? {} : { made }) })
        } catch (error) {
          row.noValue = general(`no value of its parameters: ${(error as Error).message}`)
        }
      }
      if (calls.length === 0) continue
      const outcomes = await runNode(join(REPO, m.path), modules, calls, patient, limits, library.edits)
      outcomes.forEach((o, i) => {
        const { fn, args, made, given, library: noted } = calls[i]!
        const row = rows.get(fn.id)!
        const entry = translation.declarations.get(fn.id)
        if (o.k !== "returned" && o.k !== "threw") {
          const why = o.k === "stack" || o.k === "timeout" ? WITHOUT_END : `Node: ${o.cause}`
          row.unanswered.set(why, (row.unanswered.get(why) ?? 0) + 1)
          return
        }
        if (entry?.status !== "emitted") return
        const limit = o.k === "threw" ? SIZE_LIMIT.exec(short(o.thrown))?.[1] : undefined
        if (limit === "string") return void row.tooLarge++
        if (limit === "array") return void row.unanswered.set(LIST_LIMIT, (row.unanswered.get(LIST_LIMIT) ?? 0) + 1)
        const text = `${fn.id}(${args.map(short).join(", ")})`
        const alone = (why: string): void => {
          row.alone = why
          // What a function that it is given throws is no throw of its own: it says nothing about that one.
          if (o.k === "threw" && o.recorded?.threw === undefined) row.unasked.push(`${text}: ${UNASKED}`)
          else row.ran++
        }
        if (fn.effects.async) return alone("it is async")
        const names = namesOf(fn, made)
        if (names.some(emitted.readsClock)) return alone("it reads the clock")
        const sites = names.some(emitted.reachesOpaque) ? sitesOf(names) : []
        if (typeof sites === "string") return alone(`${BODILESS}: ${sites}`)
        if (noted === true && o.recorded === undefined) return alone(`${BODILESS}: Node says nothing of its calls`)
        let terms: readonly string[]
        let table: Rows | undefined
        try {
          const params = paramsOf(fn, made)
          table = given === undefined || o.recorded === undefined ? undefined : givens.rows(given, o.recorded, library, sites)
          terms = table !== undefined ? table.terms().map((term) => ` (${term})`) : args.map((arg, k) => ` (${print(arg, params[k]!.type)})`)
        } catch (error) {
          if (error instanceof NotAnswered) return alone(`${BODILESS}: ${error.message}`)
          return alone(given === undefined || given.plans.length === 0 ? "a parameter has no Lean term" : MISFIT)
        }
        const threw = o.recorded?.threw
        const without = results.without(fn.result)
        let wants: "same" | "stop" | "no throw" = "stop"
        let answer = `let _ := v; "value"`
        if (threw !== undefined) wants = "same"
        else if (o.k === "returned" && (o.noCopy === true || without !== undefined)) {
          wants = "no throw"
          row.alone = o.noCopy === true ? "its result has no copy" : without!
        } else if (o.k === "returned") {
          try {
            answer = `if v == (${print(o.value, fn.result)} : type_of% v) then "same" else "value"`
            wants = "same"
          } catch (error) {
            // Node gave what the type excludes: Lean has to stop, or to keep the value where a literal type is only the text or the number of it.
            if (!(error instanceof NotOfItsType)) throw error
            const kept = whole(() => printKind(o.value, fn.result))
            if (kept !== undefined) answer = `if v == (${kept} : type_of% v) then "same" else "value"`
          }
        }
        const run = (call: string, error: string, ok: string, thrown: string): string =>
          `(match (show TsLean.JsResult ${error} _ from ${call}).run with | some (.ok ${ok} | ${noted === true ? NAMED_STOPS : `${ANY_STOP} => "model"`} | some (.error (.thrown e)) => ${threw === undefined ? `let _ := e; "${thrown}"` : `if ${threwTest(threw)} then "same" else "${thrown}"`} | none => "no end")`
        const call = (some: readonly string[]): string => run(`${entry.lean}${some.join("")}`, "TsLean.TslValue", `v) => ${answer}`, "throws")
        const asks = (all: readonly string[]): string => (made?.maker === undefined ? call(all)
          : run(`${names[1]}${all.slice(0, made.args).join("")}`, made.maker.throws === null || given !== undefined ? "TsLean.TslValue" : "_", `self) => ${call([" self", ...all.slice(made.args)])}`, "no object"))
        if (given !== undefined) compared.push(...givens.compared(given), ...sites.flatMap(library.compared))
        if (without === undefined) compared.push(fn.result)
        const main = asked.length
        asked.push({ id: fn.id, text, threw: o.k === "threw", node: o.k === "threw" ? `throws ${short(o.thrown)}` : short(o.value), wants, ...(table === undefined ? {} : { answers: table.answers, unreached: table.unreached }) })
        // Lean makes the same distinct calls of the functions that it is given and of the library, in the same order (T-P6-704, T-P6-705).
        const ordered = Math.min(table?.count ?? 0, ORDERED)
        for (let next = 0; next < ordered; next++) asked.push({ id: fn.id, text: `${text}, call ${next + 1}: ${table!.shown(next)}`, threw: false, node: "", wants: "call", of: main })
        const termed = (some: readonly string[]): readonly string[] => some.map((term) => ` (${term})`)
        if (noted !== true) {
          prints.push(`"@${main} " ++ ${asks(terms)}`)
          for (let next = 0; next < ordered; next++) prints.push(`"@${main + 1 + next} " ++ ${asks(termed(table!.terms(next)))}`)
          return
        }
        const asRun = table!.run()
        const lines = Array.from({ length: ordered + 1 }, (_, i) => `"@${main + i} " ++ tslSaid ask ${i === 0 ? 0 : i - 1} ${i === 0}`)
        prints.push(`(let ask := fun (run : TslRun) => (${asRun.library}${asks(termed(asRun.terms))}); String.intercalate "\\n" [${lines.join(", ")}])`)
      })
    }

    if (asked.length > 0) {
      const { output } = await lean(`${programText(translation, modules, library.files)}${library.edits.size === 0 ? "" : RUNS}${results.equalities(compared)}\n${prints.some((term) => term.includes("(tslLater ")) ? LATER("tslLater") : ""}`, { name: "ThrowFree", prints, runTimeoutMs: 300_000 })
      const answers = new Map([...output.matchAll(/^@(\d+) (same|value|model|throws|no object|no end)$/gm)].map(([, i, answer]) => [Number(i), answer!]))
      const errors = output.split("\n").filter((line) => line.includes("error"))
      asked.forEach(({ id, text, node, threw, wants, of, answers: library, unreached }, i) => {
        const row = rows.get(id)!
        const answer = answers.get(i)
        if (answer !== "model") row.faults.push(...twoAnswers(library ?? [], answered).map((shown) => `${text}: Node gives another answer for ${shown}, and the model has one function for it`))
        if (["same", "value", "throws"].includes(answer ?? "")) row.faults.push(...(unreached ?? []).map((shown) => `${text}: Node calls ${shown}, and the Lean definition does not reach a place of that call`))
        if (wants === "call") {
          const whole = answers.get(of!)
          if (whole !== "same" && !(whole === "value" && asked[of!]!.wants === "no throw")) return
          if (answer === "no end") row.calls++
          else row.faults.push(`${text}: Lean does not make this call next, and ends with ${answer ?? "no answer"}`)
        } else if (answer === undefined) row.faults.push(`${text}: Node ${node}, and Lean gives no answer: ${(errors[0] ?? "no error").slice(0, 300)}`)
        // The constructor may say that it throws, and the member still that it does not.
        else if (answer === "model" || (answer === "no object" && threw && wants !== "same")) row.stopped++
        else if (answer === "same") row.same++
        else if (answer === "value" && wants === "no throw") row.quiet++
        else row.faults.push(`${text}: Node ${node}, Lean ${answer === "value" ? "another value" : answer}`)
      })
    }
  }
}
