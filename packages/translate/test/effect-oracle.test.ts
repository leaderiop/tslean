import type { OracleChild } from "node:child_process"
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join, resolve } from "node:path"
import { createInterface } from "node:readline"
import { afterAll, beforeAll, describe, expect, it } from "vitest"
import type { TsirModule, TsirType, ValueCodec } from "@ts-lean/tsir"
import { SCHEMA_VERSION, decodeTsirProgram, programTypeTable, toJson, valueCodec } from "@ts-lean/tsir"
import type { OracleEntry, OraclePortOp } from "../src/oracle.ts"
import { translate } from "../src/translation.ts"
import { EFFECT_MODEL, EFFECT_NO_CODEC, NEVER_MODEL } from "../src/types.ts"
import { DEFAULT_LEAN_ROOT } from "../src/lean-names.ts"
import { onDemand } from "../../../tests/support/asked-rows.ts"
import { leanBuild } from "./support/lean-probe.ts"
import { startOracle } from "./support/oracle-process.ts"
import { openTsRunner } from "../../drt/src/tsrunner.ts"
import type { TsRunner } from "../../drt/src/tsrunner.ts"
import type { EffectOutcome, EffectServices, PortStub, StubReply } from "../../drt/src/effect.ts"
import { sharedLean } from "../../../tests/support/shared-lean.mjs"

await sharedLean("TsLean")

/* T-P5-14: the Lean oracle answers an Effect function (EL-COMP-009 §7.6, EL-COMP-011 §2, §5).
 *
 * 1. Generation: every corpus Effect computation gets an answering entry (its request carries the services script
 *    after the arguments); the only Effect refusals left are the positions that still have no codec.
 * 2. A native oracle of the corpus service-port and Effect-row modules, run against Node's `TsRunner.runEffect` under
 *    the SAME stubs: success, typed failure and defect agree channel by channel; a swap of the failure and defect
 *    channels is a disagreement; an unscripted port call (a call with an argument list the script has no reply for)
 *    is named, never answered as a value. */

const REPO = resolve(import.meta.dirname, "../../..")
const HASH = "0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef"
const NEVER: TsirType = { k: "lib", model: NEVER_MODEL, args: [] } as unknown as TsirType
const NUM: TsirType = { k: "num" } as TsirType
const effectOf = (A: TsirType, E: TsirType, R: TsirType): TsirType => ({ k: "lib", model: EFFECT_MODEL, args: [A, E, R] }) as unknown as TsirType

function corpusModule(path: string): TsirModule {
  const dir = join(REPO, "fixtures/golden/tsir")
  const file = `${path.replace("/", "__").replace(/\.ts$/, "")}.tsir.json`
  return decodeTsirProgram({
    schemaVersion: SCHEMA_VERSION,
    project: { tsconfig: "tsconfig.json", compilerOptions: {}, typescriptVersion: "7.0.2" },
    dependencies: {},
    modules: [JSON.parse(readFileSync(join(dir, file), "utf8"))],
    diagnostics: [],
    contentHash: HASH,
  }).modules[0]!
}

/** The corpus modules the native oracle is built from: the service ports (one port, two ports, a two-parameter
 * operation, a class-form port) and the Effect rows (every channel without a port). */
const PATHS = ["apps/service-port.ts", "apps/class-service-port.ts", "apps/payment-port.ts", "apps/workflow-effect-rows.ts"]

