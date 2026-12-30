import { writeFileSync } from "node:fs"
import { join } from "node:path"
import { pathToFileURL } from "node:url"
import type { TsirModule } from "@ts-lean/tsir"
import { translate } from "../../src/translation.ts"
import { HEADER, derivingInstance, lean } from "./lean-probe.ts"
import type { UnionProgram, UnionRun } from "./random-unions.ts"
import { NotOfItsType } from "./scalar-terms.ts"
import { valuePrinter } from "./value-printer.ts"

/** What Node and Lean answer for the functions without parameters of some modules (T-P6-572). */

/** `refused` by the front end or the translator, `model` where the model fails with `unsupported`, `=` where Lean has Node's value, or how else it ends. */
export type Answer = "refused" | "model" | "=" | string
type Exports = Readonly<Record<string, () => unknown>>

export const nodeOf = (root: string, path: string): Promise<Exports> => import(pathToFileURL(join(root, path)).href) as Promise<Exports>

/** The Lean term of a value, or `undefined` for one outside its type: a false claim lets Node give it, and no Lean value is equal to it. */
function printed(print: () => string): string | undefined {
  try {
    return print()
  } catch (error) {
    if (error instanceof NotOfItsType) return undefined
    throw error
  }
}

/** What Lean answers for each function without parameters of `names`, beside Node. All the modules are one Lean text. */
export async function answers(modules: readonly TsirModule[], names: ReadonlyMap<string, readonly string[]>, root: string, probe: string, compared: readonly string[] = []): Promise<ReadonlyMap<string, Answer>> {
  const found = new Map<string, Answer>()
  const [text, asked, prints]: [string[], string[], string[]] = [[HEADER(modules)], [], []]
  const { files, modules: emitted, declarations } = translate(modules)
  for (const module of modules) {
    const { path } = module
    const file = files[emitted.get(path)!.file]!
    text.push(file.slice(file.indexOf("namespace ")))
    const node = await nodeOf(root, path)
    for (const name of names.get(path)!) {
      const [key, own] = [`${path.slice(path.lastIndexOf("/") + 1, -3)}.${name}`, declarations.get(`v:${path}#${name}`)]
      if (own === undefined || own.status !== "emitted") {
        found.set(key, "refused")
        continue
      }
      asked.push(key)
      const print = valuePrinter([module])
      const { result } = module.functions.find((f) => f.name === name)!
      const given = node[name]!()
      const value = printed(() => print(given, result))
      prints.push(`(match (show TsLean.JsResult TsLean.TslValue _ from ${own.lean}).run with | some (.ok v) => if ${value === undefined ? "false" : `v == (${value} : type_of% v)`} then "=" else "another value" | some (.error (.model .unsupported)) => "model" | some (.error (.thrown _)) => "throws" | some (.error _) => "another failure" | none => "no end")`)
    }
  }
  const { output, status } = await lean(`${text.join("\n")}\n${derivingInstance("BEq", compared, text.join("\n"))}\n`, { name: probe, prints, runTimeoutMs: 400000 })
  const errors = output.split("\n").filter((line) => /: error/.test(line))
  if (errors.length > 0 || status !== 0) throw new Error(`Lean rejects the text (exit ${status}): ${errors.slice(0, 5).join("\n")}`)
  const lines = output.split("\n").filter((line) => /^(?:=|model|throws|no end|another value|another failure)$/.test(line))
  if (lines.length !== asked.length) throw new Error(`${lines.length} answers to ${asked.length} questions`)
  asked.forEach((key, i) => found.set(key, lines[i]!))
  return found
}

interface TypeErrors {
  readonly errors: readonly { readonly span: { readonly file: string; readonly line: number } }[]
}
/** The class of the front end, or the one of a recorded refusal. */
const isTypeErrors = (error: unknown): error is TypeErrors => error instanceof Error && error.name === "ProjectErrors"

/** Writes the programs as `gen/<name>.ts` and reads them, without the functions that have a type error: a cast between unions with nothing in
 * common is one. */
export async function wellTyped(root: string, programs: readonly { readonly name: string; readonly lines: readonly string[] }[], read: () => Promise<{ readonly program: { readonly modules: readonly TsirModule[] } }>): Promise<readonly TsirModule[]> {
  const lines = new Map(programs.map((p) => [`gen/${p.name}.ts`, p.lines]))
  for (let round = 0; ; round++) {
    for (const [file, text] of lines) writeFileSync(join(root, file), `${text.join("\n")}\n`)
    try {
      return (await read()).program.modules
    } catch (error) {
      if (!isTypeErrors(error) || round > 3) throw error
      for (const [file, text] of lines) {
        const bad = new Set(error.errors.filter((e) => e.span.file === file).map((e) => /^export function (\w+)\(/.exec(text[e.span.line - 1]!)![1]!))
        lines.set(file, text.filter((line) => !bad.has(/^export function (\w+?)(?:_\d+)?\(\): /.exec(line)?.[1] ?? "") && !bad.has(/^export function (\w+)\(/.exec(line)?.[1] ?? "")))
      }
    }
  }
}

export interface UnionVerdict {
  /** The answer of each function that has a type, by `<program>.<function>`, and the run it is of. */
  readonly found: ReadonlyMap<string, Answer>
  readonly runs: ReadonlyMap<string, UnionRun>
  /** The functions whose value Node does not give, and those whose claim is true but fails in the model. Both must be empty. */
  readonly wrong: readonly string[]
  readonly lost: readonly string[]
  readonly count: (answer: Answer) => number
}

/** Runs generated programs in Node and in Lean. `read` extracts `gen/tsconfig.json` of the directory `root`. */
export async function unionVerdict(programs: readonly UnionProgram[], root: string, read: Parameters<typeof wellTyped>[2], probe: string): Promise<UnionVerdict> {
  const modules = await wellTyped(root, programs, read)
  const runs = new Map<string, UnionRun>()
  const names = new Map<string, readonly string[]>()
  for (const { name, runs: all } of programs) {
    const path = `gen/${name}.ts`
    const node = await nodeOf(root, path)
    const typed = all.filter((run) => node[run.name] !== undefined)
    names.set(path, typed.map((run) => run.name))
    for (const run of typed) runs.set(`${name}.${run.name}`, run)
  }
  const found = await answers(modules, names, root, probe)
  return {
    found,
    runs,
    wrong: [...found].filter(([, answer]) => !["refused", "model", "="].includes(answer)).map(([name, answer]) => `${name}: ${answer}`),
    lost: [...found].filter(([name, answer]) => answer === "model" && runs.get(name)!.fits).map(([name]) => name),
    count: (answer) => [...found.values()].filter((a) => a === answer).length,
  }
}
