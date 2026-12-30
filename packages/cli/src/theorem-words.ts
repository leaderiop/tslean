import type { Assumption } from "@ts-lean/tsir"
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
  zeros: "0 and -0 count as one number in what it says, as for `===`: `Object.is` and `1 / x` tell them apart in Node",
  "stop-unseen": "MAY BE FALSE IN NODE: the model may have stopped where Node throws or goes on, and the statement does not rule that out",
}

export const ASSUMPTION_WORDS: Readonly<Record<AssumptionKind, string>> = {
  realm: "the program runs as the model takes it to: nobody has changed the built-in objects, and nothing else runs meanwhile",
  "realm-reliance": "the fields of an object are plain data of its own",
  cast: "an `as` tells the truth about its value",
  nonNull: "a value with `!` is neither null nor undefined",
  any: "no assumption: a value of type `any` is taken as `unknown`",
  tsIgnore: "an error of TypeScript that the source silences does not stop the program",
  external: "code outside the program behaves as described",
  numberInput: "two numbers are equal where the model holds them as one, as it does 0 and -0",
  compilerOption: "a compiler option is set as described",
  exact: "an argument has no fields but the declared ones (`//@ exact`)",
  "exact-boundary": "an argument has no fields but the declared ones (`//@ exact`)",
  "input-domain": "an argument passes the checks of its schema",
  "caller-input": "every caller passes values of the declared types",
  "fixture-deviation": "the file was changed from its origin, and the theorem is about the changed one",
  "external-hypothesis": "the theorem assumes something of code that the model does not define",
  "model-boundary": "the model, or the build of the proofs, has a limit that is described",
  "proof-build": "the build code of the packages is honest: it ran with your rights and without a wall",
}

/** `ids` of the register, each kind once with its words, in the order of its first entry. */
export function assumptionsText(ids: readonly string[], kindOf: ReadonlyMap<string, AssumptionKind>): string {
  const byKind = new Map<AssumptionKind, string[]>()
  for (const id of ids) {
    const kind = kindOf.get(id)!
    byKind.set(kind, [...(byKind.get(kind) ?? []), id])
  }
  return [...byKind].map(([kind, own]) => `${own.join(" ")} (${ASSUMPTION_WORDS[kind]})`).join(", ")
}

/** The boundaries of one theorem. `stopping`: the functions it reaches in which the model may stop. */
export function boundariesText(boundaries: readonly TheoremBoundary[], stopping: readonly string[]): string {
  return boundaries.map((b) => ` · ${BOUNDARY_WORDS[b]}${b === "model-fault" && stopping.length > 0 ? ` (${stopping.join(", ")})` : ""}`).join("")
}

/** One line for each boundary that a theorem has, without the table of the theorems too. The theorems that may be false in Node, or say less of it than they seem to, are named. */
export function boundaryLines(command: string, theorems: readonly { readonly name: string; readonly boundaries: readonly TheoremBoundary[] }[]): string[] {
  return (Object.keys(BOUNDARY_WORDS) as TheoremBoundary[]).flatMap((b) => {
    const own = theorems.filter((t) => t.boundaries.includes(b)).map((t) => t.name)
    return own.length === 0 ? [] : [`${command}: ${own.length} of ${theorems.length} theorems, boundary ${b}: ${BOUNDARY_WORDS[b]}${b === "stop-unseen" || b === "zeros" ? `: ${own.join(", ")}` : ""}`]
  })
}
