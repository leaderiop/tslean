/**
 * Takes over what a check-step made while it compared (T-P6-684, scripts/lib/left-files.mjs):
 *
 *   node scripts/take-made.mjs <check-step>...
 *
 * A step of the gate that makes committed files again and compares them is the only run: when a file is old, the step is red and leaves the new one. This command puts
 * the files of such a red run in their place. It records nothing: a step counts as green only when its own run was equal to what is committed, so after the commit it
 * runs once more, which also shows a result that differs from run to run. Nothing is committed.
 *
 * Exit codes: 0 taken, 1 there is nothing to take, 2 usage.
 */
import "./lib/handed-over.mjs"
import { copyFileSync, existsSync, mkdirSync, readFileSync } from "node:fs"
import path from "node:path"
import { clearLeft, leftFiles, leftFolder } from "./lib/left-files.mjs"

const SHOWN = 12
/** Where two JSON values differ, one line each: the totals often stay when a declaration moves. */
function fields(before, after) {
  const lines = []
  const inside = (value) => typeof value === "object" && value !== null
  const nameIn = (value) => ["decl", "source", "id", "name"].map((key) => value?.[key]).find((name) => typeof name === "string")
  /** A list whose entries have names of their own, by these: one entry more moves no other. */
  const keyed = (value) => {
    const names = Array.isArray(value) ? value.map(nameIn) : []
    return names.length > 0 && !names.includes(undefined) && new Set(names).size === names.length ? Object.fromEntries(value.map((entry, at) => [names[at], entry])) : value
  }
  const walk = (a, b, where) => {
    if (JSON.stringify(a) === JSON.stringify(b)) return
    if (inside(a) && inside(b)) {
      const [old, now] = [keyed(a), keyed(b)]
      for (const key of new Set([...Object.keys(old), ...Object.keys(now)])) walk(old[key], now[key], `${where}/${key}`)
    }
    else lines.push(`${where}: ${JSON.stringify(a)?.slice(0, 160)} -> ${JSON.stringify(b)?.slice(0, 160)}`)
  }
  walk(before, after, "")
  return lines
}
function differences(before, after, file) {
  if (before === null) return ["there is no such file"]
  if (file.endsWith(".json")) {
    try {
      return fields(JSON.parse(before), JSON.parse(after))
    } catch {
      // not JSON after all: its lines
    }
  }
  const [old, now] = [before, after].map((text) => text.split("\n"))
  return [...old.filter((line) => !now.includes(line)).map((line) => `- ${line.slice(0, 200)}`), ...now.filter((line) => !old.includes(line)).map((line) => `+ ${line.slice(0, 200)}`)]
}

/** After a red run of the step `name`: says which files it makes otherwise, what in them has moved, and the command that takes them. */
export function offer(name, root) {
  const files = leftFiles(root, name)
  if (files.length === 0) return
  const all = files.flatMap((file) => {
    const place = path.join(root, file)
    return [`  ${file}`, ...differences(existsSync(place) ? readFileSync(place, "utf8") : null, readFileSync(path.join(leftFolder(root, name), file), "utf8"), file).map((line) => `    ${line}`)]
  })
  const rest = all.length > SHOWN ? [`    and ${all.length - SHOWN} more lines`] : []
  console.log([
    `MOVED: ${name} makes ${files.length} committed file(s) otherwise. What differs:`, ...all.slice(0, SHOWN), ...rest,
    "Is that right? This takes the files of this run; then the step runs once more:",
    `  node scripts/take-made.mjs ${name} && git add ${files.join(" ")} && git commit -m "made again: ${name}"`,
  ].join("\n"))
}

if (import.meta.main) {
  const root = process.cwd()
  const names = process.argv.slice(2)
  if (names.length === 0 || names.some((name) => !/^\d\d-[\w-]+$/.test(name))) {
    console.error("usage: node scripts/take-made.mjs <check-step>...")
    process.exit(2)
  }
  for (const name of names) {
    const files = leftFiles(root, name)
    if (files.length === 0) {
      console.error(`take-made: ${name} has left no files here`)
      process.exit(1)
    }
    for (const file of files) {
      mkdirSync(path.dirname(path.join(root, file)), { recursive: true })
      copyFileSync(path.join(leftFolder(root, name), file), path.join(root, file))
    }
    clearLeft(root, name)
    console.log(`take-made: ${files.join(", ")}: taken from the run of ${name}`)
  }
}
