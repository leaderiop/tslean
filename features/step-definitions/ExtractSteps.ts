/**
 * Step vocabulary for the `ts-lean extract` CLI contract (REQ-EL-011,
 * BDD-S37..S40). Steps invoke the real CLI as a child process on a fresh
 * temp project per scenario. The temp project lives under the OS temp root
 * (never inside the worktree, T-TRK-07; always removed in the same step) and
 * carries a `node_modules` symlink to the repository's, so the `effect`
 * package resolves to the same real path it has for the corpus fixtures and
 * the origin resolver sees the real package layout.
 *
 * BDD-S52..S56 (T-P3-09, REQ-EL-011): the Tier-1 ownership rules of
 * ADR-EL-012 (EL-BEH-004). Each temp project holds the spec 007
 * counterexample of one rule next to a declaration the rule admits, so a
 * scenario fails both when the refusal disappears and when it spreads to the
 * admitted declaration (the summary line counts both).
 *
 * BDD-S66..S67 (T-P5-08, REQ-EL-011): the Effect library adapter of
 * ADR-EL-016 (EL-BEH-007). S66 sets the real `Effect.succeed`, imported
 * under an alias, beside a program function named `succeed` in a program
 * module named `Effect`: only the declaration-origin match lowers to the
 * adapter's `libCall`, the look-alike stays a plain program `call`. S67 sets
 * an admitted `Effect.gen` block beside `Effect.die` (no row, TSL-E401) and a
 * `throw` inside a gen body (a defect, never a typed failure, TSL-E404): each
 * refusal is located and refuses its own declaration only, and no Effect
 * export becomes an opaque external.
 */
