import { pathToFileURL } from "node:url"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import type { TsirModule } from "@ts-lean/tsir"
import { extractProgram, extractTypeValid, ProjectErrors } from "../../front/src/extract.ts"
import { DEFAULT_LEAN_ROOT, namespacePrefix as prefixUnder } from "../src/lean-names.ts"
import { indexProgram } from "../src/program.ts"
import { translate } from "../src/translation.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"

const namespacePrefix = (path: string): string => prefixUnder(path, DEFAULT_LEAN_ROOT)

/** T-OUT-15 (C10.12, D-05, CCR-EL-228): a module constant whose initialiser needs bindings (a call of a module function,
 * an operation that is a `JsResult`) is a VALUE when everything the initialiser reaches is total and pure: the `def`
 * runs the `JsResult _root_.Empty` computation and extracts its value, and Lean's kernel checks the computation completes
 * (`rfl`). Every other binding initialiser is refused (`TSL-E502`) with a detail that names the call. The
 * shapes below are extracted by the front end, translated, and run in the real Lean compiler against a fresh Node run;
 * the refused ones are the programs whose JavaScript fails to load or computes what Lean cannot hold. */

const DIR = "packages/translate/test/fixtures/constant-calls-function"
const REL = `${DIR}/input.ts`

type Fn = (...args: unknown[]) => unknown

/** The fixtures whose subject is a read of a constant before its declaration in the SAME scope, which TypeScript itself
 * rejects (TS2448 "used before its declaration", TS2454 "used before being assigned"): JavaScript fails to load them (the
 * point: `nodeLoad` is asserted to fail), so no type-valid project holds them, and they are the only fixtures of this
 * directory extracted by the untyped door (T-PIPE-07, owner decision (2) of `scripts/check-extract-callers.mjs`). The
 * dead zones TypeScript cannot see (through a function, a lambda, another module) are type-valid and go through
 * `extractTypeValid`. The test below pins that this list is exactly what the type-valid door refuses. */
const TS_REJECTED = ["dead-array", "dead-arrow-argument", "dead-arrow-declarators", "dead-arrow-expression", "dead-arrow-read", "dead-arrow-record", "dead-chain", "dead-declarators", "dead-direct", "dead-ok", "dead-operand", "dead-record", "dead-self"] as const

async function extracted(dir = DIR): Promise<TsirModule> {
  const rejected = (TS_REJECTED as readonly string[]).includes(dir.slice(dir.lastIndexOf("/") + 1))
  const { program } = rejected ? await extractProgram(`${dir}/tsconfig.json`, { repoRoot: REPO }) : await extractTypeValid(`${dir}/tsconfig.json`, { repoRoot: REPO })
  return program.modules.find((m) => m.path === `${dir}/input.ts`) as TsirModule
}

const id = (name: string, dir = DIR): string => `v:${dir}/input.ts#${name}`

interface Outcome {
  readonly status: string
  readonly code?: string
  readonly detail?: string
  readonly because?: string
}
const outcomeOf = (mod: TsirModule, name: string, dir = DIR): Outcome => translate([mod]).declarations.get(id(name, dir)) as unknown as Outcome

const num = (v: number): string => (Number.isNaN(v) ? "TsLean.JsNum.nan" : Number.isInteger(v) ? `(TsLean.JsNum.int ${v < 0 ? `(${v})` : v})` : "TsLean.JsNum.frac")

function program(mod: TsirModule, guards: readonly string[], rewrite: (text: string) => string = (t) => t): string {
  const header = HEADER([mod]).split("\n").filter((l) => !l.startsWith("opaque ") && !l.startsWith("/-- `x:")).join("\n")
  return [header, rewrite(moduleText(mod).join("\n")), `open ${namespacePrefix(mod.path)}`, ...guards].join("\n")
}

