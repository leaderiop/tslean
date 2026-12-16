import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { describe, expect, it } from "vitest"
import type { TsirModule } from "@ts-lean/tsir"
import { extractTypeValid } from "../../front/src/extract.ts"
import { DEFAULT_LEAN_ROOT, namespacePrefix as prefixUnder } from "../src/lean-names.ts"
import { translate } from "../src/translation.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"

/** T-P5-03b (EL-COMP-011 rev 1.2 §10): the translator's Effect emission.
 *
 * An Effect computation is a pure term of `TsLean.Lib.Effect.EffM R E A`; a `gen` block is `fun (r : R) => do …` in
 * `JsResult (EffFault E)`. `input.ts` holds the accepted rows: each export runs in Node (`Effect.runSyncExit`) and in
 * the real Lean compiler on the same arguments, and the outcomes agree — a success value, a typed failure
 * (`EffFault.fail`), or a defect (`EffFault.die`). `refused.ts` holds the negative rows: a JavaScript exception in a gen
 * body or a row callback is a defect in Effect, never a typed failure, so every way one could reach the typed channel is
 * refused (TSL-E404 at the front end, TSL-E500 at the translator), and a `sync` thunk that may fail is refused (the
 * model's `sync` cannot fail). The opaque thrower called inside a computation is lifted by `liftJs` (its exception is a
 * `die`), and the Node-vs-Lean rows pin it to Node's `Die`. */

const DIR = "packages/translate/test/fixtures/effect-gen-emission"
const INPUT = `${DIR}/input.ts`
const REFUSED = `${DIR}/refused.ts`
const ROWS_TS = `${DIR}/rows.ts`

type Fn = (...args: unknown[]) => unknown

const num = (v: number): string => `(TsLean.JsNum.int ${v < 0 ? `(${v})` : v})`
const str = (s: string): string => `(TsLean.JsString.ofUnits #[${Array.from({ length: s.length }, (_, k) => s.charCodeAt(k)).join(", ")}])`

async function fixture(): Promise<{
  readonly mod: (path: string) => TsirModule
  readonly status: (path: string, name: string) => { readonly status: string; readonly codes: readonly string[] } | undefined
}> {
  const { program, outcomes } = await extractTypeValid(`${DIR}/tsconfig.json`, { repoRoot: REPO })
  return {
    mod: (path) => program.modules.find((m) => m.path === path) as TsirModule,
    status: (path, name) => {
      const o = outcomes.find((x) => x.decl === `v:${path}#${name}`)
      return o === undefined ? undefined : { status: o.status, codes: o.codes }
    },
  }
}

/** Node's outcome of running an Effect (`Effect.runSyncExit`; the JSON form of a cause spells its `reasons` `failures`): its success value, typed failure or defect. */
type Outcome = { readonly ok: unknown } | { readonly fail: unknown } | { readonly die: unknown }

/** An effect argument of `rows.ts`: its outcome, and its channels when they are not `Fault` / `number`. */
type Src = ({ readonly ok: number } | { readonly fail: unknown } | { readonly die: string }) & { readonly E?: "never" | "string"; readonly A?: "never" }
type Arg = number | Src

interface Row {
  readonly fn: string
  readonly args: readonly number[]
}

const ROWS: readonly Row[] = [
  ...[0, 4, -3].map((n): Row => ({ fn: "doubled", args: [n] })),
  ...[[1, 5], [5, 5], [9, 5]].map((a): Row => ({ fn: "bounded", args: a })),
  ...[2, 0, -1].map((n): Row => ({ fn: "liftedDefect", args: [n] })),
  ...[0, 7].map((n): Row => ({ fn: "mapped", args: [n] })),
  ...[3, -2].map((n): Row => ({ fn: "mappedDefect", args: [n] })),
  ...[[1, 5], [9, 5]].map((a): Row => ({ fn: "chained", args: a })),
  ...[0, 6].map((n): Row => ({ fn: "pureSync", args: [n] })),
]

