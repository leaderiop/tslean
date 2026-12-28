import { addReaching } from "@ts-lean/tsir"
import type { DeclarationOutcome, Translation } from "./translation.ts"

/* Lean gives a declaration up when its work passes `maxHeartbeats`. Which one that is depends on the Lean version, on where a type stands
 * and on what else stands there, so no limit of the translator can say it before (T-P6-448). The build says it: the declaration at the
 * position is not translated again (`TranslateOptions.gaveUp`), and the others keep their answers. */

type Emitted = Extract<DeclarationOutcome, { readonly status: "emitted" }>

/** The start of a definition that Lean compiles, with its name. */
const HEAD = /^\s*(?:(?:private|noncomputable|partial|unsafe)\s+)*(?:def|abbrev|structure|inductive|instance|theorem)\s+([^\s:(){}[\]]+)/

const lastName = (lean: string): string => lean.slice(lean.lastIndexOf(".") + 1)

/** The names in `lines`, each without its namespace. */
const mentions = (lines: readonly string[]): ReadonlySet<string> => new Set(lines.flatMap((line) => line.match(/[^\s(){}[\],:]+/g) ?? []).map(lastName))

/** The lines from `at` (0-based) to the next definition. */
function definition(lines: readonly string[], at: number): readonly string[] {
  let end = at + 1
  while (end < lines.length && !HEAD.test(lines[end]!)) end += 1
  return lines.slice(at, end)
}

/** The ids of the declarations that the Lean at `line` (1-based) of the generated `file` is of; none when it is no declaration's.
 *
 * In a module's file it is the last declaration that starts before the line. A codec is of the type it is named after, an entry of the
 * oracle of the function it calls, and a canonical shape of every declaration that needs it: none of them builds without it. */
export function declarationsAt(translation: Translation, file: string, line: number): readonly string[] {
  const text = translation.files[file]
  if (text === undefined) return []
  const lines = text.split("\n")
  let at = line - 1
  while (at > 0 && !HEAD.test(lines[at] ?? "")) at -= 1
  const name = HEAD.exec(lines[at] ?? "")?.[1]
  if (name === undefined) return []
  const emitted = [...translation.declarations.values()].filter((d): d is Emitted => d.status === "emitted")
  const fileOf = (d: Emitted): string => translation.modules.get(d.module)!.file
  const ids = (found: readonly Emitted[]): readonly string[] => found.map((d) => d.id)

  const here = emitted.filter((d) => fileOf(d) === file)
  if (here.length > 0) {
    const coded = /^(?:enc|dec)_(.+)$/.exec(name)?.[1]
    const type = here.filter((d) => d.kind === "type" && lastName(d.lean) === coded)
    if (type.length > 0) return ids(type)
    return ids(here.filter((d) => d.leanLine <= line).sort((a, b) => b.leanLine - a.leanLine).slice(0, 1))
  }
  const entry = definition(lines, at).join("\n")
  const called = emitted.filter((d) => d.kind !== "type" && calls(entry, d.lean))
  if (called.length > 0) return ids(called)
  // The definitions of this file that need `name`, then the declarations that name one of them.
  const needs = new Map(lines.flatMap((l, i) => {
    const head = HEAD.exec(l)?.[1]
    return head === undefined ? [] : [[head, [...mentions(definition(lines, i))]] as const]
  }))
  const needing = addReaching(new Set([name]), needs.keys(), (head) => needs.get(head) ?? [])
  return ids(emitted.filter((d) => {
    const own = translation.files[fileOf(d)]!.split("\n")
    let start = d.leanLine - 1
    while (start < own.length - 1 && !HEAD.test(own[start]!)) start += 1
    return [...mentions(definition(own, start))].some((mention) => needing.has(mention))
  }))
}

/** Whether `text` has the whole name `lean`. */
const calls = (text: string, lean: string): boolean => text.split(/[^\p{L}\p{N}_.'!?«»]+/u).includes(lean)
