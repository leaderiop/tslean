import { mkdtempSync, rmSync } from "node:fs"
import os from "node:os"
import path from "node:path"
import { afterAll, beforeAll } from "vitest"

/**
 * For a test file that starts a script of this repository many times: each start of `node` turns the TypeScript the script loads into
 * JavaScript again, 0.15 s of 0.2. Node keeps that by the content of the file when it is told where, so an edited copy is compiled anew.
 * The folder is new for each run of the test file. The variable is set for what the tests start, before they copy the environment.
 */
export function useCompileCache(): void {
  const before = process.env.NODE_COMPILE_CACHE
  const folder = mkdtempSync(path.join(os.tmpdir(), "tsl-compile-cache-"))
  const set = (value: string | undefined): void => {
    if (value === undefined) delete process.env.NODE_COMPILE_CACHE
    else process.env.NODE_COMPILE_CACHE = value
  }
  set(folder)
  beforeAll(() => set(folder))
  afterAll(() => {
    set(before)
    rmSync(folder, { recursive: true, force: true })
  })
}