/** The 1-based line of `def <name>` (at any indent), by name. */
function defLines(text: string): ReadonlyMap<string, number> {
  const found = new Map<string, number>()
  text.split("\n").forEach((line, i) => {
    const m = /^\s*def (\w+)(?![\w'])/.exec(line)
    if (m !== null && !found.has(m[1]!)) found.set(m[1]!, i + 1)
  })
  return found
}

/** The defs below the one that names them (no forward reference, which Lean rejects as `Unknown identifier`). */
function forwardReferences(text: string, prefix: string): string[] {
  const at = defLines(text)
  const bad: string[] = []
  let current: string | undefined
  text.split("\n").forEach((line, i) => {
    const m = /^\s*def (\w+)(?![\w'])/.exec(line)
    if (m !== null) current = m[1]
    if (current === undefined) return
    for (const [name, line0] of at) {
      if (name === current) continue
      if (new RegExp(`${prefix.replace(/\./g, "\\.")}\\.${name}(?![\\w'])`).test(line) && line0 > i + 1) bad.push(`${current} (line ${i + 1}) names ${name} (defined at line ${line0})`)
    }
  })
  return bad
}

/** What JavaScript does when the fixture is loaded: a fresh Node, so a load that throws is observed as the process does. */
async function nodeLoad(dir: string, entry = "input.ts"): Promise<{ readonly status: number | null; readonly stderr: string }> {
  const cp = (await import("node:child_process")) as unknown as {
    spawnSync: (cmd: string, args: readonly string[], opts: { readonly encoding: "utf8"; readonly cwd: string }) => { readonly status: number | null; readonly stderr: string }
  }
  const proc = process as unknown as { readonly execPath: string }
  const run = cp.spawnSync(proc.execPath, ["--experimental-strip-types", "--no-warnings", "-e", `import(${JSON.stringify(pathToFileURL(join(REPO, dir, entry)).href)}).then(() => process.exit(0), (e) => { console.error(String(e)); process.exit(3) })`], { encoding: "utf8", cwd: REPO })
  return { status: run.status, stderr: run.stderr }
}

/** Constant → Node's value and the Lean term of it. */
type Row = { readonly name: string; readonly guard: (value: unknown) => string }
const numberIs = (name: string): Row => ({ name, guard: (v) => `#guard decide (${name} = ${num(v as number)})` })
const ROWS: readonly Row[] = [
  ...["CALLED", "APPLIED", "APPLIED_LAMBDA", "CHAINED", "VIA_CHAIN", "HALVED", "TOTAL", "CLAMPED", "TWICE", "SUM", "PLAIN", "FACTOR", "SUM_LIST", "SUM_SET", "NESTED", "FIRST_ABOVE"].map(numberIs),
  { name: "LABEL", guard: (v) => `#guard decide (LABEL = TsLean.JsString.ofUtf16 ${JSON.stringify(v)})` },
  { name: "ORDER", guard: (v) => `#guard (ORDER == ${String(v)})` },
  { name: "RANGE", guard: (v) => `#guard decide (RANGE = [${(v as number[]).map(num).join(", ")}])` },
  { name: "SOME", guard: (v) => `#guard decide (SOME = ${v === undefined ? "none" : `some ${num(v as number)}`})` },
  { name: "NONE", guard: (v) => `#guard decide (NONE = ${v === undefined ? "none" : `some ${num(v as number)}`})` },
  { name: "ORIGIN", guard: (v) => `#guard decide (ORIGIN.x = ${num((v as { x: number }).x)}) && decide (ORIGIN.y = ${num((v as { y: number }).y)})` },
  // Functions that read a constant that was a call (values at a few arguments)
  ...[0, 5, -3].flatMap((n) => [
    { name: "useCalled", guard: (v: unknown) => `#guard (match (useCalled (ε := Empty) ${num(n)}).run with | some (.ok r) => decide (r = ${num(v as number)}) | _ => false)` },
    { name: "useChain", guard: (v: unknown) => `#guard (match (useChain (ε := Empty) ${num(n)}).run with | some (.ok r) => decide (r = ${num(v as number)}) | _ => false)` },
  ].map((r) => ({ ...r, arg: n }))),
]

describe("a constant whose initialiser calls a total, pure module function is a value (T-OUT-15)", () => {
  it("every declaration is extracted and emitted; the constants that call, or compute, are evaluated in the def", async () => {
    const mod = await extracted()
    const translation = translate([mod])
    expect([...translation.declarations.values()].filter((d) => d.status !== "emitted").map((d) => d.id)).toEqual([])
    const text = translation.files[translation.modules.get(REL)!.file]!
    for (const name of ["CALLED", "APPLIED", "APPLIED_LAMBDA", "CHAINED", "VIA_CHAIN", "HALVED", "LABEL", "ORIGIN", "RANGE", "SOME", "NONE", "ORDER", "TOTAL", "CLAMPED", "TWICE", "SUM", "SUM_LIST", "SUM_SET", "NESTED", "FIRST_ABOVE"]) {
      const lines = text.split("\n")
      const at = lines.findIndex((l) => new RegExp(`^def ${name}(?![\\w'])`).test(l))
      expect(at, name).toBeGreaterThanOrEqual(0)
      const end = lines.findIndex((l, i) => i > at && /^(def|-- TSL|end|namespace)/.test(l))
      const block = lines.slice(at, end).join("\n")
      expect(block, name).toContain("(by decide +kernel))")
      expect(block, name).toContain("TsLean.JsResult _root_.Empty")
    }
    // Control: a constant with a pure initialiser is the one-line `def` it always was.
    expect(text).toMatch(/^def FACTOR : TsLean\.JsNum := \(TsLean\.JsNum\.int 3\)$/m)
    expect(text).toMatch(/^def PLAIN : TsLean\.JsNum := \(TsLean\.JsNum\.int 5\)$/m)
  })

  it("each constant follows the functions and constants its initialiser names; no forward reference", async () => {
    const mod = await extracted()
    const translation = translate([mod])
    const text = translation.files[translation.modules.get(REL)!.file]!
    expect(forwardReferences(text, namespacePrefix(REL))).toEqual([])
    const at = defLines(text)
    const after = (later: string, earlier: string): void => expect(at.get(later), `${later} after ${earlier}`).toBeGreaterThan(at.get(earlier)!)
    after("CALLED", "dbl")
    after("APPLIED", "apply")
    after("APPLIED", "inc")
    after("CHAINED", "CALLED")
    after("VIA_CHAIN", "CHAINED")
    after("useCalled", "CALLED")
    after("useChain", "VIA_CHAIN")
    // Every outcome's `leanLine` is still the line of its own def (T-OUT-12), though a constant now spans lines.
    const lines = text.split("\n")
    for (const o of translation.declarations.values()) {
      if (o.kind === "type" || o.status === "refused") continue
      const name = o.id.slice(o.id.indexOf("#") + 1)
      expect(lines[o.leanLine - 1], `${name} at ${o.leanLine}`).toMatch(new RegExp(`^\\s*def ${name}(?![\\w'])`))
    }
  })

  it("elaborates in the real Lean compiler and every constant has Node's value", { timeout: 900000 }, async () => {
    const mod = await extracted()
    const exports = (await import(pathToFileURL(join(REPO, REL)).href)) as Record<string, unknown>
    const guards = ROWS.map((row) => {
      const arg = (row as { arg?: number }).arg
      const value = arg === undefined ? exports[row.name] : (exports[row.name] as Fn)(arg)
      return `-- ${row.name}${arg === undefined ? "" : `(${arg})`} — Node: ${JSON.stringify(value)}\n${row.guard(value)}`
    })
    // The rows cover every constant of the fixture.
    const covered = new Set(ROWS.map((r) => r.name))
    for (const c of mod.constants) expect(covered.has(c.name), c.name).toBe(true)
    const result = await lean(program(mod, guards))
    expect(result.output.split("\n").filter((l) => l.includes("error")).join("\n")).toBe("")
    expect(result.status).toBe(0)
  })

  it("control: a wrong value is rejected by the same probe", { timeout: 900000 }, async () => {
    const mod = await extracted()
    const result = await lean(program(mod, [`#guard decide (CALLED = ${num(43)})`]))
    expect(result.status).not.toBe(0)
  })

  it("control: the proof rejects a computation that does not complete normally (a model failure, divergence), so no value is invented", { timeout: 900000 }, async () => {
    const mod = await extracted()
    const text = moduleText(mod).join("\n")
    const at = text.split("\n").findIndex((l) => l.startsWith("def CALLED "))
    const block = text.split("\n").slice(at, at + 7)
    const callLine = block.findIndex((l) => l.includes("let dbl_"))
    expect(callLine).toBeGreaterThan(0)
    for (const [label, replacement, message] of [
      ["a model failure", "let x ← (TsLean.failModel .unsupported : TsLean.JsResult _root_.Empty TsLean.JsNum)", /Tactic `decide` proved that the proposition[^]*is false/],
      ["divergence", "let x ← (ExceptT.mk none : TsLean.JsResult _root_.Empty TsLean.JsNum)", /Tactic `decide` proved that the proposition[^]*is false/],
    ] as const) {
      const bad = [...block]
      bad[callLine] = `      ${replacement}`
      bad[callLine + 1] = "      pure x"
      bad[0] = "def BAD : TsLean.JsNum :="
      const result = await lean(program(mod, []).replace(`\nopen ${namespacePrefix(REL)}`, `\n${bad.join("\n")}\nopen ${namespacePrefix(REL)}`))
      expect({ label, status: result.status }).not.toEqual({ label, status: 0 })
      expect(result.output, label).toMatch(message)
    }
  })
})

describe("a binding initialiser that is not a total, pure value is refused TSL-E502, naming why (T-OUT-15)", () => {
  const dir = `${DIR}/refused`

  it("recursion, a loop, a library call that leaves the model, a throw, a later declaration and a function-valued result are refused; their readers TSL-E507; the pure constants and the functions are emitted", async () => {
    const mod = await extracted(dir)
    const of = (name: string) => outcomeOf(mod, name, dir)
    const expectRefused = (name: string, detail: RegExp): void => {
      expect({ name, status: of(name).status, code: of(name).code }).toEqual({ name, status: "refused", code: "TSL-E502" })
      expect(of(name).detail, name).toMatch(detail)
    }
    expectRefused("FACT", /calls `fact`, which is recursive/)
    expectRefused("MUTUAL", /calls `isEven`, which is recursive/)
    expectRefused("SUMMED", /calls `sumTo`, which contains a while loop/)
    // A modelled library call in the callee is no longer a blocker (T-OUT-19): `Math.floor(7 / 2)` floors a non-integral number, which
    // the model erases, so the reference run (T-OUT-17) refuses it, located.
    expectRefused("FLOORED", /leaves the verified model when the module loads: .*non-integral/)
    expectRefused("ADDER", /holds a function/)
    expectRefused("SAFE", /calls `mayThrow`, which may throw/)
    expectRefused("SAFE_VIA", /calls `viaMayThrow`, which may throw/)
    expectRefused("LOOP_LAMBDA", /its initialiser contains a while loop/)
    expectRefused("VIA_FIELD", /meets a function-typed record field/)
    expectRefused("VIA_CALLEE", /calls `callField`, whose error type is fixed to TslValue/)
    // A hoisted `function` declared below the constant is no dead zone (T-OUT-16): HOISTED is a value, and so is its reader.
    for (const name of ["HOISTED", "useLater"]) expect({ name, status: of(name).status }).toEqual({ name, status: "emitted" })
    for (const [name, because] of [["useFact", "FACT"]] as const) {
      expect({ name, status: of(name).status, code: of(name).code, because: of(name).because }).toEqual({ name, status: "refused", code: "TSL-E507", because: id(because, dir) })
    }
    for (const name of ["PURE", "LIST", "HOLDER", "callField", "apply", "fact", "sumTo", "floorHalf", "adder", "mayThrow", "viaMayThrow", "later", "isEven", "isOdd"]) expect({ name, status: of(name).status }).toEqual({ name, status: "emitted" })
    const text = translate([mod]).files[translate([mod]).modules.get(`${dir}/input.ts`)!.file]!
    expect(text).toMatch(/^-- TSL-E502: constant FACT: has a fallible initialiser \(not a pure term\): it calls `fact`/m)
  })

  it("Node agrees that these are programs (they load and compute): the refusal is coverage, not a defect of the source", async () => {
    const e = (await import(pathToFileURL(join(REPO, dir, "input.ts")).href)) as Record<string, unknown>
    expect(e.MUTUAL).toBe(true)
    expect([e.FACT, e.SUMMED, e.FLOORED, e.SAFE, e.SAFE_VIA, e.HOISTED, e.LOOP_LAMBDA, e.VIA_FIELD, e.VIA_CALLEE]).toEqual([120, 10, 3, 0, 1, 2, 3, 4, 4])
    expect((e.ADDER as Fn)(1)).toBe(3)
  })

  it("the emitted rest of the module elaborates in the real Lean compiler", { timeout: 900000 }, async () => {
    const mod = await extracted(dir)
    const result = await lean(program(mod, ["#guard decide (PURE = (TsLean.JsNum.int 3))"]))
    expect(result.output.split("\n").filter((l) => l.includes("error")).join("\n")).toBe("")
    expect(result.status).toBe(0)
  })
})

describe("a call that reaches an unmodelled library operation is refused (T-OUT-15)", () => {
  it("`s.indexOf(...)` is an opaque external: the constant that calls the function holding it is TSL-E502", async () => {
    const dir = `${DIR}/external`
    const mod = await extracted(dir)
    const o = outcomeOf(mod, "IDX", dir)
    expect({ status: o.status, code: o.code }).toEqual({ status: "refused", code: "TSL-E502" })
    expect(o.detail).toMatch(/calls `idx`, which (reaches an external library operation|may throw)/)
    const direct = outcomeOf(mod, "DIRECT_EXT", dir)
    expect({ status: direct.status, code: direct.code }).toEqual({ status: "refused", code: "TSL-E502" })
    expect(direct.detail).toMatch(/its initialiser calls an external library operation/)
    const e = (await import(pathToFileURL(join(REPO, dir, "input.ts")).href)) as Record<string, unknown>
    expect([e.IDX, e.DIRECT_EXT]).toEqual([1, 1])
  })
})

describe("the fixtures extracted by the untyped door are exactly the ones TypeScript rejects (T-PIPE-07)", () => {
  for (const name of TS_REJECTED) {
    it(`${name}: the type-valid door refuses it with TS2448 (a read before the declaration), the untyped door extracts it`, async () => {
      const dir = `${DIR}/${name}`
      const error = await extractTypeValid(`${dir}/tsconfig.json`, { repoRoot: REPO }).then(
        () => undefined,
        (e: unknown) => e,
      )
      expect(error).toBeInstanceOf(ProjectErrors)
      expect((error as ProjectErrors).errors.map((e) => e.message)).toEqual(expect.arrayContaining([expect.stringContaining("TS2448")]))
      expect((await extracted(dir)).path).toBe(`${dir}/input.ts`)
    })
  }
})

describe("a callee in another module is not 'declared after' the constant (T-OUT-15)", () => {
  it("a module's constants are initialised before the importing module runs: the order rule is the same module's only", async () => {
    const dir = `${DIR}/cross`
    const { program } = await extractTypeValid(`${dir}/tsconfig.json`, { repoRoot: REPO })
    const translation = translate(program.modules)
    const b = program.modules.find((m) => m.path === `${dir}/b.ts`)!
    const a = program.modules.find((m) => m.path === `${dir}/a.ts`)!
    // The precondition that makes the test mean something: the callee's offset in its file is past the constant's.
    expect(a.functions.find((f) => f.name === "dbl")!.span.start).toBeGreaterThan(b.constants.find((c) => c.name === "X")!.span.start)
    expect((translation.declarations.get(`v:${dir}/b.ts#X`) as unknown as Outcome).status).toBe("emitted")
  })
})

describe("an effect the TSIR records on a callee blocks the constant (T-OUT-15)", () => {
  // The front end refuses a function that writes into its parameter, or that is asynchronous, before the translator sees it,
  // so the facts are set on the extracted TSIR of `dbl` here: the translator's own rule, at its interface.
  const withEffects = (mod: TsirModule, effects: Record<string, unknown>): TsirModule => ({
    ...mod,
    functions: mod.functions.map((f) => (f.name === "dbl" ? ({ ...f, effects: { ...f.effects, ...effects } } as typeof f) : f)),
  })
  it("a callee that writes into a parameter, or is asynchronous, makes the call of it in a constant TSL-E502", async () => {
    const mod = await extracted()
    const param = mod.functions.find((f) => f.name === "dbl")!.params[0]!.id
    const mutating = outcomeOf(withEffects(mod, { mutatesParams: [param] }), "CALLED")
    expect({ status: mutating.status, code: mutating.code }).toEqual({ status: "refused", code: "TSL-E502" })
    expect(mutating.detail).toMatch(/calls `dbl`, which writes into its parameters/)
    const asynchronous = outcomeOf(withEffects(mod, { async: true }), "CALLED")
    expect({ status: asynchronous.status, code: asynchronous.code }).toEqual({ status: "refused", code: "TSL-E502" })
    expect(asynchronous.detail).toMatch(/calls `dbl`, which is asynchronous/)
  })
  it("control: the same module without the facts is emitted", async () => {
    expect(outcomeOf(await extracted(), "CALLED").status).toBe("emitted")
  })
})

describe("a constant whose JavaScript fails to load is never a Lean value (T-OUT-15)", () => {
  const hazards: ReadonlyArray<readonly [dir: string, name: string, code: string, detail: RegExp, node: RegExp]> = [
    ["thrower", "BOOM", "TSL-E502", /calls `boom`, which may throw/, /^7$/m],
    ["late-constant", "EARLY", "TSL-E502", /reaches `LATE`, declared after it/, /ReferenceError.*LATE/],
    ["late-function", "EARLY", "TSL-E502", /reaches `later`, declared after it.*reached through `viaLater`/, /ReferenceError.*later/],
    ["cycle", "A", "TSL-E500", /reference cycle with `f`/, /ReferenceError.*A/],
  ]
  for (const [name, constant, code, detail, node] of hazards) {
    it(`${name}: Node fails to load the module; the constant ${constant} is refused ${code}`, async () => {
      const dir = `${DIR}/${name}`
      const loaded = await nodeLoad(dir)
      expect({ dir, status: loaded.status }).toEqual({ dir, status: 3 })
      expect(loaded.stderr).toMatch(node)
      const mod = await extracted(dir)
      const o = outcomeOf(mod, constant, dir)
      expect({ status: o.status, code: o.code }).toEqual({ status: "refused", code })
      expect(o.detail).toMatch(detail)
      // The text of the module has the refusal line, not a def.
      const translation = translate([mod])
      const text = translation.files[translation.modules.get(`${dir}/input.ts`)!.file]!
      expect(text).toContain(`-- ${code}: constant ${constant}:`)
      expect(defLines(text).has(constant)).toBe(false)
    })
  }
})

describe("a constant that reaches a constant declared after it is refused TSL-E502 (T-OUT-18, C10.15)", () => {
  // JavaScript initialises a `const` at its place in the module; a read of one that starts later is a ReferenceError that fails
  // the load (the temporal dead zone). The front end does not refuse it, and the translator orders callee-first, which
  // hides it: the judgement is by SOURCE position. Each module below fails to load in a fresh Node.
  const deadZone = /^reads a constant declared after it \(temporal dead zone\): it reaches `\w+`, declared after it in the module/
  const hazards: ReadonlyArray<readonly [dir: string, refused: readonly string[], readers: ReadonlyArray<readonly [reader: string, because: string]>, node: RegExp]> = [
    ["dead-direct", ["C"], [], /ReferenceError.*LATER/],
    ["dead-chain", ["C"], [["D", "C"]], /ReferenceError.*LATER/],
    ["dead-record", ["R"], [], /ReferenceError.*LATER/],
    ["dead-array", ["A"], [], /ReferenceError.*LATER/],
    ["dead-operand", ["SUM"], [], /ReferenceError.*LATER/],
    ["dead-function-body", ["C"], [], /ReferenceError.*LATER/],
    ["dead-function-chain", ["C"], [], /ReferenceError.*'D'/],
    ["dead-lambda-called", ["G"], [], /ReferenceError.*LATER/],
    ["dead-lambda-mapped", ["C"], [], /ReferenceError.*LATER/],
    ["dead-lambda-passed", ["C"], [], /ReferenceError.*LATER/],
    ["dead-lambda-stored", ["C"], [], /ReferenceError.*LATER/],
    ["dead-function-argument", ["C"], [], /ReferenceError.*LATER/],
    // Constants of one statement share a span: the order within the statement decides.
    ["dead-declarators", ["C"], [], /ReferenceError.*LATER/],
    ["dead-declarators-function", ["C"], [], /ReferenceError.*LATER/],
  ]
  for (const [name, refused, readers, node] of hazards) {
    it(`${name}: Node fails to load the module; ${refused.join(", ")} is refused TSL-E502, located at the reading constant`, async () => {
      const dir = `${DIR}/${name}`
      const loaded = await nodeLoad(dir)
      expect({ dir, status: loaded.status }).toEqual({ dir, status: 3 })
      expect(loaded.stderr).toMatch(node)
      const mod = await extracted(dir)
      for (const constant of refused) {
        const o = outcomeOf(mod, constant, dir)
        expect({ constant, status: o.status, code: o.code }).toEqual({ constant, status: "refused", code: "TSL-E502" })
        expect(o.detail, constant).toMatch(deadZone)
        const translation = translate([mod])
        const text = translation.files[translation.modules.get(`${dir}/input.ts`)!.file]!
        expect(text).toContain(`-- TSL-E502: constant ${constant}:`)
        expect(defLines(text).has(constant)).toBe(false)
      }
      // A constant that reads a refused one is TSL-E507, as for any refused declaration.
      for (const [reader, because] of readers) {
        const o = outcomeOf(mod, reader, dir)
        expect({ reader, status: o.status, code: o.code, because: o.because }).toEqual({ reader, status: "refused", code: "TSL-E507", because: id(because, dir) })
      }
      // Everything else of the module is untouched: the later constant, the functions, are emitted.
      const others = [...translate([mod]).declarations.values()].filter((d) => d.kind !== "type" && !refused.includes(d.id.slice(d.id.indexOf("#") + 1)) && !readers.some(([r]) => d.id.endsWith(`#${r}`)))
      expect(others.filter((d) => d.status !== "emitted").map((d) => d.id)).toEqual([])
    })
  }

  it("the detail names the later constant, and the chain names the function it was reached through", async () => {
    expect(outcomeOf(await extracted(`${DIR}/dead-direct`), "C", `${DIR}/dead-direct`).detail).toMatch(/reaches `LATER`, declared after it in the module \(JavaScript evaluates the initialiser at its place in the load, when `LATER` is not yet initialised: a ReferenceError\)/)
    expect(outcomeOf(await extracted(`${DIR}/dead-function-chain`), "C", `${DIR}/dead-function-chain`).detail).toMatch(/reaches `D`.*reached through `viaD`/)
  })

  it("the source order decides, not the emit order: the translator would define LATER first, which is why Lean accepts what Node refuses", async () => {
    const mod = await extracted(`${DIR}/dead-direct`)
    const order = indexProgram([mod]).emitOrder(mod.path).flatMap((group) => group.members)
    expect(order.indexOf(id("LATER", `${DIR}/dead-direct`))).toBeLessThan(order.indexOf(id("C", `${DIR}/dead-direct`)))
    expect(mod.constants.find((c) => c.name === "LATER")!.span.start).toBeGreaterThan(mod.constants.find((c) => c.name === "C")!.span.start)
  })

  it("a constant that reads itself stays the reference cycle TSL-E500 (Node: ReferenceError)", async () => {
    const dir = `${DIR}/dead-self`
    expect((await nodeLoad(dir)).stderr).toMatch(/ReferenceError.*'S'/)
    const o = outcomeOf(await extracted(dir), "S", dir)
    expect({ status: o.status, code: o.code }).toEqual({ status: "refused", code: "TSL-E500" })
  })

  it("a constant in another module is initialised first: reading it is no dead zone, though it starts later in its file", async () => {
    const dir = `${DIR}/dead-cross`
    expect((await nodeLoad(dir, "a.ts")).status).toBe(0)
    const { program } = await extractTypeValid(`${dir}/tsconfig.json`, { repoRoot: REPO })
    const a = program.modules.find((m) => m.path === `${dir}/a.ts`)!
    const b = program.modules.find((m) => m.path === `${dir}/b.ts`)!
    expect(b.constants[0]!.span.start).toBeGreaterThan(a.constants[0]!.span.start)
    const translation = translate(program.modules)
    expect((translation.declarations.get(`v:${dir}/a.ts#C`) as unknown as Outcome).status).toBe("emitted")
    expect((translation.declarations.get(`v:${dir}/b.ts#LATER`) as unknown as Outcome).status).toBe("emitted")
  })

  it("control: a lambda that is only stored (alone, in a record, behind an alias, a function behind an alias) reads LATER at call time, not at load: Node loads, every declaration is emitted", async () => {
    const dir = `${DIR}/dead-deferred`
    expect((await nodeLoad(dir)).status).toBe(0)
    const mod = await extracted(dir)
    const translation = translate([mod])
    expect([...translation.declarations.values()].filter((d) => d.kind !== "type").map((d) => `${d.id.slice(d.id.indexOf("#") + 1)}:${d.status}`).sort()).toEqual(["F:emitted", "G:emitted", "H:emitted", "HOISTED_VALUE:emitted", "LATER:emitted", "REC:emitted", "addLater:emitted", "hoisted:emitted"])
  })

  it("control: what Node loads is emitted, and real Lean computes Node's values (a stored lambda called after LATER, a function not called at load, an untaken branch, declaration order)", { timeout: 900000 }, async () => {
    const dir = `${DIR}/dead-ok`
    expect((await nodeLoad(dir)).status).toBe(0)
    const mod = await extracted(dir)
    const translation = translate([mod])
    expect([...translation.declarations.values()].filter((d) => d.status !== "emitted").map((d) => d.id)).toEqual([])
    const exports = (await import(pathToFileURL(join(REPO, dir, "input.ts")).href)) as Record<string, unknown>
    const guards = ["LATER", "PICK", "C", "D", "USE", "FROM_FN", "E1", "E2"].map((name) => `-- ${name} — Node: ${JSON.stringify(exports[name])}\n#guard decide (${name} = ${num(exports[name] as number)})`)
    const result = await lean(program(mod, guards))
    expect(result.output.split("\n").filter((l) => l.includes("error")).join("\n")).toBe("")
    expect(result.status).toBe(0)
  })
})

describe("a constant that reads a `const` function declared after it is refused TSL-E502 (T-OUT-20, C10.17)", () => {
  // The TSIR gives an arrow or expression `const` the kind `function`, as it does a `function` declaration (C10.13); only
  // `TsirFunction.hoisted` (T-OUT-16) tells them apart. A `function` declaration exists from the start of the module; a `const`
  // function is as uninitialised as a constant until its own place, and READING it (no call) is a ReferenceError at load.
  const deadZone = (name: string): RegExp => new RegExp(`^reads a constant declared after it \\(temporal dead zone\\): it reaches \`${name}\`, declared after it in the module`)
  const hazards: ReadonlyArray<readonly [dir: string, refused: string, later: string, node: RegExp, via?: string]> = [
    ["dead-arrow-read", "H", "laterArrow", /ReferenceError.*laterArrow/],
    ["dead-arrow-argument", "C", "laterArrow", /ReferenceError.*laterArrow/],
    ["dead-arrow-expression", "C", "laterFn", /ReferenceError.*laterFn/],
    ["dead-arrow-record", "R", "laterArrow", /ReferenceError.*laterArrow/],
    // One statement declares both, left to right (the arrow's own span starts after the constant's).
    ["dead-arrow-declarators", "C", "laterArrow", /ReferenceError.*laterArrow/],
    ["dead-arrow-through-function", "C", "laterArrow", /ReferenceError.*laterArrow/, "pick"],
  ]
  for (const [name, refused, later, node, via] of hazards) {
    it(`${name}: Node fails to load the module; ${refused} is refused TSL-E502 and names \`${later}\``, async () => {
      const dir = `${DIR}/${name}`
      const loaded = await nodeLoad(dir)
      expect({ dir, status: loaded.status }).toEqual({ dir, status: 3 })
      expect(loaded.stderr).toMatch(node)
      const mod = await extracted(dir)
      const o = outcomeOf(mod, refused, dir)
      expect({ status: o.status, code: o.code }).toEqual({ status: "refused", code: "TSL-E502" })
      expect(o.detail).toMatch(deadZone(later))
      if (via !== undefined) expect(o.detail).toContain(`reached through \`${via}\``)
      const translation = translate([mod])
      const text = translation.files[translation.modules.get(`${dir}/input.ts`)!.file]!
      expect(text).toContain(`-- TSL-E502: constant ${refused}:`)
      expect(defLines(text).has(refused)).toBe(false)
      // The later function itself, and the rest of the module, stay emitted.
      expect([...translation.declarations.values()].filter((d) => d.kind !== "type" && !d.id.endsWith(`#${refused}`)).filter((d) => d.status !== "emitted").map((d) => d.id)).toEqual([])
    })
  }

  it("the same shapes with a `function` declaration instead of the `const` are hoisted: Node loads them, and they are not a dead-zone hit", async () => {
    const dir = `${DIR}/dead-function-ok`
    expect((await nodeLoad(dir)).status).toBe(0)
    const translation = translate([await extracted(dir)])
    expect([...translation.declarations.values()].filter((d) => d.kind !== "type").map((d) => `${d.id.slice(d.id.indexOf("#") + 1)}:${d.status}`).sort()).toEqual(
      ["AFTER:emitted", "FROM_EARLY:emitted", "FROM_HOISTED:emitted", "STORED:emitted", "VIA_HOISTED_RETURN:emitted", "earlyArrow:emitted", "hoisted:emitted", "laterArrow:emitted", "pickHoisted:emitted"],
    )
  })

  it("control: what Node loads (a hoisted function read above its place, an arrow declared first, a stored lambda) is emitted, and real Lean computes Node's values", { timeout: 900000 }, async () => {
    const dir = `${DIR}/dead-function-ok`
    const mod = await extracted(dir)
    const exports = (await import(pathToFileURL(join(REPO, dir, "input.ts")).href)) as Record<string, unknown>
    const list = (name: string): string => `-- ${name} — Node: ${JSON.stringify(exports[name])}\n#guard decide (${name} = [${(exports[name] as number[]).map(num).join(", ")}])`
    const guards = [list("FROM_HOISTED"), list("VIA_HOISTED_RETURN"), list("FROM_EARLY"), `-- AFTER — Node: ${JSON.stringify(exports["AFTER"])}\n#guard decide (AFTER = ${num(exports["AFTER"] as number)})`]
    const result = await lean(program(mod, guards))
    expect(result.output.split("\n").filter((l) => l.includes("error")).join("\n")).toBe("")
    expect(result.status).toBe(0)
  })

  it("control: a wrong value is rejected by the same probe", { timeout: 900000 }, async () => {
    const mod = await extracted(`${DIR}/dead-function-ok`)
    const result = await lean(program(mod, ["#guard decide (FROM_HOISTED = [TsLean.JsNum.int 9])"]))
    expect(result.status).not.toBe(0)
  })

  it("coverage limit, pinned: a constant with bindings whose stored lambda names a later arrow is refused by the transitive evaluation rule, though Node loads it (sound, over-cautious: the walk of evaluationBlocker is by reference, not by position)", async () => {
    const dir = `${DIR}/dead-arrow-stored`
    expect((await nodeLoad(dir)).status).toBe(0)
    const o = outcomeOf(await extracted(dir), "C", dir)
    expect({ status: o.status, code: o.code }).toEqual({ status: "refused", code: "TSL-E502" })
    expect(o.detail).toMatch(/it reaches `laterArrow`, declared after it in the module/)
  })

  it("the declaration-order control: the arrow declared BEFORE the constant is read without refusal, and the same arrow declared after is refused (one program, two positions)", async () => {
    const before = outcomeOf(await extracted(`${DIR}/dead-function-ok`), "FROM_EARLY", `${DIR}/dead-function-ok`)
    expect(before.status).toBe("emitted")
    const after = outcomeOf(await extracted(`${DIR}/dead-arrow-argument`), "C", `${DIR}/dead-arrow-argument`)
    expect(after.status).toBe("refused")
  })
})

describe("a constant that calls a module function using a modelled, pure library call is a value (T-OUT-19, C10.16)", () => {
  // A library call with a facade form (`Math.floor`, `reduce`, `filter`, `some`, `sort`, …) is a deterministic function of its
  // operands that the `TsLean` rows model: in a callee it is judged as it already is written directly in the initialiser (the
  // reference run of T-OUT-17 and Lean's `rfl` decide). A call with no model (an opaque external such as `Math.random`, or a
  // library call with no facade form) has no value Lean can compute: the constant is refused and the detail names the call.
  const dir = `${DIR}/library`
  const NAMES = ["H", "T", "E", "S", "NO", "SORTED", "D", "B", "HT", "F"] as const

  it("every constant and function is emitted; the constants that call a library-using function are evaluated in the def", async () => {
    const mod = await extracted(dir)
    const translation = translate([mod])
    expect([...translation.declarations.values()].filter((d) => d.status !== "emitted").map((d) => `${d.id}: ${(d as unknown as Outcome).detail ?? ""}`)).toEqual([])
    const text = translation.files[translation.modules.get(`${dir}/input.ts`)!.file]!
    for (const name of NAMES.filter((n) => n !== "F")) {
      const lines = text.split("\n")
      const at = lines.findIndex((l) => new RegExp(`^def ${name}(?![\\w'])`).test(l))
      expect(at, name).toBeGreaterThanOrEqual(0)
      expect(lines.slice(at, at + 12).join("\n"), name).toContain("(by decide +kernel))")
    }
  })

  it("elaborates in the real Lean compiler and every constant has Node's value", { timeout: 900000 }, async () => {
    const mod = await extracted(dir)
    const exports = (await import(pathToFileURL(join(REPO, dir, "input.ts")).href)) as Record<string, unknown>
    const term = (v: unknown): string => (Array.isArray(v) ? `[${v.map((x) => num(x as number)).join(", ")}]` : num(v as number))
    const guards = NAMES.map((name) => {
      const v = exports[name]
      return `-- ${name} — Node: ${JSON.stringify(v)}\n${typeof v === "boolean" ? `#guard (${name} == ${String(v)})` : `#guard decide (${name} = ${term(v)})`}`
    })
    for (const c of mod.constants) expect((NAMES as readonly string[]).includes(c.name), c.name).toBe(true)
    const result = await lean(program(mod, guards))
    expect(result.output.split("\n").filter((l) => l.includes("error")).join("\n")).toBe("")
    expect(result.status).toBe(0)
  })

  it("control: a wrong value is rejected by the same probe", { timeout: 900000 }, async () => {
    const result = await lean(program(await extracted(dir), [`#guard decide (H = ${num(6)})`]))
    expect(result.status).not.toBe(0)
  })

  it("an unmodelled library call in the callee stays refused TSL-E502, and the detail names it; a run that leaves the model stays T-OUT-17's located refusal", async () => {
    const impure = `${DIR}/library-impure`
    const mod = await extracted(impure)
    const of = (name: string): Outcome => outcomeOf(mod, name, impure)
    for (const [name, detail] of [
      ["ROLL", /calls `roll`, which reaches an external library operation that has no model: `es\/Math#sin`/],
      ["VIA_ROLL", /calls `viaRoll`, which reaches an external library operation that has no model: `es\/Math#sin`/],
      ["DIRECT", /its initialiser calls an external library operation that has no model: `es\/Math#sin`/],
      ["FRAC", /leaves the verified model when the module loads: `Math\.floor\(<a non-integral number>\)`/],
      ["SORTED", /leaves the verified model when the module loads: `sort\(compare\)` of 3 elements/],
      ["DIRECT_SORTED", /leaves the verified model when the module loads: `sort\(compare\)` of 3 elements/],
      // the walk naming the external ends on a cycle (a self-recursive callee, a mutually recursive pair)
      ["RC", /calls `rec`, which reaches an external library operation that has no model: `es\/Math#sin`/],
      ["PP", /calls `pong`, which reaches an external library operation that has no model: `es\/Math#sin`/],
      // a function passed as a value: the external is reached over the value edge, and named
      ["VV", /calls `viaValue`, which reaches an external library operation that has no model: `es\/Math#sin`/],
    ] as const) {
      expect({ name, status: of(name).status, code: of(name).code }).toEqual({ name, status: "refused", code: "TSL-E502" })
      expect(of(name).detail, name).toMatch(detail)
    }
    for (const name of ["roll", "viaRoll", "floorHalf", "sorted"]) expect({ name, status: of(name).status }).toEqual({ name, status: "emitted" })
    // `Date.now()` reads the clock (T-P6-60): `stamp` is emitted over a clock parameter, and the front end refuses `STAMP`
    // (TSL-E214), so it is no translator outcome (the translator's own refusal: `clock-reads.test.ts`)
    expect(of("stamp").status).toBe("emitted")
    expect(of("STAMP")).toBeUndefined()
    // Node loads it: the refusals are coverage (no value Lean can compute, or one the model erases), not a defect of the source.
    expect((await nodeLoad(impure)).status).toBe(0)
  })

  it("a library call with no facade form in the callee is refused, naming the call (the translator's own rule, at its interface)", async () => {
    // The front end gives every catalogued call a form, so the form is erased on the extracted TSIR of `half` here.
    const mod = await extracted(dir)
    const erase = (e: unknown): unknown => (Array.isArray(e) ? e.map(erase) : e !== null && typeof e === "object" ? Object.fromEntries(Object.entries(e).map(([k, v]) => [k, k === "form" ? null : erase(v)])) : e)
    const formless = { ...mod, functions: mod.functions.map((f) => (f.name === "half" ? ({ ...f, body: erase(f.body) } as typeof f) : f)) } as TsirModule
    const o = outcomeOf(formless, "H", dir)
    expect({ status: o.status, code: o.code }).toEqual({ status: "refused", code: "TSL-E502" })
    expect(o.detail).toMatch(/calls `half`, which uses the library call `lib:es\/Math#floor`, which has no facade form/)
    // Two formless calls (`Math.max(a, Math.abs(b))`): the refusal names the first one the walk meets, the outer `max`.
    const twoFormless = { ...mod, functions: mod.functions.map((f) => (f.name === "biggest" ? ({ ...f, body: erase(f.body) } as typeof f) : f)) } as TsirModule
    const b = outcomeOf(twoFormless, "B", dir)
    expect({ status: b.status, code: b.code }).toEqual({ status: "refused", code: "TSL-E502" })
    expect(b.detail).toMatch(/calls `biggest`, which uses the library call `lib:es\/Math#max`, which has no facade form/)
    // Control: the same module with the forms is emitted.
    expect(outcomeOf(mod, "H", dir).status).toBe("emitted")
    expect(outcomeOf(mod, "B", dir).status).toBe("emitted")
  })
})
