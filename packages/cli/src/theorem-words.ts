import { functionInputDuties, mergedValuesInWords, type Assumption, type FunctionInputDuty } from "@ts-lean/tsir"
import { familyOf, namedBy, withoutModule } from "./assumption-families.ts"
import type { CALLERS_KIND } from "./caller-inputs.ts"
import type { INPUT_DOMAIN_KIND, TheoremBoundary } from "./claims.ts"

/** What the screen says beside a theorem of each boundary and assumption that the report file has (T-P6-593). Both tables have a key for
 * each kind that the report can hold, so a new kind without words does not type-check. */

/** The kinds of an entry of the assumption register (EL-COMP-013 §4). */
export type AssumptionKind =
  | Assumption["k"]
  | "realm-reliance" | "exact-boundary" | "fixture-deviation" | "external-hypothesis" | "model-boundary" | "proof-build"
  | typeof INPUT_DOMAIN_KIND | typeof CALLERS_KIND

export const BOUNDARY_WORDS: Readonly<Record<TheoremBoundary, string>> = {
  "model-fault": "the model may stop where Node does not, and says nothing of Node there",
  "fidelity-refuted": "Node answered otherwise than the model in a function that it is about or that this one calls",
  "not-compared": "about a function never compared with Node: only the translator says that the model answers as the TypeScript does",
  "stop-unseen": "MAY BE FALSE IN NODE: the model may have stopped where Node throws or goes on, and the statement does not rule that out",
}

export const ASSUMPTION_WORDS: Readonly<Record<AssumptionKind, string>> = {
  realm: "the program runs as the model takes it to",
  "realm-reliance": "an object of a caller or the time zone of the host is as described",
  cast: "an `as` tells the truth about its value",
  nonNull: "a value with `!` is neither null nor undefined",
  any: "no assumption: a value of type `any` is taken as `unknown`",
  tsIgnore: "no assumption: a comment silences an error of TypeScript, and what an error of the types touches is refused",
  external: "code outside the program behaves as described",
  numberInput: "no assumption: a caller may give any number, and the model has a value for each",
  compilerOption: "a compiler option is set as described",
  exact: "an argument has no fields but the declared ones (`//@ exact`)",
  "exact-boundary": "an argument has no fields but the declared ones (`//@ exact`)",
  "input-domain": "an argument passes the checks of its schema",
  "caller-input": "every caller passes values of the declared types, no list with an empty place or a member of its own, and no value that contains itself",
  "fixture-deviation": "the file was changed from its origin, and the theorem is about the changed one",
  "external-hypothesis": "the theorem assumes something of code that the model does not define",
  "model-boundary": "the model, or the build of the proofs, has a limit that is described",
  "proof-build": "the build code of the packages is honest: it ran with your rights and without a wall",
}

/** What the screen says of an entry: the words of its family where it has some, since the families of one kind can assume different things; else those of its kind. */
const wordsOf = (id: string, kind: AssumptionKind): string => familyOf(id, kind)?.words ?? ASSUMPTION_WORDS[kind]

/** `ids` of the register by what the screen says of them, each text once, in the order of its first entry. */
export function assumptionsText(ids: readonly string[], kindOf: ReadonlyMap<string, AssumptionKind>): string {
  const byWords = new Map<string, string[]>()
  for (const id of ids) {
    const words = wordsOf(id, kindOf.get(id)!)
    byWords.set(words, [...(byWords.get(words) ?? []), id])
  }
  return [...byWords].map(([words, own]) => `${own.join(" ")} (${words})`).join(", ")
}

/** The boundaries of one theorem. `stopping`: the functions it reaches in which the model may stop. */
export function boundariesText(boundaries: readonly TheoremBoundary[], stopping: readonly string[]): string {
  return boundaries.map((b) => ` · ${BOUNDARY_WORDS[b]}${b === "model-fault" && stopping.length > 0 ? ` (${stopping.join(", ")})` : ""}`).join("")
}

