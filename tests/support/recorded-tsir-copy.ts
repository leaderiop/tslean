import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { afterEach } from "vitest"
import { check } from "../../scripts/record-tsir.mjs"
import { RECORDED_DIR, REPO, programRequest, recordingFile, recordingName, unpackRecording } from "../../packages/translate/test/support/recorded-program.ts"

/** What the tests of `scripts/record-tsir.mjs` share: scratch directories, and a copy of one recording to plant faults in. */
export const DIRECTORY = join(REPO, RECORDED_DIR)
export const TEST = "packages/translate/test/constant-line-sites.test.ts"
export const LIST = "requests/translate/constant-line-sites.json"
export const CONFIG = "packages/translate/test/fixtures/constant-line-sites/tsconfig.json"
export const NAME = recordingName(programRequest(CONFIG))

export const dirs: string[] = []
/** To be called by each test file: files that share a worker share this module. */
export const useScratch = (): void => {
  afterEach(() => {
    for (const dir of dirs.splice(0)) rmSync(dir, { recursive: true, force: true })
  })
}
export const scratch = (): string => {
  const dir = mkdtempSync(join(tmpdir(), "recorded-fresh-"))
  dirs.push(dir)
  return dir
}
/** A directory of recordings with the one of {@link TEST}. */
export function copy(): string {
  const dir = scratch()
  for (const file of [LIST, recordingFile(NAME)]) {
    mkdirSync(dirname(join(dir, file)), { recursive: true })
    copyFileSync(join(DIRECTORY, file), join(dir, file))
  }
  return dir
}
export const text = (dir: string): string => unpackRecording(readFileSync(join(dir, recordingFile(NAME))))
export const problems = async (dir: string): Promise<readonly string[]> => (await check(dir, 1)).problems
