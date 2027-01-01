import { readFileSync } from "node:fs"
import path from "node:path"
import yaml from "js-yaml"
import { describe, expect, it } from "vitest"

/** T-P6-816: the job that runs the tests of the wall on a machine with an ARM processor. Only GitHub runs it, so this says what can be read from the file. */

const REPO = path.resolve(import.meta.dirname, "..")
const TEXT = readFileSync(path.join(REPO, ".github/workflows/wall-arm.yml"), "utf8")
interface Step {
  readonly uses?: string
  readonly run?: string
  readonly with?: Readonly<Record<string, unknown>>
}
const { on, permissions, jobs } = yaml.load(TEXT) as {
  readonly on: { readonly push: { readonly branches: readonly string[]; readonly paths: readonly string[] } }
  readonly permissions: unknown
  readonly jobs: Readonly<Record<string, { readonly "runs-on": string; readonly "timeout-minutes": number; readonly permissions?: unknown; readonly steps: readonly Step[] }>>
}
const wall = jobs["wall"]!

describe("wall-arm.yml", () => {
  it("may only read, names no secret and keeps no token", () => {
    expect([permissions, Object.keys(jobs), wall.permissions]).toEqual([{ contents: "read" }, ["wall"], undefined])
    expect(TEXT).not.toMatch(/secrets\.|github\.token|GITHUB_TOKEN/)
    expect(wall.steps[0]).toEqual({ uses: "actions/checkout@v5", with: { "persist-credentials": false } })
  })

  it("is one short job on an ARM runner, by hand or when a file of the wall changes on main", () => {
    expect([wall["runs-on"], wall["timeout-minutes"]]).toEqual(["ubuntu-26.04-arm", 20])
    expect(Object.keys(on).sort()).toEqual(["push", "workflow_dispatch"])
    expect(on.push).toEqual({ branches: ["main"], paths: [".github/workflows/wall-arm.yml", "packages/cli/src/lean/wall.ts", "packages/cli/test/lean-wall-trial.test.ts"] })
  })

  it("runs the tests of the wall and no others", () => {
    const tests = wall.steps.flatMap(({ run = "" }) => run.match(/\bpnpm (?!install).*|\bvitest .*|stryker.*/g) ?? [])
    expect(tests).toEqual(["pnpm exec vitest run packages/cli/test/lean-wall-trial.test.ts -t '^(?!.*the programs of the trial were never run)'"])
  })
})
