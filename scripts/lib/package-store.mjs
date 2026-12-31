/**
 * The store from which pnpm takes the packages of a worktree (T-P6-797).
 *
 * pnpm keeps one for each device, at its top. A worktree that is a btrfs subvolume is a device of its own, so pnpm would make a store in its root: a second one, which fills
 * the disk, and a name in that folder. 31 test files list the root of their worktree, and none of their records would count in another one (that is also why no link stands there).
 */
import { spawnSync } from "node:child_process"
import { existsSync, statSync } from "node:fs"
import path from "node:path"
import { primaryCheckout } from "./main-lock.mjs"

/** The store of the checkout `primary`. An error when it is not known: without its name pnpm would make another one. */
function storeOf(primary) {
  const { error, status, stdout, stderr } = spawnSync("pnpm", ["store", "path"], { cwd: primary, encoding: "utf8" })
  const store = status === 0 ? stdout.trim() : ""
  if (path.isAbsolute(store) && existsSync(store)) return store
  throw new Error(`the package store of ${primary} is not known, and pnpm would make another one: ${error?.message ?? (store || stderr.trim() || stdout.trim())}`)
}

/** What `pnpm install` in `dir` needs beside its own options, `dir` being in a worktree of the repository of `root`: nothing on the device of the primary checkout, where pnpm finds the store itself. */
export function storeOptions(dir, root = dir) {
  const primary = primaryCheckout(root)
  return statSync(dir).dev === statSync(primary).dev ? [] : ["--store-dir", storeOf(primary)]
}
