import { randomBytes } from "node:crypto"
import { closeSync, fsyncSync, mkdirSync, openSync, readdirSync, renameSync, rmSync, writeFileSync } from "node:fs"
import { join } from "node:path"

/** The compiled files of the repository, which stay from one run to the next. Lake believes each one whose trace names the
 * hash of its source, whoever wrote both. Behind the wall (`wall.ts`) code of others cannot write there. A run without a
 * wall (`--trust-proof-build`) leaves nothing of them for another run: a mark lies beside them while it goes on, every
 * compiled file is removed at its end, and when it was killed, the next run does that before it believes anything
 * (T-P6-515, T-P6-472). */

const BUILD = ".lake/build"
const MARKS = ".lake/ts-lean-trusted"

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

/** Every compiled file goes, with its trace. First the folder gets another name, so that no run finds half of it. */
function removeAll(root: string): void {
  const away = `${MARKS}/${process.pid}-${randomBytes(8).toString("hex")}`
  mkdirSync(join(root, MARKS), { recursive: true })
  try {
    renameSync(join(root, BUILD), join(root, away))
  } catch (error) {
    if (codeOf(error) !== "ENOENT") throw error
  }
  remove(root, away)
}

/** Before a run believes the compiled files of `root`: `null`, what it removed, or why it cannot begin. */
export function settleKeptLibrary(root: string): { readonly removed: string } | { readonly problem: string } | null {
  const found = marks(root)
  const live = found.find(({ pid }) => alive(pid))
  if (live !== undefined) return { problem: `another run with --trust-proof-build (process ${live.pid}) is at work in ${root}, and the code it builds can change the compiled files there: wait until it has ended` }
  if (found.length === 0) return null
  removeAll(root)
  for (const { name } of found) remove(root, `${MARKS}/${name}`)
  return { removed: `an earlier run with --trust-proof-build did not come to its end: the compiled files of ${root} were removed, and the next build makes them again from the sources` }
}

/** Marks the compiled files of `root`, before code of others is built without a wall. What it returns removes them, once
 * every process of the build has ended and all has been read. */
export function giveUpKeptLibrary(root: string): () => void {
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
    // Where this run cannot write, the code it builds cannot either.
    if (!["EACCES", "EPERM", "EROFS"].includes(codeOf(error))) throw error
    return () => undefined
  }
  return () => {
    removeAll(root)
    remove(root, name)
  }
}
