import { cpSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { createRequire } from "node:module"
import { basename, dirname, join } from "node:path"
import { pathToFileURL } from "node:url"
import fc from "fast-check"
import { programTypeTable, valueCodec } from "@ts-lean/tsir"
import type { TsirFunction, TsirModule, TsirType } from "@ts-lean/tsir"
import { arbitraryFor } from "../../../drt/src/arbitrary.ts"
import { openTsRunner, type TsOutcome } from "../../../drt/src/tsrunner.ts"
import { type Translation, translate } from "../../src/translation.ts"
import { HEADER, REPO, lean } from "./lean-probe.ts"
import { RECORDED_DIR, decodeRecording, exists, unpackRecording } from "./recorded-program.ts"
import { NotOfItsType, valuePrinter } from "./value-printer.ts"

/** The functions that say they throw nothing (`throws: null`), run in Node and in Lean on values made from the types of their parameters
 * (T-P6-573).
 *
 * A `!`, a cast or a type predicate that is wrong makes such a function throw in Node. That is no false claim as long as Lean fails in the model
 * for the same call and gives no value: nothing is stated about such a call. */

export interface Options {
  readonly seed: number
  readonly cases: number
}

/** How a function was compared, or why not. */
export type How =
  /** Lean gives the value of Node, or fails in the model. */
  | { readonly k: "value" }
  /** Only whether it throws: the result has no term to compare with, or the function reaches a library function without a body. */
  | { readonly k: "throw alone"; readonly why: string }
  | { readonly k: "not compared"; readonly why: string }

export interface Compared {
  readonly id: string
  readonly how: How
  /** Calls after which Lean had the value of Node; calls for which Lean failed in the model. */
  readonly same: number
  readonly stopped: number
  /** Calls that end at the greatest size of a list or a text in Node: every result assumes that none does (`a:realm`), and Lean goes on. */
  readonly tooLarge: number
  /** Each call that shows a false claim or another value. */
  readonly faults: readonly string[]
}

/** The programs of the recordings, by the tsconfig: those of files in the repository. */
export function* recordedPrograms(): Generator<{ readonly tsconfig: string; readonly modules: readonly TsirModule[] }> {
  const dir = join(REPO, RECORDED_DIR)
  for (const file of readdirSync(dir).filter((name) => name.endsWith(".gz")).sort()) {
    const { request, recording } = decodeRecording(unpackRecording(readFileSync(join(dir, file))))
    if ("result" in recording && recording.result.program.modules.some((m) => exists(join(REPO, m.path)))) yield { tsconfig: request.tsconfig, modules: recording.result.program.modules }
  }
}

/** `type` with each literal in it as the text, the number or the boolean that it is: the Lean type is the same. */
function ofKind(type: TsirType): TsirType {
  if (type.k === "lit") return { k: typeof type.value === "string" ? "str" : typeof type.value === "number" ? "num" : "bool" }
  if (type.k === "array") return { ...type, elem: ofKind(type.elem) }
  if (type.k === "tuple") return { ...type, elems: type.elems.map(ofKind) }
  return type.k === "option" ? { ...type, some: ofKind(type.some) } : type
}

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

const hasTerm = (t: TsirType): boolean => ["num", "str", "bool", "lit", "undef", "null"].includes(t.k) || (t.k === "option" && hasTerm(t.some)) || (t.k === "array" && hasTerm(t.elem))

/** How the text names a library function without a body. */
const OPAQUE = ".External.ext_"
const escaped = (name: string): string => name.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
const DEFINITION = "^(?:partial |noncomputable |private )*"

/** What the emitted text says of a definition: whether it reads the clock, and whether it reaches a library function without a body. A definition
 * that is not found counts as one that does. */
function emittedText(translation: Translation, modules: readonly TsirModule[]): { readonly readsClock: (lean: string) => boolean; readonly reachesOpaque: (lean: string) => boolean } {
  const bodies = new Map<string, string>()
  for (const m of modules) {
    const text = translation.files[translation.modules.get(m.path)!.file]!
    for (const d of [...m.functions, ...m.constants]) {
      const entry = translation.declarations.get(d.id)
      if (entry?.status !== "emitted") continue
      const at = text.search(new RegExp(`${DEFINITION}def ${escaped(entry.lean.split(".").pop()!)}[ \\n:{(]`, "m"))
      const rest = text.slice(at + 4)
      const end = rest.search(new RegExp(`${DEFINITION}(?:def|theorem|end|structure|inductive|abbrev|mutual) `, "m"))
      bodies.set(entry.lean, at < 0 ? OPAQUE : text.slice(at, end < 0 ? undefined : at + 4 + end))
    }
  }
  const known = new Map<string, boolean>()
  const reaches = (name: string): boolean => {
    const had = known.get(name)
    if (had !== undefined) return had
    known.set(name, false)
    const body = bodies.get(name) ?? ""
    const found = body.includes(OPAQUE) || [...bodies.keys()].some((other) => other !== name && new RegExp(`${escaped(other)}(?![\\w.])`).test(body) && reaches(other))
    known.set(name, found)
    return found
  }
  return { reachesOpaque: reaches, readsClock: (name) => /^.*: TsLean\.JsDate\.Clock\)/.test(bodies.get(name) ?? "") }
}

