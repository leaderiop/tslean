import { randomBytes } from "node:crypto"
import { closeSync, fsyncSync, mkdirSync, openSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from "node:fs"
import { join } from "node:path"

/** The compiled files of the repository, which stay from one run to the next. Lake believes each one whose trace names the
 * hash of its source, whoever wrote both. Behind the wall (`wall.ts`) code of others cannot write there. A run without a
 * wall (`--trust-proof-build`) leaves nothing of them for another run: a mark lies beside them while it goes on, every
 * compiled file is removed at its end, and when it was killed, the next run does that before it believes anything. A run
 * that was at work already looks once more at its end, and claims nothing when such a run came between (T-P6-515, T-P6-472). */

const BUILD = ".lake/build"
const MARKS = ".lake/ts-lean-trusted"
/** Another text after each removal: a run that finds the one of its start knows that none came between. */
const LAST = ".lake/ts-lean-trusted-last"

const codeOf = (error: unknown): string => (error as { readonly code?: string }).code ?? ""

/** The marks, each with the process that wrote it. */
function marks(root: string): readonly { readonly name: string; readonly pid: number }[] {
  try {
    return readdirSync(join(root, MARKS)).map((name) => ({ name, pid: Number.parseInt(name, 10) }))
  } catch (error) {
    if (codeOf(error) !== "ENOENT") throw error
    return []
  }
}

function alive(pid: number): boolean {
  if (!(pid > 0)) return false
  try {
    return process.kill(pid, 0)
  } catch (error) {
    return codeOf(error) === "EPERM"
  }
}

const remove = (root: string, path: string): void => rmSync(join(root, path), { recursive: true, force: true })

function lastRemoval(root: string): string {
  try {
    return readFileSync(join(root, LAST), "utf8")
  } catch (error) {
    if (codeOf(error) !== "ENOENT") throw error
    return ""
  }
}

/** Every compiled file goes, with its trace. First the folder gets another name, so that no run finds half of it. */
function removeAll(root: string): void {
  const away = `${MARKS}/${process.pid}-${randomBytes(8).toString("hex")}`
  mkdirSync(join(root, MARKS), { recursive: true })
  writeFileSync(join(root, LAST), randomBytes(16).toString("hex"), "utf8")
  try {
    renameSync(join(root, BUILD), join(root, away))
  } catch (error) {
    if (codeOf(error) !== "ENOENT") throw error
  }
  remove(root, away)
}

/** The compiled files of a repository, as one run found them. */
export interface KeptLibrary {
  /** What was done before this run could believe them. */
  readonly removed: string | null
  /** Once this run has read them, before it says anything: why it can claim nothing, or `null`. */
  readonly disturbed: () => string | null
}

const atWork = (root: string, pid: number): string => `another run with --trust-proof-build (process ${pid}) is at work in ${root}, and the code it builds can change the compiled files there: wait until it has ended`

/** Before a run believes the compiled files of `root`. */
export function settleKeptLibrary(root: string): KeptLibrary | { readonly problem: string } {
  let removed: string | null = null
  for (;;) {
    // Read before the marks: a run that comes in after this is seen by `disturbed`.
    const last = lastRemoval(root)
    const found = marks(root)
    const live = found.find(({ pid }) => alive(pid))
    if (live !== undefined) return { problem: atWork(root, live.pid) }
    if (found.length === 0) {
      return {
        removed,
        disturbed: () => (marks(root).length === 0 && lastRemoval(root) === last ? null : `another run with --trust-proof-build was at work in ${root} at the same time, and the code it built could change the compiled files that this run read: nothing is claimed. Run it again once that one has ended`),
      }
    }
    removeAll(root)
    for (const { name } of found) remove(root, `${MARKS}/${name}`)
    removed = `an earlier run with --trust-proof-build did not come to its end: the compiled files of ${root} were removed, and the next build makes them again from the sources`
  }
}

/** Marks the compiled files of `root`, before code of others is built without a wall. What it returns removes them, once
 * every process of the build has ended and all has been read. A `problem` when the mark cannot be written, or when another
 * such run is there already: the code of the one would change what the other reads. */
export function giveUpKeptLibrary(root: string): (() => void) | { readonly problem: string } {
  const name = `${MARKS}/${process.pid}-${randomBytes(8).toString("hex")}`
  try {
    mkdirSync(join(root, MARKS), { recursive: true })
    writeFileSync(join(root, name), "", "utf8")
    // On the disk before the code runs: a mark lost with the power would let a change stand.
    for (const path of [name, MARKS]) {
      const fd = openSync(join(root, path), "r")
      try {
        fsyncSync(fd)
      } finally {
        closeSync(fd)
      }
    }
  } catch (error) {
    // Without the mark the next run would believe what the code changes: it can write in a folder below, or give itself the right to.
    if (!["EACCES", "EPERM", "EROFS"].includes(codeOf(error))) throw error
    return { problem: `the mark of a run with --trust-proof-build cannot be written in ${root}/.lake (${codeOf(error)}), and without it a later run would believe compiled files that the code of the proofs changed. Give --root a copy of the repository where you can write` }
  }
  // Both marks are there before either run looks, so two that come together cannot miss each other.
  const other = marks(root).find((each) => !name.endsWith(`/${each.name}`) && alive(each.pid))
  if (other !== undefined) {
    remove(root, name)
    return { problem: atWork(root, other.pid) }
  }
  return () => {
    removeAll(root)
    remove(root, name)
  }
}
