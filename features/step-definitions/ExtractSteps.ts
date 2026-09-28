/**
 * Step vocabulary for the `ts-lean extract` CLI contract (REQ-EL-011,
 * BDD-S37..S40). Steps invoke the real CLI as a child process on a fresh
 * temp project per scenario; the temp project lives INSIDE the repository
 * tree (never committed, always removed in the same step) so that the
 * `effect` package resolves exactly as it does for the corpus fixtures and
 * the origin resolver sees the real package layout.
 */
import assert from "node:assert/strict"
import { spawnSync } from "node:child_process"
import { existsSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import path from "node:path"
import { defineSteps } from "@effect-cucumber/vitest"
import { World } from "./SharedWorld.ts"

const REPO_ROOT = decodeURIComponent(new URL("../..", import.meta.url).pathname.replace(/\/$/, ""))

interface ExtractRun {
  readonly status: number
  readonly stdout: string
  readonly stderr: string
  readonly wroteProgramJson: boolean
}

let lastRun: ExtractRun | undefined

function makeTempProject(files: Record<string, string>): string {
  const dir = mkdtempSync(path.join(REPO_ROOT, ".tmp-bdd-extract-"))
  for (const [name, content] of Object.entries(files)) {
    const p = path.join(dir, name)
    writeFileSync(p, content)
  }
  return dir
}

function runExtract(tsconfigDir: string, extraArgs: readonly string[]): ExtractRun {
  const outDir = path.join(tsconfigDir, "tsir")
  const outArgs = extraArgs.includes("--out") ? ["--out", outDir] : []
  const run = spawnSync(
    process.execPath,
    [
      "--experimental-strip-types",
      path.join(REPO_ROOT, "packages/cli/src/main.ts"),
      "extract",
      "--project",
      path.join(tsconfigDir, "tsconfig.json"),
      ...outArgs,
    ],
    { encoding: "utf8", cwd: REPO_ROOT },
  )
  return {
    status: run.status ?? 1,
    stdout: run.stdout ?? "",
    stderr: run.stderr ?? "",
    wroteProgramJson: existsSync(path.join(outDir, "program.tsir.json")),
  }
}

const TSCONFIG = JSON.stringify({
  compilerOptions: {
    target: "esnext",
    strict: true,
    module: "esnext",
    moduleResolution: "bundler",
    noEmit: true,
  },
  include: ["./**/*.ts"],
})

const TSCONFIG_NO_STRICT = JSON.stringify({
  compilerOptions: {
    target: "esnext",
    module: "esnext",
    moduleResolution: "bundler",
    noEmit: true,
  },
  include: ["./**/*.ts"],
})

function runPending(extraFlags: readonly string[]): void {
  const dir = pendingDir
  assert.ok(dir !== undefined, "no temp project was created")
  pendingDir = undefined
  // vitest runs with isolate:false — the temp project never outlives its
  // scenario, assertion failure or not.
  try {
    lastRun = runExtract(dir, extraFlags)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

export const extractSteps = defineSteps<World>(({ Given, When, Then }) => {
  Given("a temp project whose only module exports one supported function", function* () {
    lastRun = undefined
    pendingDir = makeTempProject({
      "tsconfig.json": TSCONFIG,
      "index.ts": "export function double(n: number): number {\n  return n * 2\n}\n",
    })
  })

  Given("a temp project whose module declares a variable with a type error", function* () {
    lastRun = undefined
    pendingDir = makeTempProject({
      "tsconfig.json": TSCONFIG,
      "index.ts": 'const broken: number = "not a number"\nexport function f(n: number): number {\n  return n + broken\n}\n',
    })
  })

  Given('a temp project whose tsconfig omits the "strict" compiler option', function* () {
    lastRun = undefined
    pendingDir = makeTempProject({
      "tsconfig.json": TSCONFIG_NO_STRICT,
      "index.ts": "export function f(n: number): number {\n  return n\n}\n",
    })
  })

  Given('a temp project importing "Effect as E" from "effect" with an E.gen block', function* () {
    lastRun = undefined
    pendingDir = makeTempProject({
      "tsconfig.json": TSCONFIG,
      "index.ts": [
        'import { Effect as E } from "effect"',
        "",
        "export const simple = E.gen(function* () {",
        "  const n: number = yield* E.succeed(1)",
        "  return n + 1",
        "})",
        "",
      ].join("\n"),
    })
  })

  When('extraction runs with "--project <tsconfig>"', function* () {
    runPending([])
  })

  When('extraction runs with "--project <tsconfig> --out <dir>"', function* () {
    runPending(["--out"])
  })

  Then("the exit status is {int}", function* (expected: number) {
    assert.ok(lastRun !== undefined, "no extraction ran")
    assert.equal(lastRun.status, expected, `stdout: ${lastRun.stdout.slice(0, 300)} stderr: ${lastRun.stderr.slice(0, 300)}`)
  })

  Then("the summary line reads {string}", function* (expectedSummary: string) {
    assert.ok(lastRun !== undefined, "no extraction ran")
    assert.ok(
      lastRun.stdout.includes(expectedSummary),
      `summary line missing: expected "${expectedSummary}" in stdout:\n${lastRun.stdout}`,
    )
  })

  Then('the output directory contains "program.tsir.json"', function* () {
    assert.ok(lastRun !== undefined, "no extraction ran")
    assert.ok(lastRun.wroteProgramJson, "program.tsir.json missing")
  })

  Then("the diagnostics list contains {string} at file {string} line {string}", function* (code: string, file: string, line: string) {
    assert.ok(lastRun !== undefined, "no extraction ran")
    const located = lastRun.stdout.split("\n").find((l) => l.startsWith(`${file}:`) && l.includes(`: ${code} `))
    assert.ok(located !== undefined, `no ${code} diagnostic for ${file} in stdout:\n${lastRun.stdout}`)
    assert.equal(located.split(":")[1], line, `expected line ${line}, got: ${located}`)
  })

  Then('the output contains no "TSL-E001" claim of refusal', function* () {
    assert.ok(lastRun !== undefined, "no extraction ran")
    // GAP-EXTRACT-PROJECT-ERRORS: once project errors propagate, this
    // scenario flips to exit 2 + a located TSL-E001 (see the feature file).
    assert.ok(!lastRun.stdout.includes("TSL-E001"), `unexpected TSL-E001:\n${lastRun.stdout}`)
  })

  Then('the output contains no "TSL-E002" claim of refusal', function* () {
    assert.ok(lastRun !== undefined, "no extraction ran")
    assert.ok(!lastRun.stdout.includes("TSL-E002"), `unexpected TSL-E002:\n${lastRun.stdout}`)
  })

  Then('no diagnostic cites "TSL-E251" or "TSL-E213"', function* () {
    assert.ok(lastRun !== undefined, "no extraction ran")
    for (const code of ["TSL-E251", "TSL-E213"]) {
      assert.ok(!lastRun.stdout.includes(code), `unexpected ${code} in stdout:\n${lastRun.stdout}`)
    }
  })

  Then("the summary reports the declaration refused", function* () {
    assert.ok(lastRun !== undefined, "no extraction ran")
    // Origin recognition, observed by negation: the renamed package callee
    // got PAST callee resolution into the registered gen block owner (an
    // unrecognized callee yields TSL-E251/E213 instead), and the gen-lowering
    // refusal surfaces as exactly one refused declaration.
    assert.ok(
      lastRun.stdout.includes("0 extracted, 1 refused"),
      `expected the refused summary in stdout:\n${lastRun.stdout}`,
    )
  })
})

/** Pending temp dir handed from a Given to the When (per-scenario lifetime). */
let pendingDir: string | undefined
