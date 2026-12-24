import { readdirSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it, vi } from "vitest"

/* T-P6-159: every module of `packages/translate/src` can be the first one a program imports. An import cycle is
 * evaluated in an order that depends on which of its modules is reached first, so a module-level read of an import of the
 * same cycle fails for some entries and not for others: `builders.ts` read `FACADE` before `facade.ts` had run, and 29
 * test files loaded or not with the order the run gave them. Each module here is imported into a fresh module graph
 * (`vi.resetModules`), so it is the entry. A cycle is entered through one of its modules, whoever imports that one, so
 * these entries cover every order. */

const SRC = join(import.meta.dirname, "../src")
const modulesIn = (dir: string): readonly string[] =>
  readdirSync(join(SRC, dir), { withFileTypes: true }).flatMap((entry) => (entry.isDirectory() ? modulesIn(join(dir, entry.name)) : entry.name.endsWith(".ts") ? [join(dir, entry.name)] : []))
const MODULES = [...modulesIn("")].sort()

describe("module load order (T-P6-159)", () => {
  it("finds the modules, the subdirectories' included", () => {
    expect(MODULES).toContain("builders.ts")
    expect(MODULES).toContain(join("adapters", "json.ts"))
  })

  it.each(MODULES)("%s loads as the first module", async (file) => {
    vi.resetModules()
    await expect(import(join(SRC, file))).resolves.toBeDefined()
  })
})
