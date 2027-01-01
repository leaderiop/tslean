/**
 * `node scripts/check-fixture-provenance.mjs`: every fixture folder has its file in fixtures/provenance/, and every source that such a file names is there.
 *
 * - A fixture folder is one directly under `packages/<name>/test/fixtures/` or `tests/fixtures/`. A row covers it when it names the folder, or something in it.
 * - A name is a text in backticks of the first cell, `{a,b}` written out. The first is a path from the repository or from fixtures/, the others stand beside it
 *   or in it; `.lean` after `golden/x.elir.json` is `golden/x.lean`. A name with a `<…>` or a `*` is a pattern and is not looked for. A row whose last cell
 *   begins with `superseded` tells of a fixture that is gone.
 * - scripts/fixtures-without-provenance.json holds the folders that are older than this check. It only gets shorter: an entry that the list of the commit the
 *   branch began from has not, one whose folder is gone, and one that has its file by now are red.
 */
import { execFileSync, spawnSync } from "node:child_process"
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs"
import path from "node:path"
import { pathToFileURL } from "node:url"
import { fixtureRows, PROVENANCE } from "./lib/spec-changes.mjs"

export const LIST = "scripts/fixtures-without-provenance.json"
const FOLDER = /^((?:packages\/[^/]+\/test|tests)\/fixtures\/[^/]+)\//

const written = (text) => {
  const found = /^(.*?)\{([^{}]*)\}(.*)$/.exec(text)
  return found === null ? [text] : found[2].split(",").flatMap((part) => written(`${found[1]}${part.trim()}${found[3]}`))
}

/** The paths that a row names, and the names for which there is nothing. `kind(path)` is "folder", "file" or null. */
export function namesOf(row, kind) {
  const cells = row.line.split("|").map((cell) => cell.trim())
  if (cells.at(-2).startsWith("superseded")) return { paths: [], gone: [] }
  const names = [...row.key.matchAll(/`([^`]+)`/g)].flatMap(([, name]) => written(name)).map((name) => name.replace(/\/(?:\*\*)?$/, ""))
  const [paths, gone] = [[], []]
  let first = null
  for (const name of names) {
    if (/[*<]/.test(name)) continue
    const from = [name, `fixtures/${name}`]
    if (first !== null && /^\.[a-z.]+$/.test(name)) from.unshift(first.replace(/(?:\.[a-z]+)+$/, name))
    else if (first !== null) from.unshift(kind(first) === "folder" ? `${first}/${name}` : `${path.posix.dirname(first)}/${name}`)
    const found = from.find((file) => kind(file) !== null)
    if (found === undefined) gone.push(name)
    else paths.push(found)
    first ??= found ?? null
  }
  return { paths, gone }
}

/** What is wrong. `files` are those of the repository, `rows` `[{ file, row }]`, `old` the list and `before` the list where the branch began, null for none. */
export function provenanceFaults({ files, rows, old, before, kind }) {
  const faults = []
  const named = []
  for (const { file, row } of rows) {
    const { paths, gone } = namesOf(row, kind)
    named.push(...paths)
    for (const name of gone) faults.push(`${file}: there is no ${name}`)
  }
  const has = (folder) => named.some((name) => name === folder || name.startsWith(`${folder}/`))
  const folders = new Set(files.flatMap((file) => FOLDER.exec(file)?.[1] ?? []))
  for (const folder of folders)
    if (!has(folder) && !old.includes(folder)) faults.push(`${folder}: no file in ${PROVENANCE} tells of it. It has one row, as fixtures/README.md says; scripts/spec-changes.mjs --check names the file`)
  for (const folder of old) {
    if (!folders.has(folder)) faults.push(`${LIST}: ${folder} is gone, take it off`)
    else if (has(folder)) faults.push(`${LIST}: ${folder} has its file, take it off`)
    else if (before !== null && !before.includes(folder)) faults.push(`${LIST}: ${folder} is new there. The list only gets shorter: write the file of the fixture`)
  }
  return faults
}

function main() {
  const lines = (...args) => execFileSync("git", args, { encoding: "utf8", maxBuffer: 1 << 28 }).split("\n").filter(Boolean)
  const kind = (file) => (existsSync(file) ? (statSync(file).isDirectory() ? "folder" : "file") : null)
  const files = lines("ls-files", "--cached", "--others", "--exclude-standard", "--", "packages/*/test/fixtures/*", "tests/fixtures/*").filter((file) => existsSync(file))
  const rows = readdirSync(PROVENANCE).sort().flatMap((name) => fixtureRows(readFileSync(PROVENANCE + name, "utf8")).map((row) => ({ file: PROVENANCE + name, row })))
  const base = spawnSync("git", ["merge-base", "HEAD", "main"], { encoding: "utf8" })
  const there = base.status === 0 ? spawnSync("git", ["show", `${base.stdout.trim()}:${LIST}`], { encoding: "utf8", maxBuffer: 1 << 28 }) : base
  const old = JSON.parse(readFileSync(LIST, "utf8")).folders
  const faults = provenanceFaults({ files, rows, old, before: there.status === 0 ? JSON.parse(there.stdout).folders : null, kind })
  for (const fault of faults) console.error(`fixture-provenance: ${fault}`)
  if (faults.length === 0) console.log(`fixture-provenance: ok, ${rows.length} row(s), ${old.length} older folder(s) without one`)
  return faults.length === 0 ? 0 : 1
}

if (process.argv[1] !== undefined && pathToFileURL(path.resolve(process.argv[1])).href === import.meta.url) process.exitCode = main()
