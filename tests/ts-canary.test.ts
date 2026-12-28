import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join, resolve } from "node:path"
import { afterAll, describe, expect, it } from "vitest"
import { runCommand } from "./support/run-command.mjs"

/* T-P6-500: which version `scripts/ts-canary.sh` tries, and what it says when it cannot. `npm`, `pnpm` and the worktrees of `git` are
 * stand-ins, so nothing is fetched and no worktree is made. */

const REPO = resolve(import.meta.dirname, "..")
const scratch = mkdtempSync(join(tmpdir(), "tsl-ts-canary-"))
afterAll(() => rmSync(scratch, { recursive: true, force: true }))

const program = (name: string, text: string): void => writeFileSync(join(scratch, name), `#!/bin/sh\n${text}\n`, { mode: 0o755 })
const git = runCommand("sh", ["-c", "command -v git"]).stdout.trim()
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
  "worktree remove") exit 0 ;;
  *) exec ${git} "$@" ;;
esac`)
program("pnpm", `
case "$*" in
  *--offline*) exit 0 ;;
  exec*|vitest*) exit 0 ;;
esac
[ "$INSTALL" = refused ] && { echo "ERR_PNPM_FETCH_403  GET https://example.invalid/typescript: Forbidden"; exit 1; }
for at in . packages/front; do
  mkdir -p "$at/node_modules/typescript"
  sed 's/"typescript"/"version"/' "$at/package.json" > "$at/node_modules/typescript/package.json"
done
[ "$INSTALL" = old-front ] && echo '{ "version": "7.0.2" }' > packages/front/node_modules/typescript/package.json
pwd > "$WHERE"
exit 0`)

interface Answer { readonly json: string; readonly plain?: string; readonly exit?: number; readonly worktree?: boolean; readonly install?: string }
const canary = ({ json, plain = "", exit = 0, worktree = false, install = "" }: Answer, args: readonly string[] = []) =>
  runCommand("sh", ["scripts/ts-canary.sh", ...args], {
    cwd: REPO,
    env: { ...process.env, PATH: `${scratch}:${process.env["PATH"]}`, NPM_JSON: json, NPM_PLAIN: plain, NPM_EXIT: String(exit), WORKTREE_WORKS: worktree ? "yes" : "no", INSTALL: install, WHERE: join(scratch, "where") },
  })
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
    expect(dirname(dirname(where))).toBe(dirname(REPO))
    expect(existsSync(where)).toBe(false)
  })

  it("measures nothing when a package still has another version", () => {
    const run = canary({ json: '["7.0.2","7.1.2"]', worktree: true, install: "old-front" })
    expect(run.stdout).toContain("packages/front/package.json has typescript@7.0.2, not 7.1.2: nothing was measured (exit 4)")
    expect(run.code).toBe(4)
  })
})