/** A module of one exported Effect constant, `one = Effect.succeed(1)` (the corpus has none). */
const CONST_PATH = "apps/effect-const-probe.ts"
function constModule(): TsirModule {
  const span = { file: CONST_PATH, start: 0, end: 0, line: 1, column: 1 }
  const value = { k: "libCall", model: "pkg:effect/Effect#succeed", receiver: null, form: null, span, type: effectOf(NUM, NEVER, NEVER), args: [{ k: "lit", value: 1, type: { k: "lit", value: 1 }, span }] }
  // `throwsFirst(n)` throws before an Effect exists: `if (true) throw "neg"; return Effect.succeed(n)`.
  const neg = { k: "lit", value: "neg", type: { k: "lit", value: "neg" }, span }
  const ret = { k: "return", value: { ...value, args: [{ k: "var", ref: "l:n", type: NUM, span }] } }
  const throwsFirst = {
    id: `v:${CONST_PATH}#throwsFirst`, name: "throwsFirst", exported: true, typeParams: [], params: [{ id: "l:n", name: "n", type: NUM }], result: effectOf(NUM, NEVER, NEVER), throws: { k: "lit", value: "neg" },
    effects: { throws: true, mutatesParams: [], mutatesCaptures: false, async: false, libEffects: [] }, ownership: null, specs: null, span,
    body: [{ k: "if", cond: { k: "lit", value: true, type: { k: "lit", value: true }, span }, then: [{ k: "throw", value: neg, span }], else: [], span }, ret],
  }
  // `syncExternal(n) = Effect.sync(() => viaExternal(n))`, `viaExternal(m) = unmodelled(m)`: an unmodelled external's
  // compiled default is `none` (oracle.test.ts, `safeOrZero`), reached here INSIDE the run, not by the call.
  const ext = { id: "x:es/Probe#unmodelled", origin: { k: "lib", name: "es/Probe#unmodelled" }, params: [NUM], result: NUM, throws: null }
  const extCall = (ref: string) => ({ k: "extCall", ext: ext.id, args: [{ k: "var", ref, type: NUM, span }], type: NUM, span })
  const pureEffects = { throws: false, mutatesParams: [], mutatesCaptures: false, async: false, libEffects: [] }
  const viaExternal = {
    id: `v:${CONST_PATH}#viaExternal`, name: "viaExternal", exported: false, typeParams: [], params: [{ id: "l:m", name: "m", type: NUM }], result: NUM, throws: null,
    effects: pureEffects, ownership: null, specs: null, span, body: [{ k: "return", value: extCall("l:m"), span }],
  }
  const thunk = { k: "lambda", params: [], captures: ["l:n"], body: { k: "call", callee: viaExternal.id, args: [{ k: "var", ref: "l:n", type: NUM, span }], type: NUM, span }, type: { k: "fn", params: [], result: NUM, throws: null }, span }
  const syncExternal = {
    id: `v:${CONST_PATH}#syncExternal`, name: "syncExternal", exported: true, typeParams: [], params: [{ id: "l:n", name: "n", type: NUM }], result: effectOf(NUM, NEVER, NEVER), throws: null,
    effects: { ...pureEffects, libEffects: ["pkg:effect/Effect#sync"] }, ownership: null, specs: null, span,
    body: [{ k: "return", value: { k: "libCall", model: "pkg:effect/Effect#sync", receiver: null, form: null, span, type: effectOf(NUM, NEVER, NEVER), args: [thunk] }, span }],
  }
  return { path: CONST_PATH, types: [], functions: [throwsFirst, viaExternal, syncExternal], externals: [ext], assumptions: [], constants: [{ id: `v:${CONST_PATH}#one`, name: "one", exported: true, type: effectOf(NUM, NEVER, NEVER), value, span }] } as unknown as TsirModule
}

/* ---------------- 1. generation ---------------- */

