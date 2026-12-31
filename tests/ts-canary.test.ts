import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { constants, tmpdir } from "node:os"
import { dirname, join, resolve } from "node:path"
import { spawn } from "node:child_process"
import { afterAll, describe, expect, it } from "vitest"
import { runCommand } from "./support/run-command.mjs"

/* T-P6-500: which version `scripts/ts-canary.sh` tries, and what it says when it cannot. `npm`, `pnpm` and the worktrees of `git` are
 * stand-ins, so nothing is fetched and no worktree is made. */

const REPO = resolve(import.meta.dirname, "..")
const scratch = mkdtempSync(join(tmpdir(), "tsl-ts-canary-"))
/** The checkout that the canary runs in: it holds the scripts alone, and the canary makes its worktree beside it. */
const root = join(scratch, "checkout")
mkdirSync(join(root, "scripts/lib"), { recursive: true })
for (const script of ["ts-canary.sh", "canary-known.mjs", "lib/handed-over.mjs"]) cpSync(join(REPO, "scripts", script), join(root, "scripts", script))
writeFileSync(join(root, "package.json"), '{ "devDependencies": { "typescript": "7.0.2" } }')
afterAll(() => rmSync(scratch, { recursive: true, force: true }))

const program = (name: string, text: string): void => writeFileSync(join(scratch, name), `#!/bin/sh\n${text}\n`, { mode: 0o755 })
// Without `--json` it answers as npm does: the bare version for one, a line with the package's name for each of several.
program("npm", `
case "$*" in
  *--json*) printf '%s\\n' "$NPM_JSON" ;;
  *) printf '%s\\n' "$NPM_PLAIN" ;;
esac
exit "$NPM_EXIT"`)
program("git", `
case "$1 $2" in
  "worktree add") [ "$WORKTREE_WORKS" = yes ] && mkdir -p "$4/packages/front" && printf '%s\\n' '{ "typescript": "7.0.2" }' | tee "$4/package.json" > "$4/packages/front/package.json" ;;
  "grep -lE") printf 'package.json\\npackages/front/package.json\\n' ;;
  "worktree remove") rm -rf "$4" ;;
  "rev-parse --show-toplevel") echo "$ROOT" ;;
  *) echo "git: not expected: $*" >&2; exit 1 ;;
esac`)
program("pnpm", `
case "$*" in
  *--offline*) exit 0 ;;
  exec*) cat "$TSC_LOG"; exit "$TSC_EXIT" ;;
  vitest*) printf '%s\\n' "$TESTS_LOG"; [ -z "$TESTS_LOG" ]; exit $? ;;
esac
[ "$INSTALL" = refused ] && { echo "ERR_PNPM_FETCH_403  GET https://example.invalid/typescript: Forbidden"; exit 1; }
for at in . packages/front; do
  mkdir -p "$at/node_modules/typescript"
  sed 's/"typescript"/"version"/' "$at/package.json" > "$at/node_modules/typescript/package.json"
done
[ "$INSTALL" = old-front ] && echo '{ "version": "7.0.2" }' > packages/front/node_modules/typescript/package.json
pwd > "$WHERE"
mkdir scripts
echo 'if (process.env.GOLDENS_LOG) { console.error(process.env.GOLDENS_LOG); process.exit(1) }' > scripts/gen-tsir-goldens.mjs
[ "$INSTALL" = slow ] && sleep 1
exit 0`)

