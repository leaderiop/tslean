#!/usr/bin/env node
/**
 * Which programs changed their TSIR, their Lean text or their outcome against the commit the branch started from? (T-P6-390, D-33)
 *
 *   node scripts/compare-outputs.mjs [options]
 *
 *   --base <commit>       the "before" side (default: where HEAD left main)
 *   --head <commit>       the "after" side (default: the worktree as it is, uncommitted files included)
 *   --package front       compare the TSIR and the outcomes of the front end only
 *   --package translate   compare the Lean text and the outcomes of the translator only
 *   --filter <text>       only programs whose path holds the text; may be given more than once
 *   --jobs <n>            programs run at the same time (default: an eighth of the processor, at most 4)
 *   --lines <n>           lines of difference for each part of a program (default 3)
 *   --fresh               read nothing from the store, run every program on both sides, and compare the results with the store
 *
 * A program is a tsconfig below `packages/<pkg>/test/fixtures` or `fixtures`; a source no tsconfig names is not run. A result is
 * kept for all agents of the machine and used again only when nothing that made it has changed: `scripts/lib/output-baseline.mjs`.
 *
 * Exit 0: every program both sides have was compared, and none changed. 1: some did, each is listed. 3: none of those compared did,
 * but some do not end on either side, so nothing is known of them: compare them by hand. 2: no comparison, or one
 * that cannot be trusted: a stored result was wrong, or a program gave no answer on a side (its process died or hung twice, it threw
 * two different errors, or the translator gave an error of its own beside its result). A program only one side has is no change; a new
 * one without an end is 3 and one without an answer 2, like the others. One that throws the same error on both sides was compared: the
 * error is its answer. Whatever the exit code, each program that is new or gone, does not end or throws is named. The last line is for
 * the handoff.
 */
import "./lib/memory-limit.mjs"
import "./lib/handed-over.mjs"
import os from "node:os"
import { pathToFileURL } from "node:url"
import { parseArgs } from "node:util"
import { CannotCompare, compareOutputs, git } from "./lib/output-baseline.mjs"

/** Programs shown with their differences; the others are named. */
const SHOWN = 20
const WIDTH = 220

const short = (text) => (text.length > WIDTH ? `${text.slice(0, WIDTH)}…` : text)
const more = (count) => (count > 0 ? [`… ${count} more`] : [])

/** The lines only one side has, the first `limit` of each side. */
export function lineDifference(from, to, limit) {
  const only = (these, others) => {
    const left = new Map()
    for (const line of others) left.set(line, (left.get(line) ?? 0) + 1)
    return these.filter((line) => {
      const count = left.get(line) ?? 0
      left.set(line, count - 1)
      return count <= 0
    })
  }
  const [a, b] = [from, to].map((text) => (text === null || text === "" ? [] : text.split("\n")))
  const [gone, come] = [only(a, b), only(b, a)]
  if (gone.length + come.length === 0) return ["the same lines in another order"]
  return [...gone.slice(0, limit).map((line) => short(`- ${line}`)), ...more(gone.length - limit), ...come.slice(0, limit).map((line) => short(`+ ${line}`)), ...more(come.length - limit)]
}

/** The first `limit` places where two JSON documents differ. The content hash is named only when nothing else differs. */
export function jsonDifference(from, to, limit) {
  const found = []
  const say = (value) => (value === undefined ? "nothing" : JSON.stringify(value).slice(0, 80))
  const walk = (a, b, at) => {
    if (Object.is(a, b)) return
    if (typeof a !== "object" || typeof b !== "object" || a === null || b === null || Array.isArray(a) !== Array.isArray(b)) {
      found.push({ at, text: `${at}: ${say(a)} → ${say(b)}` })
      return
    }
    for (const key of new Set([...Object.keys(a), ...Object.keys(b)])) walk(a[key], b[key], Array.isArray(a) ? `${at}[${key}]` : at === "" ? key : `${at}.${key}`)
  }
  walk(JSON.parse(from), JSON.parse(to), "")
  const real = found.filter(({ at }) => at !== "contentHash")
  const listed = real.length > 0 ? real : found
  return [...listed.slice(0, limit).map(({ text }) => short(text)), ...more(listed.length - limit)]
}

/** What differs in one part of a program, in a few lines. */
export function difference({ kind, from, to }, limit) {
  if (kind === "outcome") return lineDifference(from, to, limit)
  if (from === null || to === null) return [from === null ? "none before" : "none now"]
  if (kind === "TSIR") return jsonDifference(from, to, limit)
  const [a, b] = [JSON.parse(from), JSON.parse(to)]
  const files = [...new Set([...Object.keys(a), ...Object.keys(b)])].filter((file) => a[file] !== b[file])
  return [...files.slice(0, limit).flatMap((file) => [`${file}${a[file] === undefined ? " (new)" : b[file] === undefined ? " (gone)" : ""}`, ...lineDifference(a[file] ?? "", b[file] ?? "", limit).map((line) => `  ${line}`)]), ...more(files.length - limit).map((line) => `${line} files`)]
}

