import { mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { pathToFileURL } from "node:url"
import fc from "fast-check"
import { exportNameOf, programTypeTable, valueCodec } from "@ts-lean/tsir"
import type { TsirFunction, TsirModule, TsirType } from "@ts-lean/tsir"
import { arbitraryFor } from "../../../drt/src/arbitrary.ts"
import { ANSWERS, declsOf } from "../../../drt/src/handed.ts"
import type { TsOutcome } from "../../../drt/src/tsrunner.ts"
import { REPO } from "./lean-probe.ts"
import { stringTerm } from "./scalar-terms.ts"
import { type Library, type LibraryCall, MOST_CALLS, NotAnswered, RECORDER, type Row, type Site, instanceOf } from "./throw-free-library.ts"
import { thrownTest, valuePrinter } from "./value-printer.ts"

/** T-P6-704: functions that the comparison hands in, also inside a record, a list or an answer. In Node such a function picks one of its drawn answers by its arguments,
 * and may throw. What it was called with is recorded, in the order of the calls of all of them. In Lean it is the table of that record. The
 * model's function has no state, so a second call with equal arguments is not seen there: the calls that are compared are the distinct ones. */

type Fn = Extract<TsirType, { readonly k: "fn" }>

/** Stands for a function in a drawn value. */
const MARK = "\u0000a function"
const nameOf = (n: number): string => `«given ${n}»`

/** One of the functions of a call. */
interface Plan {
  readonly type: Fn
  /** The arguments that are recorded and compared: the others have no copy (a function, a `void`). */
  readonly takes: readonly (TsirType | null)[]
  readonly answers: readonly ({ readonly value: unknown; readonly term: string } | { readonly throws: string })[]
}

/** The functions of one call, and its arguments: with a mark for each function, and as terms with a name for each. */
export interface Given {
  readonly plans: readonly Plan[]
  readonly salt: string
  readonly args: readonly unknown[]
  readonly terms: readonly string[]
}

/** A call that Node made of the function `fn`. An argument that is not of its type has no term, so that call is not compared by value. */
export interface GivenCall {
  readonly fn: number
  readonly answer: number
  readonly args: readonly unknown[]
  /** Its place among all recorded calls. */
  readonly seq: number
}

/** What a call of the program made of the functions it was given. `threw`: the text that one of them threw came out. */
export interface Recorded {
  readonly calls: readonly GivenCall[]
  readonly threw?: string
  /** The calls of library functions without a body in Lean (T-P6-705). */
  readonly library: readonly LibraryCall[]
}

/** The calls of a record that Lean can tell apart, each as the test of its row. */
export interface Rows {
  readonly count: number
  /** The terms of the arguments, with functions that know the first `upTo` rows. At the next row they end without a result, and at any other call the
   * model fails. Without `upTo` they know all, and end without a result at any other call: Lean made one that Node did not make. */
  readonly terms: (upTo?: number) => readonly string[]
  /** For a program that calls the library: the terms and the library functions of the record, for the Lean variable `run` of {@link RUNS}. */
  readonly run: () => { readonly terms: readonly string[]; readonly library: string }
  /** What each library call got and gave: the model says that equal ones give the same. */
  readonly answers: readonly { readonly asked: string; readonly answer: string; readonly shown: string }[]
  /** The library calls of Node at places that the Lean definition does not reach: it cannot make them. */
  readonly unreached: readonly string[]
  /** The call of a row, for a message. */
  readonly shown: (row: number) => string
}

export interface GivenOf {
  readonly holds: (type: TsirType) => boolean
  /** Throws where a type has no value. */
  readonly draw: (types: readonly TsirType[], options: { readonly seed: number; readonly numRuns: number }) => readonly Given[]
  readonly rows: (given: Given, recorded: Recorded, library?: Library, sites?: readonly Site[]) => Rows
  /** The types whose equality Lean needs for the rows. */
  readonly compared: (given: Given) => readonly TsirType[]
}

const END = "ExceptT.mk none"
const STOP = "ExceptT.mk (some (.error (.model .unsupported)))"

/** From so many functions of one call on, one that would answer with more functions throws: a type may answer with itself without an end. */
export const MOST = 24

const SIZE = { maxDepth: 2, maxLength: 3 }

export function givenOf(modules: readonly TsirModule[]): GivenOf {
  const table = programTypeTable(modules)
  /** `part` with a mark for each function type. Types share their parts, so each is walked once (T-P6-382). */
  const copies = new WeakMap<object, unknown>()
  const marked = <T>(part: T): T => {
    if (typeof part !== "object" || part === null) return part
    const had = copies.get(part)
    if (had !== undefined) return had as T
    const copy: unknown = (part as { readonly k?: unknown }).k === "fn" ? { k: "lit", value: MARK }
      : Array.isArray(part) ? part.map(marked)
      : Object.fromEntries(Object.entries(part).map(([key, held]) => [key, marked(held)]))
    copies.set(part, copy)
    return copy as T
  }
  const codec = valueCodec(programTypeTable(modules))
  const markedCodec = valueCodec(programTypeTable(modules.map((m) => ({ ...m, types: marked(m.types) }))))
  const plain = valuePrinter(modules)

  /** Whether a value of `type` can hold a function. */
  const holds = (type: TsirType): boolean => {
    const met = new Set<unknown>()
    const reaches = (part: TsirType): boolean => {
      if (part.k === "fn") return true
      if (met.has(part)) return false
      met.add(part)
      if (part.k !== "ref") return inside(part).some(reaches)
      const found = table.resolve(part)
      if (found.k === "type") return reaches(found.ty)
      if (found.k !== "decl" || met.has(found.decl)) return false
      met.add(found.decl)
      const { decl } = found
      return (decl.k === "record" ? decl.fields.map((f) => f.type) : decl.k === "union" ? decl.variants.map((v): TsirType => ({ k: "ref", decl: v.record })) : decl.k === "typeofUnion" ? decl.members : []).some(reaches)
    }
    return reaches(type)
  }

  /** A type whose values both sides write: what a function gets of another is not compared. */
  const isShown = (type: TsirType): boolean => {
    if (type.k === "void" || holds(type)) return false
    return !("refused" in codec.form(type)) && !reachesRaw(type)
  }
  const reachesRaw = (type: TsirType): boolean => {
    try {
      arbitraryFor(type, codec, SIZE)
      return false
    } catch {
      return true
    }
  }

  const draw: GivenOf["draw"] = (types, { seed, numRuns }) => {
    const samples = fc.sample(fc.tuple(...types.map((type) => arbitraryFor(marked(type), markedCodec, SIZE))), { seed, numRuns })
    return samples.map((sample, run) => {
      const plans: Plan[] = []
      let marks = 0
      const numbered = (part: unknown): unknown => {
        if (part === MARK) return `${MARK} ${marks++}`
        if (Array.isArray(part)) return part.map(numbered)
        if (part instanceof Map) return new Map([...part].map(([key, held]) => [key, numbered(held)]))
        if (typeof part !== "object" || part === null || part instanceof Date || part instanceof Set) return part
        return Object.fromEntries(Object.entries(part).map(([key, held]) => [key, numbered(held)]))
      }
      const plan = (n: number, type: Fn): void => {
        // One answer, where it holds functions: each has answers of its own.
        const deep = holds(type.result)
        if (deep && n >= MOST) {
          plans[n] = { type, takes: type.params.map(() => null), answers: Array.from({ length: ANSWERS }, () => ({ throws: `thrown by function ${n}, the last one` })) }
          return
        }
        const drawn = type.result.k === "void" ? Array.from({ length: ANSWERS }, () => undefined) : fc.sample(arbitraryFor(marked(type.result), markedCodec, SIZE), { seed: seed + 7919 * run + n + 1, numRuns: deep ? 1 : ANSWERS })
        // Every second function gives one of its answers and throws at the others.
        const throws = !deep && (run + n) % 2 === 1
        plans[n] = { type, takes: type.params.map((param) => (isShown(param) ? param : null)), answers: drawn.map((value, i) => (throws && i !== run % ANSWERS ? { throws: `thrown by function ${n}` } : named(value, type.result))) }
        if (deep) plans[n] = { ...plans[n]!, answers: Array.from({ length: ANSWERS }, () => plans[n]!.answers[0]!) }
      }
      const print = valuePrinter(modules, { given: (value, type) => {
        if (type.k !== "fn") return undefined
        const n = Number((value as string).slice(MARK.length))
        plan(n, type)
        return nameOf(n)
      } })
      const named = (drawn: unknown, type: TsirType): { readonly value: unknown; readonly term: string } => {
        const value = numbered(drawn)
        return { value, term: print(value, type) }
      }
      const args = sample.map((value, i) => named(value, types[i]!))
      return { plans, salt: `${seed} ${run}`, args: args.map(({ value }) => value), terms: args.map(({ term }) => term) }
    })
  }

  const rows: GivenOf["rows"] = ({ plans, terms }, { calls, library: made }, library, sites = []) => {
    if (made.length > MOST_CALLS) throw new NotAnswered("it makes too many library calls")
    const seen = new Map<string, { readonly seq: number; readonly fn: number; readonly args: readonly (string | null)[]; readonly answer: string; readonly shown: string }>()
    for (const { fn, answer, args, seq } of calls) {
      const { takes, answers } = plans[fn]!
      const own = takes.map((type, i) => (type === null ? null : plain(args[i], type)))
      const given = answers[answer]!
      const key = `${fn} ${own.join(" ")}`
      if (!seen.has(key)) seen.set(key, { seq, fn, args: own, shown: `function ${fn} of ${takes.map((type, i) => (type === null ? "…" : JSON.stringify(args[i]) ?? "undefined")).join(", ")}`, answer: "throws" in given ? `ExceptT.mk (some (.error (.thrown (TsLean.TslValue.str ${stringTerm(given.throws)}))))` : `pure ${given.term}` })
    }
    const answers: { asked: string; answer: string; shown: string }[] = []
    /** The rows of each library call, one for each definition that has its place. */
    const met = new Set<string>()
    const unreached = new Set<string>()
    const ofLibrary = made.flatMap((call) => {
      const own: ReadonlyMap<Site, Row> = new Map(sites.filter(({ place }) => place === call.place).map((site) => [site, library!.row(site, call)] as const))
      const key = `${call.place} ${JSON.stringify([...own.values()].map(({ test, script, answer }) => [test, script, answer]))}`
      if (own.size === 0) unreached.add(library!.shown(call))
      if (own.size === 0 || met.has(key)) return []
      met.add(key)
      for (const [{ name }, { test, script, answer, shown }] of own) if (answer !== null) answers.push({ asked: JSON.stringify([name, test, script]), answer, shown })
      return [{ seq: call.seq, shown: [...own.values()][0]!.shown, rows: own, fn: -1, args: [], answer: "" }]
    })
    const all = [...[...seen.values()].map((each) => ({ ...each, rows: undefined })), ...ofLibrary].toSorted((a, b) => a.seq - b.seq)
    const libraryOfRun = (): string => sites.map((site) => instanceOf(site, all.flatMap(({ rows: own }, at) => (own?.has(site) === true ? [{ ...own.get(site)!, at }] : [])))).join("")
    const known = (upTo: number | "run" | undefined): ((term: string) => string) => {
      const functions = plans.map((plan, fn) => {
        const names = plan.type.params.map((_, i) => `a${fn}_${i}`)
        const row = (other: string, { args, answer }: { readonly args: readonly (string | null)[]; readonly answer: string }): string => {
          const tests = args.flatMap((arg, i) => (arg === null ? [] : [`${names[i]} == (${arg} : type_of% ${names[i]})`]))
          return tests.length === 0 ? answer : `if ${tests.join(" && ")} then ${answer} else ${other}`
        }
        const own = all.flatMap((each, i) => (each.fn !== fn || (typeof upTo === "number" && i > upTo) ? [] : [upTo === "run" ? { ...each, answer: `tslRow run ${i} (${each.answer})` } : i === upTo ? { ...each, answer: END } : each]))
        return `(fun ${names.length === 0 ? "(_ : Unit)" : names.join(" ")} => ${own.reduceRight(row, upTo === "run" ? "tslOther run" : upTo === undefined ? END : STOP)})`
      })
      const whole = (term: string): string => term.replace(/«given (\d+)»/g, (_, n: string) => whole(functions[Number(n)]!))
      return whole
    }
    return { count: all.length, terms: (upTo) => terms.map(known(upTo)), run: () => ({ terms: terms.map(known("run")), library: libraryOfRun() }), answers, unreached: [...unreached], shown: (row) => all[row]!.shown }
  }

  return { holds, draw, rows, compared: ({ plans }) => plans.flatMap(({ takes }) => takes.filter((type) => type !== null)) }
}

const inside = (type: TsirType): readonly TsirType[] => {
  switch (type.k) {
    case "array": case "set": return [type.elem]
    case "option": return [type.some]
    case "tuple": return type.elems
    case "map": return [type.key, type.value]
    default: return []
  }
}

/** A module beside no program: its one export makes the functions of a call, calls an export of `path` with them, and gives what came and the record. */
export function callerOf(path: string, modules: readonly TsirModule[], calls: readonly { readonly given: Given }[]): { readonly path: string; readonly remove: () => void } {
  const dir = mkdtempSync(join(tmpdir(), "throw-free-given-"))
  const file = join(dir, "caller.mjs")
  const types = calls.flatMap(({ given }) => given.plans.flatMap(({ takes }) => takes.filter((type) => type !== null)))
  writeFileSync(join(dir, "recorder.mjs"), RECORDER)
  writeFileSync(file, `import "./recorder.mjs"
import { handedOver } from ${JSON.stringify(pathToFileURL(join(REPO, "packages/drt/src/handed.ts")).href)}
import * as program from ${JSON.stringify(pathToFileURL(path).href)}
const pick = handedOver(${JSON.stringify(declsOf(types, valueCodec(programTypeTable(modules))))})
const MARK = ${JSON.stringify(`${MARK} `)}
class Thrown { constructor(text) { this.text = text } }
const filledOf = (C, keys, record) => {
  const object = Object.create(C.prototype)
  for (const key of keys) if (Object.hasOwn(record, key)) object[key] = record[key]
  return object
}
const spread = (args, rest) => (rest === true ? [...args.slice(0, -1), ...args.at(-1)] : args)
const targetOf = (name, made) => {
  const dot = name.indexOf(".")
  if (dot < 0) return program[name]
  const [holder, key] = [name.slice(0, dot), name.slice(dot + 1)]
  const C = program[holder] ?? program.default
  if (key === "constructor") return (...args) => new C(...args)
  if (made === undefined) return (...args) => C[key](...args)
  const make = (args) => (made.filled !== undefined ? filledOf(C, made.filled, args[0]) : new C(...spread(args, made.rest)))
  if (!(key in C.prototype)) return (...args) => C[key](make(args.slice(0, made.args)), ...args.slice(made.args))
  let home = C.prototype
  while (!Object.hasOwn(home, key)) home = Object.getPrototypeOf(home)
  const reads = Object.getOwnPropertyDescriptor(home, key).get !== undefined
  return (...args) => {
    const object = make(args.slice(0, made.args))
    return reads ? object[key] : object[key](...args.slice(made.args))
  }
}
export function call({ name, made, rest, args, plans, salt, drops }) {
  const calls = []
  globalThis.tslLibrary.take()
  const all = () => ({ calls, library: globalThis.tslLibrary.take() })
  const thrown = new Set()
  const made_ = new Map()
  const functionOf = (fn) => {
    const { takes, rest, answers } = plans[fn]
    return (...given) => {
      const { answer } = pick(takes, rest, salt + " " + fn, given)
      const own = takes.map((type, i) => (type === null ? undefined : rest && i === takes.length - 1 ? given.slice(i) : given[i]))
      calls.push(structuredClone({ fn, answer, args: own, seq: globalThis.tslLibrary.next++ }))
      if ("throws" in answers[answer]) { thrown.add(answers[answer].throws); throw answers[answer].throws }
      return filled(answers[answer].value)
    }
  }
  const filled = (part) => {
    if (typeof part === "string" && part.startsWith(MARK)) {
      const fn = Number(part.slice(MARK.length))
      if (!made_.has(fn)) made_.set(fn, functionOf(fn))
      return made_.get(fn)
    }
    if (Array.isArray(part)) return part.map(filled)
    if (part instanceof Map) return new Map([...part].map(([key, value]) => [key, filled(value)]))
    if (typeof part !== "object" || part === null || part instanceof Date || part instanceof Set) return part
    return Object.fromEntries(Object.entries(part).map(([key, value]) => [key, filled(value)]))
  }
  let value
  try {
    value = targetOf(name, made)(...spread(args.map(filled), rest))
  } catch (error) {
    if (thrown.has(error)) return { ...all(), threw: error }
    if (error instanceof RangeError && /call stack|Invalid (?:array|string) length/.test(error.message)) throw error
    return { ...all(), failed: String(error) }
  }
  const noted = all()
  if (drops) return noted
  try {
    return { ...noted, value: structuredClone(value) }
  } catch {
    return { ...noted, noCopy: true }
  }
}
`)
  return { path: file, remove: () => rmSync(dir, { recursive: true, force: true }) }
}

/** The one argument of the caller's export for a call of `fn`. */
export const askedOf = (fn: TsirFunction, given: Given, made: unknown): unknown => ({
  name: exportNameOf(fn), made, rest: fn.params.at(-1)?.rest === true, args: given.args, salt: given.salt, drops: fn.result.k === "void",
  plans: given.plans.map(({ type, takes, answers }) => ({ takes, rest: type.rest === true, answers: answers.map((answer) => ("throws" in answer ? answer : { value: answer.value })) })),
})

/** What the program did, from what the caller says. */
export function outcomeOf(outcome: TsOutcome): { readonly outcome: TsOutcome & { readonly noCopy?: true }; readonly recorded?: Recorded } {
  if (outcome.k !== "returned") return { outcome }
  const { calls, library, threw, failed, value, noCopy } = outcome.value as Recorded & { readonly failed?: string; readonly value?: unknown; readonly noCopy?: true }
  const recorded = { calls, library, ...(threw === undefined ? {} : { threw }) }
  if (threw !== undefined || failed !== undefined) return { recorded, outcome: { k: "threw", thrown: { k: "value", value: threw ?? failed }, argsAfter: [], erased: [] } }
  return { recorded, outcome: { ...outcome, value, ...(noCopy === undefined ? {} : { noCopy }) } }
}

/** Whether Lean threw the text that Node's function threw. */
export const threwTest = (text: string): string => thrownTest(text, null)