import assert from "node:assert/strict"
import { existsSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { defineSteps } from "@effect-cucumber/vitest"
import { World } from "./SharedWorld.ts"
import { runCommand } from "../../tests/support/run-command.mjs"

const REPO_ROOT = decodeURIComponent(new URL("../..", import.meta.url).pathname.replace(/\/$/, ""))
/** The link TARGET (read-only side of the symlink); the link itself is created under the temp root. */
const REPO_NODE_MODULES = path.join(REPO_ROOT, "node_modules")

interface ExtractRun {
  readonly status: number
  readonly stdout: string
  readonly stderr: string
  readonly wroteProgramJson: boolean
  /** The written `program.tsir.json`, read before the temp project is removed. */
  readonly programJson: string | undefined
}

let lastRun: ExtractRun | undefined

function makeTempProject(files: Record<string, string>): string {
  const dir = mkdtempSync(path.join(tmpdir(), "tsl-bdd-extract-"))
  symlinkSync(REPO_NODE_MODULES, path.join(dir, "node_modules"), "dir")
  for (const [name, content] of Object.entries(files)) {
    const p = path.join(dir, name)
    writeFileSync(p, content)
  }
  return dir
}

function runExtract(tsconfigDir: string, extraArgs: readonly string[]): ExtractRun {
  const outDir = path.join(tsconfigDir, "tsir")
  const outArgs = extraArgs.includes("--out") ? ["--out", outDir] : []
  const run = runCommand(
    process.execPath,
    [
      "--experimental-strip-types",
      path.join(REPO_ROOT, "packages/cli/src/main.ts"),
      "extract",
      "--project",
      path.join(tsconfigDir, "tsconfig.json"),
      ...outArgs,
    ],
    { cwd: REPO_ROOT },
  )
  const programPath = path.join(outDir, "program.tsir.json")
  const wroteProgramJson = existsSync(programPath)
  return {
    status: run.code,
    stdout: run.stdout,
    stderr: run.stderr,
    wroteProgramJson,
    programJson: wroteProgramJson ? readFileSync(programPath, "utf8") : undefined,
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

/** The ten realm assumptions, verbatim from spec 007 §10 (ADR-EL-012 names the
 * first five; H-12 added the sixth, H-17 the seventh, T-P6-52, and the eighth, T-P6-54). Written out here, not imported from
 * `ownership/realm.ts`, so the scenario fails if the producer's text drifts. */
const REALM_ASSUMPTIONS_VERBATIM: readonly string[] = [
  "builtins unmodified, and no native code that is loaded into the process, whichever way it got in, changes them or a value of the program",
  "no Proxies",
  "no accessors/`valueOf` on data types",
  "no cross-`await` shared mutable state",
  "bounded recursion depth (no `RangeError` stack overflow)",
  "declared properties are own, enumerable data properties",
  "a value typed `Date`, `Map`, `ReadonlyMap`, `Set` or `ReadonlySet` was made by the `Date`, `Map` or `Set` of this realm itself, not by a class that extends it and not by hand: its prototype is the one of that constructor, and it has no own member with the name of a built-in one, or with a well-known symbol as its key (`Symbol.iterator`, `Symbol.toPrimitive`, `Symbol.isConcatSpreadable` and the others); an `Effect` from code that is not verified is as the library `effect` made it, with no member of its own in place of one that the library gives it, such as its iterator or its `value`",
  "every local-time operation of a run reads one host time-zone offset function, which does not change during the run (e.g. `process.env.TZ` is not reassigned; Node 26 breaks this by itself where a zone changes its offset twice within 19 days: its answer in between can depend on the dates read before), and LocalTime and UTC are computed from it as ECMA-262 §21.4.1.25-26 specify",
  "no text, list, `Map`, `Set` or `bigint` grows past the greatest size the JavaScript engine allows (no `RangeError` such as `Invalid string length`; a text has at most 536870888 UTF-16 code units in Node)",
  "the program runs in Node: its global object has the names that Node gives it, and none that only a browser has (e.g. `top` or `document.defaultView`)",
]

function project(lines: readonly string[], extra: Readonly<Record<string, readonly string[]>> = {}): void {
  lastRun = undefined
  const files: Record<string, string> = { "tsconfig.json": TSCONFIG, "index.ts": `${lines.join("\n")}\n` }
  for (const [name, body] of Object.entries(extra)) files[name] = `${body.join("\n")}\n`
  pendingDir = makeTempProject(files)
}

interface TsirNode {
  readonly k?: unknown
  readonly model?: unknown
  readonly callee?: unknown
}

interface TsirProgram {
  readonly modules: ReadonlyArray<{
    readonly path: string
    readonly functions: ReadonlyArray<{ readonly id: string }>
    readonly constants: ReadonlyArray<{ readonly id: string }>
    readonly externals: ReadonlyArray<{ readonly id: string }>
  }>
}

function writtenProgram(): TsirProgram {
  assert.ok(lastRun !== undefined, "no extraction ran")
  assert.ok(lastRun.programJson !== undefined, "program.tsir.json was not written")
  return JSON.parse(lastRun.programJson) as TsirProgram
}

/** The extracted declaration `id` (a function or a constant) of the written TSIR. */
function declaration(id: string): unknown {
  const program = writtenProgram()
  for (const mod of program.modules) {
    const found = [...mod.functions, ...mod.constants].find((d) => d.id === id)
    if (found !== undefined) return found
  }
  assert.fail(`no extracted declaration ${id} in the written TSIR`)
}

/** Every `libCall` model and every `call` callee inside a TSIR value, in tree order. */
function callsIn(value: unknown): { readonly models: string[]; readonly callees: string[] } {
  const models: string[] = []
  const callees: string[] = []
  const visit = (node: unknown): void => {
    if (Array.isArray(node)) {
      for (const item of node) visit(item)
      return
    }
    if (node === null || typeof node !== "object") return
    const n = node as TsirNode
    if (n.k === "libCall" && typeof n.model === "string") models.push(n.model)
    if (n.k === "call" && typeof n.callee === "string") callees.push(n.callee)
    for (const child of Object.values(node)) visit(child)
  }
  visit(value)
  return { models, callees }
}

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

  // BDD-S52 (R-InteriorAssignment, spec 007 §4a): `alias` would keep 7 in JS
  // and the stale value in a model that rebinds only `box`.
  Given(
    "a temp project where one function updates a local record another name holds and one updates a local record nobody else holds",
    function* () {
      project([
        "interface Box { v: number }",
        "export function aliased(n: number): number {",
        "  let box: Box = { v: n }",
        "  const alias = box",
        "  box.v = 7",
        "  return alias.v",
        "}",
        "export function local(n: number): number {",
        "  let box: Box = { v: n }",
        "  box.v = box.v + 1",
        "  return box.v",
        "}",
      ])
    },
  )

  // BDD-S53 (R-Capture, spec 007 §9): JS counts the items, a model that hands
  // the callback a copy of `n` returns 0.
  Given("a temp project where a callback increments a captured counter and a fold returns its accumulator", function* () {
    project([
      "export function countItems(items: readonly number[]): number {",
      "  let n = 0",
      "  items.forEach(() => {",
      "    n += 1",
      "  })",
      "  return n",
      "}",
      "export function total(items: readonly number[]): number {",
      "  return items.reduce((acc, x) => acc + x, 0)",
      "}",
    ])
  })

  // BDD-S54 (R-Identity, spec 007 §5): two equal records are distinct in JS
  // and equal in a structural model.
  Given(
    "a temp project comparing records by identity, comparing them by a primitive field, and searching an array of records for a record",
    function* () {
      project([
        "interface Account { id: string; balance: number }",
        "export function sameAccount(a: Account, b: Account): boolean {",
        "  return a === b",
        "}",
        "export function sameId(a: Account, b: Account): boolean {",
        "  return a.id === b.id",
        "}",
        "export function holds(xs: readonly Account[], a: Account): boolean {",
        "  return xs.includes(a)",
        "}",
      ])
    },
  )

  // BDD-S55 (R-Exact, spec 007 §6): a `Point` passed structurally may carry an
  // excess key, so JS may count 3 where the declaration has 2 fields.
  Given("a temp project counting the keys of a record parameter and reading one of its fields", function* () {
    project([
      "interface Point { x: number; y: number }",
      "export function keyCount(p: Point): number {",
      "  return Object.keys(p).length",
      "}",
      "export function first(p: Point): number {",
      "  return p.x",
      "}",
    ])
  })

  // BDD-S56 (realm, spec 007 §10): a reflected realm operation is refused
  // whatever its operand; the plain read extracts under the realm assumptions.
  Given("a temp project reading a record field through Reflect.get and directly", function* () {
    project([
      "interface Box { v: number }",
      "export function reflectRead(b: Box): unknown {",
      '  return Reflect.get(b, "v")',
      "}",
      "export function plainRead(b: Box): number {",
      "  return b.v",
      "}",
    ])
  })

  // BDD-S66 (ADR-EL-016, EL-COMP-011 §1): recognition is by declaration
  // origin plus export name. `Fx.succeed` is the real `Effect.succeed` under
  // an alias; `succeed` of the program module `Effect.ts` has the same name
  // and module name and is no Effect API.
  Given(
    "a temp project calling Effect.succeed under an alias and a program function named succeed from a program module named Effect",
    function* () {
      project(
        [
          'import { Effect as Fx } from "effect"',
          'import { succeed } from "./Effect"',
          "",
          "export const viaAdapter = Fx.succeed(1)",
          "",
          "export function viaProgram(n: number): number {",
          "  return succeed(n)",
          "}",
        ],
        { "Effect.ts": ["export function succeed(n: number): number {", "  return n + 1", "}"] },
      )
    },
  )

  // BDD-S67 (ADR-EL-016, EL-COMP-011 §2, §9): an Effect export outside the
  // admitted surface and a JavaScript exception inside a gen body (a defect in
  // the runtime) are refused, located, beside an admitted gen block.
  Given("a temp project with an admitted Effect.gen block, an Effect.die and a throw inside an Effect.gen body", function* () {
    project([
      'import { Effect } from "effect"',
      "",
      "export const admitted = Effect.gen(function* () {",
      "  const n: number = yield* Effect.succeed(1)",
      "  return n + 1",
      "})",
      'export const dies = Effect.die("boom")',
      "export const throws = Effect.gen(function* () {",
      "  const n: number = yield* Effect.succeed(1)",
      '  if (n > 0) throw new Error("positive")',
      "  return n",
      "})",
    ])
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

  Then("the TSIR module {string} states the ten realm assumptions verbatim", function* (modulePath: string) {
    assert.ok(lastRun !== undefined, "no extraction ran")
    assert.ok(lastRun.programJson !== undefined, "program.tsir.json was not written")
    const program = JSON.parse(lastRun.programJson) as {
      readonly modules: ReadonlyArray<{ readonly path: string; readonly assumptions: ReadonlyArray<{ readonly id: string; readonly k: string; readonly note: string }> }>
    }
    const mod = program.modules.find((m) => m.path === modulePath)
    assert.ok(mod !== undefined, `no TSIR module ${modulePath}: ${program.modules.map((m) => m.path).join(", ")}`)
    const realm = mod.assumptions.filter((a) => /^a:realm\.\d+$/.test(a.id))
    assert.deepEqual(
      realm.map((a) => [a.id, a.k, a.note]),
      REALM_ASSUMPTIONS_VERBATIM.map((note, i) => [`a:realm.${i + 1}`, "realm", note]),
    )
  })

  Then("the TSIR declaration {string} calls the library model {string}", function* (id: string, model: string) {
    const { models } = callsIn(declaration(id))
    assert.ok(models.includes(model), `${id} calls the library models [${models.join(", ")}], not ${model}`)
  })

  Then("the TSIR declaration {string} calls the program function {string} and no Effect library model", function* (id: string, callee: string) {
    const { models, callees } = callsIn(declaration(id))
    assert.deepEqual(callees, [callee], `${id} calls [${callees.join(", ")}]`)
    assert.deepEqual(
      models.filter((m) => m.startsWith("pkg:effect/")),
      [],
      `${id} lowers to an Effect library model by its name: [${models.join(", ")}]`,
    )
  })

  Then("the TSIR module {string} holds no external of the effect package", function* (modulePath: string) {
    const mod = writtenProgram().modules.find((m) => m.path === modulePath)
    assert.ok(mod !== undefined, `no TSIR module ${modulePath}`)
    const effectExternals = mod.externals.map((x) => x.id).filter((x) => x.includes("effect/"))
    assert.deepEqual(effectExternals, [], "an Effect export became an opaque external")
  })

  Then("the output directory was not written", function* () {
    assert.ok(lastRun !== undefined, "no extraction ran")
    assert.ok(!lastRun.wroteProgramJson, "a refused project must not write program.tsir.json")
  })

  Then('no diagnostic cites "TSL-E251" or "TSL-E213"', function* () {
    assert.ok(lastRun !== undefined, "no extraction ran")
    for (const code of ["TSL-E251", "TSL-E213"]) {
      assert.ok(!lastRun.stdout.includes(code), `unexpected ${code} in stdout:\n${lastRun.stdout}`)
    }
  })
})

/** Pending temp dir handed from a Given to the When (per-scenario lifetime). */
let pendingDir: string | undefined
