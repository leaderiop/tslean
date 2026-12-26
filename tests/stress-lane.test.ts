import { existsSync } from "node:fs"
import { describe, expect, it } from "vitest"
import { changesOf, JUDGED, partArgument, STRESS_PACKAGES, STRESS_TESTS, stressAims, waitsForStress } from "../scripts/lib/stress-lane.mjs"

/** Which changes wait for the stress part of a suite before the merge (T-P6-376, PROTOCOL §9.2 rule 3). */

const FRONT = "packages/front/src/lower/stmt.ts"
const wait = (file: string, ...lines: string[]): string[] => waitsForStress([{ file, lines }])

describe("a change waits for the stress tests when it touches what they aim at", () => {
  it.each<[string, string, string[]]>([
    ["a stress test", "packages/front/test/scale-sweep.test.ts", []],
    ["a stress test of another package", "packages/cli/test/scale-bound.test.ts", []],
    ["the support file of the sweeps", "packages/front/test/support/lower-panic-sweep.ts", []],
    ["a helper that support file imports", "packages/front/test/support/extract-cache.ts", []],
    ["a fixture of the sweep's list", "packages/front/test/fixtures/panic-classes/input.ts", []],
    ["a file below such a fixture", "packages/front/test/fixtures/overloaded-functions/refused/input.ts", []],
    ["a fixture a stress test names by its path", "packages/front/test/fixtures/internal-error-sweep/input.ts", []],
    ["the adapter", "packages/front/src/tsapi.ts", ["// a comment"]],
    ["the bound of the nesting", "packages/front/src/nesting.ts", ["const x = 1"]],
    ["the ownership analyses", "packages/front/src/ownership/external.ts", ["const x = 1"]],
    ["the flow walk", "packages/tsir/src/flows.ts", ["const x = 1"]],
    ["the lockfile", "pnpm-lock.yaml", []],
    ["a patch of a package", "patches/vitest@5.0.1.patch", []],
    ["the packages of the workspace", "pnpm-workspace.yaml", []],
    ["the time a test may take", "scripts/test-time-budgets.json", []],
    ["the list of the test files a check leaves out", "scripts/lib/check-profile.mjs", []],
    ["the options of the compiler", "packages/tsconfig.json", []],
    ["the options of the tests", "vitest.config.ts", ["    isolate: true,"]],
    ["the list of the stress tests", "scripts/lib/stress-lane.mjs", []],
    ["a read of the checker", FRONT, ["  const t = ctx.adapter.typeAt(node)"]],
    ["a wrap", FRONT, ["  const t = certain(() => read(node))"]],
    ["a catcher", FRONT, ["  } catch (error) {"]],
    ["a test of the fault", FRONT, ["  if (!(error instanceof CheckerPanicError)) throw error"]],
    ["a lazy fact", FRONT, ['  if (facts.has("tuple")) return x']],
    ["a lazy part of a signature", FRONT, ["  return shape.returnType"]],
    ["the parts of a signature as a whole", FRONT, ["  const { parameters } = signatureShape(signature)"]],
    ["the facts of a type", FRONT, ["  const facts = typeFacts(type)"]],
    ["the class of a refusal", FRONT, ["  if (result instanceof Refused) return result"]],
    ["a refusal code", FRONT, ['  return stop(node, "TSL-E241")']],
    ["a refusal without a code", FRONT, ["  return refused(node, why)"]],
  ])("%s", (_, file, lines) => {
    expect(wait(file, ...lines)).toEqual([expect.stringMatching(new RegExp(`^${file.replaceAll(".", "\\.")}: `))])
  })

  it.each<[string, string, string[]]>([
    ["a line of the front end that does neither", FRONT, ["  const width = left.length + right.length", ""]],
    ["a comment about a read or a refusal", FRONT, ["  // adapter.typeAt(node) gives TSL-E241", " * certain(() => x)", "  /** refuse( */"]],
    ["another test and its fixture", "packages/front/test/fixtures/no-sweep-reads-this/tsconfig.json", ["{}"]],
    ["a fixture whose name only begins like a listed one", "packages/front/test/fixtures/panic-classes-more/input.ts", []],
    ["a fixture whose name is the beginning of a listed one", "packages/front/test/fixtures/panic-class/input.ts", []],
    ["a fixture whose name is the end of a listed one", "packages/front/test/fixtures/classes/input.ts", []],
    ["a test of the front end", "packages/front/test/loops.test.ts", ["adapter.typeAt(node)"]],
    ["a new row in a list of test files", "vitest.config.ts", ['  "packages/front/test/new.test.ts",', '  "tests/new.test.ts", // starts git']],
    ["a table of built-ins", "packages/tsir/src/builtins/es/string.ts", ["TSL-E205"]],
    ["the plan", ".plan/PROTOCOL.md", ["certain("]],
  ])("not for %s", (_, file, lines) => {
    expect(wait(file, ...lines)).toEqual([])
  })

  it("vitest.config.ts waits when nothing is known of its lines, and when one of them is no row", () => {
    expect(wait("vitest.config.ts")).toHaveLength(1)
    expect(wait("vitest.config.ts", '  "tests/new.test.ts",', "const serial = true")).toHaveLength(1)
  })

  it("gives one reason per file, and one file is enough", () => {
    expect(waitsForStress([{ file: FRONT, lines: ["x"] }, { file: "packages/front/src/mono.ts", lines: ["a", "refuse(x)", "certain(y)"] }])).toEqual([
      "packages/front/src/mono.ts: a line that reads the checker or handles its fault: certain(y)",
    ])
  })
})

describe("the lists", () => {
  it("what the rule names exists, and the helpers of the stress tests are found", () => {
    for (const place of JUDGED) expect(existsSync(place), place).toBe(true)
    const { tests } = stressAims()
    for (const file of STRESS_TESTS) expect(tests.has(file), file).toBe(true)
    expect([...tests].filter((file) => file.includes("/support/")).length).toBeGreaterThanOrEqual(3)
    expect([...tests].filter((file) => file.includes("/src/"))).toEqual([])
  })
  it("the two parts are complements, and the packages with two parts are those with a stress test", () => {
    expect([partArgument("first"), partArgument("stress")]).toEqual(["--project=!stress", "--project=stress"])
    expect(STRESS_PACKAGES).toEqual(["packages/cli", "packages/front", "packages/translate"])
  })
})

describe("the changed files of a diff", () => {
  it("has the added and removed lines of each file, and none of the headers", () => {
    const diff = `diff --git a/src/a b.ts b/src/a b.ts
index 1..2 100644
--- a/src/a b.ts
+++ b/src/a b.ts
@@ -1 +1,2 @@ function f() {
-old
+new
+++ counter
@@ -9 +10,0 @@
--- gone
diff --git a/gone.ts b/gone.ts
deleted file mode 100644
--- a/gone.ts
+++ /dev/null
@@ -1 +0,0 @@
-x
\\ No newline at end of file
diff --git a/bin b/bin
Binary files a/bin and b/bin differ
`
    expect(changesOf(diff)).toEqual([
      { file: "src/a b.ts", lines: ["old", "new", "++ counter", "-- gone"] },
      { file: "gone.ts", lines: ["x"] },
      { file: "bin", lines: [] },
    ])
    expect(changesOf("")).toEqual([])
  })
})
