import { join, resolve } from "node:path"
import { describe, expect, it } from "vitest"
import { DEFAULT_SEED, PR_CASES, corpusFunctions, parseDrtArgs } from "../src/commands/drt.ts"
import { readTsirGoldens } from "../src/corpus.ts"

/* T-P4-05: `ts-lean drt` argument parsing and the corpus it runs. The gate
 * itself is exercised by packages/drt/test/run.test.ts and check-step
 * 80-drt-pr. */

const REPO = resolve(import.meta.dirname, "../../..")

describe("ts-lean drt arguments", () => {
  it("defaults: the PR profile, the fixed seed, one lane, a 5 s timeout, reports under .reports/tsl/drt", () => {
    expect(parseDrtArgs([])).toMatchObject({ profile: "pr", seed: DEFAULT_SEED, cases: null, jobs: 1, timeoutMs: 5000, build: true, out: ".reports/tsl/drt", verbose: false, bench: false })
    expect(PR_CASES).toBe(200)
  })

  it("parses every option, seeds in decimal or hex", () => {
    const a = parseDrtArgs(["--profile", "nightly", "--seed", "0x10", "--cases", "7", "--only", "v:apps/x.ts#f", "--only", "v:apps/y.ts", "--jobs", "3", "--timeout", "900", "--oracle", "o", "--no-build", "--out", "d", "--root", "r", "--tsir", "t", "--bench", "--verbose", "--shard", "1/3"])
    expect(a).toMatchObject({ profile: "nightly", seed: 16, cases: 7, only: ["v:apps/x.ts#f", "v:apps/y.ts"], jobs: 3, timeoutMs: 900, oracle: "o", build: false, out: "d", root: "r", tsir: "t", bench: true, verbose: true, shard: { index: 1, count: 3 } })
    expect(parseDrtArgs(["--seed", "42"])).toMatchObject({ seed: 42 })
  })

  it("refuses bad input with a message (exit 2 in the command)", () => {
    for (const argv of [["--profile", "weekly"], ["--seed", "-1"], ["--seed", "0x1ffffffff"], ["--cases", "0"], ["--jobs", "0"], ["--timeout", "5"], ["--only"], ["--wat"], ["--shard", "3/3"], ["--shard", "x"]]) {
      expect(typeof parseDrtArgs(argv), argv.join(" ")).toBe("string")
    }
  })
})

describe("the corpus as the DRT run sees it", () => {
  it("every oracle entry, with its effect summary and TypeScript file", () => {
    const modules = readTsirGoldens(join(REPO, "fixtures/golden/tsir")).modules.filter((m) => m.path.startsWith("apps/"))
    const { functions, literals } = corpusFunctions(modules, join(REPO, "fixtures"))
    const expected = modules.flatMap((m) => [...m.functions, ...m.constants].map((d) => d.id as string)).sort()
    expect(functions.map((f) => f.key).sort()).toEqual(expected)
    const evalTree = functions.find((f) => f.key === "v:apps/predicate-tree.ts#evalTree")!
    expect(evalTree).toMatchObject({ exported: true, refused: null, mutatesParams: [], mutatesCaptures: false, async: false, modulePath: join(REPO, "fixtures/apps/predicate-tree.ts") })
    // Literal pools reach string-keyed branches (`tag === "compare"`) and the sentinel spellings.
    expect(literals.get("apps/predicate-tree.ts")!.strings).toEqual(expect.arrayContaining(["compare", "NaN", "+Inf", "-Inf"]))
  })
})
