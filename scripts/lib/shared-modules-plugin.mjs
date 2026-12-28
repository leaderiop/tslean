/**
 * The settings by which a run of vitest finds the translated modules of `folder` (shared-modules.mjs, T-P6-479); none without a folder. Only `files`
 * are looked for and written there. Vitest translates every other module itself, as it does without a cache: nobody has noted what that looked at.
 */
import { readFileSync } from "node:fs"
import path from "node:path"

export function sharing(folder, files) {
  if (folder === undefined) return { test: {}, vite: {} }
  const known = files ?? new Set(JSON.parse(readFileSync(path.join(folder, "files.json"), "utf8")))
  return {
    test: { fsModuleCache: true, fsModuleCachePath: path.join(folder, "entries") },
    vite: { plugins: [{ name: "tsl-shared-modules", configureVitest: ({ defineCacheKeyGenerator }) => defineCacheKeyGenerator(({ id }) => (known.has(id) ? undefined : false)) }] },
  }
}