/** The program as one Lean text, each file after those it imports. */
function programText(translation: Translation, modules: readonly TsirModule[]): string {
  const files = translation.files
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
  return `${out.join("\n")}\n`
}

const STRIPPED_ONLY = /strip-only mode|angle-bracket syntax|Unexpected token/

/** Node takes no enum, no `<T>x` and no parameter property: a copy of the folder of the module without them, in the temporary
 * directory, beside a link to the packages that the folder finds. */
async function plainCopy(path: string): Promise<{ readonly path: string; readonly remove: () => void }> {
  const vite = createRequire(import.meta.resolve("vitest")).resolve("vite")
  const { transformWithOxc } = (await import(pathToFileURL(vite).href)) as { transformWithOxc: (code: string, file: string, options: object) => Promise<{ code: string }> }
  const from = dirname(path)
  const root = mkdtempSync(join(tmpdir(), "throw-free-"))
  const to = join(root, "copy")
  cpSync(from, to, { recursive: true })
  let packages = from
  while (packages !== REPO && !exists(join(packages, "node_modules"))) packages = dirname(packages)
  symlinkSync(join(packages, "node_modules"), join(root, "node_modules"))
  const plain = async (dir: string): Promise<void> => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const file = join(dir, entry.name)
      if (entry.isDirectory()) await (entry.name === "node_modules" ? undefined : plain(file))
      else if (/\.ts$/.test(entry.name) && !/\.d\.ts$/.test(entry.name)) {
        try {
          writeFileSync(file, (await transformWithOxc(readFileSync(file, "utf8"), file, { lang: "ts", target: "esnext", tsconfig: false })).code)
        } catch {
          // A file that the tool cannot read either stays as it is, and Node says so when a module loads it.
        }
      }
    }
  }
  await plain(to)
  return { path: join(to, basename(path)), remove: () => rmSync(root, { recursive: true, force: true }) }
}

interface Call {
  readonly fn: TsirFunction
  readonly args: readonly unknown[]
}

async function runNode(path: string, calls: readonly Call[]): Promise<readonly TsOutcome[]> {
  const run = async (file: string): Promise<readonly TsOutcome[]> => {
    const runner = openTsRunner(file, { timeoutMs: 1000, isolation: "per-module", settleMs: 5 })
    try {
      return await runner.run(calls.map(({ fn, args }) => ({ exportName: fn.name, kind: "function", async: fn.effects.async, args: [...args], ...(fn.params.at(-1)?.rest === true ? { rest: true } : {}), ...(fn.result.k === "void" ? { drops: true } : {}) })))
    } finally {
      runner.close()
    }
  }
  const outcomes = await run(path)
  const first = outcomes[0]
  if (first?.k !== "runner" || first.cause !== "load" || !STRIPPED_ONLY.test(first.message)) return outcomes
  const copy = await plainCopy(path)
  try {
    return await run(copy.path)
  } finally {
    copy.remove()
  }
}

const SIZE_LIMIT = /"native":"RangeError".*"message":"Invalid (?:array|string) length"/

const short = (value: unknown): string => {
  try {
    return (JSON.stringify(value) ?? "undefined").slice(0, 200)
  } catch {
    return "(no text)"
  }
}

