#!/usr/bin/env node
/**
 * Makes a worktree, with its packages (T-P6-797):
 *
 *   node scripts/new-worktree.mjs ../tsl-T-P6-1 -b tsl/T-P6-1 main      what follows the folder goes to `git worktree add` as it is
 *   node scripts/new-worktree.mjs ../tsl-place --detach main
 *
 * On btrfs the folder is a subvolume of its own. An ordinary folder shares one tree of names and small files with everything else on /home, and each program waits for
 * the locks of that tree: with some 90 processes at work a checkout took 157 s, and 1 s in a subvolume. No root is needed, and `git worktree remove` removes it like any other. Where
 * no subvolume can be made, the folder is an ordinary one, and that is said.
 *
 * A subvolume is a device of its own for programs. So:
 * - no rename and no hard link goes between it and `.git`, `~/.cache` or /tmp (EXDEV): a new file is made beside its target;
 * - pnpm takes a store for each device, at its top. Here that place is a link to the store of the primary checkout, so that each later `pnpm install` finds that one too, and no
 *   second store fills the disk.
 */
import "./lib/handed-over.mjs"
import { spawnSync } from "node:child_process"
import { existsSync, mkdirSync, rmdirSync, symlinkSync } from "node:fs"
import path from "node:path"
import { primaryCheckout } from "./lib/main-lock.mjs"

const say = (text) => console.log(`new-worktree: ${text}`)
function refuse(message) {
  console.error(`new-worktree: REFUSED: ${message}`)
  process.exit(2)
}
const said = ({ error, stderr, stdout }) => String(error?.message ?? (stderr.trim() || stdout.trim()))

const [given, ...how] = process.argv.slice(2)
if (given === undefined || given.startsWith("-") || how.length === 0) refuse("usage: node scripts/new-worktree.mjs <folder> (-b <branch> <start> | --detach <commit> | <branch>)")
const folder = path.resolve(given)
if (existsSync(folder)) refuse(`${folder} is there already`)
const primary = primaryCheckout(process.cwd())

const asked = spawnSync("pnpm", ["store", "path"], { cwd: primary, encoding: "utf8" })
const store = asked.status === 0 ? asked.stdout.trim() : ""
if (!path.isAbsolute(store) || !existsSync(store)) refuse(`the store of ${primary} is not known, and pnpm would make another one: ${store || said(asked)}`)

const made = spawnSync("btrfs", ["subvolume", "create", folder], { encoding: "utf8" })
if (made.status !== 0) {
  say(`an ordinary folder, no subvolume can be made here: ${said(made)}`)
  mkdirSync(folder)
}
const added = spawnSync("git", ["worktree", "add", folder, ...how], { cwd: primary, stdio: ["ignore", "inherit", "inherit"] })
if (added.status !== 0) {
  rmdirSync(folder) // git leaves it empty; never more than that
  refuse("git did not make the worktree: read above")
}
if (made.status === 0) symlinkSync(path.dirname(store), path.join(folder, ".pnpm-store"))
const installed = spawnSync("pnpm", ["install", "--offline", "--frozen-lockfile"], { cwd: folder, stdio: ["ignore", "inherit", "inherit"] })
if (installed.status !== 0) refuse(`${folder} is there, and its packages are not installed: read above`)
say(`${folder} is ready${made.status === 0 ? ", a subvolume of its own" : ""}`)
