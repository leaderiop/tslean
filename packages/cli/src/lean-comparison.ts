import type { LeanReplay } from "@ts-lean/smt"
import { PART_LIMIT } from "@ts-lean/tsir"

/** What the terminal says of the comparison with Lean (EL-COMP-010 §7): how many of the replayed counterexamples Lean was compared
 * on, and for the others why not and what to do. `analyze` prints it beside its result and `report` beside the verdict: a side that
 * was left out and that only the report file names is read as one that passed. */

/** One replayed counterexample: the function, and what Lean said of it. */
export interface ReplayedInLean {
  readonly at: string
  readonly lean: LeanReplay
}

const plural = (n: number, one: string, many = `${one}s`): string => `${n} ${n === 1 ? one : many}`

/** At most this many functions are named for one reason. */
const NAMED = 5
const named = (names: readonly string[]): string => {
  const each = [...new Set(names)]
  return each.length <= NAMED ? each.join(", ") : `${each.slice(0, NAMED).join(", ")} and ${each.length - NAMED} more`
}

/** A message of several lines in one: a line of it could read as a result of the command. */
const oneLine = (text: string): string => text.trim().replace(/\s*[\r\n]\s*/g, " ")

const REPLACES = "To compare them, "

/** Why `lean` compared nothing and what to do about it; `null`: it was compared. */
function notCompared(lean: LeanReplay): { readonly why: string; readonly todo: string } | null {
  switch (lean.k) {
    case "agree":
    case "diverge":
      return null
    case "harness":
      return { why: "the answer of Lean could not be judged", todo: "This is a fault of ts-lean: the lines `harness` above say what came" }
    case "outside":
      switch (lean.reason) {
        case "crash":
          return { why: "the Lean program started and died", todo: `${REPLACES}see that it has enough memory, and run it alone to see its message` }
        case "div?":
          return { why: "Lean gave no answer in time", todo: "The input may have no end, or the machine is busy: run it again" }
        case "node-stack":
          return { why: "Node ran out of its call stack", todo: "The Lean model has no such limit, so there is nothing to compare" }
        case "node-size":
          return { why: `what Node gave has more than ${PART_LIMIT.toLocaleString("en-US")} parts`, todo: "Values of that size are not written out to be compared: take a smaller input" }
        case "error-message":
          return { why: "both sides throw the same kind of error, and the Lean model does not have its message", todo: "Catch the error in the function to have what it does then compared" }
        case "lean-depth":
          return { why: "the result has more levels than Lean writes out", todo: "The first 10000 levels are the same on both sides, and what lies below is not known" }
        default:
          return { why: `one side gave no value to compare (${lean.reason})`, todo: "The Lean model does not cover this input, or Node gave no answer in time" }
      }
    case "skipped": {
      const why = oneLine(lean.reason)
      if (why === "disabled") return { why: "it was switched off", todo: `${REPLACES}run again without \`--lean-replay off\`` }
      if (why.startsWith("oracle unavailable: ts-lean internal error")) return { why, todo: "This is a fault of ts-lean, not of the program" }
      if (why.startsWith("oracle unavailable")) return { why, todo: `${REPLACES}repair this and run again${oracleAdvice(why)}` }
      if (why.endsWith("which its declared type does not have")) return { why, todo: "No caller can pass this value, and none near it that a caller can pass breaks the claim" }
      if (why.startsWith("not replayed: ")) return { why, todo: `${REPLACES}${unreplayable(why)}` }
      if (why.startsWith("no oracle entry")) return { why, todo: "The function has no Lean: rewrite what the refusal names" }
      if (why.startsWith("argument")) return { why, todo: "Values of this type cannot be sent to Lean, so a function that takes one is never compared" }
      return { why, todo: "See the row in the report" }
    }
  }
}

/** The way out of an oracle that is missing, where its reason tells it. */
function unreplayable(why: string): string {
  if (why.includes("does not export")) return "export it"
  if (why.includes(" has a comment `")) return "write the contract of that comment in a line that begins with `//@`"
  if (why.includes("that ts-lean did not read")) return "repair the annotation that is named below"
  if (why.includes("whether a caller can pass it")) return "give the parameter a type of its own, of numbers, texts, or template texts"
  return why.includes("is a function") ? "write an exported function that calls it with a function of its own" : "write it as an exported function that takes the fields as a record"
}