/** A reason without what belongs to one function, so that equal ones are counted together. */
const general = (reason: string): string => reason.replace(/ \(at .*$/, "").replace(/type \S+ has no codec/, "a type has no codec").slice(0, 110)

/** Every function of `modules` that says it throws nothing and is not in `done`, compared. Lean has the zone UTC, so `TZ` has to be `UTC` too. */
export async function compareThrowFree(modules: readonly TsirModule[], options: Options, done: Set<string> = new Set()): Promise<readonly Compared[]> {
  if (process.env.TZ !== "UTC") throw new Error("compareThrowFree: TZ is not UTC, the zone that Lean is given")
  const translation = translate(modules)
  const codec = valueCodec(programTypeTable(modules))
  const print = valuePrinter(modules)
  const emitted = emittedText(translation, modules)
  const rows = new Map<string, { how: How; same: number; stopped: number; tooLarge: number; faults: string[] }>()
  const prints: string[] = []
  const asked: { readonly id: string; readonly text: string; readonly node: string; readonly wants: "same" | "stop" | "no throw" }[] = []

  for (const m of modules) {
    if (!exists(join(REPO, m.path))) continue
    const calls: Call[] = []
    for (const fn of throwFree(m, translation)) {
      if (done.has(fn.id)) continue
      done.add(fn.id)
      try {
        const sets = fn.params.length === 0 ? [[]] : fc.sample(fc.tuple(...fn.params.map((p) => arbitraryFor(p.type, codec, { maxDepth: 2, maxLength: 3 }))), { seed: options.seed, numRuns: options.cases })
        for (const args of sets) calls.push({ fn, args })
        rows.set(fn.id, { how: { k: "value" }, same: 0, stopped: 0, tooLarge: 0, faults: [] })
      } catch (error) {
        rows.set(fn.id, { how: { k: "not compared", why: general(`no value of its parameters: ${(error as Error).message}`) }, same: 0, stopped: 0, tooLarge: 0, faults: [] })
      }
    }
    if (calls.length === 0) continue
    const outcomes = await runNode(join(REPO, m.path), calls)
    outcomes.forEach((o, i) => {
      const { fn, args } = calls[i]!
      const row = rows.get(fn.id)!
      const entry = translation.declarations.get(fn.id)
      if (o.k !== "returned" && o.k !== "threw") {
        row.how = { k: "not compared", why: `Node: ${o.k === "runner" ? o.cause : o.k}` }
        return
      }
      if (row.how.k === "not compared" || entry?.status !== "emitted") return
      if (o.k === "threw" && SIZE_LIMIT.test(short(o.thrown))) {
        row.tooLarge++
        return
      }
      const text = `${fn.id}(${args.map(short).join(", ")})`
      const alone = (why: string): void => {
        row.how = { k: "throw alone", why }
        if (o.k === "threw") row.faults.push(`${text}: throws in Node, and Lean cannot be asked`)
      }
      if (fn.effects.async) return alone("it is async")
      if (emitted.readsClock(entry.lean)) return alone("it reads the clock")
      if (emitted.reachesOpaque(entry.lean)) return alone("it reaches a library function without a body")
      let terms: string
      try {
        terms = args.map((arg, k) => `(${print(arg, fn.params[k]!.type)})`).join(" ")
      } catch {
        return alone("a parameter has no Lean term")
      }
      let wants: "same" | "stop" | "no throw" = "stop"
      let answer = `let _ := v; "value"`
      if (o.k === "returned" && !hasTerm(fn.result)) {
        wants = "no throw"
        row.how = { k: "throw alone", why: "its result has no term that Lean compares" }
      } else if (o.k === "returned") {
        try {
          answer = `if v == (${print(o.value, fn.result)} : type_of% v) then "same" else "value"`
          wants = "same"
        } catch (error) {
          // Node gave what the type excludes: Lean has to stop, or to keep the value where a literal type is only the text or the number of it.
          if (!(error instanceof NotOfItsType)) throw error
          const kept = whole(() => print(o.value, ofKind(fn.result)))
          if (kept !== undefined) answer = `if v == (${kept} : type_of% v) then "same" else "value"`
        }
      }
      prints.push(`"@${prints.length} " ++ (match (show TsLean.JsResult TsLean.TslValue _ from ${entry.lean} ${terms}).run with | some (.ok v) => ${answer} | some (.error (.model _)) => "model" | some (.error _) => "throws" | none => "no end")`)
      asked.push({ id: fn.id, text, node: o.k === "threw" ? `throws ${short(o.thrown)}` : short(o.value), wants })
    })
  }

  if (asked.length > 0) {
    const { output } = await lean(programText(translation, modules), { name: "ThrowFree", prints, runTimeoutMs: 300_000 })
    const answers = new Map([...output.matchAll(/^@(\d+) (same|value|model|throws|no end)$/gm)].map(([, i, answer]) => [Number(i), answer!]))
    const errors = output.split("\n").filter((line) => line.includes("error"))
    asked.forEach(({ id, text, node, wants }, i) => {
      const row = rows.get(id)!
      const answer = answers.get(i)
      if (answer === undefined) row.faults.push(`${text}: Node ${node}, and Lean gives no answer: ${(errors[0] ?? "no error").slice(0, 300)}`)
      else if (answer === "model") row.stopped++
      else if (answer === "same" || (answer === "value" && wants === "no throw")) row.same++
      else row.faults.push(`${text}: Node ${node}, Lean ${answer === "value" ? "another value" : answer}`)
    })
  }
  return [...rows].map(([id, row]) => ({ id, ...row }))
}