/** One line for each boundary that a theorem has, without the table of the theorems too. The theorems that may be false in Node, or say less of it than they seem to, are named. */
export function boundaryLines(command: string, theorems: readonly { readonly name: string; readonly boundaries: readonly TheoremBoundary[] }[]): string[] {
  return (Object.keys(BOUNDARY_WORDS) as TheoremBoundary[]).flatMap((b) => {
    const own = theorems.filter((t) => t.boundaries.includes(b)).map((t) => t.name)
    return own.length === 0 ? [] : [`${command}: ${own.length} of ${theorems.length} theorems, boundary ${b}: ${BOUNDARY_WORDS[b]}${b === "stop-unseen" ? `: ${own.join(", ")}` : ""}`]
  })
}

const isFunctionInput = (id: string): boolean => familyOf(id, "external")?.name === "function-input"

/** What a function that is given must do, by what its entries assume of it, and in the summary what one does that breaks the claim. */
const DUTY_WORDS: Readonly<Record<FunctionInputDuty, { readonly must: string; readonly breaks: string }>> = {
  answers: { must: "answer equal calls equally and tell apart nothing that the model holds as one", breaks: "answers equal calls differently, or tells apart what the model holds as one" },
  writes: { must: "write nothing it is handed and keep none of it", breaks: "writes or keeps what it is handed" },
  reads: { must: "read no argument past those its type shows", breaks: "reads an argument past those its type shows" },
  ends: { must: "end with a value, with one typed failure or with one defect", breaks: "ends with a failure and a defect in one cause, with an interruption or with an empty cause" },
}
const DUTIES = Object.keys(DUTY_WORDS) as FunctionInputDuty[]
const dutiesOf = (ids: readonly string[], statementOf: ReadonlyMap<string, string>): ReadonlySet<FunctionInputDuty> =>
  new Set(ids.filter(isFunctionInput).flatMap((id) => functionInputDuties(statementOf.get(id)!)))

/** What the row of a theorem says of the functions that it is given (T-P6-716): each once, by the name that the source has at the call (a parameter, a
 * field, the operation of a port) and the declaration that has the call, with all that its entries `ids` (`a:function-input`) assume of it. */
export function functionInputsText(ids: readonly string[], statementOf: ReadonlyMap<string, string>): string {
  const entries = new Map<string, string[]>()
  for (const id of ids.filter(isFunctionInput)) {
    const name = `${/ASSUMED\): (?:the|an) [^`,]*(`[^`]+`)/.exec(statementOf.get(id)!)?.[1] ?? "a function"} of ${namedBy(withoutModule(id))!.decl}`
    entries.set(name, [...(entries.get(name) ?? []), id])
  }
  const byDuties = new Map<string, string[]>()
  for (const [name, own] of entries) {
    const duties = dutiesOf(own, statementOf)
    const must = DUTIES.filter((duty) => duties.has(duty)).map((duty) => DUTY_WORDS[duty].must).join(", and ")
    byDuties.set(must, [...(byDuties.get(must) ?? []), name])
  }
  return [...byDuties].map(([must, names]) => ` · ${names.join(", ")} must ${must}`).join("")
}

/** What the row of a declaration says beside the functions that it is given: the assumptions `ids` that a reader takes for no assumption of this
 * declaration, because they speak of when it runs (T-P6-312). */
const RUN_WORDS: Readonly<Record<string, string>> = {
  "realm.5, located": "where the stack is full, Node goes on behind its `try`, and the model never does",
  "held-early": "called before the values that it reads are there, it finds none in Node, and the model has them",
}
export function runText(ids: readonly string[], kindOf: ReadonlyMap<string, AssumptionKind>): string {
  const families = new Set(ids.map((id) => familyOf(id, kindOf.get(id)!)?.name))
  return Object.entries(RUN_WORDS).map(([family, words]) => (families.has(family) ? ` · ${words}` : "")).join("")
}

/** What a line about assumed functions adds where the program lists the keys of an object that one of them gives (T-P6-793): JavaScript has one order for them, and the
 * model has the one that the assumption says. `names`: the functions, `by`: the declarations that list. */
export const keyOrderText = (names: readonly string[], by: readonly string[]): string =>
  names.length === 0 ? "" : `; the keys of an object that ${names.join(" or ")} gives must be in the order of JavaScript, since ${by.join(", ")} can list them: the array indexes first and rising ("0" to "4294967294", without a leading zero), then the others as they were inserted`

