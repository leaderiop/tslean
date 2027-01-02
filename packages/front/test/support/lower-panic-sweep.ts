import { appendFileSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterAll, expect, it } from "vitest"
import { extractProgram } from "../../src/extract.ts"
import { LibraryRegistry, discoverAreaEntries, type LibraryModelEntry } from "../../src/registry/index.ts"
import { extractProgram as extractKeepingEffects } from "../../src/lower/module.ts"
import { probeNativeReads } from "../../src/tsapi.ts"
import { memoInTests } from "./extract-cache.ts"
import { closeKeptChecker, onKeptChecker } from "./kept-checker.ts"
import { ofPlaces } from "./whole-stack.ts"

/** The contained-panic sweep, shared by its test files (`SHARDS` below, T-P6-119).
 *
 * A contained native checker panic must never turn a refusal, a recorded capture or
 * a lowered fragment into something else that is accepted (T-CHK-04). The adapter
 * contains every native read (`contain` in `tsapi.ts`); `probeNativeReads` makes one of
 * them throw, and for every declaration of a fixture the faulted result must be either
 * refused (loud: `TSL-E241` or another refusal) or have a lowered fragment (its
 * functions, constants and types, and the externals they name) byte-identical to the
 * unfaulted one. A panic may refuse more; it may never accept something else.
 *
 * Three guards, none keyed to a call count:
 *  1. the panic positions are keyed to the code that asked: an unfaulted run records,
 *     for every contained read, the adapter query and the two nearest frames outside
 *     `tsapi.ts`; for each asking line the sweep faults its first read with a panic that
 *     recurs for every later read of that line, and its last read once. Unrelated work
 *     that shifts call counts changes nothing;
 *  2. a source scan: every adapter read in `packages/front/src` is inside `certain(...)`
 *     (or is listed in `BARE` with the reason), so removing one `certain` fails loudly
 *     whether or not a fixture panics there;
 *  3. every such read and every `certain` is reached by some fixture (or is listed in
 *     `UNREACHED` with the reason), so a refactor or a fixture that stops reaching a read
 *     fails loudly.
 *
 * T-CHK-13 added:
 *  4. an extraction that THROWS is a failed entry (`entryFailures`), no longer an accepted "loud" outcome: a contained panic refuses
 *     one declaration (`TSL-E241`, or `TSL-E218` for the infinite literal) and the project survives, in the type collection
 *     (`collectTypeDecls`), the service-port table and the trust analysis (`module-init.ts`) alike;
 *  5. the named kills (`NAMED_KILLS`): the wraps the sampled picks miss, each run as one fault at a stated read of its line;
 *  6. the 17 survivors of the bounded sweep, each with a fixture or a proof (`SURVIVORS`).
 *
 * THE EXHAUSTIVE GATE (manual; the repo has no nightly job yet, T-P4-08). The default run samples two panics per asking line, so a
 * wrap that only one read of a hot line exposes is pinned by the source scan and by `NAMED_KILLS`, not by sampling. Any change to
 * `certain`, to `contain` in `tsapi.ts`, to a fixture of this sweep or to the lines the sweep keys must be reviewed with the
 * exhaustive run, which faults EVERY read of the two panic fixture families (one-shot and recurring):
 *
 *   PANIC_STATIC=0 PANIC_SAMPLES=100000 PANIC_FIXTURES=panic,panic-packages pnpm vitest run packages/front/test/lower-panic
 *
 * (`PANIC_STATIC=0` is required: with a restricted `PANIC_FIXTURES` the "every contained read ... is reached" scan cannot hold, and the
 * normal suite runs both scans.) One process for all of it is slow and long-lived: sharded by query it is the same work in pieces that
 * can be re-run, one `PANIC_QUERIES="<query>"` run per adapter query of the sweep (`aliasSymbol`, `symbolAt`, `typeAt`, ..., `?`, the
 * three `get ... [as ...]` getters), each with the three variables above.
 *
 * Measured by the T-CHK-13 reviewer (2026-10-10, branch HEAD `55ad65db`, 36 query shards run one after the other, every sweep test
 * passed): 2067 s (34.5 min) wall, load average 3.5 to 12.6 over the run (other agents' suites running); the slowest shards `typeAt`
 * 437 s, `symbolAt` 202 s, `?` 120 s. The unsharded single process was killed twice from outside (after about 23 and 65 minutes, no
 * failure in its log), so it is not the recommended form. Record the wall time and the load average in the handoff of the change under
 * review.
 *
 * A wrap census (`certain(() => X)` -> `(X)`, one at a time) is
 * run with `PANIC_SITE=src/<file>:<line> PANIC_STATIC=0` (the shipped picks restricted to the wrap), `PANIC_BY_CALLER=1` (first,
 * last and evenly spaced reads of every asking line and its caller; minutes per wrap) and, for a wrap that survives both,
 * `PANIC_SITE_ALL=1 PANIC_SAMPLES=100000` (every read of the line; up to an hour for a hot line).
 *
 * Environment (census and deep runs): `PANIC_SAMPLES=100000` faults every read (one-shot
 * and recurring); `PANIC_FIXTURES=a,b`, `PANIC_QUERIES=q1;q2` and `PANIC_SITE=file:line`
 * (with `PANIC_SITE_ALL=1` for every read of the line) narrow a run; `PANIC_STATIC=0`
 * skips the two source scans, so a mutation is judged by fault injection alone. */
export const root = decodeURIComponent(new URL("../../../..", import.meta.url).pathname.replace(/\/$/, ""))
/** The default registry, every function of `tsl-shapes` declared deterministic: extraction refuses a caller of a package
 * function whose result nothing fixes (T-P6-89), and a refused caller would hide a lost read of the external's record. */
class ShapesRegistry extends LibraryRegistry {
  override get(id: LibraryModelEntry["id"]): LibraryModelEntry | undefined {
    return super.get(id) ?? (id.startsWith("pkg:tsl-shapes/") ? { id, kind: "fn", status: "opaque", deterministic: true } : undefined)
  }
}
/** The panic fixture first (it holds the refusals the property is built around); the others reach the
 * contained reads it does not. A key already swept in an earlier fixture is not swept again. */
