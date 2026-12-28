import { existsSync } from "node:fs"
import { afterAll } from "vitest"
import { scoped } from "../../scripts/lib/memory-scope.mjs"

/**
 * Can this user make a scope of systemd? To call once at the top of a test file. A file that runs alone has none of the variables that name the session
 * (`runEnvironment`), so without the one that says where the user's systemd listens, every row about a real scope would be skipped there, or test the watch.
 */
export function useUserSystemd(): boolean {
  const place = `/run/user/${process.getuid?.()}`
  if (process.env.XDG_RUNTIME_DIR === undefined && existsSync(place)) {
    process.env.XDG_RUNTIME_DIR = place
    afterAll(() => {
      delete process.env.XDG_RUNTIME_DIR
    })
  }
  return scoped(1) !== null
}
