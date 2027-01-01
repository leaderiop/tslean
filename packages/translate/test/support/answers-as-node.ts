import { join } from "node:path"
import { pathToFileURL } from "node:url"
import type { TsirModule } from "@ts-lean/tsir"
import { translate } from "../../src/translation.ts"
import { HEADER, REPO, moduleText } from "./lean-probe.ts"
import { scalarTerm } from "./scalar-terms.ts"

/** What a function `(k: number) => string` gives in Node: its text, or the message of the `Error` that it throws. */
export interface Answer {
  readonly fn: string
  readonly k: number
  readonly threw: boolean
  readonly text: string
}

/** The answers of every exported function of `file` at each of `cases`. */
export async function answersInNode(file: string, cases: readonly number[]): Promise<readonly Answer[]> {
  const node = (await import(pathToFileURL(join(REPO, file)).href)) as Readonly<Record<string, unknown>>
  return Object.entries(node).filter(([, run]) => typeof run === "function").flatMap(([fn, run]) => cases.map((k) => {
    try {
      return { fn, k, threw: false, text: (run as (k: number) => string)(k) }
    } catch (error) {
      return { fn, k, threw: true, text: (error as Error).message }
    }
  }))
}

/** The emitted Lean of `file` with a `#guard` for each answer: the same text, or an error thrown with the same message. */
export function guardedAnswers(modules: readonly TsirModule[], file: string, answers: readonly Answer[]): string {
  const { declarations } = translate(modules)
  const mod = modules.find((m) => m.path === file)!
  const guards = answers.map(({ fn, k, threw, text }) => {
    const emitted = declarations.get(`v:${file}#${fn}`)!
    if (emitted.status !== "emitted") throw new Error(`${fn} is ${emitted.status}`)
    const arm = threw ? "some (.error (.thrown (.recV [(_, _), (_, .str v)])))" : "some (.ok v)"
    return `#guard (match (${emitted.lean}${emitted.errorType === "generic" ? " (ε := Empty)" : ""} ${scalarTerm(k)}).run with | ${arm} => v == ${scalarTerm(text)} | _ => false) -- ${fn} ${k}`
  })
  return [HEADER([mod]), ...moduleText(mod), ...guards].join("\n") + "\n"
}