/** What "equal" means in the theorems, and what a function that they are given must not do. None for theorems with neither. */
export function mergedLines(command: string, theorems: readonly { readonly name: string; readonly assumptions: readonly string[]; readonly equates: boolean }[], statementOf: ReadonlyMap<string, string>): string[] {
  const given = theorems.filter((t) => t.assumptions.some(isFunctionInput))
  const duties = dutiesOf(given.flatMap((t) => t.assumptions), statementOf)
  const equal = theorems.filter((t) => t.equates).map((t) => t.name)
  return [
    ...(given.length === 0 ? [] : [`${command}: ${given.length} of ${theorems.length} theorems rest on a function that code outside the program gives, and the row of each says what of it: they say nothing of one that ${DUTIES.filter((duty) => duties.has(duty)).map((duty) => DUTY_WORDS[duty].breaks).join(", or that ")}`]),
    ...(equal.length === 0 ? [] : [`${command}: ${equal.length} of ${theorems.length} theorems speak of equal values that can hold an object, a list, a function or an \`unknown\`: equal means equal in the model, and Node can tell apart what the model holds as one: ${equal.join(", ")}`]),
    ...(equal.length === 0 && !duties.has("answers") ? [] : [`${command}: the model holds as one: ${mergedValuesInWords()}`]),
  ]
}

/** What Lean printed over several lines, on one: an id of the register is one line, and so is a row of the screen (T-P6-848). Only the ends of the lines are
 * layout; a space inside a text of the program is part of it. */
export const oneLine = (printed: string): string => printed.replace(/\n */g, " ")

/** How long a premise, or the type of an input, may be to stand in the row of its theorem. */
const SHORT = 80
/** What a theorem is given, and what of it never is there (`TheoremInput`, `never` of the report). */
interface Given {
  readonly hypotheses: readonly { readonly kind: string; readonly binder: string; readonly type: string }[]
  readonly inputs?: readonly { readonly binder: string; readonly type: string; readonly premise: boolean }[]
  readonly never?: number | null
}

/** What the row of a theorem says of what it is given: every input with its type, and every premise (T-P6-848). One that is too long for the row stands
 * there by its name. What it assumes of code outside the model is no premise, and has an entry of its own. */
export function givenText({ hypotheses, inputs = [] }: Given): string {
  const outside = new Set(hypotheses.filter(({ kind }) => kind === "external").map(({ binder, type }) => `${binder}\0${type}`))
  const given = inputs.filter(({ binder, type }) => !outside.has(`${binder}\0${type}`)).map((each) => ({ ...each, type: oneLine(each.type) }))
  const byType = new Map<string, string[]>()
  for (const { binder, type } of given.filter(({ premise }) => !premise)) byType.set(type, [...(byType.get(type) ?? []), binder])
  const values = [...byType].map(([type, names]) => (type.length <= SHORT ? `\`${names.join(" ")} : ${type}\`` : `\`${names.join(" ")}\` (see the report)`))
  const premises = given.filter(({ premise }) => premise).map(({ binder, type }) => (type.length <= SHORT ? `\`${type}\`` : `\`${binder}\` (see the report)`))
  return `${values.length === 0 ? "" : ` · for every ${values.join(", ")}`}${premises.length === 0 ? "" : ` · under ${premises.length} premise${premises.length === 1 ? "" : "s"}: ${premises.join(", ")}`}`
}

/** One line for each theorem that says nothing, since nobody can give all its inputs and premises. */
export function neverLines(command: string, theorems: readonly ({ readonly name: string } & Given)[]): string[] {
  return theorems.flatMap(({ name, inputs = [], never }) => {
    if (never === undefined) return []
    const one = never === null ? undefined : inputs[never]
    const why = one === undefined ? `its ${inputs.every(({ premise }) => premise) ? "premises can never hold together" : `${inputs.some(({ premise }) => premise) ? "inputs and premises" : "inputs"} can never be given together`}` : one.premise ? `its premise \`${oneLine(one.type)}\` can never hold` : `there is no value for its input \`${one.binder} : ${oneLine(one.type)}\``
    return [`${command}: theorem ${name} SAYS NOTHING: ${why}`]
  })
}
