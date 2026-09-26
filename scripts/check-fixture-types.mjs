#!/usr/bin/env node

import { spawnSync } from "node:child_process"
import { readFileSync } from "node:fs"
import path from "node:path"
import { pathToFileURL } from "node:url"

const DIAGNOSTIC = /^(.+?)\((\d+),(\d+)\): error TS(\d+): (.*)$/

const slash = (value) => value.replaceAll("\\", "/")

export function parseTscOutput(output, root = process.cwd()) {
  const normalizedRoot = slash(path.resolve(root)).replace(/\/$/, "")
  const errors = []
  for (const line of output.split(/\r?\n/)) {
    const match = DIAGNOSTIC.exec(line)
    if (match === null) continue
    const absolute = slash(path.resolve(root, match[1]))
    const file = absolute.startsWith(`${normalizedRoot}/`)
      ? absolute.slice(normalizedRoot.length + 1)
      : slash(match[1])
    errors.push({
      file,
      code: `TS${match[4]}`,
      line: Number(match[2]),
      column: Number(match[3]),
      message: match[5],
    })
  }
  return errors.sort(
    (a, b) => a.file.localeCompare(b.file) || a.code.localeCompare(b.code) || a.line - b.line || a.column - b.column,
  )
}

const keyOf = ({ file, code }) => `${slash(file)}\0${code}`

export function compareFixtureErrors(errors, baseline) {
  const outside = errors.filter(({ file }) => !slash(file).startsWith("fixtures/apps/"))
  const actualByKey = new Map(errors.map((error) => [keyOf(error), error]))
  const baselineByKey = new Map(baseline.map((entry) => [keyOf(entry), entry]))
  const added = [...actualByKey.entries()]
    .filter(([key]) => !baselineByKey.has(key))
    .map(([, error]) => error)
  const stale = [...baselineByKey.entries()]
    .filter(([key]) => !actualByKey.has(key))
    .map(([, entry]) => entry)
  return {
    outside: outside.sort((a, b) => keyOf(a).localeCompare(keyOf(b))),
    added: added.sort((a, b) => keyOf(a).localeCompare(keyOf(b))),
    stale: stale.sort((a, b) => keyOf(a).localeCompare(keyOf(b))),
  }
}

export function assessFixtureTypeCheck({ output, status, baseline, root = process.cwd() }) {
  const errors = parseTscOutput(output, root)
  const compilerFailures = output
    .split(/\r?\n/)
    .filter((line) => /^error TS\d+: /.test(line))
  if (status !== 0 && errors.length === 0 && compilerFailures.length === 0) {
    compilerFailures.push(`tsc exited ${status ?? "without a status"} without parseable diagnostics`)
  }
  const comparison = compareFixtureErrors(errors, baseline)
  const passed =
    compilerFailures.length === 0 &&
    comparison.added.length === 0 &&
    comparison.stale.length === 0 &&
    comparison.outside.length === 0
  return { errors, compilerFailures, comparison, passed }
}

function printEntry(prefix, entry) {
  const location = "line" in entry ? `:${entry.line}:${entry.column}` : ""
  console.error(`${prefix} ${entry.file}${location} ${entry.code}`)
}

export function runFixtureTypeCheck({ root = process.cwd(), reportOnly = false } = {}) {
  const executable = path.join(root, "node_modules", ".bin", "tsc")
  const result = spawnSync(executable, ["-p", "fixtures/tsconfig.json", "--noEmit", "--pretty", "false"], {
    cwd: root,
    encoding: "utf8",
  })
  if (result.error !== undefined) throw result.error
  const output = `${result.stdout ?? ""}${result.stderr ?? ""}`
  const baseline = JSON.parse(readFileSync(path.join(root, "fixtures", "type-baseline.json"), "utf8"))
  const { errors, compilerFailures, comparison, passed } = assessFixtureTypeCheck({
    output,
    status: result.status,
    baseline,
    root,
  })
  const uniqueActual = new Set(errors.map(keyOf)).size

  if (reportOnly) {
    console.log(
      `fixture-types: ${errors.length} diagnostics, ${uniqueActual} file/code pairs, ${baseline.length} baseline entries, ${comparison.added.length} new, ${comparison.stale.length} stale, ${comparison.outside.length} outside, ${compilerFailures.length} compiler failures`,
    )
  } else if (passed) {
    console.log(`fixture-types: ${errors.length} diagnostics in ${new Set(errors.map(({ file }) => file)).size} files; baseline matches`)
  }

  if (!reportOnly) {
    for (const failure of compilerFailures) console.error(`fixture-types: compiler failure: ${failure}`)
    for (const entry of comparison.outside) printEntry("fixture-types: config error outside fixtures/apps:", entry)
    for (const entry of comparison.added) printEntry("fixture-types: new error:", entry)
    for (const entry of comparison.stale) printEntry("fixture-types: stale baseline entry:", entry)
  }

  return passed ? 0 : 1
}

if (process.argv[1] !== undefined && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) {
  process.exitCode = runFixtureTypeCheck({ reportOnly: process.argv.includes("--report") })
}