describe("Effect oracle entries (T-P5-14): generation", () => {
  const modules = PATHS.map(corpusModule)
  const table = translate(modules, { root: DEFAULT_LEAN_ROOT }).oracle
  const byKey = new Map(table.map((e) => [e.key, e]))

  it("answers an Effect function: the request carries the services script after the arguments, the entry names its ports", () => {
    const activate = byKey.get("v:apps/service-port.ts#activate")!
    expect(activate.refused).toBeNull()
    expect(activate.effect?.ports.map((p) => [p.key, p.ops.map((o) => o.name)])).toEqual([["Audit", ["record"]], ["Database", ["findUser"]]])
    expect(activate.effect?.failure).toEqual(activate.result.k === "lib" ? activate.result.args[1] : null)
    const text = translate(modules, { root: DEFAULT_LEAN_ROOT }).files[`${DEFAULT_LEAN_ROOT}/Apps/ServicePort/Oracle.lean`]!
    expect(text).toContain("| [a0, s] => TsLean.Oracle.runDecoded do")
    expect(text).toContain('TsLean.Lib.EffectOracle.decServices ["Audit", "Database"] s')
    // The Effect half of the runtime is an adapter-side module (INV-EL-021): an oracle imports it iff it uses it.
    expect(text.split("\n").slice(0, 2)).toEqual(["import TsLean.Oracle", "import TsLean.Lib.EffectOracle"])
    const plain = translate([corpusModule("apps/label-lattice.ts")], { root: DEFAULT_LEAN_ROOT }).files[`${DEFAULT_LEAN_ROOT}/Apps/LabelLattice/Oracle.lean`]!
    expect(plain.split("\n")[0]).toBe("import TsLean.Oracle")
    expect(plain).not.toContain("EffectOracle")
    // The core runtime imports no library module; the Effect half imports the core and the adapter (INV-EL-021).
    const importsOf = (file: string) => [...readFileSync(join(REPO, file), "utf8").matchAll(/^import (\S+)/gm)].map((m) => m[1])
    expect(importsOf("lean/TsLean/Oracle.lean").filter((m) => m!.startsWith("TsLean.Lib."))).toEqual([])
    expect(importsOf("lean/TsLean/Lib/EffectOracle.lean")).toEqual(["TsLean.Oracle", "TsLean.Lib.Effect"])
    expect(text).toContain("| args => TsLean.Oracle.arity 2 args")
    // A port operation of `never` failure decodes no `fail` reply.
    expect(text).toContain('(TsLean.Oracle.decNever "Audit.record failure")')
    // A two-parameter operation: both arguments are part of the scripted key.
    const checkout = byKey.get("v:apps/payment-port.ts#checkout")!
    expect(checkout.effect?.ports).toEqual([{ key: "Gateway", ops: [expect.objectContaining({ name: "charge", params: [{ k: "str" }, { k: "num" }] })], data: [] }])
    // `R = never`: the services script is the empty record, and no port is bound.
    expect(byKey.get("v:apps/workflow-effect-rows.ts#genRow")?.effect?.ports).toEqual([])
  })

  it("refuses only what still has no codec: an Effect value as an argument (an Effect `Option`/`Result` channel is answered, T-P5-18)", () => {
    // T-P5-18: an Effect `Option`/`Result` as a whole channel has a wire form (effect-data-channel.test.ts); the
    // refusals left for it (inside another value, on a port operation's channel) are pinned there.
    expect(byKey.get("v:apps/workflow-effect-rows.ts#optionRow")?.refused).toBeNull()
    expect(byKey.get("v:apps/workflow-effect-rows.ts#resultRow")?.refused).toBeNull()
    const path = "apps/effect-probe.ts"
    const svc = `t:${path}#Svc`
    const port = `t:${path}#Port`
    const f = (name: string, params: TsirType[], result: TsirType) => ({
      id: `v:${path}#${name}`, name, exported: true, typeParams: [], params: params.map((type, i) => ({ id: `l:p${i}`, name: `p${i}`, type })), result, throws: null,
      effects: { throws: false, mutatesParams: [], mutatesCaptures: false, async: false, libEffects: [] }, ownership: null, body: [], span: { file: path, start: 0, end: 0, line: 1, column: 1 }, specs: null,
    })
    const record = (id: string, name: string, fields: { name: string; type: TsirType; optional?: boolean }[]) => ({ k: "record", id, name, exact: false, fields: fields.map((x) => ({ optional: false, ...x })) })
    const op = (result: TsirType): TsirType => ({ k: "fn", params: [NUM], result, throws: null }) as unknown as TsirType
    const probe = (portFields: { name: string; type: TsirType; optional?: boolean }[], svcFields: { name: string; type: TsirType; optional?: boolean }[] = [{ name: "P", type: { k: "ref", decl: port } as TsirType }]) => ({
      path, constants: [], externals: [], assumptions: [],
      types: [record(svc, "Svc", svcFields), record(port, "Port", portFields)],
      functions: [
        f("takesEffect", [effectOf(NUM, NEVER, NEVER)], { k: "bool" } as TsirType),
        f("run", [], effectOf(NUM, NEVER, { k: "ref", decl: svc } as TsirType)),
      ],
    }) as unknown as TsirModule
    const reasons = (mod: TsirModule) => Object.fromEntries(translate([mod], { root: DEFAULT_LEAN_ROOT }).oracle.map((e) => [e.name, e.refused]))
    const good = reasons(probe([{ name: "get", type: op(effectOf(NUM, NEVER, NEVER)) }]))
    expect(good.takesEffect).toBe(EFFECT_NO_CODEC)
    expect(good.run).toBeNull()
    expect(reasons(probe([{ name: "get", type: op(NUM) }])).run).toBe("the operation `P.get` does not return an `Effect` (a stub answers one)")
    expect(reasons(probe([{ name: "get", type: op(effectOf(NUM, NEVER, { k: "ref", decl: svc } as TsirType)) }])).run).toBe("the operation `P.get` has a requirement of its own")
    // T-P5-21 (EL-COMP-009 §7.6): an optional field of a port (an operation or data) is absent on both sides, and a
    // required data field is a value of the services script: both are answered (effect-oracle-port-data.test.ts).
    expect(reasons(probe([{ name: "get", type: op(effectOf(NUM, NEVER, NEVER)), optional: true }])).run).toBeNull()
    expect(reasons(probe([{ name: "get", type: NUM }])).run).toBeNull()
    expect(reasons(probe([{ name: "get", type: op(effectOf(NUM, NEVER, NEVER)) }], [{ name: "P", type: { k: "ref", decl: port } as TsirType, optional: true }])).run).toBe("the port `P` is optional: the stubs bind every port of `R`")
    expect(reasons(probe([{ name: "get", type: op(effectOf(NUM, NEVER, NEVER)) }], [{ name: "P", type: NUM }])).run).toBe("the port `P` is not an operations record (EL-COMP-011 §5)")
    expect(reasons(probe([{ name: "get", type: { ...(op(effectOf(NUM, NEVER, NEVER)) as object), rest: true } as unknown as TsirType }])).run).toBe("the operation `P.get` has a rest parameter")
    expect(reasons(probe([{ name: "get", type: op(effectOf(NUM, NEVER, NEVER)) }], [{ name: "P", type: NUM }])).takesEffect).toBe(EFFECT_NO_CODEC)
    // A channel or an operation parameter with no form is refused, the reason naming where.
    const BIG = { k: "bigint" } as TsirType
    const noForm = { ...probe([{ name: "get", type: { k: "fn", params: [BIG], result: effectOf(NUM, NEVER, NEVER), throws: null } as unknown as TsirType }]) }
    expect(reasons(noForm as unknown as TsirModule).run).toMatch(/^the operation `P\.get`: .*bigint/)
    const bigA = { ...probe([]), types: [], functions: [f("run", [], effectOf(BIG, NEVER, NEVER))] } as unknown as TsirModule
    expect(reasons(bigA).run).toMatch(/^the success channel: .*bigint/)
    // A requirement that is not a services record has no pure `R` to build.
    const badR = { ...probe([]), types: [], functions: [f("run", [], effectOf(NUM, NEVER, NUM))] } as unknown as TsirModule
    expect(reasons(badR).run).toBe("the requirement `R` is not a services record (EL-COMP-011 §10)")
    // An Effect result named through an alias is an Effect result.
    const alias = `t:${path}#Eff`
    const aliased = { ...probe([]), types: [{ k: "alias", id: alias, name: "Eff", target: effectOf(NUM, NEVER, NEVER) }], functions: [f("viaAlias", [], { k: "ref", decl: alias } as TsirType)] } as unknown as TsirModule
    const viaAlias = translate([aliased], { root: DEFAULT_LEAN_ROOT }).oracle.find((e) => e.name === "viaAlias")!
    expect(viaAlias).toMatchObject({ refused: null, effect: { success: NUM, failure: NEVER, ports: [] } })
    // A backward-mode Effect function (it writes a parameter it owns) has no answer form: its post-state is not an Effect run.
    const backward = { ...probe([]), types: [], functions: [f("back", [{ k: "array", elem: NUM } as unknown as TsirType], effectOf(NUM, NEVER, NEVER))].map((fn) => ({ ...fn, effects: { ...fn.effects, mutatesParams: ["l:p0"] }, ownership: { ownedLocals: ["l:p0"], escapingLocals: [] } })) } as unknown as TsirModule
    expect(reasons(backward).back).toBe("a backward-mode Effect function: the answer has no post-state form for an Effect run")
  })

  it("an Effect constant is answered (the services script is its only argument); a port operation's foreign codec owner is imported", () => {
    const path = "apps/effect-probe.ts"
    const dep = "apps/effect-dep.ts"
    const span = { file: path, start: 0, end: 0, line: 1, column: 1 }
    const succeed = { k: "libCall", model: "pkg:effect/Effect#succeed", receiver: null, form: null, span, type: effectOf(NUM, NEVER, NEVER), args: [{ k: "lit", value: 1, type: { k: "lit", value: 1 }, span }] }
    const opType = { k: "fn", params: [{ k: "ref", decl: `t:${dep}#Key` }], result: effectOf(NUM, NEVER, NEVER), throws: null }
    const mod = {
      path, externals: [], assumptions: [],
      types: [
        { k: "record", id: `t:${path}#Svc`, name: "Svc", exact: false, fields: [{ name: "P", type: { k: "ref", decl: `t:${path}#Port` }, optional: false }] },
        { k: "record", id: `t:${path}#Port`, name: "Port", exact: false, fields: [{ name: "get", type: opType, optional: false }] },
      ],
      constants: [{ id: `v:${path}#one`, name: "one", exported: true, type: effectOf(NUM, NEVER, NEVER), value: succeed, span }],
      functions: [{
        id: `v:${path}#run`, name: "run", exported: true, typeParams: [], params: [], result: effectOf(NUM, NEVER, { k: "ref", decl: `t:${path}#Svc` } as TsirType), throws: null,
        effects: { throws: false, mutatesParams: [], mutatesCaptures: false, async: false, libEffects: [] }, ownership: null, body: [], span, specs: null,
      }],
    } as unknown as TsirModule
    const depMod = { path: dep, externals: [], assumptions: [], constants: [], functions: [], types: [{ k: "record", id: `t:${dep}#Key`, name: "Key", exact: false, fields: [{ name: "id", type: NUM, optional: false }] }] } as unknown as TsirModule
    const t = translate([mod, depMod], { root: DEFAULT_LEAN_ROOT })
    const one = t.oracle.find((e) => e.name === "one")!
    expect(one).toMatchObject({ kind: "constant", refused: null, effect: { success: NUM, failure: NEVER, ports: [] } })
    const text = t.files[`${DEFAULT_LEAN_ROOT}/Apps/EffectProbe/Oracle.lean`]!
    expect(text).toContain("  | [s] => TsLean.Oracle.runDecoded do")
    expect(text).toContain("(pure TsLeanCorpus.Apps.EffectProbe.one : TsLean.JsResult Empty _)")
    // `run`'s only port operation takes a `Key` of another module: its codec is that module's, so the oracle imports it.
    expect(t.oracle.find((e) => e.name === "run")?.refused).toBeNull()
    expect(text).toContain("TsLeanCorpus.Apps.EffectDep.Codec.dec_Record_Key")
    expect(text.split("\n").filter((l) => l.startsWith("import "))).toEqual(["import TsLean.Oracle", "import TsLean.Lib.EffectOracle", "import TsLeanCorpus.Apps.EffectProbe", "import TsLeanCorpus.Apps.EffectDep"])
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

/** The answer Node's outcome stands for, in the oracle's wire form (EL-COMP-009 §7.6): success at `A`, failure at `E`,
 * a defect as its value (an `Error`'s observable content is its message, EL-COMP-009 §5). */
function nodeAnswer(o: EffectOutcome, entry: OracleEntry, codec: ValueCodec): unknown {
  if (o.k === "threw") return { throw: o.thrown.k === "error" ? o.thrown.error.message : toJson(codec.encodeUntyped(o.thrown.value)) }
  if (o.k !== "exit") return { node: o }
  const x = o.exit
  if (x.k === "success") return { success: toJson(codec.encode(x.value, entry.effect!.success)) }
  if (x.k === "failure") return { failure: toJson(codec.encode(x.error, entry.effect!.failure)) }
  if (x.k === "defect") return { defect: x.defect.k === "error" ? x.defect.error.message : toJson(codec.encodeUntyped(x.defect.value)) }
  return { node: x.k }
}

/** The failure and defect channels of an answer swapped (the mutation the comparison must catch). */
function swapChannels(answer: unknown): unknown {
  const a = answer as Record<string, unknown>
  if ("failure" in a) return { defect: a.failure }
  if ("defect" in a) return { failure: a.defect }
  return answer
}

describe("Effect oracle (T-P5-14): the native oracle agrees with Node's runEffect under the same stubs", () => {
  const modules = [...PATHS.map(corpusModule), constModule()]
  const translation = translate(modules, { root: DEFAULT_LEAN_ROOT })
  const table = new Map(translation.oracle.map((e) => [e.key, e]))
  const codec = valueCodec(programTypeTable(modules))
  let dir: string
  let oracle: OracleProcess
  const runners = new Map<string, TsRunner>()

  beforeAll(() => {
    const file = (rel: string): string => translation.files[`${DEFAULT_LEAN_ROOT}/${rel}`]!
    const noImports = (t: string) => t.split("\n").filter((l) => !l.startsWith("import ")).join("\n")
    const relOf = (path: string) => translation.files[translation.modules.get(path)!.file]!
    // A throwaway Lake package that requires this repository: the modules and their oracles compile to a NATIVE
    // executable against the repository's own TsLean build (the shape of oracle.test.ts's native fixture oracle).
    dir = mkdtempSync(join(tmpdir(), "tsl-effect-oracle-"))
    writeFileSync(join(dir, "lean-toolchain"), readFileSync(join(REPO, "lean-toolchain"), "utf8"))
    writeFileSync(join(dir, "lakefile.toml"), `name = "probe"\n\n[[require]]\nname = "effect-lean"\npath = ${JSON.stringify(REPO)}\n\n[[lean_exe]]\nname = "probe"\nroot = "Probe"\n`)
    writeFileSync(join(dir, "Probe.lean"), [
      "import TsLean", "import TsLean.Value", "import TsLean.Oracle", "open TsLean",
      noImports(file("Shapes.lean")), noImports(file("External.lean")),
      ...[...PATHS, CONST_PATH].map((p) => noImports(relOf(p))),
      ...[...PATHS, CONST_PATH].map((p) => noImports(file(translation.modules.get(p)!.file.slice(`${DEFAULT_LEAN_ROOT}/`.length).replace(/\.lean$/, "/Oracle.lean")))),
      noImports(file("Oracle.lean")), "",
    ].join("\n"))
    const build = leanBuild(dir, ["probe"], 900000)
    expect(build.status, build.output).toBe(0)
    oracle = new OracleProcess(join(dir, ".lake/build/bin/probe"), dir)
  }, 900000)
  afterAll(() => {
    oracle?.close()
    for (const r of runners.values()) r.close()
    if (dir !== undefined) rmSync(dir, { recursive: true, force: true })
  })

  const runnerOf = (path: string): TsRunner => {
    const hit = runners.get(path)
    if (hit !== undefined) return hit
    const r = openTsRunner(join(REPO, "fixtures", path), { timeoutMs: 20000, isolation: "per-module", loadTimeoutMs: 120000 })
    runners.set(path, r)
    return r
  }

  /** A reply in the services script's wire form, encoded at the operation's channels. */
  const wireReply = (r: StubReply, op: OraclePortOp): unknown => {
    if (r.k === "succeed") return { rec: [["k", "succeed"], ["value", toJson(codec.encode(r.value, op.success))]] }
    if (r.k === "fail") return { rec: [["k", "fail"], ["error", toJson(codec.encode(r.error, op.failure))]] }
    return { rec: [["k", "die"], ["defect", toJson(codec.encodeUntyped(r.defect))]] }
  }
  /** The services script of a set of one-reply stubs: each operation's reply is its default. `rows` replaces the
   * default of an operation by explicit argument rows. */
  const scriptOf = (entry: OracleEntry, stubs: readonly PortStub[], rows: Readonly<Record<string, readonly (readonly [readonly unknown[], StubReply])[]>> = {}): unknown => ({
    rec: entry.effect!.ports.map((port) => {
      const stub = stubs.find((s) => s.key === port.key)!
      return [port.key, {
        rec: port.ops.map((op) => {
          const explicit = rows[`${port.key}.${op.name}`]
          if (explicit !== undefined) {
            return [op.name, { rec: [["replies", { arr: explicit.map(([args, reply]) => ({ rec: [["args", { arr: args.map((a, i) => toJson(codec.encode(a, op.params[i]!))) }], ["reply", wireReply(reply, op)]] })) }]] }]
          }
          const [reply] = stub.ops[op.name]!
          return [op.name, { rec: [["default", wireReply(reply, op)]] }]
        }),
      }]
    }),
  })

  /** Node's run and the oracle's answer of one call under the same stubs. */
  const compare = async (key: string, args: readonly unknown[], stubs: readonly PortStub[] = []) => {
    const entry = table.get(key)!
    expect(entry.refused, key).toBeNull()
    const services: EffectServices = { layers: [], stubs }
    const [outcome] = await runnerOf(entry.module).runEffect([{ exportName: entry.exportName, kind: entry.kind, args, services }])
    const node = nodeAnswer(outcome!, entry, codec)
    const lean = await oracle.ask({ fn: key, args: [...args.map((a, i) => toJson(codec.encode(a, entry.params[i]!))), scriptOf(entry, stubs)] })
    return { node, lean, outcome: outcome! }
  }

  const user = (active: boolean) => ({ id: "u1", name: "Ada", active })
  const db = (reply: StubReply): PortStub => ({ key: "Database", ops: { findUser: [reply] } })
  const audit = (reply: StubReply): PortStub => ({ key: "Audit", ops: { record: [reply] } })
  const ok = (value: unknown): StubReply => ({ k: "succeed", value })

  /** Every compared case, for the channel-swap check. */
  const compared: { readonly node: unknown; readonly lean: unknown }[] = []
  const agree = async (key: string, args: readonly unknown[], stubs: readonly PortStub[] = []) => {
    const r = await compare(key, args, stubs)
    expect(r.lean, `${key} ${JSON.stringify(args)}`).toEqual(r.node)
    compared.push(r)
    return r.lean as Record<string, unknown>
  }

  it("success: two ports, the success value at `A`", async () => {
    expect(await agree("v:apps/service-port.ts#activate", ["u1"], [db(ok(user(true))), audit(ok(true))])).toEqual({ success: { rec: [["id", "u1"], ["name", "Ada"], ["active", true]] } })
    expect(await agree("v:apps/class-service-port.ts#lookupName", ["a"], [{ key: "qadi/Directory", ops: { findUser: [ok({ id: "a", name: "Grace" })] } }])).toEqual({ success: "Grace" })
    const state = { charges: [], payments: [] }
    const gateway: PortStub = { key: "Gateway", ops: { charge: [ok({ authCode: "A7" })] } }
    expect(await agree("v:apps/payment-port.ts#checkout", ["p1", state, 12], [gateway])).toHaveProperty("success")
    expect(await agree("v:apps/payment-port.ts#checkout", ["p1", { charges: [], payments: [{ paymentId: "p1", receipt: "R-0" }] }, 12], [gateway])).toHaveProperty("success")
    for (const row of ["succeedRow", "syncRow", "genRow", "mapRow", "flatMapRow", "catchTagRow", "catchRow", "lookup"]) {
      expect(await agree(`v:apps/workflow-effect-rows.ts#${row}`, [5]), row).toHaveProperty("success")
    }
    expect(await agree("v:apps/workflow-effect-rows.ts#allRow", [3, "x"])).toEqual({ success: { arr: [{ int: "3" }, "x"] } })
  }, 120000)

  const failures = onDemand(async () => {
    expect(await agree("v:apps/service-port.ts#activate", ["u2"], [db(ok(user(false))), audit(ok(true))])).toEqual({ failure: "InactiveUser" })
    expect(await agree("v:apps/service-port.ts#activate", ["u3"], [db(ok(user(true))), audit(ok(false))])).toEqual({ failure: "InactiveUser" })
    expect(await agree("v:apps/class-service-port.ts#lookupName", ["b"], [{ key: "qadi/Directory", ops: { findUser: [{ k: "fail", error: "no such user" }] } }])).toEqual({ failure: "no such user" })
    expect(await agree("v:apps/payment-port.ts#checkout", ["p1", { charges: [], payments: [] }, 12], [{ key: "Gateway", ops: { charge: [{ k: "fail", error: "declined" }] } }])).toEqual({ failure: "declined" })
    for (const [row, key] of [["genRow", 0], ["genRow", 50], ["failRow", 3], ["mapRow", 0], ["flatMapRow", -1], ["lookup", 0], ["catchRow", 0]] as const) {
      expect(await agree(`v:apps/workflow-effect-rows.ts#${row}`, [key]), `${row}(${key})`).toHaveProperty("failure")
    }
    // `catchTag` handles `NotFound` (a success), and lets `TooLarge` through (a failure).
    expect(await agree("v:apps/workflow-effect-rows.ts#catchTagRow", [0])).toEqual({ success: { int: "0" } })
  })
  it("typed failure: the program's own `Effect.fail`, a stub's `fail` reply, a tagged union at `E`", failures, 120000)

  const defects = onDemand(async () => {
    expect(await agree("v:apps/service-port.ts#activate", ["u1"], [db(ok(user(true))), audit({ k: "die", defect: "boom" })])).toEqual({ defect: "boom" })
    expect(await agree("v:apps/service-port.ts#activate", ["u1"], [db({ k: "die", defect: { code: 7 } }), audit(ok(true))])).toEqual({ defect: { rec: [["code", { int: "7" }]] } })
    expect(await agree("v:apps/payment-port.ts#checkout", ["p1", { charges: [], payments: [] }, 12], [{ key: "Gateway", ops: { charge: [{ k: "die", defect: "gateway down" }] } }])).toEqual({ defect: "gateway down" })
  })
  it("defect: a stub's `die` reply is a defect on both sides, never a typed failure, and stops the run", defects, 120000)

  it("a swap of the failure and defect channels in the oracle answer is a disagreement on every failure and defect case", async () => {
    await failures()
    await defects()
    const channelled = compared.filter((c) => { const k = Object.keys(c.lean as object)[0]; return k === "failure" || k === "defect" })
    expect(channelled.length).toBeGreaterThanOrEqual(10)
    for (const c of channelled) {
      expect(c.lean).toEqual(c.node)
      expect(swapChannels(c.lean)).not.toEqual(c.node)
    }
  }, 120000)

  it("scripted rows: the calls Node made answer as the default did; a call with another argument list is named, never answered", async () => {
    const key = "v:apps/service-port.ts#activate"
    const stubs = [db(ok(user(true))), audit(ok(true))]
    const node = await compare(key, ["u1"], stubs)
    const calls = node.outcome.k === "exit" ? node.outcome.portCalls : []
    expect(calls.map((c) => `${c.key}.${c.op}`)).toEqual(["Database.findUser", "Audit.record"])
    const entry = table.get(key)!
    const rowsOf = (record: readonly unknown[]) => ({
      "Database.findUser": [[calls[0]!.args, ok(user(true))] as const],
      "Audit.record": [[record, ok(true)] as const],
    })
    const ask = (rows: ReturnType<typeof rowsOf>) => oracle.ask({ fn: key, args: ["u1", scriptOf(entry, stubs, rows)] })
    // Rows built from Node's own port calls: the run is the default-scripted run.
    expect(await ask(rowsOf(calls[1]!.args))).toEqual(node.lean)
    // A row for another argument list: the oracle's call `Audit.record("activated:Ada")` is unscripted, and named.
    expect(await ask(rowsOf(["activated:Bob"]))).toEqual({ unscripted: { rec: [["key", "Audit"], ["op", "record"], ["args", { arr: ["activated:Ada"] }]] } })
  }, 120000)

  it("a scripted argument list is keyed by its value, 0 and -0 apart; two rows with one value and different replies are outside the model", async () => {
    const key = "v:apps/payment-port.ts#checkout"
    const entry = table.get(key)!
    const state = { rec: [["charges", { arr: [] }], ["payments", { arr: [] }]] }
    const reply = (code: string) => ({ rec: [["k", "succeed"], ["value", { rec: [["authCode", code]] }]] })
    const script = (rows: readonly (readonly [unknown, unknown])[]) => ({ rec: [["Gateway", { rec: [["charge", { rec: [["replies", { arr: rows.map(([amount, r]) => ({ rec: [["args", { arr: ["p1", amount] }], ["reply", r]] })) }]] }]] }]] })
    expect(entry.effect?.ports[0]?.ops[0]?.params).toEqual([{ k: "str" }, { k: "num" }])
    // A row scripted at `-0` answers the call at `-0`, never the call at `0` (T-P6-683).
    const ask = (amount: unknown, rows: Parameters<typeof script>[0]) => oracle.ask({ fn: key, args: ["p1", state, amount, script(rows)] })
    expect(await ask({ int: "0" }, [[{ negZero: true }, reply("Z")]])).toHaveProperty("unscripted")
    expect(await ask({ int: "0" }, [[{ negZero: true }, reply("Z")], [{ int: "0" }, reply("Y")]])).toMatchObject({ success: { rec: expect.arrayContaining([["receipt", "R-Y"]]) } })
    const at0 = await ask({ negZero: true }, [[{ negZero: true }, reply("Z")]])
    expect(at0).toMatchObject({ success: { rec: expect.arrayContaining([["receipt", "R-Z"]]) } })
    expect(await ask({ negZero: true }, [[{ negZero: true }, reply("Z")], [{ negZero: true }, reply("Y")]])).toEqual({ fail: "input:portReplyAmbiguous" })
    // The same reply twice under one value is no ambiguity.
    expect(await ask({ negZero: true }, [[{ negZero: true }, reply("Z")], [{ negZero: true }, reply("Z")]])).toEqual(at0)
  }, 60000)

  it("the services script is checked: every port and operation bound, no undeclared one, a reply only at a channel that has values", async () => {
    const key = "v:apps/service-port.ts#activate"
    const op = (r: unknown) => ({ rec: [["default", r]] })
    const succeed = (v: unknown) => ({ rec: [["k", "succeed"], ["value", v]] })
    const userV = { rec: [["id", "u1"], ["name", "Ada"], ["active", true]] }
    const script = (auditOps: unknown, dbOps: unknown, extra: unknown[] = []) => ({ rec: [["Audit", auditOps], ["Database", dbOps], ...extra] })
    const good = script({ rec: [["record", op(succeed(true))]] }, { rec: [["findUser", op(succeed(userV))]] })
    expect(await oracle.ask({ fn: key, args: ["u1", good] })).toHaveProperty("success")
    expect(await oracle.ask({ fn: key, args: ["u1", { rec: [["Audit", { rec: [["record", op(succeed(true))]] }]] }] })).toEqual({ error: "malformed argument: missing required field Database" })
    expect(await oracle.ask({ fn: key, args: ["u1", script({ rec: [] }, { rec: [["findUser", op(succeed(userV))]] })] })).toEqual({ error: "malformed argument: missing required field record" })
    expect(await oracle.ask({ fn: key, args: ["u1", script({ rec: [["record", op(succeed(true))]] }, { rec: [["findUser", op(succeed(userV))]] }, [["Other", { rec: [] }]])] })).toEqual({ error: "malformed argument: no field Other is declared" })
    expect(await oracle.ask({ fn: key, args: ["u1", script({ rec: [["record", op({ rec: [["k", "fail"], ["error", "x"]] })]] }, { rec: [["findUser", op(succeed(userV))]] })] })).toEqual({ error: 'malformed argument: no Audit.record failure reply: the channel is `never`, got "x"' })
    expect(await oracle.ask({ fn: key, args: ["u1", script({ rec: [["record", op({ rec: [["k", "succeed"], ["error", true]] })]] }, { rec: [["findUser", op(succeed(userV))]] })] })).toEqual({ error: "malformed argument: no field error is declared" })
    expect(await oracle.ask({ fn: key, args: ["u1"] })).toEqual({ error: "arity: expected 2 argument(s), got 1" })
    expect(await oracle.ask({ fn: "v:apps/workflow-effect-rows.ts#succeedRow", args: [{ int: "1" }, { rec: [] }] })).toEqual({ success: { int: "1" } })
    // An Effect constant: the services script is its only argument.
    expect(await oracle.ask({ fn: `v:${CONST_PATH}#one`, args: [{ rec: [] }] })).toEqual({ success: { int: "1" } })
    expect(await oracle.ask({ fn: `v:${CONST_PATH}#one`, args: [] })).toEqual({ error: "arity: expected 1 argument(s), got 0" })
    // A call that throws before an Effect exists is an ordinary `throw` (Node's `threw`), never a defect of the run.
    expect(table.get(`v:${CONST_PATH}#throwsFirst`)?.refused).toBeNull()
    expect(await oracle.ask({ fn: `v:${CONST_PATH}#throwsFirst`, args: [{ int: "1" }, { rec: [] }] })).toEqual({ throw: "neg" })
  }, 60000)

  it("a model failure or a `none` raised INSIDE the run is answered as by `observe`, never as a channel (EL-COMP-009 §7.6)", async () => {
    // `syncRow(n) = Effect.sync(() => n + 1)`: the call succeeds (an Effect exists); `n + 1` overflows the safe range
    // during the run. The model has no such value: `{"fail": "unsafeNumber"}`, not a success, failure or defect.
    expect(await oracle.ask({ fn: "v:apps/workflow-effect-rows.ts#syncRow", args: [{ int: "9007199254740990" }, { rec: [] }] })).toEqual({ success: { int: "9007199254740991" } })
    expect(await oracle.ask({ fn: "v:apps/workflow-effect-rows.ts#syncRow", args: [{ int: "9007199254740991" }, { rec: [] }] })).toEqual({ fail: "unsafeNumber" })
    // An unmodelled external reached during the run: the run returns `none`, answered `{"none": "external"}`.
    expect(table.get(`v:${CONST_PATH}#syncExternal`)).toMatchObject({ refused: null, reachesExternal: true })
    expect(await oracle.ask({ fn: `v:${CONST_PATH}#syncExternal`, args: [{ int: "3" }, { rec: [] }] })).toEqual({ none: "external" })
  }, 60000)

  it("an operation scripted with rows AND a default: a call matching a row answers the row, any other call the default", async () => {
    const key = "v:apps/payment-port.ts#checkout"
    const entry = table.get(key)!
    const state = { rec: [["charges", { arr: [] }], ["payments", { arr: [] }]] }
    const reply = (code: string) => ({ rec: [["k", "succeed"], ["value", { rec: [["authCode", code]] }]] })
    const script = { rec: [["Gateway", { rec: [["charge", { rec: [["replies", { arr: [{ rec: [["args", { arr: ["p1", { int: "5" }] }], ["reply", reply("ROW")]] }] }], ["default", reply("DEF")]] }]] }]] }
    expect(entry.effect?.ports[0]?.ops[0]?.name).toBe("charge")
    expect(await oracle.ask({ fn: key, args: ["p1", state, { int: "5" }, script] })).toMatchObject({ success: { rec: expect.arrayContaining([["receipt", "R-ROW"]]) } })
    expect(await oracle.ask({ fn: key, args: ["p1", state, { int: "6" }, script] })).toMatchObject({ success: { rec: expect.arrayContaining([["receipt", "R-DEF"]]) } })
  }, 60000)
})
