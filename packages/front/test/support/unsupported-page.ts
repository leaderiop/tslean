/** The text of `docs/unsupported-features.md` (T-P6-329), made from the samples of EL-COMP-016 and the registered titles and
 * hints. `scripts/gen-unsupported-features.mjs` writes it, and `../construct-coverage.test.ts` compares it. */
import { CODES } from "../../src/diagnostics.ts"
import { TYPE_CODES } from "../../src/types/codes.ts"
import type { Sample } from "./construct-samples.ts"
import { REFUSAL_PROJECTS } from "./refusal-projects.ts"

export const PAGE = "docs/unsupported-features.md"
/** What follows this line is about the old dialect and written by hand. */
export const LEGACY = "## The legacy effect-lean dialect"

/** What to write instead, for the codes that have no hint in a registry. */
export const INSTEAD: Readonly<Record<string, string>> = {
  "TSL-E260": "Write `//@ requires <condition>`, `//@ ensures <condition on __result and the parameters>` or `//@ exact <parameter>`.",
  "TSL-E261": "Put the `//@` lines directly above the function, and see that the function itself is not refused.",
  "TSL-E262": "Write a condition over the parameters and `__result` with their own types, in forms that a function body can have too.",
  "TSL-E263": "Give the parameter another name: `__result` is the result in an `ensures`.",
  "TSL-E500": "Write it with a form that the page of the constructs calls modelled: for a tuple, read its members by their index, and for `...(t && { k })` with a `t` of a type parameter, write `...(t ? { k } : {})`.",
  "TSL-E502": "Give the constant a value without a loop or an operation that can fail, or make it a function.",
  "TSL-E504": "Return, break or continue after the `try` statement, not in its `finally` block.",
  "TSL-E506": "End the case with its `break`, and put what decides it into an `if`.",
  "TSL-E507": "Repair the declaration that the message names.",
  "TSL-E508": "Give the variable a value where it is declared, or a type with `undefined`.",
  "TSL-E509": "Throw an `Error`, a string, a number or a plain record.",
  "TSL-E510": "Give the file and its folders names that begin with a letter and have letters and digits only.",
  "TSL-E511": "Put the declarations that need one another into one module.",
  "TSL-E512": "Build a value of the declared type, with an object literal or `map`, instead of passing the other one on.",
}

/** The titles of the codes without a row in a registry of the front end. */
const TITLES: Readonly<Record<string, string>> = {
  "TSL-E260": "A contract cannot be read",
  "TSL-E261": "A contract stands above no function that is verified",
  "TSL-E262": "The expression of a contract has a type error, or uses something that is refused",
  "TSL-E263": "A function with a contract has a parameter with the name `__result`",
  "TSL-E500": "The translator has no Lean form for this",
  "TSL-E502": "The value of a module constant is computed by something that can fail",
  "TSL-E504": "`return`, `break` or `continue` in a `finally` block",
  "TSL-E506": "A `break` leaves a `switch` case from a place that cannot be restructured",
  "TSL-E507": "The declaration uses one that the translator refused",
  "TSL-E508": "A variable is declared without a value, and its type has no `undefined`",
  "TSL-E509": "The type of a thrown value has no form in a report",
  "TSL-E510": "The path of a file gives no name of a Lean module",
  "TSL-E511": "Two modules that import one another both need the other in Lean",
  "TSL-E512": "A value flows into a declared type that it cannot be converted to",
}

/** The first sentence about a code. */
export function titleOf(code: string): string {
  const text = TITLES[code] ?? (CODES as Record<string, { title: string }>)[code]?.title ?? (TYPE_CODES as Record<string, { title: string }>)[code]?.title
  if (text === undefined) throw new Error(`${code} is in no registry`)
  return text.replace(/\.$/, "")
}
export function insteadOf(code: string): string {
  const text = INSTEAD[code] ?? (CODES as Record<string, { hint: string }>)[code]?.hint ?? (TYPE_CODES as Record<string, { hint: string }>)[code]?.hint
  if (text === undefined) throw new Error(`${code} says nothing to write instead`)
  return text
}

