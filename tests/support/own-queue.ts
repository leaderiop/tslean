import { existsSync, realpathSync } from "node:fs"
import os from "node:os"
import path from "node:path"

const isInside = (file: string, folder: string) => file === folder || file.startsWith(folder + path.sep)
const real = (file: string) => (existsSync(file) ? realpathSync(file) : path.resolve(file))

/** The folders that a run without `TSL_SLOT_DIR` takes: that of this machine's runs. Not asked of scripts/lib/check-slots.mjs, which is what the tests try. */
const shared = () => [process.env.XDG_STATE_HOME, path.join(os.userInfo().homedir, ".local/state")].filter((state) => state !== undefined && path.isAbsolute(state)).map((state) => path.join(real(state!), "tsl-check-slots"))

/**
 * Ends a test unless `slots` is a queue of its own (T-P6-799): not there yet, in the folder `dir` that the test has just made among the temporary files, and not that of the real runs.
 * A test of the queue starts and ends runs, and takes their places away.
 */
export function requireOwnQueue(slots: string, dir: string): void {
  const at = path.join(real(path.dirname(slots)), path.basename(slots))
  if (shared().some((folder) => isInside(at, folder) || isInside(folder, at))) throw new Error(`${slots} is the queue of the real runs`)
  if (existsSync(slots)) throw new Error(`${slots} is there already, so it may be the queue of another run`)
  if (!isInside(at, real(dir)) || !isInside(real(dir), real(os.tmpdir())) || real(dir) === real(os.tmpdir())) throw new Error(`${slots} is not in a temporary folder of this test`)
}
