// Vitest config for the mutation gate (T-P2-16), read by stryker.config.mjs through the vitest runner.
//
// The repository's vitest.config.ts is a three-project workspace over every package; Stryker's `vitest.dir` does not
// narrow a projects config, so a mutant of one package would be judged against the whole repository. This config is
// one flat project over packages/<TSL_STRYKER_PACKAGE>/test/**, with the repository's unit timeouts, and without the
// SPAWNING_TESTS files (they start lean, lake or the CLI: seconds per test, which a per-mutant re-run cannot afford;
// the mutants only they would kill show up as survivors, never as a false kill).
import { readFileSync } from "node:fs"
import { configDefaults, defineConfig } from "vitest/config"
import { SPAWNING_TESTS, TIMEOUTS } from "./vitest.config.ts"

const pkg = process.env.TSL_STRYKER_PACKAGE ?? ""

/**
 * Tests that read a package's own source text (an import or call-site scan, a "defined once" rule, a listed-site
 * register). In the sandbox that text is Stryker's instrumented copy, so they fail the dry run; and since every
 * mutant of a file shares one instrumented text, they could not tell mutants apart anyway. They stay in
 * `npx vitest run packages/<pkg>`; only the mutation run leaves them out, by full name ("describe > test").
 * TSL_STRYKER_SKIP_FILE (a JSON array of extra names) is for re-deriving this list after a test is added.
 */
export const SOURCE_TEXT_TESTS = JSON.parse(readFileSync(new URL("./stryker.config.skip.json", import.meta.url), "utf8"))

const extra = process.env.TSL_STRYKER_SKIP_FILE ? JSON.parse(readFileSync(process.env.TSL_STRYKER_SKIP_FILE, "utf8")) : []
const skipped = [...(SOURCE_TEXT_TESTS[pkg] ?? []), ...extra]
const escape = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
const testNamePattern = skipped.length === 0 ? undefined : new RegExp(`^(?!(?:${skipped.map(escape).join("|")})$)`)

export default defineConfig({
  test: {
    include: [`packages/${pkg}/test/**/*.test.ts`],
    exclude: [...configDefaults.exclude, ...SPAWNING_TESTS],
    isolate: false,
    pool: "threads",
    ...TIMEOUTS.unit,
    ...(testNamePattern === undefined ? {} : { testNamePattern }),
  },
})