const FAMILIES: readonly (readonly [RegExp, string])[] = [
  [/E0/, "The project"], [/E1/, "Types"], [/E20|E21/, "Expressions"], [/E2/, "Statements, declarations and contracts"], [/E3/, "Shared and changing values"], [/E4/, "Promises and Effect"], [/E5/, "What the translator cannot write in Lean"],
]
const LONG = 200
const cut = (line: string): string => (line.length > LONG ? `${line.slice(0, LONG)} …` : line)
const fence = (lines: readonly string[]): string[] => ["```ts", ...lines.map(cut), "```", ""]

/** The program of a code that refuses a project: its own files, not those of the packages, and what else it is. */
function projectText(code: string): string[] {
  const { files, options, links, ask } = REFUSAL_PROJECTS[code]!
  const own = Object.entries(files).filter(([name]) => !name.startsWith("node_modules/"))
  return [
    ...(ask === undefined || ask in files ? [] : [`// the configuration ${ask}, which is not there`]),
    ...(options === undefined ? [] : [`// tsconfig.json: ${JSON.stringify(options)}`]),
    ...own.filter(([name]) => name === "package.json").map(([name, text]) => `// ${name}: ${text}`),
    ...Object.entries(links ?? {}).map(([link, target]) => `// ${link} is a link to ${target}`),
    ...own.filter(([name]) => /\.[jt]s$/.test(name)).flatMap(([name, text]) => [`// ${name}`, ...text.trimEnd().split("\n")]),
  ]
}

export function pageOf(samples: readonly Sample[], legacy: string): string {
  const refused = new Map<string, string[]>()
  for (const { is, text } of samples.filter((sample) => !/^(?:modelled|opaque)/.test(sample.is))) {
    // Two rows can have one program, and one of a code is enough where another code holds it too.
    for (const code of is.match(/TSL-E\d{3}/g) ?? []) if (!(refused.get(code) ?? []).includes(text)) refused.set(code, [...(refused.get(code) ?? []), text])
  }
  const codes = [...new Set([...refused.keys(), ...Object.keys(REFUSAL_PROJECTS)])].sort()
  const familyOf = (code: string): string => FAMILIES.find(([of]) => of.test(code))![1]
  const permanent = samples.filter(({ part, is }) => part === "permanent" && is.startsWith("refused"))
  return [
    "# Unsupported features",
    "",
    "<!-- Made by `node --experimental-strip-types scripts/gen-unsupported-features.mjs` from the programs of packages/front/test/fixtures/construct-coverage",
    "     and the registered titles and hints. Only the last part, on the legacy dialect, is written by hand. -->",
    "",
    "ts-lean never guesses. What it does not model it refuses, with a code and the place in your file, and the rest of the project is still",
    "verified. A function that calls a refused one is refused too (`TSL-E217`).",
    "",
    "Each program below is run by a test of ts-lean, and it is refused with the code under which it stands. The status of every TypeScript construct is in",
    "[construct coverage](../spec/components/016-construct-coverage.md), and the full rules are in [the diagnostics](../spec/components/008-tsl-diagnostics.md).",
    "",
    "## Refused for good",
    "",
    "These run code that nobody can know before, or show what a program must not depend on. No later version accepts them. Only the declaration that has one is refused.",
    "",
    ...fence([...permanent.flatMap(({ is, text }) => [`// ${is.replace("refused ", "")}`, ...text.split("\n")]), "// TSL-E234 (TypeScript reports it first, TSL-E001)", ...projectText("TSL-E234").slice(1)]),
    ...[...new Set(FAMILIES.map(([, name]) => name))].flatMap((family) => [
      `## ${family}`,
      "",
      ...codes.filter((code) => familyOf(code) === family).flatMap((code) => [
        `### ${code}: ${titleOf(code)}`,
        "",
        `Instead: ${insteadOf(code)}`,
        "",
        ...fence(refused.get(code)?.flatMap((text) => text.split("\n")) ?? projectText(code)),
      ]),
    ]),
    legacy.trimEnd(),
    "",
  ].join("\n")
}
