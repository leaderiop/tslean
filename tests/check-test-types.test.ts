import { globSync, readFileSync } from "node:fs"
import { join, resolve } from "node:path"
import { pathToFileURL } from "node:url"
import { describe, expect, it } from "vitest"
import { answerOf, hiding, judge } from "../scripts/check-test-types.mjs"

/** T-P6-606: what the compiler says about `tests/`. Since T-P6-630 any error there is red. */
const root = "/r"
const REPO = resolve(import.meta.dirname, "..")
const error = (file: string, line: number, code = "TS2339"): string => `${file}(${line},1): error ${code}: something is wrong`
const verdict = (lines: readonly string[], status: number | null = lines.length === 0 ? 0 : 2) => judge({ output: lines.join("\n"), status, root })

describe("the types of the tests", () => {
  it("no error is green, and errors that others judge are only counted", () => {
    expect(verdict([])).toEqual({ problems: [], elsewhere: 0 })
    expect(verdict([error("src/old.ts", 1), error("../qadi/src/x.ts", 1), error("packages/front/src/x.ts", 1)])).toEqual({ problems: [], elsewhere: 3 })
  })

  it.each(["tests/deep/b.test.ts", "features/step-definitions/B.ts", "vitest.config.ts"])("one error in %s is red and named", (file) => {
    expect(verdict([error("src/old.ts", 1), error(file, 7)])).toEqual({ problems: [`${file} has 1 type errors:`, `  ${file}:7:1 TS2339 something is wrong`], elsewhere: 1 })
  })

  it("all errors are named, file by file", () => {
    expect(verdict([error("tests/b.test.ts", 3), error("tests/a.test.ts", 1), error("tests/b.test.ts", 9)]).problems).toEqual([
      "tests/a.test.ts has 1 type errors:", "  tests/a.test.ts:1:1 TS2339 something is wrong",
      "tests/b.test.ts has 2 type errors:", "  tests/b.test.ts:3:1 TS2339 something is wrong", "  tests/b.test.ts:9:1 TS2339 something is wrong",
    ])
  })

  it.each<readonly [string, readonly string[], number | null]>([
    ["a compiler that was ended", [], null],
    ["one that fails and names nothing", ["Killed"], 137],
    ["one that fails by itself and names nothing", ["Killed"], 2],
    ["one that ends well and names errors", [error("tests/a.test.ts", 1)], 0],
    ["one that was ended after its first error", [error("tests/a.test.ts", 1)], null],
    ["one that was ended after its first error, as a shell says it", [error("tests/a.test.ts", 1)], 137],
    ["a project that it cannot read", ["error TS18003: No inputs were found in config file"], 2],
    ["a general error beside one in a file", ["error TS2688: Cannot find type definition file for 'x'.", error("tests/a.test.ts", 1)], 2],
    ["an option that it does not know, beside an error in a file", [error("tsconfig.tests.json", 4, "TS5023"), error("tests/a.test.ts", 1)], 2],
    ["options that do not go together", [error("tsconfig.tests.json", 4, "TS5053")], 2],
    ["a file that it cannot parse, so that it looks at no type", [error("tests/b.test.ts", 1, "TS1487")], 1],
  ])("%s is no answer: red, and no number of errors", (_name, lines, status) => {
    const { problems } = verdict(lines, status)
    expect(problems.length).toBeGreaterThan(0)
    expect(problems, "it does not say how many errors a file has").not.toContainEqual(expect.stringMatching(/ type errors:$/))
  })

  it("the errors of named files are asked of the same answer: a file that cannot be read leaves none about the others", () => {
    expect(answerOf({ output: error("tests/b.test.ts", 1, "TS1487"), status: 2, root }).none).toHaveLength(2)
    expect(answerOf({ output: error("tests/b.test.ts", 1), status: 2, root })).toMatchObject({ errors: [{ file: "tests/b.test.ts" }], none: null })
  })

  it("a comment that hides errors is found, and not one in a text that a test writes", () => {
    const words = ["ignore", "expect-error", "nocheck"].map((word) => `@ts-${word}`)
    for (const word of words) expect(hiding(`const a = 1\n// ${word}\nf() //${word} why\n  /* ${word} */\n/// ${word}\ng() /// ${word}\n/* why\n * ${word} */\n/*\n${word} */`), word).toEqual([2, 3, 4, 5, 6, 8, 10])
    expect(hiding(words.map((word) => `write("// ${word}", \`// ${word}\`, "a\\n// ${word}")`).join("\n"))).toEqual([])
    expect(hiding("// @ts-check\n// the word @ts-ignore in a sentence")).toEqual([])
  })

  // The compiler believes a `.d.mts` and never looks at the script beside it.
  it.each(globSync("scripts/**/*.d.mts", { cwd: REPO }).sort())("%s names what its script exports, and nothing else", async (file) => {
    const declared = [...readFileSync(join(REPO, file), "utf8").matchAll(/^export (?:function|const) (\w+)/gm)].map(([, name]) => name)
    const script: object = await import(pathToFileURL(join(REPO, file.replace(/\.d\.mts$/, ".mjs"))).href)
    expect([...new Set(declared)].sort()).toEqual(Object.keys(script).sort())
  })
})