export interface Target {
  /** A directory under `fixtures/` (or, with `package`, a project materialized in a temporary directory). */
  readonly fixture: string
  /** `panic-packages/rest`: the project is copied to a temporary directory with `package` installed as `node_modules/tsl-shapes`, so its declaration file is a real package (`externalParameters` reads package shapes only). */
  readonly package?: string
  /** `onlyModule`: the project opens whole and one module is lowered (a census worker). */
  readonly only?: string
  /** The fixture is lowered with the test-only `keepEffectComputations` option, so the Effect adapter's lowered fragments are compared, not withheld (TSL-E400). */
  readonly keepEffects?: boolean
  /** The asking lines this target sweeps stay unswept for the targets after it: it adds panic positions and takes none away. */
  readonly additive?: boolean
}
export const FIXTURES: readonly Target[] = [
  // T-P6-102: record classes and their callers, first so that the type collection's reads are swept on a class. Additive: the
  // lines a small fixture reaches are swept again on the richer declarations of the targets below.
  { fixture: "panic-classes", additive: true },
  { fixture: "panic" },
  { fixture: "panic", only: "packages/front/test/fixtures/panic/state.ts" },
  { fixture: "panic-packages" },
  // T-CHK-13 (T-CHK-18 amendment): an empty tuple rest and a union-of-tuples rest on an external, in a package materialized in a temporary directory.
  { fixture: "panic-packages", package: "rest" },
  // T-FLOW-22: a package callee whose parameters are constrained, unconstrained and circularly constrained type parameters, so a lost `declaredSignature`, `baseConstraint` or `declaresConstraint` read is never accepted.
  // T-FLOW-29: and package callees whose parameters MENTION one (`ReadonlyArray<T>`, `Box<T>`, `() => T`, `T | U`, `ReadonlyMap<string, T>`, `{ [k: string]: T }`), so a lost `typeArgumentsOf` or `mentionsTypeParameter` read, or one of the declared reading's walk, is never accepted.
  { fixture: "generic-constraint", package: "package" },
  // T-CHK-13: the type collection and the service-port table (a port the checker cannot read is refused alone).
  { fixture: "panic-collect" },
  // T-CHK-13: inputs built against the survivors of the bounded sweep (the SURVIVORS table below).
  { fixture: "panic-survivors" },
  ...["checker-string-fidelity", "literal-node-text", "expr", "hardening", "types", "module-statements"].map((fixture) => ({ fixture })),
  // T-P6-321: what the analysis of module state asks beside code the model does not run.
  { fixture: "panic-module-state" },
  // The same beside a read by a key that can be any string, which refuses the state by itself (T-P6-461).
  { fixture: "panic-module-state-any-code" },
  // T-CHK-05: the monomorphization planner (generic calls, imported generics, recursion) and the Effect adapter (ports, data classes, rows, refusals).
  { fixture: "mono" },
  // T-CHK-14: type parameter defaults (a default used, a dependent default, inference beating a default), so a faulted mono read that leaves a parameter unconstrained is never filled by a default.
  { fixture: "mono-defaults" },
  // T-CHK-14: counter-fixtures for the mono wraps a lost read could turn into an accepted instance (conflicting candidates, a generic that mentions its parameter nowhere).
  // Additive: its self-call with a conditional type (T-P6-327) asks at lines that are swept on `conditional-types` too.
  { fixture: "mono-faults", additive: true },
  // T-CHK-43: inference from the call's resolved signature (a union-of-records argument, shared union members, widened and kept literals, the occurrence rule on a callback).
  { fixture: "mono-inference" },
  { fixture: "effect-adapter", keepEffects: true },
  // T-P5-05: the async adapter (awaited calls, Promise.all, the awaited result and contextual types, the scheduling and shared-state refusals).
  { fixture: "adapter-async" },
  // T-P6-27: ADR-EL-006 clause (e) with both flags off (the use of an unchecked index read, the optional properties of a key-presence operand).
  { fixture: "flag-dependent-types" },
  { fixture: "panic-element-in-a-literal" },
  // T-P6-23: a literal-union-keyed read of a `const` object literal (the key type's members), accepted and refused, so a lost read of a
  // member never turns a refusal into a match nor drops an arm.
  { fixture: "literal-union-keyed-record-access" },
  { fixture: "literal-union-keyed-record-access/refused" },
  // T-P6-461: what the search for Function behind keys that nobody knows asks.
  { fixture: "panic-function-key" },
  // T-P6-498: what the look for calls in sight asks, of a package's values too.
  { fixture: "panic-visible-calls", package: "package" },
  // T-P0-45: inspected `unknown` values (typeof, Array.isArray, nil tests, Object.hasOwn/keys/values, callbacks over
  // their elements, the refused passthroughs), so a lost read never admits an uninspected use.
  { fixture: "unknown-inspection" },
  // T-P0-79: an explicit stack of holder records (an anonymous record's `unknown` slot) read back into inspections, a
  // `for…of` over a narrowed `unknown` field and over `Object.values` of it, the taking `pop`, and holders that stay
  // refused, so a lost read never admits a stored `unknown` value; and (T-P6-173) an element of `unknown[]` and a tuple member
  // narrowed by `Array.isArray` in place.
  { fixture: "unknown-holder-panic" },
  // T-P5-09: `JSON.parse` typed at its call site (the guarded `unknown` sites, the ASSUMED cast targets and their refusals), so a
  // lost read of the cast's type or of the call's parent never types the call where the `any` must stay refused.
  { fixture: "adapter-json" },
  // T-P6-31: parameters with default values (declarations, lambdas, a method; the refused forms), so a lost read of the
  // function's signature or of a parameter's type at its position never admits a default the model cannot test.
  { fixture: "default-parameter-values" },
  // T-P6-07: regular-expression literals and their call forms (fresh, `const`, imported and refused receivers, the
  // `:regexp` string forms, TSL-E247 patterns, member reads), so a lost read of a receiver's declaration never admits a
  // `RegExp.test` whose `lastIndex` may be observed, and a lost type symbol never maps a user `RegExp` to the engine.
  { fixture: "regex-literal" },
  // T-P6-06: class heritage (a base of another module through an import, a chain, `implements`, the error classes and their
  // `new`, the refused bases), so a lost read of an `extends` target or of a forwarded argument never admits a class whose
  // base or constructor the model does not hold.
  { fixture: "class-heritage" },
  // T-P6-09: class member kinds (constructors and their refusals, get accessors read through `this`, a fresh instance and a
  // value, static calls through the class's name and through other values), so a lost read of `this`'s enclosing member, of a
  // `const`'s initialiser or of a static method's class never admits a call the class does not make.
  { fixture: "class-member-kinds" },
  // T-P6-15: conditional types (resolved by the checker at a concrete use; a generic function's conditional parameters and
  // result resolved through the resolved signatures of its instance's call sites; the deferred and ambiguous refusals), so a
  // lost read of a call's signature never resolves a conditional the checker did not answer.
  { fixture: "conditional-types" },
  // T-P6-16: type parameters in instantiated bodies (a field, a union member, a function type's parameter, an instance's body) and the
  // TSL-E111 refusals that name an unbound parameter and its generic, and a substitution type mapped through its base, so a lost read of the parameter's declaration
  // or of its owner never maps an unbound parameter.
  { fixture: "type-parameters-in-bodies" },
  // T-P6-71: nominal brands on a string (Effect `Brand.Brand`, `Schema.brand`, a unique-symbol key) and the intersections that stay
  // TSL-E108 (a string or extra key, a call or index signature, a local interface spelled like Effect's), so a lost read of a
  // brand member's origin, signatures or key never admits a non-brand intersection as `str`.
  { fixture: "branded-string-intersection" },
  // T-P6-65: substitution types (`NoInfer<T>`) in a formal the monomorphizer unifies, so a lost read of a substitution's base never
  // binds a type parameter to another type.
  { fixture: "substitution-base" },
  // T-P6-85: overload sets lowered from their implementation and the refused ones, so a lost read of a signature, of its result or
  // of a parameter's type never admits a set whose implementation does not state what an overload claims.
  { fixture: "overloaded-functions" },
  { fixture: "overloaded-functions/refused" },
  // T-P6-413: recursive types of other modules by each way of importing them, so a lost read of an import or of a name refuses the use
  // and never gives it another type.
  { fixture: "other-modules" },
  // T-P6-334: calls that take their type from a callback whose result has no type of its own, so a lost read of the place, of the
  // signature or of a member never types the call.
  { fixture: "callback-place" },
  // T-P6-407: a `let` that is written again, by its name and by a shorthand of a pattern, so a lost read never gives it a known value.
  { fixture: "panic-written-values" },
  // T-P6-426: spreads whose operand takes its type from the place, so a lost read of the holder or of the rest parameter types none.
  { fixture: "operand-of-a-spread" },
  // T-P6-544: a call of a library function that an overload of the program types, by a name and by a key of `Math`.
  { fixture: "library-signature" },
  // T-P6-592: type predicates, proved and not, and function values that have theirs by their type alone, so a lost read never takes an entry away.
  { fixture: "panic-predicates" },
  // T-P6-490: writes to built-ins, by a name, through a value of each kind of type and from a package, so a lost read never hides one.
  { fixture: "panic-changed-built-in", package: "given" },
  // T-P6-830: built-ins that Node 22 lacks, by a key, in a pattern and behind a type parameter, so a lost read never accepts one.
  { fixture: "panic-node-lacks" },
  // T-P6-609: the ways in which code gets the exports object of a CommonJS file, so a lost read never leaves an export that is written.
  { fixture: "panic-exports-object" },
  // T-P6-521: what the search for code that nobody read asks.
  { fixture: "panic-unread-code" },
  // T-P6-669: an overload set whose signature has no name, used, and one that is refused, so a lost read of the declarations of the name lets no use through.
  { fixture: "panic-nameless-signature" },
  // T-P6-265: `f?: T`, `T & {}` and `NoInfer<T>` in instances of generic functions, so a lost read of what `T` is bound to never drops one of its nils.
  { fixture: "nonnull-type-parameter" },
  // T-P6-323: `let x;` typed by its uses, and `new Map()` by its place, so a lost read of one use never gives a narrower type.
  { fixture: "false-any" },
  // T-P6-288: constants that hold a schema of Effect, each beside one whose making runs code of the program, so a lost read never hides that code.
  { fixture: "panic-schema-wiring" },
  // T-P6-802: the same for a schema that Effect may refuse to make.
  { fixture: "panic-schema-load" },
  // T-P6-811: members that are no field of a record (a getter, a private one, one keyed by a symbol), so a lost read of a member's declarations or of the
  // text of its type never makes a field of one.
  { fixture: "panic-no-field" },
  // T-P6-487: callbacks that give back an `any` in each place of a type, so a lost read on the way to it never accepts the call.
  { fixture: "panic-any-given-back" },
  // T-P6-825: a `Match` of effect by tag and over literals, and three that are refused, so a lost read never gives a value another arm.
  { fixture: "panic-match" },
]
export const nameOf = (target: Target): string => `${target.fixture}${target.package === undefined ? "" : `/${target.package}`}${target.only === undefined ? "" : `[${target.only.split("/").pop()}]`}`
const tsconfigOf = (fixture: string): string => `packages/front/test/fixtures/${fixture}/tsconfig.json`
/** The projects materialized in a temporary directory, by target name (removed when the run ends). */
const materialized = new Map<string, string>()
function projectOf(target: Target): { readonly tsconfig: string; readonly repoRoot: string } {
  if (target.package === undefined) return { tsconfig: tsconfigOf(target.fixture), repoRoot: root }
  const name = nameOf(target)
  let dir = materialized.get(name)
  if (dir === undefined) {
    dir = materialize(target, tmpdir())
    materialized.set(name, dir)
  }
  return { tsconfig: join(dir, "tsconfig.json"), repoRoot: dir }
}
/** Writes the project of a `package` target to a new directory of `parent`. It has a package.json of its own: without one, the nearest
 * package.json above the directory says whether `input.ts` is an ES module, and a CommonJS file is asked more. */
export function materialize(target: Target, parent: string): string {
  const source = `${root}/packages/front/test/fixtures/${target.fixture}/${target.package}`
  const dir = mkdtempSync(join(parent, "tsl-panic-"))
  mkdirSync(join(dir, "node_modules/tsl-shapes"), { recursive: true })
  writeFileSync(join(dir, "package.json"), JSON.stringify({ type: "module" }))
  writeFileSync(join(dir, "node_modules/tsl-shapes/package.json"), JSON.stringify({ name: "tsl-shapes", version: "1.0.0", types: "index.d.ts", main: "index.js" }))
  writeFileSync(join(dir, "node_modules/tsl-shapes/index.d.ts"), readFileSync(`${source}/index.d.ts`, "utf8"))
  for (const file of ["input.ts", "tsconfig.json"]) writeFileSync(join(dir, file), readFileSync(`${source}/${file}`, "utf8"))
  return dir
}

export interface Run {
  readonly outcomes: Readonly<Record<string, string>>
  /** id -> serialized item, for functions, constants and types of every module. */
  readonly items: ReadonlyMap<string, string>
  readonly externals: ReadonlyMap<string, string>
  readonly program: string
  readonly calls: number
  /** The key of each contained read, when traced. */
  readonly keys: readonly string[]
  /** The extraction itself threw: every declaration of every module is lost (a failure of the sweep, T-CHK-13). */
  readonly threw: boolean
  readonly error?: string
}

const FRAME = /^\s*at (?:(.*?) \()?(.*?):(\d+):\d+\)?$/

/** V8's stack formatting hook, which the test runner sets to map a stack to source positions (undeclared without Node's types). */
export const stackFormat = Error as unknown as { prepareStackTrace: unknown }

/** The key of each distinct stack a read was made from. */
const keyByStack = new Map<string, string>()
/** `<adapter query> @ <consumer frame> < <its caller>` for the read running now, from the 10 nearest frames, this function's own first. */
function keyOfCurrentRead(cached: boolean): string {
  if (!cached || stackFormat.prepareStackTrace === undefined) return keyOfStack(new Error().stack ?? "")
  return ofPlaces(keyByStack, 10, keyOfStack)
}

const queryByStack = new Map<string, string>()
/** The adapter query of the read running now: this function, the probe, `contain` and the query are the 4 nearest frames. */
const queryOfCurrentRead = (): string => ofPlaces(queryByStack, 4, (stack) => queryOf(keyOfStack(stack)))
const queryOf = (key: string): string => key.split(" @ ")[0]!