interface Answer { readonly json: string; readonly plain?: string; readonly exit?: number; readonly worktree?: boolean; readonly install?: string }
interface Break { readonly tsc?: string; readonly tscExit?: number; readonly goldens?: string; readonly tests?: string; readonly known?: string }
const environment = ({ json, plain = "", exit = 0, worktree = false, install = "" }: Answer, { tsc = "", tscExit = tsc === "" ? 0 : 2, goldens = "", tests = "", known = "" }: Break = {}) => {
  writeFileSync(join(scratch, "tsc.log"), tsc)
  writeFileSync(join(root, "scripts/ts-canary-known.txt"), known)
  return {
    ...process.env, PATH: `${scratch}:${process.env["PATH"]}`, ROOT: root, NPM_JSON: json, NPM_PLAIN: plain, NPM_EXIT: String(exit), WORKTREE_WORKS: worktree ? "yes" : "no",
    INSTALL: install, WHERE: join(scratch, "where"), TSC_LOG: join(scratch, "tsc.log"), TSC_EXIT: String(tscExit), GOLDENS_LOG: goldens, TESTS_LOG: tests,
  }
}
const canary = (answer: Answer, args: readonly string[] = [], found?: Break) => runCommand("sh", ["scripts/ts-canary.sh", ...args], { cwd: root, env: environment(answer, found) })
const candidate = (out: string): string | undefined => /candidate typescript@(.*) \(pin /.exec(out)?.[1]

describe("the version that the canary for TypeScript tries (T-P6-500)", () => {
  it.each([
    ["one version, which npm gives as a text", { json: '"7.0.2"', plain: "7.0.2" }, "7.0.2"],
    ["several, which it gives as a list", { json: '["7.0.2","7.1.2"]', plain: "typescript@7.0.2 '7.0.2'\ntypescript@7.1.2 '7.1.2'" }, "7.1.2"],
    ["the newest by its numbers, not by its text or its place", { json: '["7.10.0","7.9.3","7.9.10"]', plain: "" }, "7.10.0"],
    ["the newest release, when a beta is newer", { json: '["7.1.2","7.2.0-beta"]', plain: "" }, "7.1.2"],
  ] as const)("%s", (_, answer, version) => {
    expect(candidate(canary(answer).stdout)).toBe(version)
  })

  it("the version it is given, without asking npm", () => {
    expect(candidate(canary({ json: '"7.0.2"' }, ["7.0.9"]).stdout)).toBe("7.0.9")
  })

  it.each([
    ["nothing", { json: "", exit: 1 }],
    ["an error of npm", { json: '{ "error": { "code": "ENOTFOUND", "summary": "getaddrinfo" } }', exit: 1 }],
    ["no version of 7.x", { json: "[]" }],
  ] as const)("%s is a skip, which the nightly turns into a red job", (_, answer) => {
    const run = canary(answer)
    expect(run.stdout.trim()).toBe("ts-canary: skipped (offline) — could not query npm for the latest 7.x")
    expect(run.code).toBe(0)
  })

  it("a version that npm lists and that cannot be installed is no skip: the installer's words are shown", () => {
    const run = canary({ json: '["7.0.2","7.1.2"]', worktree: true, install: "refused" })
    expect(run.stdout).toContain("ts-canary: failed — could not install typescript@7.1.2 (exit 4)")
    expect(run.stdout).toContain("ERR_PNPM_FETCH_403")
    expect(run.stdout).not.toContain("skipped")
    expect(run.code).toBe(4)
  })

  it("puts the candidate in every package that has a pin, beside the checkout and not inside one", () => {
    const run = canary({ json: '["7.0.2","7.1.2"]', worktree: true })
    expect(run.stdout).toContain("ts-canary: installed typescript@7.1.2 for package.json\n")
    expect(run.stdout).toContain("ts-canary: installed typescript@7.1.2 for packages/front/package.json\n")
    const where = readFileSync(join(scratch, "where"), "utf8").trim()
    expect(dirname(dirname(where))).toBe(scratch)
    expect(existsSync(where)).toBe(false)
  })

  it("measures nothing when a package still has another version", () => {
    const run = canary({ json: '["7.0.2","7.1.2"]', worktree: true, install: "old-front" })
    expect(run.stdout).toContain("packages/front/package.json has typescript@7.0.2, not 7.1.2: nothing was measured (exit 4)")
    expect(run.code).toBe(4)
  })

  it.each(["SIGTERM", "SIGINT", "SIGHUP"] as const)("%s leaves nothing beside the checkout", async (signal) => {
    rmSync(join(scratch, "where"), { force: true })
    const child = spawn("sh", ["scripts/ts-canary.sh"], { cwd: root, env: environment({ json: '"7.1.2"', worktree: true, install: "slow" }), stdio: "ignore" })
    const ended = new Promise((done) => child.on("exit", done))
    await expect.poll(() => existsSync(join(scratch, "where")) && readFileSync(join(scratch, "where"), "utf8") !== "", { timeout: 20_000 }).toBe(true)
    child.kill(signal)
    expect(await ended).toBe(128 + constants.signals[signal])
    expect(readdirSync(scratch).filter((name) => name.startsWith("tsl-ts-canary."))).toEqual([])
  })
})

/* The exact set of errors, and how each program ended (T-P6-501). The rows of Lean's canary are in lean-canary.test.ts. */
describe("the known failure of the TypeScript canary", () => {
  const measure = (found: Break) => {
    const { code, stdout } = canary({ json: '"7.1.2"', worktree: true }, [], found)
    return { code, out: stdout }
  }
  const TYPES = `packages/front/src/a.ts(3,7): error TS2322: Type 'API<false>' is not assignable to type 'CheckerProcess'.
  Property 'updateSnapshot' is private in type 'API<false>' but not in type 'CheckerProcess'.
`
  const STALE = "gen-tsir-goldens --check: 1 problem(s):\n  stale golden: fixtures/golden/tsir/apps__a.tsir.json (regenerate)"
  const known = `task T-P6-7
candidate typescript@7.1.2
ended tsc 2, goldens 1, tests 1
tsc packages/front/src/a.ts: error TS2322: Type 'API<false>' is not assignable to type 'CheckerProcess'.
|   Property 'updateSnapshot' is private in type 'API<false>' but not in type 'CheckerProcess'.
goldens stale golden: fixtures/golden/tsir/apps__a.tsir.json (regenerate)
test |unit| packages/front/test/a.test.ts > a
`
  const exact: Break = { known, tsc: TYPES, goldens: STALE, tests: " FAIL  |unit| packages/front/test/a.test.ts > a" }

  it("is green while exactly that fails, wherever in the file it stands", () => {
    expect(measure(exact)).toEqual({ code: 0, out: expect.stringContaining("ts-canary: known failure, T-P6-7: exactly what scripts/ts-canary-known.txt names\n") })
    expect(measure({ ...exact, tsc: TYPES.replace("(3,7)", "(9,1)") }).code).toBe(0)
  })

  const MISSING = ["ast", "sync"].map((name) => `packages/front/src/${name}.ts(1,1): error TS2307: Cannot find module 'typescript/unstable/${name}' or its corresponding type declarations.\n`).join("")
  const FOLLOWS = "packages/front/src/b.ts(5,6): error TS7006: Parameter 'child' implicitly has an 'any' type.\n"
  const NODE = `node:internal/modules/esm/resolve:282
Error [ERR_PACKAGE_PATH_NOT_EXPORTED]: Package subpath './unstable/sync' is not defined by "exports" in /tmp/x/package.json imported from /tmp/x/tsapi.ts
    at exportsNotFound (node:internal/modules/esm/resolve:282:10)`
  const gone: Break = {
    tsc: MISSING + FOLLOWS, goldens: NODE, tests: "never asked for",
    known: `task T-P6-7
candidate typescript@7.1.2
ended tsc 2, goldens 1, tests not run
missing typescript/unstable/ast
missing typescript/unstable/sync
goldens Error [ERR_PACKAGE_PATH_NOT_EXPORTED]: Package subpath './unstable/sync' is not defined by "exports"
`,
  }

  it("a module that is gone is the failure: what follows from it is counted, and the tests are not run", () => {
    const { code, out } = measure(gone)
    expect(out).toContain("ts-canary: 3 errors of types follow from the missing modules or name them; they are not compared, and what is behind them is not measured")
    expect(out).toContain("ts-canary: known failure, T-P6-7: ")
    expect(code).toBe(0)
    expect(measure({ ...gone, tsc: MISSING + FOLLOWS + FOLLOWS.replace("child", "other") }).code).toBe(0)
  })

  it.each<[string, Break]>([
    ["a second error of the same kind in the same file", { ...exact, tsc: TYPES + TYPES.replace("(3,7)", "(8,7)") }],
    ["another error in the place of the known one", { ...exact, tsc: TYPES.replace("Property 'updateSnapshot'", "Property 'close'") }],
    ["a full disk beside the known errors", { ...exact, tsc: `${TYPES}ENOSPC: no space left on device, write\n` }],
    ["a full disk while the goldens are read", { ...exact, goldens: `${STALE}\nError: ENOSPC: no space left on device, write` }],
    ["a type check that was killed", { ...exact, tscExit: 137 }],
    ["one more golden", { ...exact, goldens: `${STALE}\n  stale golden: fixtures/golden/tsir/apps__b.tsir.json (regenerate)` }],
    ["one more test", { ...exact, tests: `${exact.tests}\n FAIL  |unit| packages/front/test/b.test.ts > b` }],
    ["another version", { ...exact, known: known.replace("7.1.2", "7.1.1") }],
    ["one more missing module", { ...gone, tsc: `${MISSING}${MISSING.replaceAll("unstable/sync", "unstable/fs")}` }],
    ["another missing module in the place of a known one", { ...gone, tsc: MISSING.replace("unstable/ast", "unstable/fs") }],
    ["a missing module that is not the candidate's", { ...gone, tsc: `${MISSING}packages/front/src/b.ts(1,1): error TS2307: Cannot find module '@ts-lean/tsir' or its corresponding type declarations.\n` }],
    ["a crash beside the missing modules", { ...gone, tsc: `${MISSING}panic: runtime error: invalid memory address\n` }],
    ["a type check that was killed after it named the missing modules", { ...gone, tscExit: 137 }],
    ["another error of the goldens beside the missing modules", { ...gone, goldens: "Error: ENOSPC: no space left on device, write" }],
  ])("is red for %s", (_, found) => {
    const { code, out } = measure(found)
    expect(out).toContain("ts-canary: not the known failure. scripts/ts-canary-known.txt names:\n  task T-P6-7\n")
    expect(code).toBe(1)
  })

  it("is red for a candidate that passes: the task can start", () => {
    expect(measure({ known })).toEqual({ code: 1, out: expect.stringContaining("ts-canary: T-P6-7 can start: typescript@7.1.2 passes") })
  })

  it("without a known failure a clean candidate is green and a break red", () => {
    expect(measure({}).code).toBe(0)
    expect(measure({ tsc: TYPES }).code).toBe(1)
  })
})
