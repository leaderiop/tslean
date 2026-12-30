#!/usr/bin/env node
/**
 * The test files of tests/ that load or read code under packages/, for a change of that code (T-P6-668). Main was red on 2026-12-29: T-P6-643 changed
 * packages/front/src/extract.ts, tests/noted-extractions.test.ts loads it, and no check of the gate ran that file.
 *
 *   node scripts/tests-of-packages.mjs <changed path>... --tests-only <test file>...
 *
 * The check `script-tests` of scripts/lib/gate-rules.mjs starts it. It adds the readers of the changed paths to the test files that the table named, and
 * hands all of them to `run-check.mjs --tests-only`.
 *
 * Who reads a path: the test file whose record names it (T-P6-374: every file that its last run opened), or that reaches it through its static
 * imports. Of an added, deleted or renamed file it is also the one that listed the folder whose names changed. A test file without a record that says what it read counts as a reader. What only the set-up file of vitest brings does not count: every
 * test file has it.
 *
 * LEFT TO THE CHECK OF MAIN: the test files with a declared list of what they read (`reads` in declared-inputs.mjs). They are about the reuse of results
 * and load the front end only because the tools import it. They are named here with the reason, and again at the end of the gate. The full check runs them
 * first (test-reuse.mjs). A change of scripts/ asks for them as before.
 */
import "./lib/handed-over.mjs"
import { spawnSync } from "node:child_process"
import { existsSync } from "node:fs"
import path from "node:path"
import { pathToFileURL } from "node:url"
import { DECLARED } from "./lib/declared-inputs.mjs"
import { git, readRecords, recordDirectory, staticImports, testFiles, worktree } from "./lib/test-record.mjs"

const SET_UP = "packages/translate/test/support/no-defects.ts"

/**
 * The reason of `readLog` in test-record.mjs for a log that breaks off: what such a record lists are the imports of the test, not what it read. It is not
 * taken from there, since a change of that module ends every record. It is here because this module does not load the table of the gate (T-P6-689).
 */
export const BROKEN_LOG = "the log of the run is not whole"

/** The newest record that says what a run read. One of a test that was red alone names the test itself only; one whose log broke off names imports. */
export const listOf = (file, records) => records.find(({ none, looks }) => none !== BROKEN_LOG && looks.some((name) => name !== file)) ?? null

/**
 * `files`: the test files that are asked for; `left`: those that the check of main runs. Each reads one of the changed `paths`, or listed one of
 * the `folders` whose names changed.
 * @param {string[]} paths
 * @param {{ folders: Set<string>, tests: string[], recordsOf: (file: string) => { none: string | null, looks: string[], lists: string[] }[], importsOf: (file: string) => Set<string>, declared?: Record<string, object> }} from
 * @returns {{ files: string[], left: string[] }}
 */
export function readersOf(paths, { folders, tests, recordsOf, importsOf, declared = DECLARED }) {
  const setUp = importsOf(SET_UP)
  const lists = tests.map((file) => ({ file, list: listOf(file, recordsOf(file)), imports: importsOf(file) }))
  const readers = lists
    .filter(({ list, imports }) => list === null || paths.some((name) => imports.has(name) || (!setUp.has(name) && list.looks.includes(name))) || list.lists.some((folder) => folders.has(folder)))
    .map(({ file }) => file)
  const isLeft = (file) => Object.hasOwn(declared, file) && declared[file].reads !== undefined
  return { files: readers.filter((file) => !isLeft(file)), left: readers.filter(isLeft) }
}

/**
 * The folders whose names changed when these files were added or deleted: of each the nearest that is there before and after the change. A new folder is a
 * new name in the one above it.
 * @param {string[]} moved
 * @param {(folder: string) => boolean} stays
 */
export function foldersOf(moved, stays) {
  const nearest = (folder) => (folder === "." || stays(folder) ? folder : nearest(path.posix.dirname(folder)))
  return new Set(moved.map((file) => nearest(path.posix.dirname(file))))
}

/** `foldersOf` for those of `paths` that the worktree of `root` has and `main` had not, or the other way round. Git says it: a record can know a new file by now. */
export function changedFolders(root, paths) {
  const base = git(root, ["merge-base", "main", "HEAD"]).trim()
  const names = (...args) => git(root, args).split("\0").filter(Boolean)
  const before = new Set(names("ls-tree", "-r", "-d", "-z", "--name-only", base))
  const moved = new Set(names("diff", "-z", "--name-only", "--no-renames", "--diff-filter=AD", base))
  return foldersOf(paths.filter((file) => moved.has(file)), (folder) => before.has(folder) && existsSync(path.join(root, folder)))
}

/** `readersOf` with the records of this machine and the files of `root`. */
export async function readersHere(root, paths) {
  const [tree, directory, known] = [worktree(root), recordDirectory(), new Map()]
  return readersOf(paths, {
    folders: changedFolders(root, paths),
    tests: [...(await testFiles(root)).keys()].filter((file) => file.startsWith("tests/")),
    recordsOf: (file) => (directory === null ? [] : readRecords(directory, file)),
    importsOf: (file) => new Set(staticImports(tree, file, known)),
  })
}

/** What to say of the test files that are left and that nobody `named`. */
export function sayLeft(left, named) {
  const files = left.filter((file) => !named.includes(file))
  return files.length === 0 ? [] : [`LEFT TO THE CHECK OF MAIN, which runs them before every other test: ${files.join(", ")}. They test the reuse of results and load code under packages/ only through the tools (\`reads\` in scripts/lib/declared-inputs.mjs)`]
}

/** The words of the command: the changed paths, and the test files that the table named. */
export function parted(words) {
  const at = words.indexOf("--tests-only")
  return at < 1 ? null : { paths: words.slice(0, at), named: words.slice(at + 1) }
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const words = parted(process.argv.slice(2))
  if (words === null) {
    console.error("usage: node scripts/tests-of-packages.mjs <changed path>... --tests-only <test file>...")
    process.exit(2)
  }
  const { files, left } = await readersHere(process.cwd(), words.paths)
  console.log(`tests-of-packages: ${files.length} test files of tests/ read what changed under packages/`)
  for (const line of sayLeft(left, words.named)) console.log(line)
  const all = [...new Set([...words.named, ...files])]
  // Without the variable a run of some test files that passed ends with 3 (`partialCode` in run-check.mjs), and the gate takes that for red.
  process.exit(all.length === 0 ? 0 : (spawnSync(process.execPath, ["scripts/run-check.mjs", "--tests-only", ...all], { stdio: "inherit", env: { ...process.env, TSL_PARTIAL_OK: "1" } }).status ?? 1))
}
