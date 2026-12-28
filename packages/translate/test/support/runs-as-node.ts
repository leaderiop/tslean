import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { expect } from "vitest"
import type { TsirModule } from "@ts-lean/tsir"
import { type Translation, translate } from "../../src/translation.ts"
import { HEADER, REPO, lean } from "./lean-probe.ts"

/** Every exported function `(n: number) => number | boolean` of some modules of a program, run in Node and `#guard`ed in the emitted
 * Lean of the whole program. */

const ARGS = [0, 1, 2, 30]

/** What a test gives the externals of a program to run it: the Lean term of each, by the end of its name (`freeze_76c230b4`), over its
 * operands `p0`, `p1` … . */
export type Externals = Readonly<Record<string, string>>

/** `External.lean` with those definitions; an external that has none is an error, and so is a definition that no external has. */
function definedExternals(translation: Translation, given: Externals): string {
  const lines = translation.files[`${translation.root}/External.lean`]!.split("\n").filter((line) => !line.startsWith("import "))
  const nameOf = (line: string): string => /^opaque (\S+)/.exec(line)![1]!
  const left = new Set(Object.keys(given))
  const text = lines.map((line) => {
    if (!line.startsWith("opaque ")) return line
    const key = Object.keys(given).find((end) => nameOf(line).endsWith(`_${end}`))
    if (key === undefined) throw new Error(`no definition of the external ${line}`)
    left.delete(key)
    return `${line.replace(/^opaque/, "def")} := ${given[key]}`
  })
  expect([...left]).toEqual([])
  return text.join("\n")
}

/** The modules as one Lean text, each after the ones it imports: `order` is their paths. */
const programText = (modules: readonly TsirModule[], translation: Translation, order: readonly string[], externals: Externals | undefined): string =>
  [HEADER(modules), ...(externals === undefined ? [] : [definedExternals(translation, externals)]), ...order.map((p) => translation.files[translation.modules.get(p)!.file]!).map((file) => file.slice(file.indexOf("namespace ")))].join("\n")

const num = (v: number): string => `(TsLean.JsNum.int (${v}))`
const guard = (ref: string, arg: number, node: unknown): string =>
  `#guard (match (show TsLean.JsResult TsLean.TslValue _ from ${ref} ${num(arg)}).run with | some (.ok v) => ${typeof node === "boolean" ? `v == ${node}` : `decide (v = ${num(node as number)})`} | _ => false)`

const failsAt = (ref: string, arg: number): string => `#guard (match (show TsLean.JsResult TsLean.TslValue _ from ${ref} ${num(arg)}).run with | some (.error (.model .unsupported)) => true | _ => false)`

export interface NodeRun {
  /** The names of the functions that ran, `module.function`. */
  readonly ran: readonly string[]
  readonly agrees: { readonly status: number | null; readonly output: string }
  /** The same with one answer changed: the probe must reject it. */
  readonly wrong: { readonly status: number | null; readonly output: string }
}

/** Runs the functions of `run` (all their exports that take one number), modules of `dir`. `fails` has, by `module.function`, the
 * arguments at which a claim of the program is false and the model must fail. */
export async function runsAsNode(modules: readonly TsirModule[], dir: string, order: readonly string[], run: Readonly<Record<string, readonly string[]>>, externals?: Externals, fails: Readonly<Record<string, readonly number[]>> = {}): Promise<NodeRun> {
  const translation = translate(modules)
  expect([...translation.declarations].filter(([, d]) => d.status === "refused")).toEqual([])
  const paths = order.map((name) => `${dir}/${name}.ts`)
  const ran: string[] = []
  const guards: string[] = []
  let wrong = ""
  for (const [name, functions] of Object.entries(run)) {
    const path = `${dir}/${name}.ts`
    const node = (await import(pathToFileURL(join(REPO, path)).href)) as Record<string, (n: number) => unknown>
    for (const fn of functions) {
      const { lean: ref } = translation.declarations.get(`v:${path}#${fn}`) as { readonly lean: string }
      ran.push(`${name}.${fn}`)
      guards.push(...ARGS.map((arg) => (fails[`${name}.${fn}`]?.includes(arg) === true ? failsAt(ref, arg) : guard(ref, arg, node[fn]!(arg)))))
      const value = node[fn]!(ARGS[2]!)
      wrong = guard(ref, ARGS[2]!, typeof value === "boolean" ? !value : (value as number) + 1)
    }
  }
  const text = programText(modules, translation, paths, externals)
  return { ran, agrees: await lean(`${text}\n${guards.join("\n")}\n`), wrong: await lean(`${text}\n${wrong}\n`) }
}
