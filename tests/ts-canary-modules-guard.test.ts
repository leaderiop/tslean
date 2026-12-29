import { globSync, readFileSync } from "node:fs"
import path from "node:path"
import { expect, it } from "vitest"
import { importsOf } from "../scripts/lib/test-record.mjs"

/* T-P6-617: a new import of a module of TypeScript was seen first by the nightly, whose list of the known failure did not name it. */

const REPO = path.resolve(import.meta.dirname, "..")
const read = (file: string): string => readFileSync(path.join(REPO, file), "utf8")
/** Every name under it is gone in the candidate, TypeScript 7.1.2 (T-P6-505). After that task nothing imports one, and the list names none. */
const GONE = "typescript/unstable/"

/** The modules there that the texts import, each once. `importsOf` misses no import, but takes one that stands in a comment or a string too. */
const imported = (texts: readonly string[]): string[] => [...new Set(texts.flatMap((text) => importsOf(text)).map(({ specifier }) => specifier))].filter((name) => name.startsWith(GONE)).sort()
/** In the order of the list, which the canary compares too. */
const listed = (list: string): string[] => list.split("\n").filter((line) => line.startsWith(`missing ${GONE}`)).map((line) => line.slice("missing ".length))

/** The files that the canary type-checks. */
const checked = (): string[] => {
  const { include, exclude } = JSON.parse(read("packages/tsconfig.json")) as { include: string[]; exclude: string[] }
  return globSync(include, { cwd: path.join(REPO, "packages"), exclude }).map((file) => `packages/${file}`)
}

it("the list of the TypeScript canary calls missing exactly the modules of TypeScript that packages/ imports", () => {
  const files = checked()
  expect(files).toContain("packages/front/src/tsapi.ts")
  expect(
    listed(read("scripts/ts-canary-known.txt")),
    "scripts/ts-canary-known.txt has a line `missing <module>` for each of them, in this order, or the next nightly is red. An import in a comment or a string counts here and not there: write it in another way.",
  ).toEqual(imported(files.map(read)))
})

it("an import of types counts, and one that is written twice counts once", () => {
  expect(imported(['import type { FileSystem } from "typescript/unstable/fs"\nimport { API } from "typescript/unstable/sync"\n', 'type A = import("typescript/unstable/sync").API\nimport path from "node:path"\nimport "typescript"\n'])).toEqual(["typescript/unstable/fs", "typescript/unstable/sync"])
})
