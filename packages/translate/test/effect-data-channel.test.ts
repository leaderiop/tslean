import type { OracleChild } from "node:child_process"
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { createInterface } from "node:readline"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import type { TsirModule, TsirType } from "@ts-lean/tsir"
import { SCHEMA_VERSION, decodeTsirProgram, programTypeTable, toJson, valueCodec } from "@ts-lean/tsir"
import { EFFECT_DATA_NO_CODEC } from "../src/oracle.ts"
import { translate } from "../src/translation.ts"
import { EFFECT_MODEL, NEVER_MODEL } from "../src/types.ts"
import { DEFAULT_LEAN_ROOT } from "../src/lean-names.ts"
import { leanBuild } from "./support/lean-probe.ts"
import { startOracle } from "./support/oracle-process.ts"
import { openTsRunner } from "../../drt/src/tsrunner.ts"
import type { TsRunner } from "../../drt/src/tsrunner.ts"
import { EFFECT_OPTION_MODEL, EFFECT_RESULT_MODEL, encodeEffectChannel } from "../../drt/src/effect.ts"
import type { EffectOutcome } from "../../drt/src/effect.ts"
import { sharedLean } from "../../../tests/support/shared-lean.mjs"

await sharedLean("TsLean")

/* T-P5-18: an Effect `Option`/`Result` on an Effect channel (EL-COMP-009 §7.6, EL-COMP-011 §4).
 *
 * 1. Generation: the corpus rows `optionRow` (`Effect<Option<number>>`) and `resultRow`
 *    (`Effect<Result<number, LookupError>>`) are answered; the channel encoder is `TsLean.Lib.EffectOracle.encOption` /
 *    `encResult` over the payloads' own encoders. An Effect `Option`/`Result` inside another value on a channel, or on
 *    a port operation's channel, is still refused `EFFECT_DATA_NO_CODEC`.
 * 2. A native oracle of `apps/workflow-effect-rows.ts`, run against Node's `TsRunner.runEffect`: on success and on
 *    failure inputs both sides answer the same tagged record, `{_tag: "Some", value}` / `{_tag: "None"}` /
 *    `{_tag: "Success", success}` / `{_tag: "Failure", failure}` (the runner's capture encoded by
 *    `encodeEffectChannel` at the channel's declared type). */

const REPO = resolve(import.meta.dirname, "../../..")
const HASH = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"
const PATH = "apps/workflow-effect-rows.ts"
const NEVER: TsirType = { k: "lib", model: NEVER_MODEL, args: [] } as unknown as TsirType
const NUM: TsirType = { k: "num" } as TsirType
const effectOf = (A: TsirType, E: TsirType, R: TsirType): TsirType => ({ k: "lib", model: EFFECT_MODEL, args: [A, E, R] }) as unknown as TsirType
const optionOf = (A: TsirType): TsirType => ({ k: "lib", model: EFFECT_OPTION_MODEL, args: [A] }) as unknown as TsirType
const resultOf = (A: TsirType, E: TsirType): TsirType => ({ k: "lib", model: EFFECT_RESULT_MODEL, args: [A, E] }) as unknown as TsirType

function corpusModule(path: string): TsirModule {
  const file = `${path.replace("/", "__").replace(/\.ts$/, "")}.tsir.json`
  return decodeTsirProgram({
    schemaVersion: SCHEMA_VERSION,
    project: { tsconfig: "tsconfig.json", compilerOptions: {}, typescriptVersion: "7.0.2" },
    dependencies: {},
    modules: [JSON.parse(readFileSync(join(REPO, "fixtures/golden/tsir", file), "utf8"))],
    diagnostics: [],
    contentHash: HASH,
  }).modules[0]!
}

/* ---------------- 1. generation ---------------- */

