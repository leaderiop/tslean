/**
 * T-TRK-29: set the qadi commit every census run measures.
 *
 *   node scripts/qadi-pin.mjs [<rev>]        (default HEAD)
 *
 * Resolves `<rev>` in the qadi checkout (`QADI_ROOT`, default `../qadi`) with `git rev-parse <rev>^{commit}`
 * and `<rev>^{tree}`, writes the pin file (`QADI_PIN`, default `scripts/qadi-pin.json`), and prints the new
 * pin and the number of uncommitted paths in the checkout (informational: the pin is a commit, so a dirty
 * working tree does not change what is measured). Writes nothing under qadi; every git call sets
 * `GIT_OPTIONAL_LOCKS=0`.
 *
 * A pin bump is its own task (`T-<EPIC>-NN: bump the qadi pin to <sha7>`): the pin file and the two census
 * files regenerated at it (`node scripts/tsl-census.mjs`, `node scripts/qadi-census.mjs --out .reports/pilot`)
 * are one diff, never ridden along with a translator change.
 */
import "./lib/handed-over.mjs"
import { spawnSync } from "node:child_process"
import fs from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")
const NOTE = "the qadi commit every census run measures (T-TRK-29); bump with node scripts/qadi-pin.mjs <rev> and regenerate both census files in the same diff"

const args = process.argv.slice(2)
if (args.length > 1 || args[0]?.startsWith("-")) {
  console.error("usage: node scripts/qadi-pin.mjs [<rev>]")
  process.exit(4)
}
const rev = args[0] ?? "HEAD"
const qadi = path.resolve(process.env.QADI_ROOT ?? path.join(REPO_ROOT, "..", "qadi"))
const pinPath = path.resolve(process.env.QADI_PIN ?? path.join(REPO_ROOT, "scripts", "qadi-pin.json"))
const env = { ...process.env, GIT_OPTIONAL_LOCKS: "0" }

function git(gitArgs) {
  const result = spawnSync("git", ["-C", qadi, ...gitArgs], { encoding: "utf8", env })
  if (result.status !== 0) {
    console.error(`qadi-pin: git ${gitArgs.join(" ")} failed in ${qadi}: ${String(result.stderr).trim()}`)
    process.exit(1)
  }
  return result.stdout
}

if (!fs.existsSync(path.join(qadi, ".git"))) {
  console.error(`qadi-pin: no qadi git checkout at ${qadi} (set QADI_ROOT)`)
  process.exit(1)
}
const sha = git(["rev-parse", "--verify", `${rev}^{commit}`]).trim()
const tree = git(["rev-parse", "--verify", `${sha}^{tree}`]).trim()
const dirty = git(["status", "--porcelain", "--untracked-files=no"]).split("\n").filter((line) => line !== "").length

fs.writeFileSync(pinPath, JSON.stringify({ sha, tree, note: NOTE }, null, 2) + "\n")
console.log(`qadi-pin: ${path.relative(REPO_ROOT, pinPath) || pinPath} pins qadi commit ${sha} (tree ${tree})`)
console.log(`qadi-pin: ${dirty} uncommitted paths in ${path.relative(REPO_ROOT, qadi) || qadi} (not measured: the census exports the pinned commit)`)
