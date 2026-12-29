#!/usr/bin/env node
/**
 * Are the tests right about the types of what they test (T-P6-606)? `tsconfig.tests.json` reads `tests/`, `features/` and `vitest.config.ts`, with the
 * options of the packages, and takes the types of the scripts they import from the scripts themselves. Step 60 does the same for `packages/`.
 *
 *   node scripts/check-test-types.mjs              the check
 *   node scripts/check-test-types.mjs <file>...    the errors of these files
 *   node scripts/check-test-types.mjs --write      lowers the numbers of the list to what is there; it never raises one
 *
 * `tests/type-errors-open.json` holds the files that still have errors, each with its number. THE LIST ONLY SHRINKS: more errors are red, and fewer are
 * red until the list says so, or somebody could add new ones up to the old number. An error is repaired, never hidden: no `any`, no `@ts-ignore`,
 * no cast to what the value is not.
 *
 * Errors in other files are not judged here: `packages/` has step 60, `../qadi` is not ours, and nobody checks `src/` (the old extractor).
 */
import { spawnSync } from "node:child_process"
import { existsSync, globSync, readFileSync, writeFileSync } from "node:fs"
import path from "node:path"
import { parseTscOutput } from "./check-fixture-types.mjs"

export const LIST = "tests/type-errors-open.json"
const PROJECT = "tsconfig.tests.json"
const isJudged = (file) => /^(?:tests|features)\//.test(file) || file === "vitest.config.ts"

const byFile = (errors) => new Map([...Map.groupBy(errors, ({ file }) => file)].map(([file, all]) => [file, all.length]).sort(([a], [b]) => (a < b ? -1 : 1)))
const show = ({ file, line, column, code, message }) => `  ${file}:${line}:${column} ${code} ${message}`

/**
 * What the compiler said: `{ errors, none }`. `none` says why it is no answer about types, or is null. TypeScript looks at no type in any file while
 * one of them cannot be read (TS1xxx), or while it does not take the options, and an unknown option it leaves out: then every number would seem to have fallen.
 */
export function answerOf({ output, status, root }) {
  const errors = parseTscOutput(output, root)
  const none = (...why) => ({ errors, none: why })
  // Any other end came from outside, and what was printed until then is a part.
  if (![0, 1, 2].includes(status)) return none(`tsc ended with ${status ?? "a signal"}, so what it named is not all`)
  const general = output.split(/\r?\n/).filter((line) => /^error TS\d+: /.test(line))
  if (general.length > 0) return none(...general)
  const configuration = errors.filter(({ file }) => file.endsWith(".json"))
  if (configuration.length > 0) return none("TypeScript does not take the configuration:", ...configuration.map(show))
  if (status !== 0 && errors.length === 0) return none(`tsc ended with ${status} and named no error`)
  if (status === 0 && errors.length > 0) return none("tsc ended with 0 and named errors")
  if (errors.length > 0 && errors.every(({ code }) => /^TS1\d{3}$/.test(code))) return none("TypeScript cannot read these lines, so it looked at no type at all:", ...errors.map(show))
  return { errors, none: null }
}

/** The lines of `text` with a comment that keeps an error from being named. The compiler obeys `///` too, and the last line of a
 * block. In a text that a test writes, such a comment stands after a quote or a `\n`. */
export const hiding = (text) => text.split("\n").flatMap((line, at) => (/(?:^[\s/*]*|\s(?:\/\/\/?|\/\*)\s*)@ts-(?:ignore|expect-error|nocheck)/.test(line) ? [at + 1] : []))

/** The answer held against the list: `{ found, problems, elsewhere }`. `found` is null when there was none. */
export function judge({ output, status, list, root }) {
  const { errors, none } = answerOf({ output, status, root })
  if (none !== null) return { found: null, problems: none, elsewhere: 0 }
  const judged = errors.filter(({ file }) => isJudged(file))
  const found = byFile(judged)
  const problems = []
  for (const file of new Set([...found.keys(), ...Object.keys(list)])) {
    const [now, open] = [found.get(file) ?? 0, list[file] ?? 0]
    if (now > open) problems.push(open === 0 ? `${file} has ${now} type errors:` : `${file} has ${now} type errors, and ${open} are in ${LIST}. All of them:`, ...judged.filter((error) => error.file === file).map(show))
    else if (now < open) problems.push(`${file} has ${now} type errors, and ${LIST} still says ${open}: run node scripts/check-test-types.mjs --write`)
    else if (now === 0) problems.push(`${file} stands in ${LIST} with 0: take it out`)
  }
  return { found, problems, elsewhere: errors.length - judged.length }
}

/** The list with each number that fell. A file with more errors than before keeps its number, and one that is not in the list does not come in. */
export const lowered = (list, found) =>
  Object.fromEntries(Object.entries(list).map(([file, open]) => [file, Math.min(open, found.get(file) ?? 0)]).filter(([, open]) => open > 0).sort(([a], [b]) => (a < b ? -1 : 1)))

function main(args, root) {
  const { status, stdout, stderr, error } = spawnSync(path.join(root, "node_modules/.bin/tsc"), ["-p", PROJECT, "--noEmit", "--pretty", "false"], { cwd: root, encoding: "utf8", maxBuffer: 1 << 28 })
  if (error !== undefined) throw error
  const output = `${stdout}${stderr}`
  const files = args.filter((word) => !word.startsWith("--"))
  if (files.length > 0) {
    const { errors: all, none } = answerOf({ output, status, root })
    if (none !== null) {
      console.error(["check-test-types: no answer", ...none].join("\n"))
      return 1
    }
    const errors = all.filter(({ file }) => files.includes(file))
    console.log([...errors.map(show), `check-test-types: ${errors.length} errors`].join("\n"))
    return errors.length === 0 ? 0 : 1
  }
  const list = JSON.parse(readFileSync(path.join(root, LIST), "utf8"))
  const { found, problems, elsewhere } = judge({ output, status, list, root })
  if (args.includes("--write") && found !== null) {
    const next = lowered(list, found)
    writeFileSync(path.join(root, LIST), `${JSON.stringify(next, null, 2)}\n`)
    console.log(`check-test-types: ${LIST}: ${Object.keys(list).length} files before, ${Object.keys(next).length} now`)
    return 0
  }
  for (const file of globSync(["tests/**/*.ts", "features/**/*.ts", "vitest.config.ts"], { cwd: root, exclude: ["tests/fixtures/**"] }).sort())
    for (const line of hiding(readFileSync(path.join(root, file), "utf8"))) problems.push(`${file}:${line} hides errors from the compiler`)
  if (problems.length > 0) {
    console.error(["check-test-types: RED", ...problems].join("\n"))
    if (!existsSync(path.join(root, "../qadi"))) console.error("check-test-types: ../qadi is not there, and tests/differential/ imports it")
    return 1
  }
  const open = Object.values(list)
  console.log(`check-test-types: ok; ${open.length} files are still open, with ${open.reduce((sum, one) => sum + one, 0)} errors (${LIST}); ${elsewhere} errors in files that are not judged here`)
  return 0
}

if (import.meta.main) process.exitCode = main(process.argv.slice(2), path.resolve(import.meta.dirname, ".."))