describe("Effect Option/Result channels (T-P5-18): generation", () => {
  const mod = corpusModule(PATH)
  const translation = translate([mod], { root: DEFAULT_LEAN_ROOT })
  const byKey = new Map(translation.oracle.map((e) => [e.key, e]))
  const text = translation.files[`${DEFAULT_LEAN_ROOT}/Apps/WorkflowEffectRows/Oracle.lean`]!

  it("answers optionRow and resultRow with the tagged-record channel encoders", () => {
    expect(byKey.get(`v:${PATH}#optionRow`)).toMatchObject({ refused: null, effect: { failure: NEVER, ports: [] } })
    expect(byKey.get(`v:${PATH}#resultRow`)).toMatchObject({ refused: null, effect: { failure: NEVER, ports: [] } })
    expect(text).toContain("observeEffect (TsLean.Lib.EffectOracle.encOption TsLean.Oracle.encNum) TsLean.Oracle.encEmpty")
    expect(text).toContain("observeEffect (TsLean.Lib.EffectOracle.encResult TsLeanCorpus.Apps.WorkflowEffectRows.Codec.enc_Union_LookupError TsLean.Oracle.encNum) TsLean.Oracle.encEmpty")
  })

  it("an Option/Result through an alias, nested, or on the failure channel is answered; inside another value or on a port channel it is refused", () => {
    const path = "apps/effect-data-probe.ts"
    const span = { file: path, start: 0, end: 0, line: 1, column: 1 }
    const f = (name: string, result: TsirType) => ({
      id: `v:${path}#${name}`, name, exported: true, typeParams: [], params: [], result, throws: null,
      effects: { throws: false, mutatesParams: [], mutatesCaptures: false, async: false, libEffects: [] }, ownership: null, body: [], span, specs: null,
    })
    const svc = `t:${path}#Svc`
    const port = `t:${path}#Port`
    const op = (A: TsirType): TsirType => ({ k: "fn", params: [NUM], result: effectOf(A, NEVER, NEVER), throws: null }) as unknown as TsirType
    const mod = {
      path, constants: [], externals: [], assumptions: [],
      types: [
        { k: "alias", id: `t:${path}#Maybe`, name: "Maybe", target: optionOf(NUM) },
        { k: "record", id: svc, name: "Svc", exact: false, fields: [{ name: "P", type: { k: "ref", decl: port }, optional: false }] },
        { k: "record", id: port, name: "Port", exact: false, fields: [{ name: "get", type: op(optionOf(NUM)), optional: false }] },
      ],
      functions: [
        f("viaAlias", effectOf({ k: "ref", decl: `t:${path}#Maybe` } as TsirType, NEVER, NEVER)),
        f("nested", effectOf(optionOf(resultOf(NUM, optionOf(NEVER))), NEVER, NEVER)),
        f("onFailure", effectOf(NUM, resultOf(NUM, { k: "str" } as TsirType), NEVER)),
        f("inArray", effectOf({ k: "array", elem: optionOf(NUM) } as unknown as TsirType, NEVER, NEVER)),
        f("inFailureTuple", effectOf(NUM, { k: "tuple", elems: [resultOf(NUM, NUM)] } as unknown as TsirType, NEVER)),
        f("onPort", effectOf(NUM, NEVER, { k: "ref", decl: svc } as TsirType)),
      ],
    } as unknown as TsirModule
    const t = translate([mod], { root: DEFAULT_LEAN_ROOT })
    const reasons = Object.fromEntries(t.oracle.map((e) => [e.name, e.refused]))
    expect(reasons).toEqual({
      viaAlias: null,
      nested: null,
      onFailure: null,
      inArray: `the success channel: ${EFFECT_DATA_NO_CODEC}`,
      inFailureTuple: `the failure channel: ${EFFECT_DATA_NO_CODEC}`,
      onPort: `the P.get success channel: ${EFFECT_DATA_NO_CODEC}`,
    })
    const oracle = t.files[`${DEFAULT_LEAN_ROOT}/Apps/EffectDataProbe/Oracle.lean`]!
    const EO = "TsLean.Lib.EffectOracle"
    expect(oracle).toContain(`observeEffect (${EO}.encOption TsLean.Oracle.encNum) TsLean.Oracle.encEmpty`)
    // Nested: the Result's failure is itself an Option of `never` (the empty carrier), its success a number.
    expect(oracle).toContain(`observeEffect (${EO}.encOption (${EO}.encResult (${EO}.encOption TsLean.Oracle.encEmpty) TsLean.Oracle.encNum)) TsLean.Oracle.encEmpty`)
    expect(oracle).toContain(`observeEffect TsLean.Oracle.encNum (${EO}.encResult TsLean.Oracle.encStr TsLean.Oracle.encNum)`)
  })
})

/* ---------------- 2. the native oracle against Node's runEffect ---------------- */

/** A long-lived oracle process: one request line in, one answer line out. */
class OracleProcess {
  private readonly child: OracleChild
  private readonly lines: string[] = []
  private waiter: ((line: string) => void) | null = null
  constructor(command: string, cwd: string) {
    this.child = startOracle(command, [], cwd)
    this.child.stderr.resume()
    createInterface({ input: this.child.stdout }).on("line", (line: string) => {
      if (this.waiter !== null) {
        const w = this.waiter
        this.waiter = null
        w(line)
      } else this.lines.push(line)
    })
  }
  ask(request: unknown): Promise<unknown> {
    this.child.stdin.write(`${JSON.stringify(request)}\n`)
    const queued = this.lines.shift()
    if (queued !== undefined) return Promise.resolve(JSON.parse(queued))
    return new Promise((done, fail) => {
      const timer = setTimeout(() => fail(new Error(`no oracle answer to ${JSON.stringify(request)}`)), 30000)
      this.waiter = (line) => {
        clearTimeout(timer)
        done(JSON.parse(line))
      }
    })
  }
  close(): void {
    this.child.stdin.end()
    this.child.kill("SIGKILL")
  }
}

