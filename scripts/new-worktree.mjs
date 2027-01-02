#!/usr/bin/env node
/**
 * Makes a worktree, with its packages (T-P6-797):
 *
 *   node scripts/new-worktree.mjs ../tsl-T-P6-1 -b tsl/T-P6-1 main      what follows the folder goes to `git worktree add` as it is
 *   node scripts/new-worktree.mjs ../tsl-place --detach main
 *   node scripts/new-worktree.mjs --packages                            only the packages of this worktree, again from nothing, as after a change of the lock file
 *
 * On btrfs the folder is a subvolume of its own. An ordinary folder shares one tree of names and small files with everything else on /home, and each program waits for
 * the locks of that tree: with some 90 processes at work a checkout took 157 s, and 1 s in a subvolume. No root is needed, and `git worktree remove` removes it like any other. Where
 * no subvolume can be made, the folder is an ordinary one, and that is said.
 *
 * A subvolume is a device of its own for programs. So:
 * - no rename and no hard link goes between it and `.git`, `~/.cache` or /tmp (EXDEV): a new file is made beside its target;
 * - `pnpm install` needs the name of the common store (scripts/lib/package-store.mjs). By hand use `--packages`: it gives that name.
 */
import "./lib/handed-over.mjs"
import { spawnSync } from "node:child_process"
import { existsSync, mkdirSync, readdirSync, rmdirSync, rmSync } from "node:fs"
import path from "node:path"
import { storeOptions } from "./lib/package-store.mjs"

const say = (text) => console.log(`new-worktree: ${text}`)
function refuse(message) {
  console.error(`new-worktree: REFUSED: ${message}`)
  process.exit(2)
}
const run = (cwd, command, ...args) => spawnSync(command, args, { cwd, stdio: ["ignore", "inherit", "inherit"] }).status === 0

/** After a failure git has removed the folder, left it empty, or left the worktree, when only a hook failed. Nothing but an empty folder is removed here. */
function whatIsLeft(folder) {
  if (existsSync(folder) && readdirSync(folder).length === 0) rmdirSync(folder)
  return existsSync(folder) ? `${folder} is left, without packages: node scripts/new-worktree.mjs --packages in it, or git worktree remove.` : "No folder is left."
}

function install(root) {
  let options
  try {
    options = storeOptions(root)
  } catch (error) {
    refuse(`${root} has no packages: ${error.message}`)
  }
  const packages = path.join(root, "packages")
  for (const place of [root, ...(existsSync(packages) ? readdirSync(packages, { withFileTypes: true }).filter((entry) => entry.isDirectory()).map(({ name }) => path.join(packages, name)) : [])]) rmSync(path.join(place, "node_modules"), { recursive: true, force: true })
  if (!run(root, "pnpm", "install", "--offline", "--frozen-lockfile", ...options)) refuse(`${root} has no packages: read above. With \`pnpm fetch\` in the primary checkout they are in the store`)
}

const [given, ...how] = process.argv.slice(2)
if (given === "--packages" && how.length === 0) {
  const { status, stdout } = spawnSync("git", ["rev-parse", "--show-toplevel"], { encoding: "utf8" })
  if (status !== 0) refuse("this is no worktree")
  install(stdout.trim())
  say("the packages are those of the lock file")
} else {
  if (given === undefined || given.startsWith("-") || how.length === 0) refuse("usage: node scripts/new-worktree.mjs <folder> (-b <branch> <start> | --detach <commit> | <branch>), or --packages")
  const folder = path.resolve(given)
  if (existsSync(folder)) refuse(`${folder} is there already`)
  if (!existsSync(path.dirname(folder))) refuse(`${path.dirname(folder)} is not there`)
  const made = spawnSync("btrfs", ["subvolume", "create", folder], { encoding: "utf8" })
  const isSubvolume = made.status === 0
  if (!isSubvolume) {
    say(`an ordinary folder, no subvolume can be made here: ${made.error?.message ?? (made.stderr.trim() || made.stdout.trim())}`)
    mkdirSync(folder)
  }
  // SELinux gives the root of a subvolume no type, and all that is made in it inherits that: a confined program, as in a container, is then refused. Where there is no SELinux this does nothing.
  if (isSubvolume) spawnSync("chcon", ["--reference", path.dirname(folder), folder], { stdio: "ignore" })
  if (!run(process.cwd(), "git", "worktree", "add", folder, ...how)) {
    refuse(`git did not make the whole worktree: read above. ${whatIsLeft(folder)} A branch that -b made can be there too: git branch --list`)
  }
  install(folder)
  // Else the first tests build there side by side, and what a broken build leaves costs every later gate the keys of its test files (T-P6-885).
  const built = spawnSync("node", ["scripts/run-check.mjs", "--step", "80-old-compiled-files"], { cwd: folder, stdio: ["ignore", "inherit", "inherit"], env: { ...process.env, TSL_PARTIAL_OK: "1" } })
  if (built.status !== 0) say("the libraries of Lean are not built: read above. A gate there builds them before its first check")
  say(`${folder} is ready${isSubvolume ? ", a subvolume of its own" : ""}`)
}
