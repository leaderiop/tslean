#!/usr/bin/env node
/**
 * Are the tests right about the types of what they test (T-P6-606)? `tsconfig.tests.json` reads `tests/`, `features/` and `vitest.config.ts`, with the
 * options of the packages, and takes the types of the scripts they import from the scripts themselves. Step 60 does the same for `packages/`.
 *
 *   node scripts/check-test-types.mjs              the check
 *   node scripts/check-test-types.mjs <file>...    the errors of these files
 *
 * Any error is red (T-P6-630; until then a list held the files that still had some). An error is repaired, never hidden: no `any`, no `@ts-ignore`,
 * no cast to what the value is not.
 *
 * Errors in other files are not judged here: `packages/` has step 60, `../qadi` is not ours, and nobody checks `src/` (the old extractor).
 */
import { spawnSync } from "node:child_process"
import { existsSync, globSync, readFileSync } from "node:fs"
import path from "node:path"
import { parseTscOutput } from "./check-fixture-types.mjs"

const PROJECT = "tsconfig.tests.json"
const isJudged = (file) => /^(?:tests|features)\//.test(file) || file === "vitest.config.ts"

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

/** `{ problems, elsewhere }`: each error in the tests by its file, or why there was no answer, and how many errors are in files that others judge. */
export function judge({ output, status, root }) {
  const { errors, none } = answerOf({ output, status, root })
  if (none !== null) return { problems: none, elsewhere: 0 }
  const judged = Map.groupBy(errors.filter(({ file }) => isJudged(file)), ({ file }) => file)
  const problems = [...judged].sort(([a], [b]) => (a < b ? -1 : 1)).flatMap(([file, all]) => [`${file} has ${all.length} type errors:`, ...all.map(show)])
  return { problems, elsewhere: errors.filter(({ file }) => !isJudged(file)).length }
}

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
  const { problems, elsewhere } = judge({ output, status, root })
  for (const file of globSync(["tests/**/*.ts", "features/**/*.ts", "vitest.config.ts"], { cwd: root, exclude: ["tests/fixtures/**"] }).sort())
    for (const line of hiding(readFileSync(path.join(root, file), "utf8"))) problems.push(`${file}:${line} hides errors from the compiler`)
  if (problems.length > 0) {
    console.error(["check-test-types: RED", ...problems].join("\n"))
    if (!existsSync(path.join(root, "../qadi"))) console.error("check-test-types: ../qadi is not there, and tests/differential/ imports it")
    return 1
  }
  console.log(`check-test-types: ok; ${elsewhere} errors in files that are not judged here`)
  return 0
}

if (import.meta.main) process.exitCode = main(process.argv.slice(2), path.resolve(import.meta.dirname, ".."))