const kindsOf = ({ parts }) => [...new Set(parts.map(({ kind }) => kind))]
const plural = (count, word) => `${count} ${word}${count === 1 ? "" : "s"}`

/** What the command says to a script: the header names each code.
 * @param {{ readonly unlike: readonly string[], readonly notCompared: readonly unknown[], readonly changed: readonly unknown[], readonly unfinished: readonly unknown[],
 *   readonly throwing?: readonly unknown[], readonly added: readonly { readonly answered: boolean, readonly ended: boolean }[] }} result */
export function exitCode({ unlike, notCompared, changed, added, unfinished }) {
  if (unlike.length + notCompared.length > 0 || added.some(({ answered }) => !answered)) return 2
  if (changed.length > 0) return 1
  return unfinished.length > 0 || added.some(({ ended }) => !ended) ? 3 : 0
}

export function report(result, { base, head, lines }) {
  const out = []
  for (const [index, entry] of result.changed.entries()) {
    out.push(`${entry.program} (${kindsOf(entry).join(", ")})`)
    if (index < SHOWN) for (const part of entry.parts) out.push(`  ${part.kind}${part.kind === "outcome" ? ` of ${part.name}` : ""}`, ...difference(part, lines).map((line) => `    ${line}`))
  }
  for (const { program, stage, before, after } of result.notCompared) out.push(`NOT COMPARED, no answer: ${program} (${stage})`, ...[["before", before], ["after", after]].map(([name, failure]) => short(`    ${name}: ${failure ?? "an answer"}`)))
  for (const { program, stage } of result.unfinished) out.push(`NOT COMPARED, no end on both sides: ${program} (${stage})`)
  for (const { program, stage } of result.throwing) out.push(`the same error on both sides, no output: ${program} (${stage})`)
  for (const { program, why } of result.added) out.push(short(`new: ${program}${why === null ? "" : `, no output: ${why}`}`))
  for (const program of result.removed) out.push(`gone: ${program}`)
  for (const program of result.unsteady) out.push(`not the same answer twice, not stored: ${program}`)
  for (const program of result.unlike) out.push(`THE STORE WAS WRONG, and is corrected: ${program}`)
  const count = (kind) => result.changed.filter((entry) => kindsOf(entry).includes(kind)).length
  const side = (name, { ran, stored }) => `${name} ${ran} run, ${stored} from the store`
  out.push(
    [
      `compare-outputs: ${result.changed.length} of ${plural(result.programs, "program")} changed (outcome ${count("outcome")}, TSIR ${count("TSIR")}, Lean ${count("Lean")})`,
      `${result.added.length} new, ${result.removed.length} gone`,
      ...(result.notCompared.length > 0 ? [`${result.notCompared.length} NOT COMPARED`] : []),
      ...(result.unfinished.length > 0 ? [`${result.unfinished.length} NOT COMPARED, without an end on both sides`] : []),
      ...(result.throwing.length > 0 ? [`${result.throwing.length} with an error thrown on both sides`] : []),
      `${base.slice(0, 9)} → ${head === null ? "worktree" : head.slice(0, 9)}`,
      side("before", result.before),
      side("after", result.after),
    ].join("; "),
  )
  return out.join("\n")
}

function options(argv) {
  const { values } = parseArgs({
    args: argv,
    options: {
      base: { type: "string" }, head: { type: "string" }, package: { type: "string" }, filter: { type: "string", multiple: true },
      jobs: { type: "string" }, lines: { type: "string" }, fresh: { type: "boolean" },
    },
  })
  const number = (name, fallback) => {
    const value = values[name] === undefined ? fallback : Number(values[name])
    if (!Number.isInteger(value) || value < 1) throw new CannotCompare(`--${name} needs a number from 1`)
    return value
  }
  if (values.package !== undefined && !["front", "translate"].includes(values.package)) throw new CannotCompare("--package is front or translate")
  const ask = (...args) => git(process.cwd(), args).trim()
  const commit = (name) => ask("rev-parse", "--verify", "--end-of-options", `${name}^{commit}`)
  const head = values.head === undefined ? null : commit(values.head)
  return {
    root: ask("rev-parse", "--show-toplevel"),
    base: values.base === undefined ? ask("merge-base", head ?? "HEAD", "main") : commit(values.base),
    head,
    stage: values.package ?? null,
    filters: values.filter ?? [],
    parts: number("jobs", Math.max(1, Math.min(4, Math.floor(os.availableParallelism() / 8)))),
    lines: number("lines", 3),
    fresh: values.fresh === true,
  }
}

async function main(argv) {
  for (const [signal, code] of [["SIGINT", 130], ["SIGTERM", 143], ["SIGHUP", 129]]) process.on(signal, () => process.exit(code))
  try {
    const chosen = options(argv)
    const result = await compareOutputs({ ...chosen, log: (line) => console.error(`compare-outputs: ${line}`) })
    console.log(report(result, chosen))
    return exitCode(result)
  } catch (error) {
    console.error(`compare-outputs: ${error.message}`)
    return 2
  }
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) process.exitCode = await main(process.argv.slice(2))