describe("Effect Option/Result channels (T-P5-18): the native oracle agrees with Node's runEffect", () => {
  const mod = corpusModule(PATH)
  const translation = translate([mod], { root: DEFAULT_LEAN_ROOT })
  const table = new Map(translation.oracle.map((e) => [e.key, e]))
  const codec = valueCodec(programTypeTable([mod]))
  let dir: string
  let oracle: OracleProcess
  let runner: TsRunner

  beforeAll(() => {
    const file = (rel: string): string => translation.files[`${DEFAULT_LEAN_ROOT}/${rel}`]!
    const noImports = (t: string) => t.split("\n").filter((l) => !l.startsWith("import ")).join("\n")
    const rel = translation.modules.get(PATH)!.file.slice(`${DEFAULT_LEAN_ROOT}/`.length)
    // A throwaway Lake package that requires this repository (the shape of effect-oracle.test.ts's native oracle).
    dir = mkdtempSync(join(tmpdir(), "tsl-effect-data-"))
    writeFileSync(join(dir, "lean-toolchain"), readFileSync(join(REPO, "lean-toolchain"), "utf8"))
    writeFileSync(join(dir, "lakefile.toml"), `name = "probe"\n\n[[require]]\nname = "effect-lean"\npath = ${JSON.stringify(REPO)}\n\n[[lean_exe]]\nname = "probe"\nroot = "Probe"\n`)
    writeFileSync(join(dir, "Probe.lean"), [
      "import TsLean", "import TsLean.Value", "import TsLean.Oracle", "import TsLean.Lib.EffectOracle", "open TsLean",
      noImports(file("Shapes.lean")), noImports(file("External.lean")),
      noImports(file(rel)), noImports(file(rel.replace(/\.lean$/, "/Oracle.lean"))),
      noImports(file("Oracle.lean")), "",
    ].join("\n"))
    const build = leanBuild(dir, ["probe"], 900000)
    expect(build.status, build.output).toBe(0)
    oracle = new OracleProcess(join(dir, ".lake/build/bin/probe"), dir)
    runner = openTsRunner(join(REPO, "fixtures", PATH), { timeoutMs: 20000, isolation: "per-module", loadTimeoutMs: 120000 })
  }, 900000)
  afterAll(() => {
    oracle?.close()
    runner?.close()
    if (dir !== undefined) rmSync(dir, { recursive: true, force: true })
  })

  /** The answer Node's outcome stands for: the success value encoded at `A` with `encodeEffectChannel`. */
  const nodeAnswer = (o: EffectOutcome, A: TsirType): unknown => {
    if (o.k !== "exit") return { node: o }
    if (o.exit.k === "success") return { success: toJson(encodeEffectChannel(codec, o.exit.value, A)) }
    return { node: o.exit }
  }
  const both = async (name: string, key: number) => {
    const entry = table.get(`v:${PATH}#${name}`)!
    expect(entry.refused).toBeNull()
    const [outcome] = await runner.runEffect([{ exportName: entry.exportName, kind: "function", args: [key], services: { layers: [], stubs: [] } }])
    const node = nodeAnswer(outcome!, entry.effect!.success)
    const lean = await oracle.ask({ fn: entry.key, args: [toJson(codec.encode(key, entry.params[0]!)), { rec: [] }] })
    return { node, lean }
  }

  it("optionRow: Some on a found key, None on a missing one (the lookup's typed failure)", async () => {
    for (const [key, expected] of [
      [5, { success: { rec: [["_tag", "Some"], ["value", { int: "50" }]] } }],
      [1, { success: { rec: [["_tag", "Some"], ["value", { int: "10" }]] } }],
      [0, { success: { rec: [["_tag", "None"]] } }],
      [-7, { success: { rec: [["_tag", "None"]] } }],
    ] as const) {
      const { node, lean } = await both("optionRow", key)
      expect(lean, `optionRow(${key})`).toEqual(node)
      expect(lean, `optionRow(${key})`).toEqual(expected)
    }
  }, 120000)

  it("resultRow: Success on a found key, Failure carrying the typed LookupError on a missing one", async () => {
    for (const [key, expected] of [
      [5, { success: { rec: [["_tag", "Success"], ["success", { int: "50" }]] } }],
      [0, { success: { rec: [["_tag", "Failure"], ["failure", { variant: ["NotFound", { rec: [["key", { int: "0" }]] }] }]] } }],
      [-2, { success: { rec: [["_tag", "Failure"], ["failure", { variant: ["NotFound", { rec: [["key", { int: "-2" }]] }] }]] } }],
    ] as const) {
      const { node, lean } = await both("resultRow", key)
      expect(lean, `resultRow(${key})`).toEqual(node)
      expect(lean, `resultRow(${key})`).toEqual(expected)
    }
  }, 120000)

  it("the two outcomes of each row never agree with each other (a swapped tag is a disagreement)", async () => {
    const some = await both("optionRow", 5)
    const none = await both("optionRow", 0)
    expect(some.lean).not.toEqual(none.node)
    expect(none.lean).not.toEqual(some.node)
    const ok = await both("resultRow", 5)
    const ko = await both("resultRow", 0)
    expect(ok.lean).not.toEqual(ko.node)
    expect(ko.lean).not.toEqual(ok.node)
  }, 120000)
})
