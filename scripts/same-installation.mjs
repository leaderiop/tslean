#!/usr/bin/env node
/**
 * Are the packages of this worktree those that an installation from nothing gives? (T-P6-729)
 *
 *   node scripts/same-installation.mjs
 *   node scripts/same-installation.mjs --just-installed     for whoever has just installed: are they those of the lock file?
 *
 * `pnpm install` over an older installation leaves packages behind that no lock file asks for, and says "Already up to date". The content of
 * `node_modules` is a part of the key of every record (`installedPackages` in scripts/lib/record-key.mjs), so such a worktree uses no record of
 * the others and makes none for them. For a day main's check was one of these.
 *
 * Each call notes the value of its worktree beside those of the others that have the same lock file. The measure is a fresh installation, one
 * made from nothing, and not what most have: of 157 worktrees 30 shared the old packages of main's check (2026-12-30), and all 85 fresh ones were equal.
 *
 * Exit 0: nothing is known against these packages, or what is known stands on standard error. Exit 3: they are old, and a gate or main's check
 * stops; the reason is on standard output. With `--just-installed` every doubt is exit 3 (T-P6-738). `withoutTools` in scripts/lib/required-tools.mjs asks this for every command that uses the records.
 */
import { lstatSync, mkdirSync, readdirSync, readFileSync, realpathSync, renameSync, rmSync, statSync, writeFileSync } from "node:fs"
import path from "node:path"
import { pathToFileURL } from "node:url"
import { mayGoFirst } from "./lib/memory-scope.mjs"
import { installedPackages, recordDirectoryOf, sha256 } from "./lib/record-key.mjs"

/** The longest time from the birth of `node_modules/.pnpm` to the end of an installation from nothing; 153 s is the longest that was seen, and 1,072 s the shortest of one over another. */
const FRESH_MS = 5 * 60_000
/** Notes of a lock file that nobody has used for so long go. */
const KEPT_MS = 30 * 24 * 3_600_000

/** What the packages are made from: only worktrees that agree in it can be compared. */
function sources(root) {
  const manifests = readdirSync(path.join(root, "packages")).sort().map((name) => `packages/${name}/package.json`)
  const text = (file) => {
    try {
      return readFileSync(path.join(root, file), "utf8")
    } catch (error) {
      if (error.code === "ENOENT" || error.code === "ENOTDIR") return null
      throw error
    }
  }
  return sha256(JSON.stringify(["pnpm-lock.yaml", "pnpm-workspace.yaml", ".npmrc", "package.json", ...manifests].map((file) => [file, text(file)])))
}

/** Was it installed from nothing, for the lock file that is here now? A copied folder is younger than what it holds, and nobody knows of what it is a copy. */
export function isFresh(root) {
  const place = path.join(root, "node_modules", ".pnpm")
  const lock = path.join(place, "lock.yaml")
  const took = statSync(lock).mtimeMs - statSync(place).birthtimeMs
  return took >= 0 && took <= FRESH_MS && readFileSync(lock, "utf8") === readFileSync(path.join(root, "pnpm-lock.yaml"), "utf8")
}

/** What is known against the packages of `own`, each side `{ root, packages, fresh }`: null, or `{ old, why }`, where `old` says that they are wrong and not only others. */
export function compare(own, others) {
  const fresh = others.filter((other) => other.fresh)
  const measure = fresh.length > 0 ? fresh : others
  if (measure.length === 0 || measure.some(({ packages }) => packages === own.packages)) return null
  const old = !own.fresh && fresh.length > 0
  const names = `${measure[0].root}${measure.length > 1 ? ` and ${measure.length - 1} more` : ""}`
  const why = old
    ? `the installed packages of ${own.root} are not those of a fresh installation (${names}), so no record of another worktree counts here and none of these counts there. Remove node_modules and packages/*/node_modules, then run pnpm install --frozen-lockfile: over an old installation it repairs nothing`
    : `the installed packages of ${own.root} are not those of ${names} with the same lock file${own.fresh && fresh.length > 0 ? ", and both were installed from nothing: tell the owner" : ", and which of them are right is not known"}. The records of the two do not count for each other`
  return { old, why }
}

/** Notes the packages of `root` in `directory` and compares them with the notes of the other worktrees, those that `counts` takes. */
export function judge(root, directory, now = Date.now(), counts = () => true) {
  const own = { root, packages: installedPackages(root), fresh: isFresh(root) }
  const place = path.join(directory, sources(root))
  const mine = `${sha256(root).slice(0, 16)}.json`
  mkdirSync(place, { recursive: true })
  const draft = path.join(place, `${mine}.${process.pid}`)
  writeFileSync(draft, JSON.stringify(own))
  renameSync(draft, path.join(place, mine))
  for (const name of readdirSync(directory)) if (name !== path.basename(place) && now - statSync(path.join(directory, name)).mtimeMs > KEPT_MS) rmSync(path.join(directory, name), { recursive: true, force: true })
  const others = readdirSync(place).filter((name) => name.endsWith(".json") && name !== mine).sort().map((name) => JSON.parse(readFileSync(path.join(place, name), "utf8")))
  return compare(own, others.filter(counts))
}

/** Has this worktree packages of its own? A linked `node_modules` is that of another one. */
const hasPackages = (root) => lstatSync(path.join(root, "node_modules"), { throwIfNoEntry: false })?.isDirectory() === true && statSync(path.join(root, "node_modules/.pnpm/lock.yaml"), { throwIfNoEntry: false }) !== undefined

/** How the command ends: a gate and main's check, which `stops` says, cannot use old packages; every other run gets the same words and goes on. */
export function ending(found, stops) {
  if (found === null) return { code: 0, out: "", err: "" }
  return found.old && stops ? { code: 3, out: `${found.why}\n`, err: "" } : { code: 0, out: "", err: `same-installation: LOOK: ${found.why}\n` }
}

/** The answer to `--just-installed`: whoever has installed from nothing stops for every doubt, also when no other worktree has the same lock file. */
export function justInstalled(root, directory) {
  if (!hasPackages(root)) return "no packages are installed"
  if (!isFresh(root)) return "the installed packages are not those of pnpm-lock.yaml, or their installation from nothing took more than 5 minutes"
  return directory === null ? null : (judge(root, directory, Date.now(), ({ fresh }) => fresh)?.why ?? null)
}

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(realpathSync(process.argv[1])).href) {
  const root = realpathSync(process.cwd())
  const directory = recordDirectoryOf("installations")
  if (process.argv.includes("--just-installed")) {
    const doubt = justInstalled(root, directory)
    if (doubt !== null) console.log(`same-installation: ${doubt}`)
    process.exitCode = doubt === null ? 0 : 3
  } else {
    const found = directory === null || !hasPackages(root) ? null : judge(root, directory)
    const { code, out, err } = ending(found, found !== null && mayGoFirst())
    process.stdout.write(out)
    process.stderr.write(err)
    process.exitCode = code
  }
}