function oracleAdvice(why: string): string {
  if (why.includes("could not start")) return ": `--oracle` has to name a program that runs"
  if (why.includes("timed out")) return ": `--oracle-build-timeout <seconds>` gives the build more time"
  if (why.includes("lakefile.toml")) return ": `--root <dir>` has to name the repository of ts-lean"
  if (why.includes("lake build tsl-oracle failed")) return ": `ts-lean verify` on the same project shows every error of Lean with its place"
  return ""
}

/** The lines about Lean, `command` the name each starts with. The first has the count, so a part that was left out never passes for one
 * that agreed. */
export function leanComparisonLines(command: string, replayed: readonly ReplayedInLean[]): string[] {
  if (replayed.length === 0) return [`${command}: Lean was not asked: there was no counterexample to compare`]
  const groups = new Map<string, { readonly why: string; readonly todo: string; readonly at: string[] }>()
  for (const { at, lean } of replayed) {
    const none = notCompared(lean)
    if (none === null) continue
    const group = groups.get(none.why)
    if (group === undefined) groups.set(none.why, { ...none, at: [at] })
    else group.at.push(at)
  }
  const missing = [...groups.values()].reduce((n, g) => n + g.at.length, 0)
  const diverged = replayed.filter((r) => r.lean.k === "diverge").length
  const agreed = replayed.length - missing - diverged
  const said = `${agreed} agreed, ${diverged} did not`
  if (missing === 0) return [`${command}: Lean was compared on ${plural(replayed.length, "counterexample")}: ${said}`]
  return [
    `${command}: LEAN WAS NOT COMPARED on ${missing} of ${plural(replayed.length, "counterexample")}${missing === replayed.length ? "" : `; of the others ${said}`}. Nothing here says that the Lean of these functions is right`,
    ...[...groups.values()].map((g) => `${command}:   ${g.at.length} (${named(g.at)}): ${g.why}. ${g.todo}.`),
  ]
}

/** The lines about what the front end refused and `analyze` therefore never looked at. */
export function notAnalyzedLines(refused: readonly string[]): string[] {
  return refused.length === 0 ? [] : [`analyze: NOT ANALYZED: the front end refused ${plural(refused.length, "function or constant", "functions or constants")}: ${named(refused)}. \`ts-lean extract\` says why`]
}

/** The translator threw on the whole program, and what the comparison then knew of `functions` was read from their TSIR. */
export interface TranslatorFailure {
  readonly message: string
  readonly functions: readonly string[]
}

/** The line about a {@link TranslatorFailure}: a fault of ts-lean, and none of the program. */
export function translatorFailureLines(command: string, failure: TranslatorFailure | undefined): string[] {
  if (failure === undefined) return []
  const { functions } = failure
  return [`${command}: INTERNAL ERROR OF TS-LEAN: the translator stopped on this program: ${oneLine(failure.message)}. This is a fault of ts-lean, not of the program: please report it. So what ts-lean knew of ${plural(functions.length, "function")} was read from the TSIR alone, without what the translator refuses: ${functions.join(", ")}`]
}

/** The line about functions of which the translator says nothing though it ended: it refused the program as a whole. */
export function readFromTsirLines(command: string, functions: readonly string[]): string[] {
  return functions.length === 0 ? [] : [`${command}: THE TRANSLATOR REFUSED THE WHOLE PROGRAM, so what ts-lean knew of ${plural(functions.length, "function")} was read from the TSIR alone: ${functions.join(", ")}. \`ts-lean verify\` on the same project says why`]
}

/** The line about the modules that a command on the corpus leaves out, `scope` the path prefix of those it takes. */
export function outsideScopeLines(command: string, done: string, scope: string, modules: readonly string[]): string[] {
  return modules.length === 0 ? [] : [`${command}: ${done}: ${plural(modules.length, "module")} outside \`${scope}\`: ${modules.join(", ")}`]
}