/** The files of the sweep itself, whose frames are never the code that asked. */
const OWN_FILE = /\/test\/(?:support\/)?lower-panic[\w-]*\.ts$/

function keyOfStack(stack: string): string {
  const frames = stack.split("\n").slice(1)
  const own: string[] = []
  const outside: string[] = []
  for (const line of frames) {
    const m = FRAME.exec(line)
    if (m === null) continue
    const file = m[2]!
    if (OWN_FILE.test(file)) continue
    const short = file.replace(/^.*\/packages\/front\//, "")
    if (file.endsWith("/src/tsapi.ts")) {
      // Stryker's instrumented adapter names some methods `stryMutAct_9fa48.<query>` in the stack (T-P2-102's dry-run test ids
      // carry it): the query is the same read, and SWEEP names it without the prefix (T-P2-121).
      own.push((m[1] ?? "?").replace(/^(Object|CheckerAdapter)\./, "").replace(/^stryMutAct_\w+\./, ""))
      continue
    }
    if (short.startsWith("node_modules") || file.includes("node_modules")) continue
    if (outside.length < 2) outside.push(`${short}:${m[3]}`)
  }
  // own[0] is `contain`; own[1] is the adapter query (or the deferred fact decode).
  return `${own[1] ?? own[0] ?? "?"} @ ${outside.join(" < ")}`
}

/** The adapter query and the code that asked, without the caller of that code (a recursion reaches the same line by different callers). */
const siteOf = (key: string): string => key.split(" < ")[0]!

/** One extraction of a target, with a panic injected at read `at`. T-P6-383: the runs of a worker share one checker process
 * (`kept-checker.ts`); `checker` `"own"` gives this one a process of its own. */
export async function run(target: Target, at: number | undefined, trace: boolean | "uncached" = false, sticky = false, checker: "kept" | "own" = "kept", fault: "panic" | "none" = "panic"): Promise<Run> {
  let calls = 0
  let stuck: string | undefined
  const keys: string[] = []
  // The key is read from the 10 innermost frames: a helper between the probe and `keyOfCurrentRead` would hide one of them.
  const cached = trace !== "uncached"
  try {
    probeNativeReads(
      at === undefined && trace === false
        ? undefined
        : () => {
            const index = calls++
            const key = trace === false ? undefined : keyOfCurrentRead(cached)
            if (key !== undefined) keys.push(key)
            if (index === at) {
              // A sticky fault is a native panic that recurs: every later read of this query from this code throws too.
              if (sticky) stuck = siteOf(key ?? keyOfCurrentRead(cached))
              if (fault === "none") return "none"
              throw new Error("injected checker panic")
            }
            // The query first: a short stack answers for most reads.
            if (stuck !== undefined && (!cached || queryOfCurrentRead() === queryOf(stuck)) && siteOf(key ?? keyOfCurrentRead(cached)) === stuck) {
              if (fault === "none") return "none"
              throw new Error("injected checker panic (recurring)")
            }
            return undefined
          },
    )
    const project = projectOf(target)
    const options = { repoRoot: project.repoRoot, ...(target.package === undefined ? {} : { registry: new ShapesRegistry(await discoverAreaEntries()) }), ...(target.only === undefined ? {} : { onlyModule: target.only }) }
    const extract = () => (target.keepEffects === true ? extractKeepingEffects(project.tsconfig, { ...options, keepEffectComputations: true }) : extractProgram(project.tsconfig, options))
    const result = await (checker === "kept" ? onKeptChecker(extract) : extract())
    const items = new Map<string, string>()
    const externals = new Map<string, string>()
    for (const m of result.program.modules) {
      for (const item of [...m.functions, ...m.constants]) items.set(item.id, JSON.stringify(item))
      // A type declaration's span is a location, never its meaning (EL-COMP-005 §2, T-P0-27): a synthesized type is spanned at its
      // earliest site the mapper reached, so a panic that refuses an earlier declaration moves it to a later site. Its content is compared.
      for (const { span: _span, ...decl } of m.types) items.set(decl.id, JSON.stringify(decl))
      for (const e of m.externals) externals.set(e.id, JSON.stringify(e))
    }
    return {
      outcomes: Object.fromEntries(result.outcomes.map((o) => [o.decl, `${o.status}:${o.codes.join("+")}`])),
      items,
      externals,
      program: JSON.stringify(result.program),
      calls,
      keys,
      threw: false,
    }
  } catch (error) {
    return { outcomes: {}, items: new Map(), externals: new Map(), program: "", calls, keys, threw: true, error: error instanceof Error ? error.message.slice(0, 200) : String(error) }
  } finally {
    probeNativeReads(undefined)
  }
}

/** The parts in which two runs of one pick differ (T-P6-383): none, whichever process each ran in. */
export function differences(a: Run, b: Run): string[] {
  const parts: readonly (keyof Run)[] = ["threw", "error", "calls", "outcomes", "items", "externals", "program", "keys"]
  const text = (value: unknown): string => JSON.stringify(value instanceof Map ? [...value] : (value ?? null))
  return parts.filter((part) => text(a[part]) !== text(b[part]))
}

/** The name of an anonymous record ends in the digest of its fields; no declaration can have such a name. */
const ANONYMOUS = /-[0-9a-f]{12}$/

/** An anonymous object type with the fields of one record that the program names is given that record. When the panic refuses the record, the
 * type is a record of its own with the same fields: no value changes. The same goes for a type that writes the name of the record itself
 * (`{ readonly h: Pt }`). Says so of a name of the unfaulted run and one of the faulted run,
 * and of nothing else: the named record was accepted and is refused now, the other one is anonymous and new, and the two are written the
 * same but for their names, so with the same fields, in the same order, each as optional as it was. */
function movedToAnonymous(base: Run, faulty: Run): (named: unknown, anonymous: unknown) => boolean {
  const content = (text: string): string => {
    const { id: _id, name: _name, ...rest } = JSON.parse(text) as Record<string, unknown>
    return JSON.stringify(rest)
  }
  return (named, anonymous) => {
    if (typeof named !== "string" || typeof anonymous !== "string") return false
    const was = base.items.get(named)
    const now = faulty.items.get(anonymous)
    if (was === undefined || now === undefined || base.items.has(anonymous) || !ANONYMOUS.test(anonymous)) return false
    return (faulty.outcomes[named] ?? "").startsWith("refused:") && (JSON.parse(was) as { k?: unknown }).k === "record" && content(was) === content(now)
  }
}

/** Two items are the same but for references (`{ k: "ref", decl }`) that `moved` explains. */
function sameButFor(moved: (was: unknown, now: unknown) => boolean, was: unknown, now: unknown): boolean {
  if (typeof was !== "object" || typeof now !== "object" || was === null || now === null) return was === now
  const [before, after] = [Object.entries(was), Object.entries(now)]
  const reference = !Array.isArray(was) && (was as { k?: unknown }).k === "ref" && (now as { k?: unknown }).k === "ref"
  return Array.isArray(was) === Array.isArray(now) && before.length === after.length && before.every(([key, value], at) => {
    const [other, held] = after[at]!
    return key === other && (sameButFor(moved, value, held) || (reference && moved(value, held)))
  })
}

/** What a panic may not do: leave a declaration accepted with a lowered fragment
 * other than the unfaulted one, or accept what was refused. Refusing is loud. */
function violations(base: Run, faulty: Run): string[] {
  const out: string[] = []
  // The items an unfaulted item names, transitively: the new items among them are part of an accepted fragment.
  const reachedFromBase = new Set<string>()
  const queue = [...faulty.items.keys()].filter((id) => base.items.has(id))
  while (queue.length > 0) {
    const text = faulty.items.get(queue.pop()!)!
    for (const other of faulty.items.keys()) if (!base.items.has(other) && !reachedFromBase.has(other) && text.includes(JSON.stringify(other))) (reachedFromBase.add(other), queue.push(other))
  }
  const refused = (id: string): boolean => (faulty.outcomes[id] ?? "").startsWith("refused:")
  const newlyRefused = Object.entries(faulty.outcomes).some(([decl, now]) => now.startsWith("refused:") && !(base.outcomes[decl] ?? "").startsWith("refused:"))
  for (const [decl, outcome] of Object.entries(base.outcomes)) {
    const now = faulty.outcomes[decl]
    if (now === outcome || (now ?? "").startsWith("refused:")) continue
    // An instantiation (`second__str`) goes with the generic that no longer resolves; its callers are refused too, and one still naming it fails the well-scopedness check.
    if (now === undefined && !faulty.items.has(decl) && newlyRefused) continue
    out.push(`${decl.split("#")[1]}: ${outcome} -> ${now}`)
  }
  const moved = movedToAnonymous(base, faulty)
  for (const [id, text] of faulty.items) {
    const was = base.items.get(id)
    if (was === text) continue
    if (was === undefined ? [...base.items.keys()].some((named) => moved(named, id)) : sameButFor(moved, JSON.parse(was), JSON.parse(text))) continue
    // An item the unfaulted run did not have, that no item the unfaulted run had names (transitively), is an orphan: the anonymous
    // records and unions a refused declaration's reference or alias were mapped as before it was refused. It changes no accepted
    // fragment (a reader that named it would differ, and is reported on its own) and nothing refers to it.
    if (was === undefined && !reachedFromBase.has(id)) continue
    out.push(`${id.split("#")[1]}: lowered fragment differs\n   was ${was?.slice(0, 600)}\n   now ${text.slice(0, 600)}`)
  }
  for (const id of base.items.keys()) {
    // An item with no outcome of its own (an anonymous record, an instantiation) goes with the declaration that named it; an item still named by an accepted one fails the well-scopedness check (loud).
    if (!faulty.items.has(id) && base.outcomes[id] !== undefined && !refused(id) && !(faulty.outcomes[id] === undefined && newlyRefused)) out.push(`${id.split("#")[1]}: fragment dropped without a refusal`)
  }
  for (const [id, text] of faulty.externals) {
    const was = base.externals.get(id)
    if (was !== text && [...faulty.items.values()].some((item) => item.includes(JSON.stringify(id)))) out.push(`external ${id}: ${was} -> ${text}`)
  }
  return out
}

/** What fails a sweep entry: a violation of the property (`violations`), or an extraction that threw. An extraction that throws loses
 * every declaration of every module; a contained panic refuses ONE declaration and the project survives (T-CHK-13, C09.37). It used
 * to be accepted as "loud, as the raw checker was", which let every panic out of the type collection lose the project unseen. */
export function entryFailures(base: Run, faulty: Run): string[] {
  if (faulty.threw) return [`the extraction threw (${faulty.error}); a contained panic refuses one declaration and the project survives`]
  return violations(base, faulty)
}

/** The code that asked, from a key. */
export const consumerOf = (key: string): string => key.split(" @ ")[1]!.split(" < ")[0]!

/** `read 3 of 40 of this site`: the position of read `at` among the reads of its asking line (what a named kill is keyed by). */
function ordinalOf(trace: Run, at: number): string {
  const site = siteOf(trace.keys[at]!)
  const same = trace.keys.flatMap((key, index) => (siteOf(key) === site ? [index] : []))
  return `read ${same.indexOf(at)} of ${same.length} of this site`
}

/** `PANIC_COMPARE=<file>` (T-P6-383): also run every pick in a checker process of its own, fail where the two runs differ, and add a
 * line for each pick to the file. For a new version of TypeScript, and for a change to `kept-checker.ts`. */
const COMPARE = process.env.PANIC_COMPARE
/** Per distinct asking line: a recurring panic from its first read and a one-shot panic at its
 * last. `PANIC_SAMPLES=100000` faults every read, one-shot and from each. */
const PER_KEY = Number(process.env.PANIC_SAMPLES ?? 2)
/** Census support: `PANIC_SITE=src/types.ts:1411` sweeps only the reads made from that line, with the shipped picks for it, and `PANIC_STATIC=0` skips the two source-scan cases, so a mutation of that line is judged by fault injection alone. */
const ONLY_SITE = process.env.PANIC_SITE
/** `PANIC_SITE_ALL=1`: with `PANIC_SITE`, fault every read of the line, one-shot and recurring. */
const SITE_ALL = process.env.PANIC_SITE_ALL === "1"
export const STATIC = process.env.PANIC_STATIC !== "0"
/** Census support (T-CHK-13): `PANIC_BY_CALLER=1` sweeps one unit per (asking line, its caller) instead of per asking line, with the first read recurring, the last one-shot and up to `PANIC_BY_CALLER_SPREAD` evenly spaced one-shots between (default 3). A census of a hot wrap finds its killing read in minutes where `PANIC_SITE_ALL` takes an hour; a wrap that survives this still needs the all-reads run. */
const BY_CALLER = process.env.PANIC_BY_CALLER === "1"
const CALLER_SPREAD = Number(process.env.PANIC_BY_CALLER_SPREAD ?? 3)
/** The panic positions of one traced run: per adapter query, the picked reads. `swept` holds the asking lines an earlier target
 * already swept (they are not swept again unless the run widens the sweep); the lines this run sweeps are added to it. */
function picks(keys: readonly string[], swept: Set<string>): Map<string, string[]> {
  // One unit per adapter query and asking line (`siteOf`): the caller of that line adds no new read.
  const where = new Map<string, number[]>()
  keys.forEach((key, index) => {
    const site = BY_CALLER ? key : siteOf(key)
    const fresh = BY_CALLER || !swept.has(site) || PER_KEY > 1000 || SITE_ALL
    if (fresh && (ONLY_SITE === undefined || consumerOf(key) === ONLY_SITE)) where.set(site, [...(where.get(site) ?? []), index])
  })
  const byQuery = new Map<string, string[]>()
  for (const [site, indices] of where) {
    swept.add(site)
    // `12`: a one-shot panic at read 12; `12s`: a panic at read 12 that recurs for every later read of the same site.
    // The first occurrence sticky and the last one-shot; with a larger PER_KEY, one-shots evenly strided between.
    const chosen = new Set<string>([`${indices[0]!}s`])
    // A site read only once or twice is covered by the recurring panic; the last read of a busier one is a fresh position.
    if (indices.length >= 3) chosen.add(String(indices[indices.length - 1]!))
    const stride = SITE_ALL ? 1 : Math.max(1, Math.ceil(indices.length / (PER_KEY - 1)))
    if (BY_CALLER) {
      const step = Math.max(1, Math.floor(indices.length / (CALLER_SPREAD + 1)))
      for (let i = step; i < indices.length - 1; i += step) chosen.add(String(indices[i]!))
    } else if (PER_KEY > 2 || SITE_ALL) {
      for (let i = 0; i < indices.length; i += stride) {
        chosen.add(String(indices[i]!))
        if (SITE_ALL) chosen.add(`${indices[i]!}s`)
      }
    }
    const query = site.split(" @ ")[0]!
    byQuery.set(query, [...(byQuery.get(query) ?? []), ...chosen])
  }
  return byQuery
}

/** Every line of the three swept files that asks the adapter for a contained read or wraps one in `certain`. */
const QUERIES = "symbolAt|symbolsAt|shorthandValueSymbol|canonicalSymbol|primaryDeclaration|declarationsOf|parentSymbol|typeAt|typesAt|typeOfSymbol|declaredTypeOfSymbol|contextualType|nonNullable|typeText|literalValue|unionParts|intersectionParts|properties|typeArguments|tupleElements|indexInfos|libraryTypeName|aliasDeclaration|typeSymbol|aliasSymbol|aliasTypeArguments|stringLiteralText|literalTypeIds|isAssignable|callSignatures|signatureOfDeclaration|constructSignatures|resolvedSignature|parameterType|nodeText|parentOf|sourceFileOf|declaredSignature|baseConstraint|declaresConstraint|typeArgumentsOf|mentionsTypeParameter|conditionalCheckType|substitutionBase"
/** Lazy reads too: a signature shape's fields and the `tuple`/`array` facts cost a native round trip when first asked for. */
const LAZY = String.raw`\bshape\.(?:parameters|typeParameters|rest|returnType)\b|\bsignatureShape\([^)]*\)\.(?:parameters|typeParameters|rest|returnType)\b|\.has\("(?:tuple|array)"\)`
const READ = new RegExp(`\\badapter\\.(?:${QUERIES})\\(|${LAZY}`)
/** Enumerating a fact set settles every lazy fact (a native round trip that can panic), so the spread belongs INSIDE
 * `certain` (`certain(() => [...adapter.typeFacts(t)])`); a spread OF a `certain` result is outside it. */
const ENUMERATION_OUTSIDE = /\.\.\.\s*certain\(\(\)\s*=>\s*[\w.]*\btypeFacts\(/
/** A field of a signature's shape is read when it is asked for, so `certain(() => adapter.signatureShape(s)).returnType` reads it outside (T-P6-825). */
const FIELD_OUTSIDE = /\bsignatureShape\((?:[^()]|\([^()]*\))*\)\)\.(?:parameters|typeParameters|rest|returnType|thisParameter)\b/
/** A line with a contained read outside `certain`. */
export const bareRead = (code: string): boolean => READ.test(withoutCertain(code)) || ENUMERATION_OUTSIDE.test(code) || FIELD_OUTSIDE.test(code)
/** Every source file of the front end that may ask the adapter (all of `packages/front/src` but the adapter itself). */
function sweptFiles(dir = "packages/front/src"): string[] {
  return readdirSync(`${root}/${dir}`, { withFileTypes: true }).flatMap((entry) => {
    const path = `${dir}/${entry.name}`
    if (entry.isDirectory()) return sweptFiles(path)
    return path.endsWith(".ts") && !path.endsWith("/tsapi.ts") ? [path] : []
  })
}

export interface Site {
  /** `src/types.ts:1411` (the frame spelling) */
  readonly at: string
  /** `src/types.ts|<trimmed line>` (`#2` for a repeat): stable under unrelated edits */
  readonly id: string
  /** `id` with its text normalized (`unwrapCertain`): equal for a wrap and the line a census leaves in its place. */
  readonly norm: string
  readonly wrapped: boolean
  readonly bare: boolean
}

/** The line without its balanced `certain(...)` spans. */
function withoutCertain(line: string): string {
  let out = line
  for (let at = out.indexOf("certain("); at >= 0; at = out.indexOf("certain(")) {
    let depth = 0
    let end = at + "certain".length
    for (; end < out.length; end++) {
      if (out[end] === "(") depth++
      else if (out[end] === ")" && --depth === 0) break
    }
    out = out.slice(0, at) + out.slice(end + 1)
  }
  return out
}

/** The line with every `certain(() => X)` span written `(X)`: what removing the wrap leaves (the mutation of a census). A wrap and the line a
 * census leaves in its place have one normalized text, so a duplicate line keeps its ordinal in a mutated tree. */
function unwrapCertain(line: string): string {
  let out = line
  for (let at = out.indexOf("certain(() => "); at >= 0; at = out.indexOf("certain(() => ")) {
    let depth = 0
    let end = at + "certain".length
    for (; end < out.length; end++) {
      if (out[end] === "(") depth++
      else if (out[end] === ")" && --depth === 0) break
    }
    out = `${out.slice(0, at)}(${out.slice(at + "certain(() => ".length, end)})${out.slice(end + 1)}`
  }
  return out
}

/** The normalized id of a site id (`file|text` with a `#n` ordinal for a repeat): what a mutated tree keeps. */
export function normalizedId(id: string): string {
  const m = /^([^|]*)\|(.*?)(#\d+)?$/s.exec(id)!
  return `${m[1]}|${unwrapCertain(m[2]!)}${m[3] ?? ""}`
}

export function sites(): Site[] {
  const out: Site[] = []
  const seen = new Map<string, number>()
  for (const file of sweptFiles()) {
    const short = file.replace("packages/front/", "")
    readFileSync(`${root}/${file}`, "utf8")
      .split("\n")
      .forEach((line, i) => {
        const code = line.trim()
        if (code.startsWith("//") || code.startsWith("*") || code.startsWith("/*")) return
        const wrapped = code.includes("certain(")
        const bare = bareRead(code)
        if (!wrapped && !bare) return
        // The same text twice in a file is told apart by its order: `|text` first, `|text#2` second. The order counts the NORMALIZED
        // text (`unwrapCertain`), so a census that removes one `certain` does not renumber its twins.
        const norm = `${short}|${unwrapCertain(code)}`
        const n = (seen.get(norm) ?? 0) + 1
        seen.set(norm, n)
        out.push({ at: `${short}:${i + 1}`, id: n === 1 ? `${short}|${code}` : `${short}|${code}#${n}`, norm: n === 1 ? norm : `${norm}#${n}`, wrapped, bare })
      })
  }
  return out
}

/** Reads left outside `certain` on purpose, each with the reason why a contained panic there lets nothing more through: it only changes the text of a refusal
 * that is raised either way, or the code after it does at least as much without the answer as with it. Anything else is a defect. */
const MESSAGE_ONLY = "the read only formats the message of a refusal the surrounding code raises either way"
export const BARE: Readonly<Record<string, string>> = {
  "src/types/alias-target.ts|return typeDiagnostic(ctx, \"TSL-E113\", at, `${refName} key type ${ctx.adapter.typeText(members[0]!)}`)": MESSAGE_ONLY,
  "src/types/naming.ts|if (isKeylessPrimitive(ctx, mapped)) return typeDiagnostic(ctx, \"TSL-E113\", at, `set element type ${ctx.adapter.typeText(elem)}`)": MESSAGE_ONLY,
  "src/types/map-type.ts|? typeDiagnostic(ctx, \"TSL-E100\", at, adapter.stringLiteralText(type) !== undefined ? \"unknown literal value: the checker reports U+FFFD, which it also reports for a lone surrogate, and no literal of the source spells this type, so its exact UTF-16 code units are unknown\" : \"unknown literal value\")": MESSAGE_ONLY,
  "src/types/map-type.ts|`${parts.map((p) => ctx.adapter.typeText(p)).join(\" | \")}: \\`${ctx.adapter.typeText(rest[0]!)}\\` itself admits ${[...inside].map((k) => (k === \"undef\" ? \"undefined\" : \"null\")).join(\" and \")} beneath the \\`${none === \"undef\" ? \"undefined\" : none === \"null\" ? \"null\" : \"null | undefined\"}\\` absent value (an instantiated type parameter or \\`void\\`)`,": MESSAGE_ONLY,
  "src/types/map-type.ts|rest.map((p) => ctx.adapter.typeText(p)).join(\" | \"),": MESSAGE_ONLY,
  "src/types/structural.ts|return typeDiagnostic(ctx, \"TSL-E113\", at, `map key type ${ctx.adapter.typeText(args[0]!)}`)": MESSAGE_ONLY,
  "src/types/structural.ts|`recursive type ${ctx.adapter.typeText(type)} has no non-generic declaration to refer to`,": MESSAGE_ONLY,
  "src/types/structural.ts|if (indexInfos.length > 1) return `several index signatures: ${indexInfos.map((info) => `\\`${ctx.adapter.typeText(info.keyType)}\\``).join(\", \")}: a dictionary has one type of key`": MESSAGE_ONLY,
  "src/types/naming.ts|const name = typeof owner === \"string\" ? owner : ctx.adapter.typeText(owner)": MESSAGE_ONLY,
  "src/adapters/effect-copies.ts|adapter.symbolsAt(imports.map(({ node }) => node)).forEach((module, index) => {": "the answers only say of which imports the code need not be read: a panic leaves the whole batch without one, and then the code of every import is read, so each copy of `effect` that is found with the answers is found without them (the row \"the checker panics on the question what the imports are\" of `effect-release.test.ts`); `certain` would end the whole extraction here",
}

const PROJECT_OPENS = "asked while the project is opened, before there is a declaration that one panic could refuse: the panic ends the extraction, which is the safe side, and the sweep holds that a project survives. The rows \"no question of … lets a declaration through\" of `lower-panic-fixtures.test.ts` cover each place of the three files, and they fail for a new question that `panic-declared-twice`, `panic-script-files` or `panic-unlinked-names` does not reach (T-P6-679, T-P6-687, T-P6-826)"
/** Sites no input of the sweep's fixtures reaches through a contained read. */
export const UNREACHED: Readonly<Record<string, string>> = {
  "src/lower/expr/member-sources.ts|if (constraint === undefined && certain(() => adapter.declaresConstraint(type)) === true) throw new CheckerPanicError(\"baseConstraint\", true)": "asked only when the checker gives no constraint of a type parameter whose value is read by its iterator: such a value has one. `missing-answers.test.ts` loses the constraint there",
  "src/script-files.ts|const symbols = certain(() => adapter.symbolsAt(uses))": PROJECT_OPENS,
  "src/script-files.ts|const symbol = node.parent.kind === SyntaxKind.ShorthandPropertyAssignment ? certain(() => adapter.shorthandValueSymbol(node.parent)) : symbols[index]": PROJECT_OPENS,
  "src/script-files.ts|const declarations = certain(() => adapter.declarationsOf(symbol)).filter(({ kind }) => DECLARES_VALUE.has(kind))": PROJECT_OPENS,
  "src/script-files.ts|const fileOf = (declaration: Node): SourceFile => certain(() => adapter.sourceFileOf(declaration))!": PROJECT_OPENS,
  "src/script-files.ts|return text === \"const\" || (!NOT_HARMLESS.has(text!) && this.#isKnown(certain(() => this.#adapter.symbolAt(node))))": PROJECT_OPENS,
  "src/script-files.ts|return !NOT_HARMLESS.has(text) && this.#isKnown(certain(() => (isShorthand ? this.#adapter.shorthandValueSymbol(node.parent) : this.#adapter.symbolAt(node)))) && this.#hasKnownType(node)": PROJECT_OPENS,
  "src/script-files.ts|return this.#isKnownMember(seen(node).name!, () => certain(() => this.#adapter.symbolAt(seen(node).name!))) && this.#hasKnownType(node)": PROJECT_OPENS,
  "src/script-files.ts|const key = certain(() => this.#adapter.typeAt(argumentExpression!))": PROJECT_OPENS,
  "src/script-files.ts|const type = certain(() => this.#adapter.typeAt(key.kind === SyntaxKind.ComputedPropertyName ? (key as unknown as Access).expression : key))": PROJECT_OPENS,
  "src/script-files.ts|return type === undefined ? [undefined] : certain(() => this.#adapter.unionParts(type)).map((part) => {": PROJECT_OPENS,
  "src/script-files.ts|const value = certain(() => this.#adapter.literalValue(part))": PROJECT_OPENS,
  "src/script-files.ts|const type = certain(() => this.#adapter.typeAt(object))": PROJECT_OPENS,
  "src/script-files.ts|return type === undefined ? undefined : certain(() => this.#adapter.propertyNamed(this.#adapter.nonNullable(type) ?? type, name))": PROJECT_OPENS,
  "src/script-files.ts|const declarations = certain(() => this.#adapter.declarationsOf(this.#adapter.canonicalSymbol(symbol)))": PROJECT_OPENS,
  "src/script-files.ts|const pathOf = (declaration: Node): string => certain(() => this.#adapter.sourceFileOf(declaration))!.fileName": PROJECT_OPENS,
  "src/script-files.ts|return !declarations.some((one) => isOfThePage(pathOf(one))) && declarations.some((one) => isOfTheLanguage(pathOf(one)) || (!certain(() => this.#adapter.sourceFileOf(one))!.isDeclarationFile && !isAmbient(one)))": PROJECT_OPENS,
  "src/script-files.ts|const type = certain(() => this.#adapter.typeAt(node))": PROJECT_OPENS,
  "src/script-files.ts|if (facts.has(\"union\")) return certain(() => this.#adapter.unionParts(type)).every((part) => this.#isKnownType(part))": PROJECT_OPENS,
  "src/script-files.ts|if (facts.has(\"intersection\")) return certain(() => this.#adapter.intersectionParts(type)).every((part) => this.#isKnownType(part))": PROJECT_OPENS,
  "src/script-files.ts|const symbol = certain(() => this.#adapter.typeSymbol(type))": PROJECT_OPENS,
  "src/declared-twice.ts|const [one, other] = certain(() => this.#adapter.typesAt([first, second]))": PROJECT_OPENS,
  "src/declared-twice.ts|const symbol = certain(() => this.#adapter.symbolAt(entry.node))": PROJECT_OPENS,
  "src/declared-twice.ts|const facts = symbol === undefined ? undefined : certain(() => this.#adapter.symbolFacts(this.#adapter.canonicalSymbol(symbol)))": PROJECT_OPENS,
  "src/declared-twice.ts|const module = certain(() => this.#adapter.symbolAt(viewOf(star).moduleSpecifier!))": PROJECT_OPENS,
  "src/declared-twice.ts|const type = module === undefined ? undefined : certain(() => this.#adapter.typeOfSymbol(module))": PROJECT_OPENS,
  "src/declared-twice.ts|for (const property of type === undefined ? [] : certain(() => this.#adapter.properties(type))) {": PROJECT_OPENS,
  "src/declared-twice.ts|const id = this.#adapter.symbolId(certain(() => this.#adapter.canonicalSymbol(property)))": PROJECT_OPENS,
  "src/unlinked-names.ts|return certain(() => adapter.aliasedSymbol(alias))": PROJECT_OPENS,
  "src/unlinked-names.ts|const declarationsOf = (symbol: SymbolRef): readonly Node[] => certain(() => adapter.declarationsOf(symbol))": PROJECT_OPENS,
  "src/unlinked-names.ts|if (!isVerbatim && expression!.kind === SyntaxKind.Identifier && !isValue(certain(() => adapter.symbolAt(expression!)))) continue": PROJECT_OPENS,
  "src/unlinked-names.ts|return isVerbatim || isValue(certain(() => adapter.symbolAt(statement.name!)))": PROJECT_OPENS,
  "src/unlinked-names.ts|const used = kind === SyntaxKind.ShorthandPropertyAssignment ? certain(() => adapter.shorthandValueSymbol(at.parent)) : kind === SyntaxKind.ExportSpecifier ? symbol : isDeclaredName(at) ? undefined : certain(() => adapter.symbolAt(at))": PROJECT_OPENS,
  "src/unlinked-names.ts|const symbol = certain(() => adapter.symbolAt(name!))": PROJECT_OPENS,
  "src/unlinked-names.ts|const symbol = certain(() => adapter.symbolAt(asked.node.name!))": PROJECT_OPENS,
  "src/unlinked-names.ts|else if (!names.has(exported.local) && !imports.has(exported.local) && (isVerbatim || isValue(certain(() => adapter.symbolAt(exported.node.name!))))) missing.push({ file, name: exported.local, node: exported.node })": PROJECT_OPENS,
  "src/lower/module-init.ts|const symbol = value.kind === SyntaxKind.Identifier ? certain(() => this.adapter.symbolAt(value)) : undefined": "only a listener that `process.on` gets by its name comes here, and no sweep fixture has the types of Node; a panic is contained in `summarise`, which makes the unit unreadable, and then all module state counts as written (T-P6-522)",
  "src/lower/module-init.ts|const declarations = symbol === undefined ? [] : certain(() => this.adapter.declarationsOf(this.adapter.canonicalSymbol(symbol)))": "only a listener that `process.on` gets by its name comes here, and no sweep fixture has the types of Node; a panic is contained in `summarise`, which makes the unit unreadable, and then all module state counts as written (T-P6-522)",
  "src/lower/module-init.ts|const symbol = certain(() => this.adapter.symbolAt(specifier))#2": "only a `declare module \"#name\"` written by hand gets here, and no sweep fixture has a package file with `imports`; a panic is contained in `importsLoader`, where it counts as a loader, and in `summarise`, which makes the unit unreadable (T-P6-522)",
  "src/lower/module-init.ts|return symbol !== undefined && certain(() => this.adapter.declarationsOf(symbol)).some(({ kind }) => kind === SyntaxKind.ModuleDeclaration)": "as the line above",
  "src/lower/call-flows.ts|if (facts.has(\"intersection\")) return certain(() => walk.adapter.intersectionParts(type)).every((part) => isPart(walk, part, type) && holdsNoRecord(walk, part, depth + 1, met))": "no library callee a sweep fixture can call has an intersection-typed parameter, and a user `declare function` callee is refused (TSL-E217) before the call node is built, so the relation never reads an intersection here; `call-flows.test.ts` drives R3 and the intersection branch of `holdsNoRecord` through `relateArgument` with a real checker. The read is `certain`, so a panic throws and the declaration is refused",
  "src/lower/call-flows.ts|for (const part of certain(() => walk.adapter.intersectionParts(param))) {": "no library callee a sweep fixture can call has an intersection-typed parameter, and a user `declare function` callee is refused (TSL-E217) before the call node is built, so the relation never reads an intersection here; `call-flows.test.ts` drives R3 and the intersection branch of `holdsNoRecord` through `relateArgument` with a real checker. The read is `certain`, so a panic throws and the declaration is refused",
  "src/lower/call-flows.ts|if (facts.has(\"union\")) return characterSource(walk, certain(() => walk.adapter.unionParts(source)).find((part) => isPart(walk, part, source)))": "a union of string literals reaches `characterSource` whole only at a parameter that is not itself a union, because a union parameter first splits the argument into its own constituents (`argumentConstituents`); every iterable-like library callee a sweep fixture calls (`Array.from`, `Array.of`, `new Set`, `new Map`) has a union parameter; `call-flows.test.ts` drives it (`charsAbsorbedByLiterals`, `okCharsOfLiterals`) through `relateArgument` with a real checker. The read is `certain`, so a panic throws and the declaration is refused",
  "src/types/map-type.ts|const setAsideAlias = certain(() => adapter.aliasSymbol(type))": "asked only after the collection set a declaration aside (`unreadable` is empty in every unfaulted run, so no fixture of the sweep reaches it); `panic-survivors.test.ts` drives it (`area(s: Shape)` after a panic in `Shape`'s collection). The read is `certain`, so a panic throws and the declaration is refused",
  "src/types/map-type.ts|if (certain(() => facts.has(\"tuple\"))) {": "equivalent: `facts.has(\"array\")` at the previous `if` settles both lazy facts (`FactSet.#settle` reads `isTupleType` and `isArrayType` together), so a panic in `isTupleType` already threw there; this line makes no contained read of its own",
  "src/types/other-modules.ts|if (foreign.failed !== undefined && !certain(() => ctx.adapter.typeFacts(type).has(\"array\")) && homeOf(ctx, type).file !== ctx.sourceFile) throw foreign.failed": "asked only after the checker failed on another module (`failed` is unset in every unfaulted run); `recursive-type-of-another-module.test.ts` drives it with a panic in each read of another module",
  "src/types/structural.ts|const widenedProps = certain(() => ctx.adapter.properties(widened))": "the rescue pass needs a handle whose property table is empty but whose non-nullable view has properties (a native acquisition-path quirk named in the comment above it); `unknown`, `{}` and `object` parameters, the schema and the effect fixtures do not produce one, so no input of the sweep reaches it. The read is `certain`, so a panic throws and the declaration is refused",
  "src/types/structural.ts|if (widenedProps.length > 0 || certain(() => ctx.adapter.indexInfos(widened)).length > 0) {": "same rescue pass as the line above (`indexInfos` of the widened view); unreached for the same reason, `certain` for the same reason",
  "src/types/plain-types.ts|if (facts.has(\"union\")) return together(certain(() => adapter.unionParts(type)).map(made))": "asked only for `analyze` (the option `schemaDomains`), after the program is built, so no answer changes what is accepted; a panic makes the type one that is not known to be plain, and no input that holds it is run. `plain-types.test.ts` drives each with a panic",
  "src/types/plain-types.ts|if (facts.has(\"intersection\")) return together(certain(() => adapter.intersectionParts(type)).map(made))": "asked only for `analyze` (the option `schemaDomains`), after the program is built, so no answer changes what is accepted; a panic makes the type one that is not known to be plain, and no input that holds it is run. `plain-types.test.ts` drives each with a panic",
  "src/types/plain-types.ts|const symbol = certain(() => adapter.typeSymbol(type))": "asked only for `analyze` (the option `schemaDomains`), after the program is built, so no answer changes what is accepted; a panic makes the type one that is not known to be plain, and no input that holds it is run. `plain-types.test.ts` drives each with a panic",
  "src/types/plain-types.ts|const bases = certain(() => adapter.baseTypes(type))": "asked only for `analyze` (the option `schemaDomains`), after the program is built, so no answer changes what is accepted; a panic makes the type one that is not known to be plain, and no input that holds it is run. `plain-types.test.ts` drives each with a panic",
  "src/types/plain-types.ts|const extending = certain(() => adapter.declarationsOf(symbol)).some((node) => (node as Node & { readonly heritageClauses?: readonly unknown[] }).heritageClauses !== undefined)": "asked only for `analyze` (the option `schemaDomains`), after the program is built, so no answer changes what is accepted; a panic makes the type one that is not known to be plain, and no input that holds it is run. `plain-types.test.ts` drives each with a panic",
  "src/export-names.ts|const symbol = certain(() => adapter.symbolAt(base))": "asked only for `analyze` (the option `schemaDomains`), and nothing of the lowering reads the answer, so it does not change what is accepted; a panic leaves the constructor of the class out of those that other code can call, so no object is made with it for a counterexample",
  "src/export-names.ts|const declared = symbol === undefined ? undefined : certain(() => adapter.primaryDeclaration(adapter.canonicalSymbol(symbol)))": "asked only for `analyze` (the option `schemaDomains`), and nothing of the lowering reads the answer, so it does not change what is accepted; a panic leaves the constructor of the class out of those that other code can call, so no object is made with it for a counterexample",
  "src/types/plain-types.ts|return certain(() => adapter.properties(type)).every((member) => {": "asked only for `analyze` (the option `schemaDomains`), after the program is built, so no answer changes what is accepted; a panic makes the class one that is not known to be plain or open, and no input that holds an object literal in its place is run",
  "src/types/plain-types.ts|const declared = certain(() => adapter.declarationsOf(member))": "asked only for `analyze` (the option `schemaDomains`), after the program is built, so no answer changes what is accepted; a panic makes the class one that is not known to be plain or open, and no input that holds an object literal in its place is run",
  "src/types/plain-types.ts|const symbol = adapter.typeFacts(type).has(\"object\") ? certain(() => adapter.typeSymbol(type)) : undefined": "asked only for `analyze` (the option `schemaDomains`), after the program is built, so no answer changes what is accepted; a panic leaves the id out of the types that stand for a class, so no object of the class is made for it",
  "src/types/plain-types.ts|return classes.length > 0 && classes.every((one) => types.every((type) => certain(() => adapter.isAssignable(one, type)) === true))": "asked only for `analyze` (the option `schemaDomains`), after the program is built, so no answer changes what is accepted; a panic leaves the id out of the types that stand for a class, so no object of the class is made for it",
  "src/types/declared-values.ts|if (objects.length > 0 && objects.every((one) => certain(() => adapter.properties(one)).length === 0)) return undefined": "asked only for `analyze` (the option `schemaDomains`), after the program is built, so no answer changes what is accepted; `leafOf` catches a panic and the place is `unread`: which values its type has is not known, and a counterexample with a value there is not confirmed",
  "src/types/declared-values.ts|const literals = types.map((one) => certain(() => adapter.literalValue(one)))": "asked only for `analyze` (the option `schemaDomains`), after the program is built, so no answer changes what is accepted; `leafOf` catches a panic and the place is `unread`: which values its type has is not known, and a counterexample with a value there is not confirmed",
  "src/types/declared-values.ts|return { k: \"unread\", why: `ts-lean does not know which values its type has: ${types.map((one) => certain(() => adapter.typeText(one))).join(objects.length > 0 ? \" & \" : \" | \")}` }": "asked only for `analyze` (the option `schemaDomains`), after the program is built, so no answer changes what is accepted; `leafOf` catches a panic and the place is `unread`: which values its type has is not known, and a counterexample with a value there is not confirmed",
}

/** `PANIC_FIXTURES=panic,expr` restricts a deep run (`PANIC_SAMPLES=100000`) to some fixtures. */
export const ONLY_FIXTURES = process.env.PANIC_FIXTURES?.split(",")
export const ONLY_QUERIES = process.env.PANIC_QUERIES?.split(";")
/** The targets this run traces and sweeps. */
export const TARGETS = FIXTURES.filter((target) => ONLY_FIXTURES === undefined || ONLY_FIXTURES.includes(target.fixture) || ONLY_FIXTURES.includes(nameOf(target)))
/** Whether the `panic` fixture (the base run the first cases read) is traced. */
export const PANIC_TRACED = TARGETS.some((target) => nameOf(target) === "panic")
/** The run widens the sweep past one unit per asking line (`PANIC_SAMPLES` > 1000, `PANIC_BY_CALLER=1`, `PANIC_SITE_ALL=1`), so a
 * target can reach queries `SWEEP` does not list for it; `PANIC_SITE` narrows it, so a listed query can go unreached. */
export const WIDENED = PER_KEY > 1000 || BY_CALLER || SITE_ALL
export const NARROWED = ONLY_SITE !== undefined

/** T-P2-121: the unfaulted, traced run of each target, computed in the first test that reads that target (not while the file is
 * collected: extraction run outside a test makes every mutant it reaches static, and a static mutant runs the whole suite,
 * `.reports/tsl/mutation-cost/README.md` row 1). A test reads only the targets it uses. */
export const tracedRuns = new Map(TARGETS.map((target) => [nameOf(target), memoInTests(() => run(target, undefined, true))] as const))
export function traceOf(name: string): Promise<Run> {
  const traced = tracedRuns.get(name)
  if (traced === undefined) throw new Error(`${name} is not traced in this run (PANIC_FIXTURES)`)
  return traced()
}

export interface Picked {
  /** The picked panic positions of the target, by adapter query (after `PANIC_QUERIES`). */
  readonly byQuery: ReadonlyMap<string, readonly string[]>
  /** The asking lines swept by this target and the targets before it. */
  readonly swept: ReadonlySet<string>
}
/** The panic positions of the k-th target. An asking line is swept once, by the first target that reaches it, so the picks of a
 * target depend on the traces of the targets before it: each reads the previous one's swept lines. An additive target hands on what it
 * got, so nobody traces it to know that (T-P6-785). */
export const pickedRuns: readonly (() => Promise<Picked>)[] = TARGETS.map((target, k) =>
  memoInTests(async () => {
    const before = TARGETS.findLastIndex((other, at) => at < k && other.additive !== true)
    const swept = new Set(before < 0 ? [] : (await pickedRuns[before]!()).swept)
    const trace = await traceOf(nameOf(target))
    const byQuery = new Map([...picks(trace.keys, target.additive === true ? new Set(swept) : swept)].filter(([query]) => ONLY_QUERIES === undefined || ONLY_QUERIES.includes(query)))
    return { byQuery, swept }
  }),
)

/** T-P2-121: the adapter queries each target's sweep reaches, in trace order (the order `picks` returns them), one test each. The
 * list is committed because the traces now run inside tests, after collection; the test "the sweep's list of (target, adapter query)
 * pairs is the set the traced targets reach" fails when it drifts from the traces, naming each pair to add or remove. */
export const SWEEP: Readonly<Record<string, readonly string[]>> = {
  // `parseConfig` (T-P6-553), of these two rows: the loader asks it for the files a tsconfig lists, only to refuse a file without an
  // ending before TypeScript stops on it. No declaration is read from the answer, so a panic there can change none: the project opens
  // as before the question was there. No fixture can list such a file, as it has no program; `project.test.ts` loses the answer for one.
  "panic-classes": ["parseConfig", "symbolAt", "canonicalSymbol", "typeAt", "properties", "typeOfSymbol", "aliasSymbol", "typeSymbol", "nodeText", "sourceFileOf", "parentOf", "contextualType", "unionParts", "isAssignable", "primaryDeclaration", "stringLiteralText", "literalValue", "?", "libraryTypeName", "callSignatures", "constructSignatures", "indexInfos", "get rest [as rest]", "get parameters [as parameters]", "parameterType", "get returnType [as returnType]", "resolveAll", "typeArguments", "parentSymbol", "nonNullable", "memberDeclarations", "baseTypes", "symbolsAt", "propertyNamed", "predicateOf", "typesAt", "baseConstraint"],
  "panic": ["parseConfig", "symbolAt", "canonicalSymbol", "typeAt", "aliasSymbol", "typeSymbol", "nodeText", "stringLiteralText", "literalValue", "?", "typeArguments", "parentOf", "callSignatures", "signatureOfDeclaration", "constructSignatures", "indexInfos", "properties", "typeOfSymbol", "unionParts", "nonNullable", "sourceFileOf", "libraryTypeName", "get rest [as rest]", "get parameters [as parameters]", "get returnType [as returnType]", "primaryDeclaration", "parameterType", "parentSymbol", "resolvedSignature", "declaredSignature", "get typeParameters [as typeParameters]", "baseConstraint", "declaresConstraint", "resolveAll", "isAssignable", "typeText", "tupleElements", "intersectionParts", "shorthandValueSymbol", "typesAt", "literalTypeIds", "contextualType", "admitsUndefined", "symbolsAt", "propertyNamed", "predicateOf"],
  "panic[state.ts]": ["symbolAt", "canonicalSymbol", "primaryDeclaration", "sourceFileOf", "shorthandValueSymbol"],
  "panic-packages": ["symbolAt", "sourceFileOf", "typeAt", "unionParts", "canonicalSymbol", "isAssignable", "libraryTypeName", "properties", "indexInfos", "callSignatures", "typeText", "get returnType [as returnType]", "primaryDeclaration", "parentOf", "nodeText", "constructSignatures", "resolveAll", "symbolsAt"],
  "panic-packages/rest": ["get returnType [as returnType]", "parentOf", "typeText", "unionParts", "primaryDeclaration", "symbolAt", "canonicalSymbol"],
  "generic-constraint/package": ["symbolAt", "typeText", "declaredSignature", "get typeParameters [as typeParameters]", "mentionsTypeParameter", "tupleElements", "typeArgumentsOf", "properties", "typeOfSymbol", "libraryTypeName", "typeArguments", "indexInfos", "callSignatures", "get parameters [as parameters]", "parameterType", "get returnType [as returnType]", "unionParts", "typeSymbol"],
  "panic-collect": ["symbolAt", "typeAt", "resolveAll", "canonicalSymbol", "constructSignatures", "get returnType [as returnType]", "typeSymbol", "baseTypes"],
  "panic-survivors": ["symbolAt", "canonicalSymbol", "resolvedSignature", "declaredSignature", "get typeParameters [as typeParameters]", "get parameters [as parameters]", "typeOfSymbol", "typeAt", "unionParts", "properties", "typeSymbol", "typeArguments", "parentSymbol", "sourceFileOf", "get returnType [as returnType]", "parentOf", "typeText", "intersectionParts", "callSignatures", "isAssignable", "constructSignatures", "indexInfos", "admitsUndefined"],
  "checker-string-fidelity": ["properties", "typeOfSymbol", "resolveAll", "sourceFileOf", "stringLiteralText", "typeAt", "shorthandValueSymbol", "symbolAt", "unionParts", "propertyNamed", "resolvedSignature", "declaredSignature", "get returnType [as returnType]", "aliasedSymbol", "primaryDeclaration", "callSignatures"],
  "literal-node-text": ["typeAt", "properties", "symbolAt", "parentOf", "contextualType", "primaryDeclaration", "aliasSymbol", "conditionalCheckType", "typeText", "parameterType", "typesAt", "typeOfSymbol", "callSignatures", "declaredSignature", "get returnType [as returnType]", "resolveAll", "canonicalSymbol"],
  "expr": ["typeAt", "typeText", "symbolAt", "nonNullable", "callSignatures", "nodeText", "aliasSymbol", "typeSymbol", "primaryDeclaration", "sourceFileOf", "typeArguments", "typesAt", "constructSignatures", "unionParts", "propertyNamed", "resolveAll", "tupleElements", "properties", "indexInfos", "get returnType [as returnType]"],
  "hardening": ["typeAt", "symbolAt", "typeOfSymbol", "properties"],
  "types": ["typeText", "resolveAll"],
  "module-statements": ["nodeText", "symbolAt", "typeArguments", "baseConstraint"],
  "panic-module-state": ["resolveAll", "symbolAt", "typesAt", "unionParts", "shorthandValueSymbol", "primaryDeclaration", "resolvedSignature", "declaredSignature", "parameterType"],
  "panic-module-state-any-code": [],
  "panic-function-key": ["symbolAt", "resolveAll", "typeAt", "unionParts", "callSignatures", "constructSignatures"],
  "panic-visible-calls/package": ["shorthandValueSymbol", "resolveAll", "typeAt", "symbolAt", "primaryDeclaration", "canonicalSymbol", "typeOfSymbol", "unionParts", "intersectionParts", "callSignatures", "get returnType [as returnType]", "propertyNamed", "get parameters [as parameters]", "get rest [as rest]", "sourceFileOf", "aliasedSymbol", "symbolsAt", "symbolsAtPlaces", "typeSymbol", "?", "properties", "get typeParameters [as typeParameters]", "get thisParameter [as thisParameter]", "predicateOf", "constructSignatures", "indexInfos", "declaresConstraint", "baseConstraint", "tupleElements", "typeText", "stringLiteralText", "typeArguments", "typeParameterDefault", "declaredTypeOfSymbol"],
  "mono-defaults": ["typeParameterDefault", "typeAt", "callSignatures", "get returnType [as returnType]", "symbolAt", "nodeText", "aliasTypeArguments", "resolvedSignature", "declaredSignature", "get parameters [as parameters]", "parameterType", "typeSymbol"],
  "mono-faults": ["resolvedSignature", "declaredSignature", "get parameters [as parameters]", "parameterType", "get returnType [as returnType]"],
  "mono-inference": ["nonNullable"],
  "effect-adapter": ["typeAt", "typeText"],
  "adapter-async": ["typeArguments", "typeAt", "get returnType [as returnType]", "symbolAt", "primaryDeclaration", "unionParts", "libraryTypeName", "resolveAll"],
  "panic-element-in-a-literal": ["properties", "typeOfSymbol", "admitsUndefined", "typeAt", "isAssignable", "?", "tupleElements"],
  "flag-dependent-types": ["typeAt", "isAssignable", "resolveAll", "unionParts"],
  "literal-union-keyed-record-access": ["typeAt", "unionParts", "stringLiteralText", "literalValue", "sourceFileOf", "symbolAt"],
  "literal-union-keyed-record-access/refused": ["typeText"],
  "unknown-inspection": ["typeAt", "unionParts", "?", "typeArguments", "callSignatures", "get returnType [as returnType]", "parentOf", "contextualType", "symbolAt", "typeOfSymbol", "literalValue", "isAssignable", "primitiveType", "typeText", "properties", "propertyNamed", "parentSymbol", "resolveAll", "sourceFileOf", "indexInfos", "typeSymbol"],
  "unknown-holder-panic": ["typeAt", "resolvedSignature", "declaredSignature", "parameterType", "nonNullable", "?", "callSignatures", "get returnType [as returnType]", "get typeParameters [as typeParameters]", "tupleElements"],
  "adapter-json": ["parentOf", "typeAt"],
  "default-parameter-values": ["parameterType", "typeAt", "propertyNamed", "signatureOfDeclaration"],
  "regex-literal": ["symbolAt", "primaryDeclaration", "canonicalSymbol"],
  "class-heritage": ["canonicalSymbol", "symbolsAt", "shorthandValueSymbol"],
  "class-member-kinds": ["typesAt", "parentOf", "symbolAt", "typeAt", "nonNullable", "unionParts", "baseConstraint", "typeSymbol", "properties", "memberDeclarations", "baseTypes", "primaryDeclaration", "sourceFileOf"],
  "conditional-types": ["resolvedSignature", "declaredSignature", "get parameters [as parameters]", "parameterType", "get returnType [as returnType]"],
  "type-parameters-in-bodies": ["substitutionBase"],
  "branded-string-intersection": ["typeAt", "intersectionParts", "propertyNamed", "callSignatures", "declaredSignature", "get returnType [as returnType]"],
  "substitution-base": ["substitutionBase"],
  "overloaded-functions": ["typeAt", "callSignatures", "get rest [as rest]", "get returnType [as returnType]", "unionParts", "typeSymbol", "primaryDeclaration", "get parameters [as parameters]", "parameterType", "isAssignable", "symbolAt", "canonicalSymbol", "resolveAll", "sourceFileOf", "signatureOfDeclaration"],
  "overloaded-functions/refused": ["typeText", "unionParts", "callSignatures", "get parameters [as parameters]", "typeOfSymbol", "get returnType [as returnType]", "symbolAt"],
  "other-modules": ["symbolAt", "typeSymbol", "shorthandValueSymbol"],
  "callback-place": ["nonNullable", "properties", "typeOfSymbol", "?", "tupleElements", "declaredSignature", "parameterType", "typeArgumentsOf", "mentionsTypeParameter"],
  "panic-written-values": ["symbolAt", "shorthandValueSymbol"],
  "operand-of-a-spread": ["parentOf", "nonNullable", "resolvedSignature", "get parameters [as parameters]", "typeOfSymbol"],
  "library-signature": ["typeAt", "propertyNamed", "baseConstraint", "libraryTypeName", "stringLiteralText", "symbolAt", "resolveAll"],
  "panic-predicates": ["propertyNamed", "typeOfSymbol", "unionParts", "typeText", "shorthandValueSymbol", "symbolAt", "intersectionParts"],
  "panic-changed-built-in/given": ["propertyNamed", "baseConstraint", "isAssignable", "indexInfos", "tupleElements", "typeArguments", "properties", "resolveAll", "literalsAsKinds", "primitiveType", "nonNullable", "typeSymbol"],
  "panic-node-lacks": ["resolveAll", "propertyNamed", "baseConstraint"],
  "panic-exports-object": ["resolveAll", "symbolAt", "canonicalSymbol", "shorthandValueSymbol", "typeOfSymbol", "properties", "typesAt", "unionParts", "typeSymbol"],
  "panic-unread-code": ["canonicalSymbol", "resolveAll", "symbolAt", "typeAt", "unionParts", "callSignatures"],
  "panic-nameless-signature": ["resolveAll"],
  "nonnull-type-parameter": ["typeSymbol", "typeText"],
  "false-any": ["symbolAt", "typeAt", "literalsAsKinds", "isAssignable", "shorthandValueSymbol"],
  "panic-schema-wiring": ["typeAt", "propertyNamed", "properties", "?", "typeText", "symbolAt", "primaryDeclaration", "resolveAll", "callSignatures"],
  "panic-schema-load": ["typeAt", "resolveAll", "symbolAt", "shorthandValueSymbol", "canonicalSymbol", "unionParts", "baseConstraint", "callSignatures", "properties"],
  "panic-no-field": ["resolveAll", "propertyNamed"],
  "panic-any-given-back": ["resolvedSignature", "typeSymbol", "callSignatures", "properties", "typeOfSymbol", "indexInfos", "typeArguments", "unionParts", "typeText", "intersectionParts", "get returnType [as returnType]", "get parameters [as parameters]", "primaryDeclaration"],
  "panic-match": ["typeAt", "callSignatures", "get returnType [as returnType]", "propertyNamed", "typeOfSymbol", "literalValue", "symbolAt", "primaryDeclaration", "parentOf"],
}

/** The test files of the sweep (T-P6-119). Vitest runs the tests of one file one after the other, so one file for the whole sweep
 * bounded the vitest phase. `shardOf` gives each (target, adapter query) pair to exactly one of them. A further file costs about 14 s of
 * processor time or more, to start and until the code runs warm: `lower-panic-queries` in five took 16 % more (T-P6-785). */
export const SHARDS = ["lower-panic", "lower-panic-queries", "lower-panic-classes", "lower-panic-fixtures"] as const
export type Shard = (typeof SHARDS)[number]
/** The queries of `panic` whose tests `scripts/test-time-budgets.json` names in `lower-panic.test.ts`. */
const BUDGETED: ReadonlySet<string | undefined> = new Set(["symbolAt", "typeAt", "properties", "typeOfSymbol"])
/** The last target of `lower-panic-classes`: a target's picks need the traces of the targets before it, so a shard of the first
 * targets traces few. */
const LAST_OF_CLASSES = "panic-survivors"
/** The shard that sweeps `query` (`undefined`: the queries a widened run finds outside `SWEEP`) in `target`. */
export function shardOf(target: Target, query: string | undefined): Shard {
  if (nameOf(target) === "panic") return BUDGETED.has(query) ? "lower-panic" : "lower-panic-queries"
  return FIXTURES.indexOf(target) <= FIXTURES.findIndex((candidate) => nameOf(candidate) === LAST_OF_CLASSES) ? "lower-panic-classes" : "lower-panic-fixtures"
}

/** Targets with a test of their own that asks each question of a part of the code, some of which are samples of the sweep too. */
const ASKED_TWICE: ReadonlySet<string> = new Set(["panic-match", "overloaded-functions"])
const faultyRuns = new Map<string, Promise<Run>>()
/** The run with the checker's panic at read `at`, made once in a file for the targets of {@link ASKED_TWICE}: each test judges it by itself. The others are not kept, a run holds
 * a whole program. */
export function faultyRun(target: Target, at: number, recurs = false): Promise<Run> {
  const name = nameOf(target)
  if (!ASKED_TWICE.has(name)) return run(target, at, false, recurs)
  const key = `${name} ${at} ${recurs}`
  const made = faultyRuns.get(key) ?? run(target, at, false, recurs)
  faultyRuns.set(key, made)
  return made
}

/** One target's sweep over the given queries' panic positions: each faulted run is judged against the unfaulted one. */
async function sweep(k: number, queries: (query: string) => boolean): Promise<string[]> {
  const target = TARGETS[k]!
  const failures: string[] = []
  const { byQuery } = await pickedRuns[k]!()
  const base = await traceOf(nameOf(target))
  for (const [query, indices] of byQuery) {
    if (!queries(query)) continue
    for (const pick of [...new Set(indices)].sort((a, b) => parseInt(a) - parseInt(b))) {
      const at = parseInt(pick)
      const faulty = await faultyRun(target, at, pick.endsWith("s"))
      const where = `${base.keys[at]} #${pick} (${ordinalOf(base, at)})`
      if (COMPARE !== undefined) {
        const parts = differences(faulty, await run(target, at, false, pick.endsWith("s"), "own"))
        appendFileSync(COMPARE, `${nameOf(target)} ${query} #${pick}: ${parts.length === 0 ? "same" : parts.join(", ")}\n`)
        if (parts.length > 0) failures.push(`${where}: the kept checker process gives another ${parts.join(", ")} than a process of its own`)
      }
      for (const v of entryFailures(base, faulty)) failures.push(`${where}: ${v}`)
    }
  }
  return failures
}

/** The (target, adapter query) pairs `shard` sweeps in this run, from the committed SWEEP list; `query` `undefined` is the sweep of a
 * widened run over the queries the list does not have. */
export function pairsOf(shard: Shard): { readonly k: number; readonly query: string | undefined }[] {
  return TARGETS.flatMap((target, k) => {
    const listed = (SWEEP[nameOf(target)] ?? []).filter((query) => ONLY_QUERIES === undefined || ONLY_QUERIES.includes(query))
    return [...listed, ...(WIDENED ? [undefined] : [])].filter((query) => shardOf(target, query) === shard).map((query) => ({ k, query }))
  })
}

/** Declares the sweep tests of `shard`: call it inside a `describe`. T-P2-121: one test per (target, adapter query): the picks are known
 * only once the target is traced, which happens inside a test. */
export function sweepShard(shard: Shard): void {
  const pairs = pairsOf(shard)
  for (const { k, query } of pairs) {
    const name = nameOf(TARGETS[k]!)
    if (query === undefined) {
      it(`${name}: queries outside the list`, async () => expect(await sweep(k, (picked) => !(SWEEP[name] ?? []).includes(picked))).toEqual([]), 3_600_000)
      continue
    }
    it(
      `${name}: ${query}`,
      async () => {
        // Never a vacuous pass: the listed query has panic positions in this target (unless `PANIC_SITE` narrows the sweep).
        if (!NARROWED) expect([...(await pickedRuns[k]!()).byQuery.keys()], `${name} reaches no ${query} read: update SWEEP`).toContain(query)
        expect(await sweep(k, (picked) => picked === query)).toEqual([])
      },
      600_000,
    )
  }
  // `PANIC_FIXTURES` or `PANIC_QUERIES` can leave a shard nothing to sweep, and vitest fails a suite without a test.
  if (pairs.length === 0 && (ONLY_FIXTURES !== undefined || ONLY_QUERIES !== undefined)) it.skip("no (target, query) pair of this run is in this file", () => undefined)
}

/** Removes the materialized projects, and ends the kept checker process, when the calling file ends. Each test file calls it: a worker evaluates this module once for all
 * the files it runs (`isolate: false`), so a hook registered here would belong to the first of them only. */
export function removeMaterializedProjects(): void {
  afterAll(() => {
    closeKeptChecker()
    for (const dir of materialized.values()) rmSync(dir, { recursive: true, force: true })
    materialized.clear()
  })
}
