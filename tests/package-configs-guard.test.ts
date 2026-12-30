import { globSync, readFileSync } from "node:fs"
import path from "node:path"
import { expect, it } from "vitest"

/* T-P6-674: each package had a configuration of its own that did not type-check: what the packages use of Node is declared by hand in files of several
 * of them. `packages/tsconfig.json` has all of them at once, the gate checks it, and an editor finds it from every file below. */

const PACKAGES = path.resolve(import.meta.dirname, "../packages")
const below = (pattern: string, exclude: readonly string[] = []): string[] => globSync(pattern, { cwd: PACKAGES, exclude: [...exclude, "**/node_modules/**"] }).sort()

it("packages/ has one configuration, with the code of every package, and no package one of its own", () => {
  expect(below("*/tsconfig*.json"), "it would not type-check alone: put what it needs in packages/tsconfig.json").toEqual([])
  const { include, exclude } = JSON.parse(readFileSync(path.join(PACKAGES, "tsconfig.json"), "utf8")) as { readonly include: string[]; readonly exclude: string[] }
  const taken = new Set(include.flatMap((pattern) => below(pattern, exclude)))
  const missed = below("*/{src,test}/**/*.ts", exclude).filter((file) => !taken.has(file))
  expect(missed).toEqual([])
  expect(new Set([...taken].map((file) => file.split("/")[0]))).toEqual(new Set(below("*/package.json").map((file) => file.split("/")[0])))
})