/** The Lean boolean that the run's outcome is Node's. */
function holds(outcome: Outcome): string {
  const other = "| _ => false"
  if ("ok" in outcome) return `| some (.ok v) => decide (v = ${num(outcome.ok as number)}) ${other}`
  if ("fail" in outcome) {
    const e = outcome.fail as { readonly _tag: string; readonly max: number }
    return `| some (.error (.thrown (.fail e))) => decide (e._tag = ${str(e._tag)} ∧ e.max = ${num(e.max)}) ${other}`
  }
  return `| some (.error (.thrown (.die (.str d)))) => decide (d = ${str(outcome.die as string)}) ${other}`
}

describe("Effect emission (T-P5-03b, EL-COMP-011 §10)", () => {
  it("every accepted computation is emitted, and its run agrees with Node's `Effect.runSyncExit` in the real Lean compiler (success, typed failure, defect)", { timeout: 900000 }, async () => {
    const f = await fixture()
    const mod = f.mod(INPUT)
    const fns = [...new Set(ROWS.map((r) => r.fn))]
    for (const fn of fns) expect({ fn, ...f.status(INPUT, fn) }).toEqual({ fn, status: "extracted", codes: [] })
    const translation = translate([mod])
    for (const fn of fns) expect({ fn, status: translation.declarations.get(`v:${INPUT}#${fn}`)?.status }).toEqual({ fn, status: "emitted" })
    const emitted = moduleText(mod).join("\n")
    // The opaque thrower is lifted (its exception is a defect), in a gen body and in a row callback; a never-throwing
    // callee is applied as it is.
    expect(emitted).toMatch(/TsLean\.Lib\.Effect\.liftJs \(TsLeanCorpus\.Packages\.Translate\.Test\.Fixtures\.EffectGenEmission\.Input\.checked n\)/)
    expect(emitted).toMatch(/TsLean\.Lib\.Effect\.liftJs \(TsLeanCorpus\.Packages\.Translate\.Test\.Fixtures\.EffectGenEmission\.Input\.checked x\)/)
    expect(emitted).not.toMatch(/liftJs \([^)]*\.twice /)
    const generic = (fn: string): boolean => new RegExp(`def ${fn} \\{ε : Type\\}`).test(emitted)
    const { Effect } = (await import("effect")) as unknown as { Effect: { runSyncExit: (e: unknown) => { _tag: string; value?: unknown; cause?: { reasons: readonly { _tag: string; error?: unknown; defect?: unknown }[] } } } }
    const exports = (await import(pathToFileURL(join(REPO, INPUT)).href)) as Record<string, Fn>
    const seen = new Set<string>()
    const guards = ROWS.map((row) => {
      const exit = Effect.runSyncExit((exports[row.fn] as Fn)(...row.args))
      const failure = exit.cause?.reasons[0]
      const outcome: Outcome = exit._tag === "Success" ? { ok: exit.value } : failure?._tag === "Fail" ? { fail: failure.error } : { die: failure?.defect }
      seen.add(Object.keys(outcome)[0]!)
      const call = `${row.fn}${generic(row.fn) ? " (ε := Empty)" : ""} ${row.args.map(num).join(" ")}`
      return `-- Effect.runSyncExit(${row.fn}(${row.args.join(", ")})) — Node: ${JSON.stringify(outcome)}\n#guard (match (${call}).run with | some (.ok eff) => (match (eff ()).run with ${holds(outcome)}) | _ => false)`
    })
    // the rows exercise all three outcomes
    expect([...seen].sort()).toEqual(["die", "fail", "ok"])
    const result = await lean(`${HEADER([mod])}\n${emitted}\nopen ${prefixUnder(INPUT, DEFAULT_LEAN_ROOT)}\n${guards.join("\n")}\n`)
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
  })

  it("the rows catch (and its orElse spelling), catchTag, flatMap into a failure, result, option, all, sync over arithmetic and the port read outside `yield*` agree with Node's `Effect.runSyncExit` in the real Lean compiler", { timeout: 900000 }, async () => {
    // `rows.ts`: twins of the canonical rows of `packages/front/test/fixtures/effect-adapter/rows.ts`, over effect
    // arguments built the same way in Node and in Lean: a success, a typed failure (`Missing`, `Broken`, a string), a defect.
    const f = await fixture()
    const mod = f.mod(ROWS_TS)
    const missing = (key: number): Src => ({ fail: { _tag: "Missing", key } })
    const broken = (code: number): Src => ({ fail: { _tag: "Broken", code } })
    const SOURCES: readonly Src[] = [{ ok: 5 }, missing(-1), broken(101), { die: "unlucky" }]
    const rows: readonly { readonly fn: string; readonly args: readonly Arg[]; readonly svc?: number }[] = [
      ...["catchRow", "catchTagRow", "resultRow", "optionRow"].flatMap((fn) => SOURCES.map((ea) => ({ fn, args: [ea] }))),
      ...SOURCES.flatMap((fst) => [{ ok: 9 }, { die: "second" }].map((snd) => ({ fn: "orElseRow", args: [fst, { ...snd, E: "never" }] as Arg[] }))),
      ...[{ ok: 2 }, { ok: 7 }, { fail: "nope" }, { die: "boom" }].map((ea) => ({ fn: "flatMapFail", args: [{ ...ea, E: "string" }] as Arg[] })),
      ...SOURCES.map((ea) => ({ fn: "flatMapInto", args: [ea, { ...broken(7), A: "never" }] as Arg[] })),
      // `Effect.all` runs left to right and stops at the first failure: with both members failing, the first one's
      // failure is the outcome (a reversed order would report the second's).
      ...[[{ ok: 1 }, { ok: 2 }], [missing(-1), broken(102)], [broken(103), missing(-2)], [{ ok: 1 }, broken(104)], [{ die: "first" }, missing(-3)]].map((pair) => ({ fn: "allRow", args: pair as Arg[] })),
      ...[0, 6].map((n) => ({ fn: "syncRow", args: [n] })),
      ...[-4, 3].map((n) => ({ fn: "neverHanded", args: [n] })),
      // the port read outside `yield*`: `Tag.useSync(f)` and `Tag.use(f)`, the service provided as `{ rate: 3 }`
      ...[0, 4].flatMap((n) => ["scaled", "shifted"].map((fn) => ({ fn, args: [n], svc: 3 }))),
    ]
    const fns = [...new Set(rows.map((r) => r.fn))]
    for (const fn of fns) expect({ fn, ...f.status(ROWS_TS, fn) }).toEqual({ fn, status: "extracted", codes: [] })
    const translation = translate([mod])
    for (const fn of fns) expect({ fn, status: translation.declarations.get(`v:${ROWS_TS}#${fn}`)?.status }).toEqual({ fn, status: "emitted" })
    const emitted = moduleText(mod).join("\n")
    // the orElse spelling and a `never` success: the handler ignores its argument, a failing callback maps by `Empty.elim`
    expect(emitted).toMatch(/def orElseRow [\s\S]*?catchFail fst \(fun \(_ : [\w.]*Union_Fault\) => snd\)/)
    expect(emitted).toMatch(/def catchRow [\s\S]*?TsLean\.Lib\.Effect\.mapM \(fun x => _root_\.Empty\.elim x\)/)
    // `sync` over arithmetic: the thunk's bindings run on each run, inside the effect
    expect(emitted).toMatch(/def syncRow [^\n]*\n\s*do\n\s*return \(\(fun \(_ : Unit\) => do\n\s*let add_\d+ ← TsLean\.JsNum\.add n/)
    const generic = (fn: string): boolean => new RegExp(`def ${fn} \\{ε : Type\\}`).test(emitted)
    const { Effect } = (await import("effect")) as unknown as {
      Effect: {
        runSyncExit: (e: unknown) => { _tag: string; value?: unknown; cause?: { reasons: readonly { _tag: string; error?: unknown; defect?: unknown }[] } }
        provideService: (e: unknown, tag: unknown, impl: unknown) => unknown
      }
    }
    const exports = (await import(pathToFileURL(join(REPO, ROWS_TS)).href)) as Record<string, unknown>
    const { Effect: E } = (await import("effect")) as unknown as { Effect: { succeed: (v: unknown) => unknown; fail: (e: unknown) => unknown; die: (d: unknown) => unknown } }
    /** An effect argument in Node, and the same `EffM Unit E A` in Lean (`E` the `Fault` union unless said). */
    const nodeEffect = (a: Src): unknown => ("ok" in a ? E.succeed(a.ok) : "fail" in a ? E.fail(a.fail) : E.die(a.die))
    const leanFault = (v: unknown): string => {
      if (typeof v === "string") return str(v)
      const o = v as { readonly _tag: string; readonly key?: number; readonly code?: number }
      return o._tag === "Missing" ? `(Union_Fault.Missing { key := ${num(o.key!)} })` : `(Union_Fault.Broken { code := ${num(o.code!)} })`
    }
    const leanEffect = (a: Src): string => {
      const E = a.E === "never" ? "_root_.Empty" : a.E === "string" ? "TsLean.JsString" : "Union_Fault"
      const A = a.A === "never" ? "_root_.Empty" : "TsLean.JsNum"
      const term = "ok" in a ? `TsLean.Lib.Effect.succeed ${num(a.ok)}` : "fail" in a ? `TsLean.Lib.Effect.fail ${leanFault(a.fail)}` : `TsLean.Lib.Effect.die (.str ${str(a.die)})`
      return `(${term} : TsLean.Lib.Effect.EffM Unit ${E} ${A})`
    }
    let fresh = 0
    /** The Lean boolean that `x` is the JavaScript value `v` (a number, a string, a pair, a `Fault`, a `Result`, an `Option`). */
    const check = (v: unknown, x: string): string => {
      const y = `y${fresh++}`
      const z = `z${fresh++}`
      if (typeof v === "number") return `decide (${x} = ${num(v)})`
      if (typeof v === "string") return `decide (${x} = ${str(v)})`
      if (Array.isArray(v)) return `(match ${x} with | (${y}, ${z}) => ${check(v[0], y)} && ${check(v[1], z)})`
      const o = v as { readonly _tag: string; readonly [k: string]: unknown }
      switch (o._tag) {
        case "Missing":
          return `(match ${x} with | .Missing ${y} => ${check(o["key"], `${y}.key`)} | _ => false)`
        case "Broken":
          return `(match ${x} with | .Broken ${y} => ${check(o["code"], `${y}.code`)} | _ => false)`
        case "Success":
          return `(match ${x} with | .right ${y} => ${check(o["success"], y)} | _ => false)`
        case "Failure":
          return `(match ${x} with | .left ${y} => ${check(o["failure"], y)} | _ => false)`
        case "Some":
          return `(match ${x} with | some ${y} => ${check(o["value"], y)} | none => false)`
        case "None":
          return `(match ${x} with | none => true | some _ => false)`
        default:
          throw new Error(`no Lean check for ${JSON.stringify(v)}`)
      }
    }
    const seen = new Set<string>()
    const guards = rows.map((row) => {
      const built = (exports[row.fn] as Fn)(...row.args.map((a) => (typeof a === "number" ? a : nodeEffect(a))))
      const exit = Effect.runSyncExit(row.svc === undefined ? built : Effect.provideService(built, exports["RatesTag"], { rate: row.svc }))
      const failure = exit.cause?.reasons[0]
      const outcome: Outcome = exit._tag === "Success" ? { ok: exit.value } : failure?._tag === "Fail" ? { fail: failure.error } : { die: failure?.defect }
      seen.add(Object.keys(outcome)[0]!)
      const holds =
        "ok" in outcome
          ? `| some (.ok v) => ${check(outcome.ok, "v")}`
          : "fail" in outcome
          ? `| some (.error (.thrown (.fail e))) => ${check(outcome.fail, "e")}`
          : `| some (.error (.thrown (.die (.str d)))) => decide (d = ${str(outcome.die as string)})`
      const call = `${row.fn}${generic(row.fn) ? " (ε := Empty)" : ""} ${row.args.map((a) => (typeof a === "number" ? num(a) : leanEffect(a))).join(" ")}`
      const svc = row.svc === undefined ? "()" : `{ «app/Rates» := { rate := ${num(row.svc)} } }`
      return `-- Effect.runSyncExit(${row.fn}(${row.args.map((a) => JSON.stringify(a)).join(", ")})) — Node: ${JSON.stringify(outcome)}\n#guard (match (${call}).run with | some (.ok eff) => (match (eff ${svc}).run with ${holds} | _ => false) | _ => false)`
    })
    expect([...seen].sort()).toEqual(["die", "fail", "ok"])
    const result = await lean(`${HEADER([mod])}\n${emitted}\nopen ${prefixUnder(ROWS_TS, DEFAULT_LEAN_ROOT)}\n${guards.join("\n")}\n`, { name: "EffectRowsProbe" })
    expect(result.output).not.toContain("error")
    expect(result.status).toBe(0)
  })

  it("never routes a JavaScript exception to the typed failure: throw/try in a gen body, a throwing callback, a declared thrower, a function value and a failing `sync` thunk are refused, located", async () => {
    const f = await fixture()
    // the front end refuses `throw` and `try` inside a gen body (TSL-E404, EL-COMP-008)
    for (const fn of ["throwInGen", "tryInGen"]) expect({ fn, ...f.status(REFUSED, fn) }).toEqual({ fn, status: "refused", codes: ["TSL-E404"] })
    const translation = translate([f.mod(REFUSED)])
    const refusal = (fn: string): { readonly status?: string; readonly code?: string; readonly detail?: string; readonly span?: { readonly line: number } } =>
      (translation.declarations.get(`v:${REFUSED}#${fn}`) ?? {}) as never
    const expected: Readonly<Record<string, RegExp>> = {
      // `sync` cannot fail in the model: the thunk calls a thrower
      throwingSync: /^the thunk of `Effect\.sync` may fail \(it calls a function that throws\): .* must be a pure, total term \(EL-COMP-011 §4 `sync`\)$/,
      // a throw in a row callback: only an expression-bodied callback is emitted
      throwInCallback: /^`Effect\.map` whose callback is not an arrow of at most one parameter with an expression body has no emission/,
      // a declared thrower: its exception would be a defect, whose channel carries an untyped value
      declaredThrower: /^a call of `v:.*refused\.ts#strict`, which throws a declared type, inside an Effect computation has no emission/,
      // a function value: its exception could not be routed to the defect channel
      functionValue: /^a call of the function value `l:f` inside an Effect computation has no emission/,
      // an external (an ES call no form models): its exception could not be routed to the defect channel
      externalInGen: /^the external call `x:es\/Math#hypot` inside an Effect computation has no emission: its exception could not be routed to the defect channel/,
      // a variant record into the union channel of `Effect.fail`: no flow site converts a library call's argument (v0)
      failVariant: /^the argument of `Effect\.fail` is a `[\w.]*Record_FaultMissing` where its channel is `[\w.]*Union_Fault`: a value conversion into the channel has no emission in v0/,
      // a `catchTag` handler over a union of interfaces takes the interface, not the variant record (v0)
      // a port operation inside a `sync` thunk is lifted by `liftJs`: the thunk may fail
      syncPort: /^the thunk of `Effect\.sync` may fail \(it calls a function that throws\)/,
      catchTagNamed: /^the handler of `Effect\.catchTag` takes `[\w.]*Record_Missing`, not the `Missing` variant's record: no emission in v0/,
    }
    for (const [fn, detail] of Object.entries(expected)) {
      const r = refusal(fn)
      expect({ fn, status: r.status, code: r.code }).toEqual({ fn, status: "refused", code: "TSL-E500" })
      expect(r.detail, fn).toMatch(detail)
      expect(r.span?.line, fn).toBeGreaterThan(0)
    }
    // the front end keeps one success type for `catch` (TSL-E405), so a handler of another success type never reaches
    // the translator (`effect.ts#atSuccess` refuses it there too)
    // (a protected effect that never succeeds, under a handler that does, too)
    for (const fn of ["catchWidens", "recoverNever", "catchTagNever"]) expect({ fn, ...f.status(REFUSED, fn) }).toEqual({ fn, status: "refused", codes: ["TSL-E405"] })
    // the plain functions of the module are still emitted; none of the refused rows is
    expect(translation.declarations.get(`v:${REFUSED}#strict`)?.status).toBe("emitted")
    const emitted = moduleText(f.mod(REFUSED)).join("\n")
    for (const fn of [...Object.keys(expected), "throwInGen", "tryInGen"]) expect(emitted, fn).not.toMatch(new RegExp(`def ${fn} `))
    // Node agrees that each is a defect, never a typed failure
    const { Effect } = (await import("effect")) as unknown as { Effect: { runSyncExit: (e: unknown) => { _tag: string; cause?: { reasons: readonly { _tag: string }[] } } } }
    const exports = (await import(pathToFileURL(join(REPO, REFUSED)).href)) as Record<string, Fn>
    for (const fn of ["throwingSync", "throwInGen", "throwInCallback"]) {
      const exit = Effect.runSyncExit((exports[fn] as Fn)(-1))
      expect({ fn, tag: exit._tag, reason: exit.cause?.reasons[0]?._tag }).toEqual({ fn, tag: "Failure", reason: "Die" })
    }
  })
  it("refuses a call of a backward function (one that writes its parameter) inside an Effect computation, located", async () => {
    // The front end does not admit a function that writes its parameter yet (T-OUT-03, `backward-mode.test.ts`): the test
    // marks `readBox` as writing its uniquely owned parameter, the facts the front end will produce, so its call inside
    // the gen body of `backwardInGen` is a backward call. Its written-back parameter cannot ride the effect's channels.
    const f = await fixture()
    const mod = structuredClone(f.mod(REFUSED)) as unknown as { functions: { name: string; params: { id: string }[]; effects: { mutatesParams: string[] }; ownership?: { ownedLocals: string[]; escapingLocals: string[] } }[] }
    const readBox = mod.functions.find((fn) => fn.name === "readBox")!
    const b = readBox.params[0]!.id
    readBox.effects = { ...readBox.effects, mutatesParams: [b] }
    readBox.ownership = { ...(readBox.ownership ?? { escapingLocals: [] }), ownedLocals: [b], escapingLocals: readBox.ownership?.escapingLocals ?? [] }
    const translation = translate([mod as unknown as TsirModule])
    expect(translation.declarations.get(`v:${REFUSED}#readBox`)).toMatchObject({ status: "emitted", backward: { mutated: [b] } })
    const r = translation.declarations.get(`v:${REFUSED}#backwardInGen`) as { readonly status?: string; readonly code?: string; readonly detail?: string; readonly span?: { readonly line: number } }
    expect({ status: r.status, code: r.code }).toEqual({ status: "refused", code: "TSL-E500" })
    expect(r.detail).toMatch(/^a call of the backward function `v:.*refused\.ts#readBox` inside an Effect computation has no emission/)
    expect(r.span?.line).toBeGreaterThan(0)
    // unmarked, the same call is a forward one and is emitted
    expect(translate([f.mod(REFUSED)]).declarations.get(`v:${REFUSED}#backwardInGen`)?.status).toBe("emitted")
  })
})
