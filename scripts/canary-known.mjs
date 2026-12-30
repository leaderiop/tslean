#!/usr/bin/env node
/**
 * The known failure of a canary (T-P6-501), for `lean-canary.sh` and `ts-canary.sh`:
 *
 *   node scripts/canary-known.mjs lean <candidate> <exit code> <log of lake>
 *   node scripts/canary-known.mjs ts <candidate> <exit code> <log of tsc> <exit code> <log of the goldens> [<exit code> <log of vitest>]
 *
 * It writes down what failed, and compares all of it with `scripts/<kind>-canary-known.txt`, which names the task that will repair it.
 * Exit code 0 when nothing failed and nothing is known, or when exactly the known failure is there. 1 for anything else: another candidate, an
 * error more, less or in another place, a program that ended in another way, and a candidate that passes, because its task can start.
 *
 * An error counts whole, with the lines below it, and as often as it is there. Left out are the numbers that a change elsewhere in a file moves: its
 * place, and those of Lean's metavariables.
 *
 * What it cannot see: what a failure hides. Lean does not build a module that imports a failed one. And when the candidate has no module of a name
 * that the front end imports, what TypeScript says after that is a consequence: every value that came from the module has the type `any`. Those
 * errors are counted and not compared (113 of them on 2026-12-28, 18 of which our own commits had changed within a day), and the tests are not run.
 */
import "./lib/handed-over.mjs"
import { readFileSync } from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"

const sorted = (lines) => [...lines].sort() // by code unit: the same on every machine

/** Lake's messages, each with the lines below it. */
function lakeErrors(log) {
  const errors = []
  let open = false
  for (const line of log.split("\n")) {
    if (line.startsWith("error:")) {
      // These two say only that there were errors. Any other code, and any other text, is an error itself.
      open = line !== "error: Lean exited with code 1" && line !== "error: build failed"
      if (open) errors.push([line])
    } else if (/^(✖|✔|⚠|ℹ|trace:|warning:|info:|Some required|Build completed)/.test(line)) open = false
    else if (open && line.trim() !== "") errors.at(-1).push(line)
  }
  return errors.map((lines) => lines.join("\n| ").replace(/^error: /, "error ").replace(/^(error [^:\n]+\.lean):\d+:\d+:/, "$1:").replace(/\?([a-z])\.\d+/g, "?$1"))
}

export function leanFacts([exit, log]) {
  const modules = [...log.matchAll(/^✖ \[\d+\/\d+\] \S+ (\S+)/gm)].map(([, name]) => `module ${name}`)
  return { facts: [`ended ${exit}`, ...sorted(modules), ...sorted(lakeErrors(log))], notes: [] }
}

/** The messages of tsc without their place, and whatever else it printed, which is no message of the type checker. */
function tscErrors(log) {
  const errors = []
  for (const line of log.split("\n").filter((each) => each.trim() !== "")) {
    if (/^\s/.test(line) && errors.length > 0) errors.at(-1).text += `\n| ${line}`
    else {
      const [, file, message] = /^(.+?)\(\d+,\d+\): (error TS\d+: .*)$/.exec(line) ?? []
      errors.push({ message, missing: /^error TS2307: Cannot find module '(typescript[^']*)'/.exec(message)?.[1], text: file === undefined ? `tsc ${line}` : `tsc ${file}: ${message}` })
    }
  }
  return errors
}

export function tsFacts([tscExit, tscLog, goldensExit, goldensLog, testsExit, testsLog = ""]) {
  const errors = tscErrors(tscLog)
  const missing = new Set(errors.flatMap((error) => error.missing ?? []))
  // A module of another name that is missing is no consequence of the candidate's.
  const compared = missing.size === 0 ? errors : errors.filter((error) => error.message === undefined || (error.message.startsWith("error TS2307:") && error.missing === undefined))
  // The stack of an error names places in our files, and a path in its message the folder of the canary.
  const goldens = goldensLog.split("\n").filter((line) => /^\s*stale golden|^\S*error\b/i.test(line)).map((line) => `goldens ${line.trim().replace(/ (in|imported from|at) \/.*$/, "")}`)
  const tests = [...testsLog.matchAll(/^ FAIL +(.*)$/gm)].map(([, name]) => `test ${name}`)
  return {
    facts: [
      `ended tsc ${tscExit}, goldens ${goldensExit}, tests ${testsExit ?? "not run"}`,
      ...sorted(missing).map((name) => `missing ${name}`),
      ...sorted(compared.map(({ text }) => text)),
      ...sorted(goldens),
      ...sorted(new Set(tests)), // vitest names a failed test twice
    ],
    notes: missing.size === 0 ? [] : [`${errors.length - compared.length} errors of types follow from the missing modules or name them; they are not compared, and what is behind them is not measured`],
  }
}

/** `known`: the text of the file. `passed`: whether every program ended with 0. */
export function judge({ name, known, candidate, passed, facts, notes = [] }) {
  const file = `scripts/${name}-known.txt`
  const lines = known.split("\n").filter((line) => line !== "" && !line.startsWith("#"))
  const task = lines[0]?.startsWith("task ") ? lines[0].slice("task ".length) : undefined
  if (passed) {
    if (task === undefined) return { code: 0, lines: [] }
    return { code: 1, lines: [`${name}: ${task} can start: ${candidate} passes, and ${file} still names a failure`] }
  }
  const found = [`candidate ${candidate}`, ...facts].flatMap((fact) => fact.split("\n"))
  const said = notes.map((note) => `${name}: ${note}`)
  if (task !== undefined && lines.slice(1).join("\n") === found.join("\n")) return { code: 0, lines: [...said, `${name}: known failure, ${task}: exactly what ${file} names`] }
  return { code: 1, lines: [...said, `${name}: not the known failure. ${file} names:`, ...lines.map((line) => `  ${line}`), `${name}: and this run has:`, ...found.map((line) => `  ${line}`)] }
}

if (process.argv[1] !== undefined && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [kind, candidate, ...rest] = process.argv.slice(2)
  const factsOf = { lean: leanFacts, ts: tsFacts }[kind]
  if (factsOf === undefined || candidate === undefined || rest.length < 2 || rest.length % 2 !== 0) {
    console.error("usage: node scripts/canary-known.mjs lean|ts <candidate> (<exit code> <log>)...")
    process.exit(2)
  }
  const runs = rest.map((argument, index) => (index % 2 === 0 ? argument : readFileSync(argument, "utf8")))
  const passed = runs.every((value, index) => index % 2 !== 0 || value === "0")
  const name = `${kind}-canary`
  const known = readFileSync(path.join(import.meta.dirname, `${name}-known.txt`), "utf8")
  const { code, lines } = judge({ name, known, candidate, passed, ...factsOf(runs) })
  for (const line of lines) console.log(line)
  process.exitCode = code
}
