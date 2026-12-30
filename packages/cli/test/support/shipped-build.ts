import { chmodSync, cpSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs"
import { dirname, join } from "node:path"
import { expect } from "vitest"
import { processToolchain, resolveLake } from "../../src/lean/index.ts"
import { REPO } from "./verify-run.ts"

/* What `verify-shipped-build.test.ts`, `verify-shipped-project.test.ts` and `verify-shipped-again.test.ts` share (one file until T-P6-735). */

export const BUILD = ".lake/build/lib/lean"
export const PIN = readFileSync(join(REPO, "lean-toolchain"), "utf8")
export const put = (dir: string, files: Readonly<Record<string, string>>): void => {
  for (const [name, text] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, name)), { recursive: true })
    writeFileSync(join(dir, name), text)
  }
}

/** Every file below `dir`, with what the file system says of it: no program sets the time of a file's last change. */
export const contents = (dir: string): readonly string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    if (e.isDirectory()) return contents(join(dir, e.name))
    const { ino, size, ctimeNs } = statSync(join(dir, e.name), { bigint: true })
    return [`${join(dir, e.name)} ${ino} ${size} ${ctimeNs}`]
  })

/** Lake as a user starts it who has the artifact cache on, in `cache`: ours says no to every Lake. */
export const withCache = (dir: string, cache: string): ReturnType<typeof processToolchain> => {
  const real = resolveLake()
  const path = join(dir, "with-cache.sh")
  writeFileSync(path, `#!/bin/sh\nLAKE_ARTIFACT_CACHE=true LAKE_CACHE_DIR='${cache}' exec '${real.path}' "$@"\n`)
  chmodSync(path, 0o755)
  return processToolchain({ ...real, path })
}

/** Two builds that fill the cache, and then the compiled file of the first in the place of that of the second. */
export const changeEntry = (cache: string, holds: () => number | null, fails: () => number | null): void => {
  const compiled = (): readonly string[] => (statSync(join(cache, "artifacts"), { throwIfNoEntry: false }) === undefined ? [] : readdirSync(join(cache, "artifacts")).filter((name) => name.endsWith(".olean")))
  expect(holds()).toBe(0)
  const first = compiled()
  expect(fails()).toBe(0)
  const second = compiled().filter((name) => !first.includes(name))
  expect([first.length, second.length]).toEqual([1, 1])
  rmSync(join(cache, "artifacts", second[0]!), { force: true })
  cpSync(join(cache, "artifacts", first[0]!), join(cache, "artifacts", second[0]!))
}
