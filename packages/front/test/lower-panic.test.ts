import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterAll, describe, expect, it } from "vitest"
import { extractProgram } from "../src/extract.ts"
import { LibraryRegistry, discoverAreaEntries, type LibraryModelEntry } from "../src/registry/index.ts"
import { extractProgram as extractKeepingEffects } from "../src/lower/module.ts"
import { probeNativeReads } from "../src/tsapi.ts"
import { memoInTests } from "./support/extract-cache.ts"

/** A contained native checker panic must never turn a refusal, a recorded capture or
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
 *   PANIC_STATIC=0 PANIC_SAMPLES=100000 PANIC_FIXTURES=panic,panic-packages pnpm vitest run packages/front/test/lower-panic.test.ts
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
const root = decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
/** The default registry, every function of `tsl-shapes` declared deterministic: extraction refuses a caller of a package
 * function whose result nothing fixes (T-P6-89), and a refused caller would hide a lost read of the external's record. */
class ShapesRegistry extends LibraryRegistry {
  override get(id: LibraryModelEntry["id"]): LibraryModelEntry | undefined {
    return super.get(id) ?? (id.startsWith("pkg:tsl-shapes/") ? { id, kind: "fn", status: "opaque", deterministic: true } : undefined)
  }
}
/** The panic fixture first (it holds the refusals the property is built around); the others reach the
 * contained reads it does not. A key already swept in an earlier fixture is not swept again. */
interface Target {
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
const FIXTURES: readonly Target[] = [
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
  // T-CHK-05: the monomorphization planner (generic calls, imported generics, recursion) and the Effect adapter (ports, data classes, rows, refusals).
  { fixture: "mono" },
  // T-CHK-14: type parameter defaults (a default used, a dependent default, inference beating a default), so a faulted mono read that leaves a parameter unconstrained is never filled by a default.
  { fixture: "mono-defaults" },
  // T-CHK-14: counter-fixtures for the mono wraps a lost read could turn into an accepted instance (conflicting candidates, a generic that mentions its parameter nowhere).
  { fixture: "mono-faults" },
  // T-CHK-43: inference from the call's resolved signature (a union-of-records argument, shared union members, widened and kept literals, the occurrence rule on a callback).
  { fixture: "mono-inference" },
  { fixture: "effect-adapter", keepEffects: true },
  // T-P5-05: the async adapter (awaited calls, Promise.all, the awaited result and contextual types, the scheduling and shared-state refusals).
  { fixture: "adapter-async" },
  // T-P6-27: ADR-EL-006 clause (e) with both flags off (the use of an unchecked index read, the optional properties of a key-presence operand).
  { fixture: "flag-dependent-types" },
  // T-P6-23: a literal-union-keyed read of a `const` object literal (the key type's members), accepted and refused, so a lost read of a
  // member never turns a refusal into a match nor drops an arm.
  { fixture: "literal-union-keyed-record-access" },
  { fixture: "literal-union-keyed-record-access/refused" },
  // T-P0-45: inspected `unknown` values (typeof, Array.isArray, nil tests, Object.hasOwn/keys/values, callbacks over
  // their elements, the refused passthroughs), so a lost read never admits an uninspected use.
  { fixture: "unknown-inspection" },
  // T-P0-79: an explicit stack of holder records (an anonymous record's `unknown` slot) read back into inspections, a
  // `for…of` over a narrowed `unknown` field and over `Object.values` of it, the taking `pop`, and holders that stay
  // refused, so a lost read never admits a stored `unknown` value.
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
]
const nameOf = (target: Target): string => `${target.fixture}${target.package === undefined ? "" : `/${target.package}`}${target.only === undefined ? "" : `[${target.only.split("/").pop()}]`}`
const tsconfigOf = (fixture: string): string => `packages/front/test/fixtures/${fixture}/tsconfig.json`
/** The projects materialized in a temporary directory, by target name (removed when the run ends). */
const materialized = new Map<string, string>()
function projectOf(target: Target): { readonly tsconfig: string; readonly repoRoot: string } {
  if (target.package === undefined) return { tsconfig: tsconfigOf(target.fixture), repoRoot: root }
  const name = nameOf(target)
  let dir = materialized.get(name)
  if (dir === undefined) {
    const source = `${root}/packages/front/test/fixtures/${target.fixture}/${target.package}`
    dir = mkdtempSync(join(tmpdir(), "tsl-panic-"))
    mkdirSync(join(dir, "node_modules/tsl-shapes"), { recursive: true })
    writeFileSync(join(dir, "node_modules/tsl-shapes/package.json"), JSON.stringify({ name: "tsl-shapes", version: "1.0.0", types: "index.d.ts", main: "index.js" }))
    writeFileSync(join(dir, "node_modules/tsl-shapes/index.d.ts"), readFileSync(`${source}/index.d.ts`, "utf8"))
    for (const file of ["input.ts", "tsconfig.json"]) writeFileSync(join(dir, file), readFileSync(`${source}/${file}`, "utf8"))
    materialized.set(name, dir)
  }
  return { tsconfig: join(dir, "tsconfig.json"), repoRoot: dir }
}

interface Run {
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

/** `<adapter query> @ <consumer frame> < <its caller>` for the read running now. */
function keyOfCurrentRead(): string {
  const frames = (new Error().stack ?? "").split("\n").slice(1)
  const own: string[] = []
  const outside: string[] = []
  for (const line of frames) {
    const m = FRAME.exec(line)
    if (m === null) continue
    const file = m[2]!
    if (file.endsWith("lower-panic.test.ts")) continue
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

async function run(target: Target, at: number | undefined, trace = false, sticky = false): Promise<Run> {
  let calls = 0
  let stuck: string | undefined
  const keys: string[] = []
  try {
    probeNativeReads(
      at === undefined && !trace
        ? undefined
        : () => {
            const index = calls++
            if (trace) keys.push(keyOfCurrentRead())
            if (index === at) {
              // A sticky fault is a native panic that recurs: every later read of this query from this code throws too.
              if (sticky) stuck = siteOf(keyOfCurrentRead())
              throw new Error("injected checker panic")
            }
            if (stuck !== undefined && siteOf(keyOfCurrentRead()) === stuck) throw new Error("injected checker panic (recurring)")
          },
    )
    const project = projectOf(target)
    const options = { repoRoot: project.repoRoot, ...(target.package === undefined ? {} : { registry: new ShapesRegistry(await discoverAreaEntries()) }), ...(target.only === undefined ? {} : { onlyModule: target.only }) }
    const result = await (target.keepEffects === true ? extractKeepingEffects(project.tsconfig, { ...options, keepEffectComputations: true }) : extractProgram(project.tsconfig, options))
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
  for (const [id, text] of faulty.items) {
    const was = base.items.get(id)
    if (was === text) continue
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
function entryFailures(base: Run, faulty: Run): string[] {
  if (faulty.threw) return [`the extraction threw (${faulty.error}); a contained panic refuses one declaration and the project survives`]
  return violations(base, faulty)
}

/** The code that asked, from a key. */
const consumerOf = (key: string): string => key.split(" @ ")[1]!.split(" < ")[0]!

/** `read 3 of 40 of this site`: the position of read `at` among the reads of its asking line (what a named kill is keyed by). */
function ordinalOf(trace: Run, at: number): string {
  const site = siteOf(trace.keys[at]!)
  const same = trace.keys.flatMap((key, index) => (siteOf(key) === site ? [index] : []))
  return `read ${same.indexOf(at)} of ${same.length} of this site`
}

/** Per distinct asking line: a recurring panic from its first read and a one-shot panic at its
 * last. `PANIC_SAMPLES=100000` faults every read, one-shot and from each. */
const PER_KEY = Number(process.env.PANIC_SAMPLES ?? 2)
/** Census support: `PANIC_SITE=src/types.ts:1411` sweeps only the reads made from that line, with the shipped picks for it, and `PANIC_STATIC=0` skips the two source-scan cases, so a mutation of that line is judged by fault injection alone. */
const ONLY_SITE = process.env.PANIC_SITE
/** `PANIC_SITE_ALL=1`: with `PANIC_SITE`, fault every read of the line, one-shot and recurring. */
const SITE_ALL = process.env.PANIC_SITE_ALL === "1"
const STATIC = process.env.PANIC_STATIC !== "0"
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
const QUERIES = "symbolAt|symbolsAt|shorthandValueSymbol|canonicalSymbol|primaryDeclaration|declarationsOf|parentSymbol|typeAt|typesAt|typeOfSymbol|contextualType|nonNullable|typeText|literalValue|unionParts|intersectionParts|properties|typeArguments|tupleElements|indexInfos|referenceName|aliasDeclaration|typeSymbol|aliasSymbol|aliasTypeArguments|stringLiteralText|literalTypeIds|isAssignable|callSignatures|signatureOfDeclaration|constructSignatures|resolvedSignature|parameterType|nodeText|parentOf|sourceFileOf|declaredSignature|baseConstraint|declaresConstraint|typeArgumentsOf|mentionsTypeParameter|conditionalCheckType|substitutionBase"
/** Lazy reads too: a signature shape's fields and the `tuple`/`array` facts cost a native round trip when first asked for. */
const LAZY = String.raw`\bshape\.(?:parameters|typeParameters|rest|returnType)\b|\bsignatureShape\([^)]*\)\.(?:parameters|typeParameters|rest|returnType)\b|\.has\("(?:tuple|array)"\)`
const READ = new RegExp(`\\badapter\\.(?:${QUERIES})\\(|${LAZY}`)
/** Enumerating a fact set settles every lazy fact (a native round trip that can panic), so the spread belongs INSIDE
 * `certain` (`certain(() => [...adapter.typeFacts(t)])`); a spread OF a `certain` result is outside it. */
const ENUMERATION_OUTSIDE = /\.\.\.\s*certain\(\(\)\s*=>\s*[\w.]*\btypeFacts\(/
/** A line with a contained read outside `certain`. */
const bareRead = (code: string): boolean => READ.test(withoutCertain(code)) || ENUMERATION_OUTSIDE.test(code)
/** Every source file of the front end that may ask the adapter (all of `packages/front/src` but the adapter itself). */
function sweptFiles(dir = "packages/front/src"): string[] {
  return readdirSync(`${root}/${dir}`, { withFileTypes: true }).flatMap((entry) => {
    const path = `${dir}/${entry.name}`
    if (entry.isDirectory()) return sweptFiles(path)
    return path.endsWith(".ts") && !path.endsWith("/tsapi.ts") ? [path] : []
  })
}

interface Site {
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
function normalizedId(id: string): string {
  const m = /^([^|]*)\|(.*?)(#\d+)?$/s.exec(id)!
  return `${m[1]}|${unwrapCertain(m[2]!)}${m[3] ?? ""}`
}

function sites(): Site[] {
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

/** Reads left outside `certain` on purpose: a contained panic there only changes the
 * text of a refusal that is raised either way. Anything else is a defect. */
const MESSAGE_ONLY = "the read only formats the message of a refusal the surrounding code raises either way"
const BARE: Readonly<Record<string, string>> = {
  "src/types/naming.ts|return typeDiagnostic(ctx, \"TSL-E113\", at, `${refName} key type ${ctx.adapter.typeText(members[0]!)}`)": MESSAGE_ONLY,
  "src/types/map-type.ts|? typeDiagnostic(ctx, \"TSL-E100\", at, adapter.stringLiteralText(type) !== undefined ? \"unknown literal value: the checker reports U+FFFD, which it also reports for a lone surrogate, and no literal of the source spells this type, so its exact UTF-16 code units are unknown\" : \"unknown literal value\")": MESSAGE_ONLY,
  "src/types/map-type.ts|`${parts.map((p) => ctx.adapter.typeText(p)).join(\" | \")}: \\`${ctx.adapter.typeText(rest[0]!)}\\` itself admits ${[...inside].map((k) => (k === \"undef\" ? \"undefined\" : \"null\")).join(\" and \")} beneath the \\`${none === \"undef\" ? \"undefined\" : none === \"null\" ? \"null\" : \"null | undefined\"}\\` absent value (an instantiated type parameter or \\`void\\`)`,": MESSAGE_ONLY,
  "src/types/map-type.ts|rest.map((p) => ctx.adapter.typeText(p)).join(\" | \"),": MESSAGE_ONLY,
  "src/types/structural.ts|return typeDiagnostic(ctx, \"TSL-E113\", at, `map key type ${ctx.adapter.typeText(args[0]!)}`)": MESSAGE_ONLY,
  "src/types/structural.ts|return typeDiagnostic(ctx, \"TSL-E113\", at, `Record key type ${ctx.adapter.typeText(args[0]!)}`)": MESSAGE_ONLY,
  "src/types/structural.ts|`recursive type ${ctx.adapter.typeText(type)} has no non-generic declaration to refer to`,": MESSAGE_ONLY,
  "src/types/structural.ts|return refuse(\"TSL-E310\", at, ctx.sourceFile, accessorRefusal(ctx.adapter.typeText(type), ctx.adapter.symbolName(prop)), ctx.repoRoot)": MESSAGE_ONLY,
}

/** Sites no input of the sweep's fixtures reaches through a contained read. */
const UNREACHED: Readonly<Record<string, string>> = {
  "src/lower/call-flows.ts|if (facts.has(\"intersection\")) return certain(() => walk.adapter.intersectionParts(type)).every((part) => holdsNoRecord(walk, part, depth + 1))": "no library callee a sweep fixture can call has an intersection-typed parameter, and a user `declare function` callee is refused (TSL-E217) before the call node is built, so the relation never reads an intersection here; `call-flows.test.ts` drives R3 and the intersection branch of `holdsNoRecord` through `relateArgument` with a real checker. The read is `certain`, so a panic throws and the declaration is refused",
  "src/lower/call-flows.ts|for (const part of certain(() => walk.adapter.intersectionParts(param))) {": "no library callee a sweep fixture can call has an intersection-typed parameter, and a user `declare function` callee is refused (TSL-E217) before the call node is built, so the relation never reads an intersection here; `call-flows.test.ts` drives R3 and the intersection branch of `holdsNoRecord` through `relateArgument` with a real checker. The read is `certain`, so a panic throws and the declaration is refused",
  "src/lower/call-flows.ts|if (facts.has(\"union\")) return characterSource(walk, certain(() => walk.adapter.unionParts(source))[0])": "a union of string literals reaches `characterSource` whole only at a parameter that is not itself a union, because a union parameter first splits the argument into its own constituents (`argumentConstituents`); every iterable-like library callee a sweep fixture calls (`Array.from`, `Array.of`, `new Set`, `new Map`) has a union parameter; `call-flows.test.ts` drives it (`charsAbsorbedByLiterals`, `okCharsOfLiterals`) through `relateArgument` with a real checker. The read is `certain`, so a panic throws and the declaration is refused",
  "src/types/map-type.ts|const setAsideAlias = certain(() => adapter.aliasSymbol(type))": "asked only after the collection set a declaration aside (`unreadable` is empty in every unfaulted run, so no fixture of the sweep reaches it); `panic-survivors.test.ts` drives it (`area(s: Shape)` after a panic in `Shape`'s collection). The read is `certain`, so a panic throws and the declaration is refused",
  "src/types/map-type.ts|if (certain(() => facts.has(\"tuple\"))) {": "equivalent: `facts.has(\"array\")` at the previous `if` settles both lazy facts (`FactSet.#settle` reads `isTupleType` and `isArrayType` together), so a panic in `isTupleType` already threw there; this line makes no contained read of its own",
  "src/types/map-type.ts|const memberName = memberNode === undefined ? undefined : certain(() => ctx.adapter.nodeText(memberNode)).trim()#2": "the second pass re-reads the member text the first pass read at the same member, and only a union whose members the checker hides behind a schema wrapper reaches it (a member the first pass could tag only from the schema const text); no fixture built here does (a wrapper alias union refuses before the mapper sees member nodes). A panic here yields `\"\"`, `schemaMemberShape` returns undefined, `usable` is false and the union is refused (TSL-E103) after the rollback, and the read is `certain` besides",
  "src/types/structural.ts|const widenedProps = certain(() => ctx.adapter.properties(widened))": "the rescue pass needs a handle whose property table is empty but whose non-nullable view has properties (a native acquisition-path quirk named in the comment above it); `unknown`, `{}` and `object` parameters, the schema and the effect fixtures do not produce one, so no input of the sweep reaches it. The read is `certain`, so a panic throws and the declaration is refused",
  "src/types/structural.ts|if (widenedProps.length > 0 || certain(() => ctx.adapter.indexInfos(widened)).length > 0) {": "same rescue pass as the line above (`indexInfos` of the widened view); unreached for the same reason, `certain` for the same reason",
}

/** `PANIC_FIXTURES=panic,expr` restricts a deep run (`PANIC_SAMPLES=100000`) to some fixtures. */
const ONLY_FIXTURES = process.env.PANIC_FIXTURES?.split(",")
const ONLY_QUERIES = process.env.PANIC_QUERIES?.split(";")
/** The targets this run traces and sweeps. */
const TARGETS = FIXTURES.filter((target) => ONLY_FIXTURES === undefined || ONLY_FIXTURES.includes(target.fixture) || ONLY_FIXTURES.includes(nameOf(target)))
/** Whether the `panic` fixture (the base run the first cases read) is traced. */
const PANIC_TRACED = TARGETS.some((target) => nameOf(target) === "panic")
/** The run widens the sweep past one unit per asking line (`PANIC_SAMPLES` > 1000, `PANIC_BY_CALLER=1`, `PANIC_SITE_ALL=1`), so a
 * target can reach queries `SWEEP` does not list for it; `PANIC_SITE` narrows it, so a listed query can go unreached. */
const WIDENED = PER_KEY > 1000 || BY_CALLER || SITE_ALL
const NARROWED = ONLY_SITE !== undefined

/** T-P2-121: the unfaulted, traced run of each target, computed in the first test that reads that target (not while the file is
 * collected: extraction run outside a test makes every mutant it reaches static, and a static mutant runs the whole suite,
 * `.reports/tsl/mutation-cost/README.md` row 1). A test reads only the targets it uses. */
const tracedRuns = new Map(TARGETS.map((target) => [nameOf(target), memoInTests(() => run(target, undefined, true))] as const))
function traceOf(name: string): Promise<Run> {
  const traced = tracedRuns.get(name)
  if (traced === undefined) throw new Error(`${name} is not traced in this run (PANIC_FIXTURES)`)
  return traced()
}

interface Picked {
  /** The picked panic positions of the target, by adapter query (after `PANIC_QUERIES`). */
  readonly byQuery: ReadonlyMap<string, readonly string[]>
  /** The asking lines swept by this target and the targets before it. */
  readonly swept: ReadonlySet<string>
}
/** The panic positions of the k-th target. An asking line is swept once, by the first target that reaches it, so the picks of a
 * target depend on the traces of the targets before it: each reads the previous one's swept lines. */
const pickedRuns: readonly (() => Promise<Picked>)[] = TARGETS.map((target, k) =>
  memoInTests(async () => {
    const swept = new Set(k === 0 ? [] : (await pickedRuns[k - 1]!()).swept)
    const trace = await traceOf(nameOf(target))
    const byQuery = new Map([...picks(trace.keys, target.additive === true ? new Set(swept) : swept)].filter(([query]) => ONLY_QUERIES === undefined || ONLY_QUERIES.includes(query)))
    return { byQuery, swept }
  }),
)

/** T-P2-121: the adapter queries each target's sweep reaches, in trace order (the order `picks` returns them), one test each. The
 * list is committed because the traces now run inside tests, after collection; the test "the sweep's list of (target, adapter query)
 * pairs is the set the traced targets reach" fails when it drifts from the traces, naming each pair to add or remove. */
const SWEEP: Readonly<Record<string, readonly string[]>> = {
  "panic-classes": ["symbolAt", "canonicalSymbol", "typeAt", "properties", "typeOfSymbol", "aliasSymbol", "typeSymbol", "nodeText", "sourceFileOf", "parentOf", "contextualType", "unionParts", "isAssignable", "primaryDeclaration", "stringLiteralText", "literalValue", "?", "referenceName", "callSignatures", "constructSignatures", "indexInfos", "get rest [as rest]", "get parameters [as parameters]", "parameterType", "get returnType [as returnType]", "resolveAll", "typeArguments", "typeText", "parentSymbol"],
  "panic": ["symbolAt", "canonicalSymbol", "typeAt", "aliasSymbol", "typeSymbol", "nodeText", "stringLiteralText", "literalValue", "?", "typeArguments", "parentOf", "callSignatures", "signatureOfDeclaration", "constructSignatures", "indexInfos", "properties", "typeOfSymbol", "unionParts", "nonNullable", "sourceFileOf", "referenceName", "get rest [as rest]", "get parameters [as parameters]", "get returnType [as returnType]", "primaryDeclaration", "parameterType", "parentSymbol", "resolvedSignature", "declaredSignature", "get typeParameters [as typeParameters]", "baseConstraint", "declaresConstraint", "resolveAll", "isAssignable", "typeText", "tupleElements", "intersectionParts", "shorthandValueSymbol", "typesAt", "literalTypeIds", "contextualType"],
  "panic[state.ts]": ["symbolAt", "canonicalSymbol", "primaryDeclaration", "sourceFileOf"],
  "panic-packages": ["symbolAt", "typeOfSymbol", "sourceFileOf", "typeAt", "unionParts", "canonicalSymbol", "isAssignable", "referenceName", "properties", "indexInfos", "callSignatures", "typeText", "get returnType [as returnType]", "primaryDeclaration", "parentOf", "nodeText"],
  "panic-packages/rest": ["get returnType [as returnType]", "parentOf", "typeText", "unionParts", "tupleElements"],
  "generic-constraint/package": ["symbolAt", "typeText", "declaredSignature", "get typeParameters [as typeParameters]", "mentionsTypeParameter", "tupleElements", "typeArgumentsOf", "properties", "typeOfSymbol", "referenceName", "typeArguments", "indexInfos", "callSignatures", "get parameters [as parameters]", "parameterType", "get returnType [as returnType]", "unionParts", "typeSymbol"],
  "panic-collect": ["symbolAt", "typeAt", "resolveAll", "canonicalSymbol"],
  "panic-survivors": ["symbolAt", "resolvedSignature", "declaredSignature", "get typeParameters [as typeParameters]", "get parameters [as parameters]", "typeOfSymbol", "typeAt", "unionParts", "properties", "typeSymbol", "typeArguments", "parentSymbol", "get returnType [as returnType]", "sourceFileOf"],
  "checker-string-fidelity": ["resolveAll", "sourceFileOf", "stringLiteralText", "typeAt", "shorthandValueSymbol", "nodeText"],
  "literal-node-text": ["typeAt", "properties", "symbolAt", "parentOf", "contextualType", "primaryDeclaration", "aliasSymbol", "conditionalCheckType", "typeText", "parameterType"],
  "expr": ["typeAt", "typeText", "symbolAt", "nonNullable", "callSignatures", "nodeText", "typeSymbol"],
  "hardening": ["typeAt", "symbolAt", "typeOfSymbol", "properties"],
  "types": ["typeText", "typeSymbol", "callSignatures", "constructSignatures", "indexInfos", "properties", "resolveAll"],
  "module-statements": ["nodeText", "resolveAll", "symbolAt", "typesAt"],
  "mono-defaults": ["typeParameterDefault", "typeAt", "callSignatures", "get returnType [as returnType]", "symbolAt", "nodeText", "aliasTypeArguments"],
  "mono-inference": ["nonNullable"],
  "effect-adapter": ["sourceFileOf", "typeAt", "typeText"],
  "adapter-async": ["typeArguments", "typeAt", "get returnType [as returnType]", "symbolAt", "primaryDeclaration", "unionParts", "typeSymbol", "resolveAll"],
  // T-P6-65: its `unionParts` read is the shared one of `types/substitution.ts` (`unionMembers`), swept in an earlier target.
  "flag-dependent-types": ["parentOf", "typeAt", "isAssignable", "properties"],
  "literal-union-keyed-record-access": ["typeAt", "unionParts", "stringLiteralText", "literalValue"],
  "literal-union-keyed-record-access/refused": ["typeText"],
  "unknown-inspection": ["typeAt", "unionParts", "?", "typeArguments", "symbolAt", "primaryDeclaration", "callSignatures", "get returnType [as returnType]", "parentOf", "contextualType"],
  "unknown-holder-panic": ["symbolAt", "primaryDeclaration", "typeAt", "typeOfSymbol", "?"],
  "adapter-json": ["parentOf", "typeAt"],
  "default-parameter-values": ["parameterType"],
  "regex-literal": ["symbolAt", "primaryDeclaration", "canonicalSymbol"],
  "class-heritage": ["canonicalSymbol", "symbolsAt", "shorthandValueSymbol", "typeText"],
  "class-member-kinds": ["parentOf", "symbolAt", "primaryDeclaration", "sourceFileOf"],
  "conditional-types": ["resolvedSignature", "declaredSignature", "get parameters [as parameters]", "parameterType", "get returnType [as returnType]"],
  "type-parameters-in-bodies": ["substitutionBase"],
  "branded-string-intersection": ["typeAt"],
  "substitution-base": ["substitutionBase"],
  "overloaded-functions": ["typeAt", "callSignatures", "get rest [as rest]", "get returnType [as returnType]", "unionParts", "typeSymbol", "primaryDeclaration", "get parameters [as parameters]", "parameterType", "isAssignable"],
  "overloaded-functions/refused": ["typeText", "unionParts", "callSignatures", "get parameters [as parameters]", "typeOfSymbol", "get returnType [as returnType]"],
}

afterAll(() => {
  for (const dir of materialized.values()) rmSync(dir, { recursive: true, force: true })
  materialized.clear()
})

describe("a contained checker panic never accepts what the lowering refuses (T-CHK-04)", () => {
  it.skipIf(!PANIC_TRACED)("the fixture is refused where it must be", async () => {
    const base = await traceOf("panic")
    const named = (name: string): string | undefined => Object.entries(base.outcomes).find(([decl]) => decl.includes(`/fixtures/panic/`) && decl.endsWith(`#${name}`))?.[1]
    expect(named("lateCapture")).toBe("refused:TSL-E302")
    expect(named("mergeOpt")).toBe("refused:TSL-E216")
    expect(named("mergeOptAlias")).toBe("refused:TSL-E216")
    expect(named("mergeOk")).toBe("extracted:")
    expect(named("lateCaptureMap")).toBe("extracted:")
    expect(base.program).toContain('"captures":["l:n"]')
    expect(named("mergeOptExact")).toBe("refused:TSL-E216")
    expect(named("mergeOptAliasExact")).toBe("refused:TSL-E216")
    expect(named("mergeOkExact")).toBe("extracted:")
    expect(named("lit")).toBe("extracted:")
    expect(named("fromCallbackResult")).toBe("refused:TSL-E305")
    expect(named("useNullableKey")).toBe("refused:TSL-E123")
    expect(named("useIdx")).toBe("refused:TSL-E104")
    // A fixed tuple is mapped (T-CHK-06); one with an optional member is refused, and so is a tuple whose kinds a contained
    // panic made unreadable (the sweep below runs both: a panic never accepts `useOptTup`).
    expect(named("useTup")).toBe("extracted:")
    expect(named("useOptTup")).toBe("refused:TSL-E115")
    expect(named("useCtor")).toBe("refused:TSL-E107")
    expect(named("detachedMethod")).toBe("refused:TSL-E214")
    expect(named("area")).toBe("extracted:")
    expect(named("arrayOf")).toBe("refused:TSL-E305")
    expect(named("fromCallback")).toBe("refused:TSL-E305")
    expect(named("replaceCallback")).toBe("refused:TSL-E305")
    // `ReadonlyMap<string, number[]>` into `Map<string, Len>` is a mismatched element type: refused by the catalogue form (T-BLT-03) before the flow relation runs (the same-type copy is T-BLT-08's `Map.new:copy`).
    expect(named("mapFromMap")).toBe("refused:TSL-E205")
    expect(named("mapFromEntries")).toBe("extracted:")
    for (const name of ["fill", "mapSet", "fromString", "values", "unionParam"]) expect(named(name), name).toBe("refused:TSL-E305")
  })

  it.skipIf(!PANIC_TRACED)("tracing changes nothing: the unprobed run is the traced run", async () => {
    const base = await traceOf("panic")
    const plain = await run({ fixture: "panic" }, undefined)
    expect(plain.outcomes).toEqual(base.outcomes)
    expect(plain.program).toBe(base.program)
    expect(base.calls).toBeGreaterThan(0)
  })

  it("an extraction that throws is a failed sweep entry, not an accepted outcome (T-CHK-13)", () => {
    const threw: Run = { outcomes: {}, items: new Map(), externals: new Map(), program: "", calls: 0, keys: [], threw: true, error: "boom" }
    const fine: Run = { ...threw, threw: false, outcomes: { "v:m#f": "extracted:" }, items: new Map([["v:m#f", "{}"]]) }
    expect(entryFailures(fine, threw)).toEqual([expect.stringContaining("the extraction threw (boom)")])
    expect(entryFailures(fine, fine)).toEqual([])
    // A refusal is not a throw: a faulted run that refuses the declaration is a pass.
    expect(entryFailures(fine, { ...fine, outcomes: { "v:m#f": "refused:TSL-E241" }, items: new Map() })).toEqual([])
    // A new item that nothing the unfaulted run had names is an orphan (the anonymous record of a refused declaration); one that an unfaulted item names is not.
    expect(entryFailures(fine, { ...fine, items: new Map([["v:m#f", "{}"], ["t:m#Orphan", "{}"]]) })).toEqual([])
    expect(entryFailures(fine, { ...fine, items: new Map([["v:m#f", '{"uses":"t:m#New"}'], ["t:m#New", "{}"]]) })).toEqual([expect.stringContaining("lowered fragment differs"), expect.stringContaining("lowered fragment differs")])
  })

  it("the scan flags the enumeration of a lazy fact set outside certain, not inside it", () => {
    expect(bareRead("const facts = [...certain(() => walk.adapter.typeFacts(type))]")).toBe(true)
    expect(bareRead("const facts = certain(() => [...walk.adapter.typeFacts(type)])")).toBe(false)
    expect(bareRead("const parts = certain(() => walk.adapter.unionParts(type))")).toBe(false)
  })

  it.skipIf(!STATIC)("every contained read of the swept files is certain, or a listed message-only read", () => {
    const bare = sites().filter((site) => site.bare && BARE[site.id] === undefined)
    expect(bare.map((site) => `${site.at}: ${site.id.split("|")[1]}`), "wrap each in certain(() => ...), or list it in BARE with the reason").toEqual([])
    const ids = new Set(sites().map((site) => site.id))
    expect(Object.keys(BARE).filter((id) => !ids.has(id)), "BARE entries that no longer exist").toEqual([])
  })

  // It awaits the traced run of every target (the first test to read most of them): 27 s alone at load 27 once T-P6-07 added
  // the regex-literal target, 46 s and 122 s inside the whole file at load 45 and 65: the 30 s project default is too tight.
  it.skipIf(!STATIC)("every contained read and certain wrap of the swept files is reached by the fixtures", async () => {
    const reached = new Set<string>()
    for (const name of tracedRuns.keys()) for (const key of new Set((await traceOf(name)).keys)) reached.add(consumerOf(key))
    const all = sites()
    const missed = all.filter((site) => !reached.has(site.at) && UNREACHED[site.id] === undefined && BARE[site.id] === undefined)
    expect(missed.map((site) => `${site.at}: ${site.id.split("|")[1]}`), "add a fixture declaration that reaches each, or justify it in UNREACHED").toEqual([])
    const ids = new Set(all.map((site) => site.id))
    expect(Object.keys(UNREACHED).filter((id) => !ids.has(id)), "UNREACHED entries that no longer exist").toEqual([])
    expect(all.filter((site) => reached.has(site.at) && UNREACHED[site.id] !== undefined).map((site) => site.at), "UNREACHED entries that are now reached").toEqual([])
  }, 300_000)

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
        const faulty = await run(target, at, false, pick.endsWith("s"))
        const where = `${base.keys[at]} #${pick} (${ordinalOf(base, at)})`
        for (const v of entryFailures(base, faulty)) failures.push(`${where}: ${v}`)
      }
    }
    return failures
  }

  // T-P2-121: one test per (target, adapter query), from the committed SWEEP list: the picks are known only once the target is
  // traced, which happens inside a test.
  for (const [k, target] of TARGETS.entries()) {
    const listed = SWEEP[nameOf(target)] ?? []
    for (const query of listed) {
      if (ONLY_QUERIES !== undefined && !ONLY_QUERIES.includes(query)) continue
      it(
        `${nameOf(target)}: ${query}`,
        async () => {
          // Never a vacuous pass: the listed query has panic positions in this target (unless `PANIC_SITE` narrows the sweep).
          if (!NARROWED) expect([...(await pickedRuns[k]!()).byQuery.keys()], `${nameOf(target)} reaches no ${query} read: update SWEEP`).toContain(query)
          expect(await sweep(k, (picked) => picked === query)).toEqual([])
        },
        600_000,
      )
    }
    if (WIDENED) it(`${nameOf(target)}: queries outside the list`, async () => expect(await sweep(k, (picked) => !listed.includes(picked))).toEqual([]), 3_600_000)
  }

  // Last, so that in a whole run every trace it reads is already memoised by the tests above.
  it("the sweep's list of (target, adapter query) pairs is the set the traced targets reach", async () => {
    const reached: string[] = []
    const traces = new Map<string, Run>()
    for (const [k, target] of TARGETS.entries()) {
      traces.set(nameOf(target), await traceOf(nameOf(target)))
      for (const query of (await pickedRuns[k]!()).byQuery.keys()) reached.push(`${nameOf(target)}: ${query}`)
    }
    // `PANIC_REACH_DUMP=<file>`: which targets reach each consumer line (a census aid), written once every target is traced.
    if (process.env.PANIC_REACH_DUMP !== undefined) {
      const reach: Record<string, string[]> = {}
      for (const [name, trace] of traces) for (const key of new Set(trace.keys)) (reach[consumerOf(key)] ??= []).includes(name.split("[")[0]!) || reach[consumerOf(key)]!.push(name.split("[")[0]!)
      writeFileSync(process.env.PANIC_REACH_DUMP, JSON.stringify(reach))
    }
    const listed = TARGETS.flatMap((target) => (SWEEP[nameOf(target)] ?? []).filter((query) => ONLY_QUERIES === undefined || ONLY_QUERIES.includes(query)).map((query) => `${nameOf(target)}: ${query}`))
    // A widened run reaches more pairs and sweeps the unlisted ones in its "queries outside the list" tests; a narrowed one reaches fewer.
    if (!WIDENED) expect(reached.filter((pair) => !listed.includes(pair)), "reached pairs SWEEP does not list: add each, in trace order").toEqual([])
    if (!NARROWED) expect(listed.filter((pair) => !reached.includes(pair)), "SWEEP pairs no traced target reaches: remove each").toEqual([])
    expect(Object.keys(SWEEP).filter((name) => !FIXTURES.some((target) => nameOf(target) === name)), "SWEEP names no such target").toEqual([])
  }, 600_000)
})

/** T-CHK-13: the 17 reached survivors of T-CHK-04's bounded sweep ("The 17 reached survivors", T-CHK-04 handoff, round 4), each tried
 * with new TypeScript input, none left "argued" only in a handoff. An entry is keyed by the T-CHK-04 `file:line` (`rg 'types.ts:1158'`
 * finds it) and names the wrap(s) it stands for by the code of their lines (the lines have moved since: `sites()` ids).
 *  - `fixture`: input was found whose faulted lowering differs once the wrap is removed, so the sweep now kills the wrap; `check` pins that
 *    the input is still in the fixture and lowers as the entry says (an emptied fixture fails here, not silently).
 *  - `proof`: the invariant that makes a miss equal to the answer (or a refusal) for EVERY input, with the attempts that were made and
 *    survived the all-reads run (`PANIC_SITE_ALL=1`, one-shot and recurring) over every fixture that reaches the wrap. A wrap that is
 *    `certain` throws on a panic and refuses the declaration, so a `proof` entry only says the wrap is not what stops an acceptance.
 * `SURVIVOR_KEYS` is the list of T-CHK-04 keys, so a survivor cannot be dropped from the table without this file saying so. */
interface Survivor {
  /** The T-CHK-04 key, `file:line` as the round-4 handoff spells it. */
  readonly key: string
  /** `sites()` ids of the wrap(s) today. */
  readonly sites: readonly string[]
  readonly how: "fixture" | "proof"
  /** fixture: where the input lives and what it lowers as (base run of `target`). */
  readonly check?: { readonly target: string; readonly decl: string; readonly outcome: string; readonly item?: { readonly id: string; readonly contains: string } }
  readonly text: string
}
const SURVIVOR_KEYS = [
  "call-flows.ts:91", "call-flows.ts:185", "expr.ts:282/:280", "expr.ts:849", "expr.ts:1262", "expr.ts:1431",
  "types.ts:744", "types.ts:998", "types.ts:1004", "types.ts:1158", "types.ts:1162", "types.ts:1203", "types.ts:1206", "types.ts:1238", "types.ts:1319", "types.ts:1288", "types.ts:1291",
] as const
/** The seventh of the round-4 wraps the bounded sweep missed: no read kills it on today's tree. T-CHK-04 killed `primaryDeclaration` of
 * `valueDeclarationOf` through a read of code since rewritten; the all-reads run (one-shot and recurring, over `panic`,
 * `literal-node-text`, `expr` and `module-statements`) finds no violation now. Its proof stays next to the pin. */
const RETIRED: readonly Survivor[] = [
  {
    key: "expr.ts:1430", how: "proof", sites: ["src/lower/expr.ts|const declaration = certain(() => ctx.adapter.primaryDeclaration(symbol))"],
    text: "a miss makes `valueDeclarationOf` answer undefined, which every caller reads as \"an ambient declaration (the host's value, not the program's)\": `valueOfSymbol` answers NotConstant (the key refuses TSL-E214); the namespace-member branch of `constantObjectLiteral` and `constantKeyValue` then take `objectMemberInitializer`, which reads the qualifier (`KM` of `KM.K`, an import namespace, not a `const`) as a constant object and finds none, so it answers NotConstant too. A host constant is never lowered as in-program, so no miss accepts a key. The wrap stays `certain` and is pinned by the source scan",
  },
]
const TAG_SCAN = "`panic-survivors` `Both` (two tag candidates `_tag` and `kind` on every member): hiding `_tag` from one member in the first tag attempt makes that attempt unusable and the union is re-tagged by `kind`, a different accepted fragment (the base run tags it `_tag`); with `certain` the panic throws and the declaration is refused"
const SURVIVORS: readonly Survivor[] = [
  {
    key: "call-flows.ts:91", how: "fixture", sites: ["src/lower/call-flows.ts|const returned = certain(() => walk.adapter.signatureShape(signature).returnType)"],
    check: { target: "panic-packages/rest", decl: "input.ts#callWithAny", outcome: "refused:TSL-E305" },
    text: "`panic-packages/rest` `callWithAny`: the callback parameter `(x: any) => { length: number }` has no type in the mapper (an `any` parameter), so the relation walks its signature and its declared record result; with the result read lost the array result flows unchecked and the call is extracted (it is refused TSL-E305 in the base run). The T-CHK-04 argument (\"no ES library signature has such a parameter\") was about the ES library; a package can declare one",
  },
  {
    key: "call-flows.ts:185", how: "proof", sites: ["src/lower/call-flows.ts|const signature = certain(() => ctx.adapter.resolvedSignature(node))"],
    text: "a miss takes the argument's contextual type as the parameter type (`contextualType(at)`); the checker computes the contextual type of an argument from the same resolved signature (`getContextualTypeForArgumentAtIndex`), so it is the type `parameterType(signature, i)` answers, and at an excess argument both are undefined and the loop skips it. Attempts (`panic-packages/rest`): an overloaded external (`callOverloaded`: record parameter given an array; `callOverloaded2`: the second overload), a record parameter (`callTakesLength`), a rest parameter (`callArrayRest`), every read faulted one-shot and recurring over the 7 fixtures that reach the line: no violation",
  },
  {
    key: "expr.ts:282/:280", how: "proof",
    sites: ["src/lower/expr.ts|const symbol = certain(() => ctx.adapter.symbolAt(node))", "src/lower/expr.ts|const declared = certain(() => ctx.adapter.typeOfSymbol(symbol))"],
    text: "`declaredTypeOf` is asked only when `typeAt(node)` of a local reference is unmappable, and a miss keeps that unmappable (diagnostic-shaped) type; `lowerFunctionLike` refuses any function that still carries one (the function-level guard that the comment at the call names), and a local binding exists only inside a function body, so there is no accepting path around the guard. Attempts: `hardening` and `mono` reach the line; faulted at every read, one-shot and recurring: no violation. T-CHK-40 counter-fixtures (`panic-survivors`: `usePickOr` and `useFirstSet`, instances whose narrowed `T & {}` has no TSIR shape where the declared `T` does; `narrowedNull`, `narrowedOpt`, `narrowedLet`, narrowings whose type does map), each wrap removed in turn and every read faulted one-shot and recurring: no violation",
  },
  {
    key: "expr.ts:849", how: "proof",
    sites: ["src/lower/expr.ts|const symbol = certain(() => ctx.adapter.symbolAt(target))", "src/lower/expr.ts|const symbol = certain(() => ctx.adapter.symbolAt(target))#2"],
    text: "(a) `esConstructorOrigin`: a miss gives no ES constructor origin, so `new Map(...)` is taken for a user class, whose lowering refuses an unknown class (the library constructor has no class declaration of the program). (b) `extCallReceiverNode`: a miss reads the qualifier as a value and returns it as the receiver node; lowering the qualifier (a namespace, class, enum or function identifier) as a value refuses it (TSL-E213), the refusal the same call gets when the qualifier is lowered for the receiver. Attempts: `panic` and `expr` (a), `panic-packages` and `panic-packages/rest` (b), every read: no violation. T-CHK-40 counter-fixtures, each wrap removed in turn and every read faulted one-shot and recurring: (a) `panic-survivors` `mkMap` (`new Map<string, Opt>()`) and `mkSet` (`new Set(xs)`); (b) `panic-packages/rest` `nsCall` (`s.NS.twice(n)`, an ambient namespace member), `nsInnerCall` (`s.NS.Inner.thrice(n)`, a nested namespace) and `classCall` (`s.Maker.make(n)`, a class qualifier): no violation",
  },
  {
    key: "expr.ts:1262", how: "proof", sites: ["src/lower/expr.ts|const contextual = certain(() => ctx.adapter.contextualType(node))"],
    text: "all four callers (the conditional, the spread merge, the array literal, `contextualRecordFor` of an object literal) ask for the contextual type only after `typeAt(node)` was unmappable, and every one of them refuses (the embedded diagnostic, or TSL-E214 \"object literal without a mapped record type\") when it answers undefined: a miss can only refuse. Attempts (`panic-survivors`: `mkOpt`, `mkOpt2`, `arrOpt`, `callOpt`, `spreadOpt`, `holdOpt`; `partialLit` of `panic`): no violation. T-CHK-40 counter-fixtures (`panic-survivors`: the conditionals `condUndef` and `condPair`, the spreads `spreadSpread` and `spreadB`, the nested array literals `nestedArr` and `nestedEmpty`), wrap removed and every read faulted one-shot and recurring: no violation",
  },
  {
    key: "expr.ts:1431", how: "fixture",
    sites: ["src/lower/expr.ts|if (declaration === undefined || certain(() => ctx.adapter.sourceFileOf(declaration))?.fileName.endsWith(\".d.ts\") === true) return undefined"],
    check: { target: "panic-packages/rest", decl: "input.ts#hostKey2", outcome: "refused:TSL-E214" },
    text: "`panic-packages/rest` `hostKey2` (reviewer counter-fixture to the T-CHK-13 proof \"a host constant has no initializer\"): a declaration file may hold `export const KEYLIT2 = \"n\"` with a literal initializer and no `declare` keyword (the file is ambient as a whole). With the source-file read lost the `.d.ts` test is skipped, the declaration is read as in-program and the key lowers with the host's value (`{ [s.KEYLIT2]: v }` is extracted instead of refused TSL-E214). The `declare const` form (`hostKey`) is caught by the `declare` modifier test that follows, so it does not discriminate",
  },
  {
    key: "types.ts:744", how: "fixture", sites: ["src/types/naming.ts|const flat = members.flatMap((member) => certain(() => ctx.adapter.unionParts(member)))"],
    check: { target: "effect-adapter", decl: "data.ts#AnyFailure", outcome: "typeOnly:", item: { id: "data.ts#AnyFailure", contains: '"tagField":"_tag"' } },
    text: "`effect-adapter` `AnyFailure = AppError | Missing` (a union alias flattening another union alias, T-CHK-05): without the part list of the nested alias, the flattened members are the alias itself and the tagged union is mapped from the wrong members (the T-CHK-04 sweep did not have this fixture). `panic-survivors` `Outer`/`OuterSame` are the attempts to build it from plain records: they refuse either way (see types.ts:998)",
  },
  {
    key: "types.ts:998", how: "proof", sites: ["src/types/map-type.ts|return mapUnion(ctx, certain(() => adapter.unionParts(type)), at, depth, aliasName)"],
    text: "a miss returns the part list `[type]`, the union ITSELF as its only part. `mapUnion` of one part that is a union: it is neither `undefined` nor `null`, `literalParts` is undefined (a union has no literal value: `isLiteralType` is false for a union type), and a union is not an `object` fact, so neither the discriminated-union branch nor the literal branch applies and the last statement returns TSL-E103 (a refusal, never a mapped union). Exhaustive faults over `panic`, `panic-survivors` and `checker-string-fidelity`: no violation",
  },
  {
    key: "types.ts:1004", how: "proof", sites: ["src/types/map-type.ts|return mapIntersection(ctx, certain(() => adapter.intersectionParts(type)), at, depth)"],
    text: "a miss returns `[type]`, the intersection ITSELF; `mapIntersection` starts by refusing TSL-E108 when a member has no `object` fact, and an intersection type carries the `intersection` flag and never the `object` flag, so the single member fails that test before any property is read. Attempts (`panic-survivors`: `Inter2`, `InterOpt`, `InterNarrow`, `InterSame`, `InterConflict`, `InterEmpty`), every read: refused TSL-E108 or identical",
  },
  { key: "types.ts:1158", how: "fixture", sites: ["src/types/map-type.ts|const props = certain(() => ctx.adapter.properties(member))"], check: { target: "panic-survivors", decl: "input.ts#bothTag", outcome: "extracted:", item: { id: "input.ts#Both", contains: '"tagField":"_tag"' } }, text: TAG_SCAN },
  { key: "types.ts:1162", how: "fixture", sites: ["src/types/map-type.ts|const type = certain(() => ctx.adapter.typeOfSymbol(symbol))"], check: { target: "panic-survivors", decl: "input.ts#bothTag", outcome: "extracted:", item: { id: "input.ts#Both", contains: '"tagField":"_tag"' } }, text: TAG_SCAN },
  { key: "types.ts:1203", how: "fixture", sites: ["src/types/map-type.ts|const checkerProps = certain(() => ctx.adapter.properties(member))"], check: { target: "panic-survivors", decl: "input.ts#bothTag", outcome: "extracted:", item: { id: "input.ts#Both", contains: '"tagField":"_tag"' } }, text: TAG_SCAN },
  // T-P6-14: the tag reads of `types.ts:1162` and `types.ts:1206` are one wrap since both call `tagOfSymbol`.
  { key: "types.ts:1206", how: "fixture", sites: ["src/types/map-type.ts|const type = certain(() => ctx.adapter.typeOfSymbol(symbol))"], check: { target: "panic-survivors", decl: "input.ts#bothTag", outcome: "extracted:", item: { id: "input.ts#Both", contains: '"tagField":"_tag"' } }, text: TAG_SCAN },
  {
    key: "types.ts:1238", how: "fixture", sites: ["src/types/map-type.ts|const propType = certain(() => ctx.adapter.typeOfSymbol(prop))"],
    check: { target: "panic-survivors", decl: "input.ts#bothTag", outcome: "extracted:", item: { id: "input.ts#Both", contains: '"tagField":"_tag"' } },
    text: "`panic-survivors` `Both`: a field type that cannot be read makes the `_tag` attempt unusable (`usable = false`) and the union is re-tagged by `kind`; the same fixture as the tag scan",
  },
  {
    key: "types.ts:1319", how: "proof", sites: ["src/types/map-type.ts|const propType = certain(() => ctx.adapter.typeOfSymbol(prop))#2"],
    text: "the intersection merge: a miss returns TSL-E116 \"no type found for property\" for the whole intersection, a refusal; no accepting path reads the property type otherwise. Attempts (`panic-survivors` intersections, `types`), every read: no violation. T-CHK-40 counter-fixtures (`panic-survivors`: `InterIdx`, an intersection with an index signature; `InterNested`, a nested record member; `InterTwice`, a record member repeated), wrap removed and every read faulted one-shot and recurring: no violation",
  },
  {
    key: "types.ts:1288", how: "proof", sites: ["src/types/map-type.ts|const inexactTag = members.some((m) => certain(() => ctx.adapter.properties(m)).some((p) => {"],
    text: "the read only chooses the wording of a TSL-E103 raised either way: it runs in the statement that returns `typeDiagnostic(ctx, \"TSL-E103\", ...)` whichever `inexactTag` is; a miss changes the message, not the outcome. T-CHK-40 counter-fixtures (`panic-survivors`: `NoTag`, no tag candidate at all; `WideTag`, a `kind` that is `string` in one member; `SurrogateTag`, a `_tag` spelled `\"\\uD800\"`), wrap removed and every read faulted one-shot and recurring: no violation (each is TSL-E103 either way)",
  },
  {
    key: "types.ts:1291", how: "proof", sites: ["src/types/map-type.ts|const t = certain(() => ctx.adapter.typeOfSymbol(p))"],
    text: "same statement as types.ts:1288: the type read is used only by `inexactStringLiteral` to choose the wording of the TSL-E103 that is returned either way. T-CHK-40 counter-fixtures: the three unions of types.ts:1288, wrap removed and every read faulted one-shot and recurring: no violation",
  },
]

/** T-CHK-13, named kills. The sweep above samples (two panics per asking line); a few `certain` wraps are killed only by one specific
 * read of a hot line, which sampling does not pick. Each entry names such a wrap by the code of its line (not its number) and the
 * fixture, the position of the killing read among the reads of that line (`read k of n of this site`, from the unfaulted trace, so
 * unrelated work that shifts call counts changes nothing) and the fault model. The test runs that one fault and asserts the
 * property; removing the `certain` at the site fails it BY NAME. The census that found each position is the mutation run recorded
 * in the T-CHK-13 handoff (`PANIC_SITE=<file:line> PANIC_SITE_ALL=1 PANIC_SAMPLES=100000 PANIC_STATIC=0`). */
interface NamedKill {
  /** `src/types.ts|<trimmed line>` (a repeat is `#2`), the id `sites()` gives. */
  readonly site: string
  readonly target: string
  /** 0-based position among the reads of the line in the unfaulted run of `target`; negative counts from the end. */
  readonly read: number
  readonly sticky: boolean
}
const NAMED_KILLS: readonly NamedKill[] = [
  // The type arguments of a reference type: the array a library call returns (`arrayOf`), read 33 of the 145 reads of the line in `panic`.
  { site: "src/types/naming.ts|return certain(() => ctx.adapter.typeArguments(type))", target: "panic", read: 33, sticky: false },
  // The union parts of an unnamed union (the rest parameter of an external).
  { site: "src/types/map-type.ts|return mapUnion(ctx, certain(() => adapter.unionParts(type)), at, depth, nameHint)", target: "panic-packages/rest", read: 0, sticky: true },
  // The `array` fact of a type, settled together with `tuple`.
  { site: 'src/types/map-type.ts|if (certain(() => facts.has("array"))) {', target: "panic-packages/rest", read: 0, sticky: true },
  // The property table of an object type.
  { site: "src/types/structural.ts|let properties = certain(() => ctx.adapter.properties(type))", target: "panic", read: 0, sticky: true },
  // The tag scan and the field mapping of a union whose members carry two tag candidates (`Both`): the `_tag` attempt is unusable and the union is re-tagged `kind`.
  { site: "src/types/map-type.ts|const props = certain(() => ctx.adapter.properties(member))", target: "panic-survivors", read: 1, sticky: false },
  { site: "src/types/map-type.ts|const type = certain(() => ctx.adapter.typeOfSymbol(symbol))", target: "panic-survivors", read: 1, sticky: false },
  { site: "src/types/map-type.ts|const checkerProps = certain(() => ctx.adapter.properties(member))", target: "panic-survivors", read: 1, sticky: false },
  { site: "src/types/map-type.ts|const propType = certain(() => ctx.adapter.typeOfSymbol(prop))", target: "panic-survivors", read: 0, sticky: false },
  // The parts of a union alias flattened into another union (`AnyFailure = AppError | Missing`).
  { site: "src/types/naming.ts|const flat = members.flatMap((member) => certain(() => ctx.adapter.unionParts(member)))", target: "effect-adapter", read: 0, sticky: true },
  // The parameter symbols and the return type of a signature (`String#replace`'s callback parameter, `replaceCallback`).
  { site: "src/types/structural.ts|const type = certain(() => ctx.adapter.typeOfSymbol(parameter))", target: "panic", read: 24, sticky: false },
  { site: "src/types/structural.ts|const returnType = certain(() => shape.returnType)", target: "panic", read: 20, sticky: false },
  // The source file of a constant's declaration (a package declaration file holds `export const K = "n"` with an initializer): a lost read makes a host constant in-program (`hostKey2`).
  { site: "src/lower/expr.ts|if (declaration === undefined || certain(() => ctx.adapter.sourceFileOf(declaration))?.fileName.endsWith(\".d.ts\") === true) return undefined", target: "panic-packages/rest", read: 0, sticky: true },
  // T-CHK-14, the monomorphization planner (`src/mono.ts`). The census over every `certain` of the file (each removed in turn, every read of the line faulted one-shot and recurring, over `mono`, `mono-defaults` and `mono-faults`) found six killed; the others are argued in `MONO_EQUIVALENT`. T-CHK-43 made `unionParts` a kill (the matching step reads it) and four of the six equivalent (the structure reads of `unifyAgainst` and the type parameter's symbol: every candidate now comes from the one instantiation the checker resolved, so a lost read drops a candidate and never changes one; the census over the four mono fixtures confirms it) and moved them there; it added six wraps, all argued.
  // T-CHK-43: the union parts of an argument a union formal is matched against (`un(x)`, read 1 of `mono-inference`): a part list lost without a panic reads as the union itself, nothing matches, and T binds the whole `number | undefined` again (the instance `un__opt(num,undef)`, another accepted fragment). Argued equivalent by T-CHK-14; the matching step made it load-bearing.
  { site: "src/mono.ts|return adapter.typeFacts(type).has(\"union\") ? certain(() => adapter.unionParts(type)) : undefined", target: "mono-inference", read: 1, sticky: false },
  // The symbol of a type parameter's name (the declared parameters of the generic whose call is `cb(() => 1)`, the second-to-last inferred call of `mono-inference`; T-CHK-43 moved it from `au2(r)`, now an instance): without it the occurrence rule does not know which identifier is the parameter, and the default fills a parameter TypeScript infers.
  { site: "src/mono.ts|const symbol = certain(() => adapter.symbolAt(nameNode))#2", target: "mono-inference", read: -2, sticky: false },
  // The symbol of an identifier inside a supplied parameter's type (the same rule, walking the type).
  { site: "src/mono.ts|const symbol = certain(() => adapter.symbolAt(node))", target: "mono-defaults", read: 1, sticky: false },
  // T-CHK-40, the relation's `holdsNoRecord` walk (R8) over an object parameter the mapper rejects (`panic-packages/rest`, the
  // `callTakes*Holder` calls; `RELATION_WALK` below has every wrap of the walk). A lost read answers "no member here", the walk finds no
  // declared record, and R8 relates the record argument vacuously (the call is extracted; refused TSL-E305 unfaulted). The `panic` sweep
  // swept these lines first (with ES library callees only, whose members are all inert), so the sampled picks never fault them here.
  // The property table of the parameter (`takesHolder`'s `{ inner: Len; tag?: any }`), the first read of the line.
  { site: "src/lower/call-flows.ts|const properties = certain(() => walk.adapter.properties(type)).map((symbol) => certain(() => walk.adapter.typeOfSymbol(symbol)))", target: "panic-packages/rest", read: 0, sticky: false },
  // The index signatures of the nested `{ [k: string]: Len; tag?: any }` (`takesIndexHolder`), read 3 of the 6 reads of the line.
  { site: "src/lower/call-flows.ts|const indexed = certain(() => walk.adapter.indexInfos(type)).map((info) => info.value)", target: "panic-packages/rest", read: 3, sticky: false },
  // The call signatures of the nested `{ (): Len; tag?: any }` (`takesCallHolder`), the sixth `callSignatures` read and read 5 of the line.
  { site: "src/lower/call-flows.ts|const signatures = certain(() => walk.adapter.callSignatures(type)).flatMap((signature) => [certain(() => walk.adapter.signatureShape(signature).returnType)])", target: "panic-packages/rest", read: 5, sticky: false },
  // T-CHK-47, the census survivors killed by a new fixture (`CENSUS_SURVIVORS` below has the argument of each). Every fixture is in a
  // target an earlier target already swept those lines for, so the sampled picks never fault them there.
  // R5's slot list of `takesLenAnyPair`'s `readonly [Len, any]` (`callTakesLenAnyPair`), the first read of the line in `rest`.
  { site: "src/lower/call-flows.ts|const slots = certain(() => walk.adapter.tupleElements(param))", target: "panic-packages/rest", read: 0, sticky: false },
  // The canonical symbol of `new Set<string, number>()` under `import Set = globalThis.Map` (`mkSetNamed`).
  { site: "src/lower/expr.ts|const canonical = certain(() => ctx.adapter.canonicalSymbol(symbol))", target: "panic-packages/rest", read: 0, sticky: false },
  // The intersection list of the branded tuple member of `brandedTupleOrArrayRest`'s rest union.
  { site: "src/lower/module.ts|const tupleish = (type: TypeRef): boolean => certain(() => ctx.adapter.intersectionParts(type)).some((member) => decodeTuple(member) !== undefined)", target: "panic-packages/rest", read: 10, sticky: false },
  // The part list of `tupleOrArrayRest`'s rest union.
  { site: "src/lower/module.ts|const unionMembers = certain(() => ctx.adapter.unionParts(restType))", target: "panic-packages/rest", read: 6, sticky: false },
  // The `array` fact of the array member of `tupleAndArrayRest`'s rest intersection.
  { site: "src/lower/module.ts|const memberIsArray = members.map((member) => certain(() => ctx.adapter.typeFacts(member).has(\"array\")))", target: "panic-packages/rest", read: 15, sticky: false },
  // The refused-enum check of `idMixed`'s `Mixed.A | Mixed.B` (T-CHK-26): it misses only when every part's read misses, a recurring panic.
  { site: "src/types/map-type.ts|const partSymbol = certain(() => ctx.adapter.typeSymbol(part))", target: "panic-survivors", read: 0, sticky: true },
  { site: "src/types/map-type.ts|const ownerSymbol = certain(() => ctx.adapter.parentSymbol(partSymbol))", target: "panic-survivors", read: 0, sticky: true },
  // The index signatures of `CallIdx` (`applyCallIdx`), and the type symbol of the package interface `NumFn` (`applyNumFn`).
  { site: "src/types/structural.ts|certain(() => ctx.adapter.indexInfos(type)).length === 0 &&", target: "panic-packages/rest", read: 34, sticky: false },
  { site: "src/types/structural.ts|const symbol = certain(() => ctx.adapter.typeSymbol(type))", target: "panic-packages/rest", read: 91, sticky: false },
]

describe("named kills: the wraps the sampled sweep does not pick (T-CHK-13)", () => {
  it.skipIf(!STATIC)("every entry names a wrap that still exists, once, in a fixture that reaches it", () => {
    const all = sites()
    for (const kill of NAMED_KILLS) {
      const site = all.find((candidate) => candidate.id === kill.site)
      expect(site, `${kill.site}: the wrap moved, changed or was removed`).toBeDefined()
      expect(site!.wrapped, kill.site).toBe(true)
      expect(FIXTURES.some((candidate) => nameOf(candidate) === kill.target), `${kill.site}: no such target ${kill.target}`).toBe(true)
    }
    expect(new Set(NAMED_KILLS.map((kill) => `${kill.site}|${kill.target}|${kill.read}|${kill.sticky}`)).size).toBe(NAMED_KILLS.length)
  })

  for (const kill of NAMED_KILLS) {
    it.skipIf(ONLY_FIXTURES !== undefined && !ONLY_FIXTURES.includes(kill.target.split("/")[0]!))(
      `${kill.site}: read ${kill.read}${kill.sticky ? " recurring" : ""} in ${kill.target}`,
      async () => {
        // Found by the normalized text, so a census that removes this very `certain` (or its twin) still runs the fault: the pin test
        // above is what notices a removed wrap; this test is what notices that no fault is accepted without it.
        const site = sites().find((candidate) => candidate.norm === normalizedId(kill.site))
        expect(site, "the line moved or changed: update the entry").toBeDefined()
        const target = FIXTURES.find((candidate) => nameOf(candidate) === kill.target)!
        const traced = await traceOf(kill.target)
        const reads = traced.keys.flatMap((key, index) => (consumerOf(key) === site!.at ? [index] : []))
        const at = reads[kill.read < 0 ? reads.length + kill.read : kill.read]
        expect(at, `${kill.target} makes ${reads.length} reads at ${site!.at}`).toBeDefined()
        console.log("NAMED", kill.site.slice(-40), reads.length, at, traced.keys[at!])
        const faulty = await run(target, at, false, kill.sticky)
        expect(entryFailures(traced, faulty)).toEqual([])
      },
      120_000,
    )
  }
})

describe("the 17 reached survivors of the bounded sweep each have a fixture or a proof (T-CHK-13)", () => {
  it("every T-CHK-04 survivor has exactly one entry", () => {
    expect(SURVIVORS.map((entry) => entry.key)).toEqual([...SURVIVOR_KEYS])
  })

  it.skipIf(!STATIC)("every entry names wraps that still exist in the swept files", () => {
    const ids = new Set(sites().filter((site) => site.wrapped).map((site) => site.id))
    for (const entry of [...SURVIVORS, ...RETIRED]) for (const site of entry.sites) expect(ids.has(site), `${entry.key}: ${site}`).toBe(true)
  })

  for (const entry of SURVIVORS.filter((candidate) => candidate.how === "fixture")) {
    it.skipIf(ONLY_FIXTURES !== undefined && !ONLY_FIXTURES.includes(entry.check!.target.split("/")[0]!))(`${entry.key}: the fixture input is still there and lowers as the entry says`, async () => {
      const check = entry.check!
      const base = await traceOf(check.target)
      const found = Object.entries(base.outcomes).find(([decl]) => decl.endsWith(check.decl))
      expect(found, `${check.target} has no declaration ${check.decl}`).toBeDefined()
      expect(found![1]).toBe(check.outcome)
      if (check.item !== undefined) {
        const item = [...base.items].find(([id]) => id.endsWith(check.item!.id))
        expect(item, `${check.target} has no item ${check.item.id}`).toBeDefined()
        expect(item![1]).toContain(check.item.contains)
      }
    })
  }
})

/** T-CHK-14: the `certain` wraps of the monomorphization planner (`src/mono.ts`). Once a default is read, a lost read can change which
 * instance a call gets, so every wrap is either killed by name (`NAMED_KILLS` above: the three a fixture of the sweep exposes; T-CHK-43 moved
 * four former kills here and `unionParts` there) or argued here.
 * The census behind both is the T-CHK-05 mutation census: each `certain` of the file removed in turn, every read of its line faulted
 * one-shot and recurring (`PANIC_SITE=src/mono.ts:<line> PANIC_SITE_ALL=1 PANIC_SAMPLES=100000 PANIC_STATIC=0`), over `mono`,
 * `mono-defaults` and `mono-faults`. An argued wrap also names a declaration of a fixture that reaches it, so the argument is tied to an input. */
interface MonoEquivalent {
  /** The `sites()` id of the wrap. */
  readonly site: string
  /** A declaration of a fixture that reaches the wrap, with the outcome it has when every read succeeds. */
  readonly reached: { readonly target: string; readonly decl: string; readonly outcome: string }
  readonly text: string
}
const MISS_REFUSES_CALL = "a miss makes the call site unplanned: it has no entry in `instanceByCall` and its callee, a collected generic, is in `genericDeclIds`, so lowering refuses the call TSL-E122 (`lower/expr.ts`, \"has no resolvable type-argument tuple\"); an instance another call resolved is unchanged"
const LOST_CANDIDATE = "every candidate comes from the parameter types of the one instantiation the checker resolved for the call (T-CHK-43), so all candidates of a parameter are the same type: a lost read here makes one structural position bind nothing (a leaf, or a failed member attempt of a union formal), which drops a candidate and never adds or changes one; a parameter left with no candidate is refused (no candidate and no default) or kept from its default by the occurrence rule, which reads the supplied parameter's spelled type"
const MONO_EQUIVALENT: readonly MonoEquivalent[] = [
  {
    site: "src/mono.ts|const symbol = certain(() => adapter.typeSymbol(type))",
    reached: { target: "mono", decl: "helpers.ts#pickFallback__str", outcome: "extracted:" },
    text: `a type parameter whose symbol is lost has no name: the unification at that position answers false (a failed member attempt of a union formal, or an unresolved call). A T-CHK-14 kill (read 7 of \`mono\`) until T-CHK-43: ${LOST_CANDIDATE}. Census (T-CHK-43, \`certain\` removed, every read one-shot and recurring over \`mono\`, \`mono-defaults\`, \`mono-faults\`, \`mono-inference\`): no violation`,
  },
  {
    site: "src/mono.ts|return certain(() => adapter.typeArguments(type)) ?? []",
    reached: { target: "mono-faults", decl: "input.ts#useTwoArr", outcome: "extracted:" },
    text: `lost type arguments read as none, so the reference is walked as a leaf or by its properties. A T-CHK-14 kill through \`twoArr(x, y)\` (two conflicting argument candidates) until T-CHK-43: the resolved signature gives both parameters TypeScript's supertype, ${LOST_CANDIDATE}. Census (as above): no violation`,
  },
  {
    site: "src/mono.ts|const symbols = certain(() => adapter.properties(type))",
    reached: { target: "mono-faults", decl: "input.ts#useTwoRec", outcome: "extracted:" },
    text: `a lost property table reads as no properties: the position is a leaf. A T-CHK-14 kill through \`twoRec(x, y)\` until T-CHK-43: ${LOST_CANDIDATE}. Census (as above): no violation`,
  },
  {
    site: "src/mono.ts|return symbols.map((symbol, i) => ({ name: names[i]!, type: certain(() => adapter.typeOfSymbol(symbol)) })).filter((p) => p.name !== \"\")",
    reached: { target: "mono-faults", decl: "input.ts#useTwoRec", outcome: "extracted:" },
    text: `a lost property type skips that property (\`formalType === undefined || actualType === undefined\`). A T-CHK-14 kill through \`twoRec(x, y)\` until T-CHK-43: ${LOST_CANDIDATE}. Census (as above): no violation`,
  },
  {
    site: "src/mono.ts|const symbol = certain(() => adapter.symbolAt(nameNode))",
    reached: { target: "mono-faults", decl: "input.ts#lone__str", outcome: "extracted:" },
    text: "`collectGenerics`: a generic whose name symbol is lost is not collected, but lowering decides that a function is generic from its own type parameters (`lowerGenericInstances` runs for every declaration with type parameters), finds no instance for it and refuses it TSL-E122; a caller then names a refused declaration (TSL-E217). `lone<T = string>(n)` mentions its parameter nowhere, so it is exactly the generic that would otherwise lower as an ordinary function: the fault run refuses it. Every read: no violation",
  },
  {
    site: "src/mono.ts|walk(initializer, { name, symbol: certain(() => adapter.symbolAt(view.name)) })",
    reached: { target: "mono-faults", decl: "input.ts#lone2__str", outcome: "extracted:" },
    text: "the arrow-generic twin of the line above: the owner's symbol is lost, the arrow is not collected, and `lowerGenericInstances` (taken for an initializer with type parameters) refuses it for lack of an instance. `lone2` is the arrow that mentions its parameter nowhere. Every read: no violation",
  },
  {
    site: "src/mono.ts|let calleeSymbol = certain(() => adapter.symbolAt(callee))",
    reached: { target: "mono-defaults", decl: "input.ts#useF", outcome: "extracted:" },
    text: `${MISS_REFUSES_CALL}. Every read: no violation`,
  },
  {
    site: "src/mono.ts|calleeSymbol = certain(() => adapter.canonicalSymbol(calleeSymbol!))",
    reached: { target: "mono", decl: "input.ts#crossFile", outcome: "extracted:" },
    text: `an imported generic: a miss leaves the alias symbol, which is not a key of the collected generics, so ${MISS_REFUSES_CALL.replace(/^a miss makes the call site unplanned: /, "the call site is unplanned: ")}. Every read: no violation`,
  },
  {
    site: "src/mono.ts|const argType = certain(() => adapter.typeAt(argNode))",
    reached: { target: "mono-defaults", decl: "input.ts#useFNumber", outcome: "extracted:" },
    text: "an explicit type argument whose type is lost: the next line returns the unresolved-tuple result (`argType === undefined`), never a tuple built from the arguments that remain. Every read: no violation",
  },
  {
    site: "src/mono.ts|const formal = certain(() => adapter.typeAt(formalNode))",
    reached: { target: "mono-defaults", decl: "input.ts#useDInferred", outcome: "extracted:" },
    text: "a lost parameter type: the next line returns the unresolved-tuple result whichever candidates the other arguments gave (so a lost read cannot hide a conflict between candidates: unlike the structure reads of `unifyAgainst`, it ends the whole call). Every read: no violation",
  },
  {
    site: "src/mono.ts|const resolved = certain(() => adapter.resolvedSignature(call))",
    reached: { target: "mono-inference", decl: "input.ts#useAu", outcome: "extracted:" },
    text: "T-CHK-43, the call's resolved signature: a miss is `undefined`, `instantiatedParameterTypes` answers `undefined` and the call is unresolved (`the checker resolved no instantiation`), never inferred from the argument types instead. A lost read only refuses. Every read: no violation",
  },
  {
    site: "src/mono.ts|const declared = certain(() => adapter.declaredSignature(resolved))",
    reached: { target: "mono-inference", decl: "input.ts#useAu", outcome: "extracted:" },
    text: "the declared signature the resolved one was instantiated from: a miss is `undefined`, the same early `undefined` as the resolved signature above: the call is unresolved. Every read: no violation",
  },
  {
    site: "src/mono.ts|if (certain(() => adapter.signatureShape(declared).typeParameters).length !== generic.typeParamNames.length) return undefined",
    reached: { target: "mono-inference", decl: "input.ts#useAu", outcome: "extracted:" },
    text: "the declared signature's type parameters: a miss reads `[]`, which never equals the count of a collected generic (at least one), so the call is unresolved. Every read: no violation",
  },
  {
    site: "src/mono.ts|const parameters = certain(() => adapter.signatureShape(resolved).parameters)",
    reached: { target: "mono-inference", decl: "input.ts#useAu", outcome: "extracted:" },
    text: "the resolved signature's parameter symbols: a miss reads `[]`, which differs from the declaration's parameter count whenever it has a parameter (the call is unresolved); with none, no parameter type is ever read and the tuple is the one the defaults give unfaulted. Every read: no violation",
  },
  {
    site: "src/mono.ts|return parameters.map((symbol) => certain(() => adapter.typeOfSymbol(symbol)))",
    reached: { target: "mono-inference", decl: "input.ts#useAu", outcome: "extracted:" },
    text: "an instantiated parameter's type: a miss is `undefined`, and `resolveTuple` returns the unresolved-tuple result for a supplied parameter (`actual === undefined`); a parameter past the supplied arguments is never read. Every read: no violation",
  },
  {
    site: "src/mono.ts|return certain(() => adapter.nonNullable(actual)) ?? \"unresolvable\"",
    reached: { target: "mono-inference", decl: "input.ts#useUe", outcome: "extracted:" },
    text: "T-CHK-43, the argument without its `null`/`undefined` once those were all the members a union formal matched (`ue(x)` with `x: \"a\" | \"b\" | undefined`): a miss is `undefined`, read as `\"unresolvable\"`, so the unification fails and the call is unresolved (never a member of the remainder: `ul` is the row that shows that refusal). Every read: no violation",
  },
  {
    site: "src/mono.ts|const callType = certain(() => adapter.typeAt(call))",
    reached: { target: "mono-defaults", decl: "input.ts#useF", outcome: "extracted:" },
    text: "`returnTypeAgrees` (a default was used): a lost call type answers false, so the default is not used and the call is unresolved. The check can only grow the refusals. `cr` is the row that shows it deciding (refused when the call's type disagrees). Every read: no violation",
  },
  {
    site: "src/mono.ts|const functionType = certain(() => adapter.typeAt(declaration))",
    reached: { target: "mono-defaults", decl: "input.ts#useF", outcome: "extracted:" },
    text: "`returnTypeAgrees`: a lost type of the declaration answers false (the next line), the call is unresolved. Every read: no violation",
  },
  {
    site: "src/mono.ts|const signatures = certain(() => adapter.callSignatures(functionType))",
    reached: { target: "mono-defaults", decl: "input.ts#useF", outcome: "extracted:" },
    text: "`returnTypeAgrees`: a lost signature list reads as `[]` (not exactly one signature), so there is no declared return and the check answers false: the call is unresolved. Every read: no violation",
  },
  {
    site: "src/mono.ts|const declared = signature === undefined ? undefined : certain(() => adapter.signatureShape(signature).returnType)",
    reached: { target: "mono-defaults", decl: "input.ts#useF", outcome: "extracted:" },
    text: "`returnTypeAgrees`: a lost return type answers false (`declared === undefined`): the call is unresolved. Every read: no violation",
  },
  {
    site: "src/mono.ts|const defaultNode = typeParameter === undefined ? undefined : certain(() => adapter.typeParameterDefault(typeParameter))",
    reached: { target: "mono-defaults", decl: "input.ts#useF", outcome: "extracted:" },
    text: "a lost default reads as \"no default\": the parameter is unresolved (`type parameter T has no inference candidate and no default`), the same refusal a parameter without a default gets (`bare`). A lost read removes a binding; it never supplies one. Every read: no violation",
  },
  {
    site: "src/mono.ts|const defaultType = certain(() => adapter.typeAt(defaultNode))",
    reached: { target: "mono-defaults", decl: "input.ts#useF", outcome: "extracted:" },
    text: "a default whose checker type is lost: unresolved (`the default of type parameter T has no checker type`). Every read: no violation",
  },
  {
    site: "src/mono.ts|return certain(() => adapter.substitutionBase(type))",
    reached: { target: "substitution-base", decl: "input.ts#second__num", outcome: "extracted:" },
    text: `T-P6-65, the base of a substitution type (\`NoInfer<T>\`): a miss is \`undefined\`, and \`unifyAgainst\` answers false at that position (a failed member attempt of a union formal, or an unresolved call), never the constraint: ${LOST_CANDIDATE}. Every read: no violation`,
  },
]

describe("every certain wrap of src/mono.ts is killed by name or argued (T-CHK-14)", () => {
  const monoSites = (): string[] => sites().filter((site) => site.wrapped && site.id.startsWith("src/mono.ts|")).map((site) => site.id)
  const killed = (): string[] => NAMED_KILLS.filter((kill) => kill.site.startsWith("src/mono.ts|")).map((kill) => kill.site)

  it.skipIf(!STATIC)("each wrap is in exactly one of NAMED_KILLS and MONO_EQUIVALENT, and each entry names a wrap that exists", () => {
    const argued = MONO_EQUIVALENT.map((entry) => entry.site)
    expect([...killed(), ...argued].sort()).toEqual(monoSites().sort())
    expect(new Set(argued).size).toBe(argued.length)
  })

  for (const entry of MONO_EQUIVALENT) {
    it.skipIf(ONLY_FIXTURES !== undefined && !ONLY_FIXTURES.includes(entry.reached.target.split("/")[0]!))(`${entry.site.slice(12, 70)}: the fixture declaration that reaches it still lowers as argued`, async () => {
      const base = await traceOf(entry.reached.target)
      const found = Object.entries(base.outcomes).find(([decl]) => decl.endsWith(entry.reached.decl))
      expect(found, `${entry.reached.target} has no declaration ${entry.reached.decl}`).toBeDefined()
      expect(found![1]).toBe(entry.reached.outcome)
    })
  }
})

/** T-CHK-40: every `certain` wrap of the call-flow relation's record walk (`isInert` and `holdsNoRecord` in `src/lower/call-flows.ts`, R8
 * and the unknown-element cases of R4 and R5). T-CHK-13's census (`PANIC_SITE=<line> PANIC_SITE_ALL=1 PANIC_SAMPLES=100000 PANIC_STATIC=0`,
 * each wrap removed in turn) found all of them surviving every read, one-shot and recurring, over the fixtures then reaching the walk
 * (`panic`, `effect-adapter`: ES library callees, whose members are all inert). Each is now killed by name (`NAMED_KILLS`, through the
 * `callTakes*Holder` calls of `panic-packages/rest`: an object parameter the mapper rejects that holds a declared record at the place the
 * wrap reads) or argued here: a miss there is the conservative answer for every input. `key` is the T-CHK-13 census line (`de712c1f`).
 * A line with two wraps has an entry per wrap, in the order of the line; `reached` names a declaration whose relation reads the wrap. */
interface RelationWrap {
  readonly key: string
  readonly site: string
  /** The adapter query of the wrap. */
  readonly query: string
  readonly how: "kill" | "proof"
  readonly reached: { readonly target: string; readonly decl: string; readonly outcome: string }
  readonly text: string
}
const RELATION_WALK: readonly RelationWrap[] = [
  {
    key: "call-flows.ts:101", site: "src/lower/call-flows.ts|const facts = certain(() => [...walk.adapter.typeFacts(type)])", query: "typeFacts (the settled tuple/array facts)", how: "proof",
    reached: { target: "panic-packages/rest", decl: "input.ts#callTakesHolder", outcome: "refused:TSL-E305" },
    text: "the only contained reads of the enumeration are the deferred `isTupleType` and `isArrayType` of an object type (`decodeTypeFacts`), whose miss leaves `tuple` or `array` out of the set; both are added only beside `object`, which is not an inert fact, so the set is inert with or without them and `isInert` (R8, and the callback check of R6) answers the same for every input. Attempts: `callTakesHolder`, `callTakesUnionHolder`, `callTakesIndexHolder`, `callTakesCallHolder` (rest) and the ES callees of `panic` and `effect-adapter`, every read of the line one-shot and recurring with the wrap removed: no violation",
  },
  {
    key: "call-flows.ts:143", site: "src/lower/call-flows.ts|if (facts.has(\"union\")) return certain(() => walk.adapter.unionParts(type)).every((part) => holdsNoRecord(walk, part, depth + 1))", query: "unionParts", how: "proof",
    reached: { target: "panic-packages/rest", decl: "input.ts#callTakesUnionHolder", outcome: "refused:TSL-E305" },
    text: "a miss answers `[type]` (the adapter's fallback is the union itself, not `[]`), so `holdsNoRecord` asks the same question of the same union one level deeper: the next read answers it as before, or the bound (`depth > MAX_DEPTH`) answers false. A miss can only turn \"holds no record\" into \"not shown\" (a residual, a refusal), never the reverse. `callTakesUnionHolder` (`{ u: Len | symbol }`) is the input where an empty part list WOULD relate the record vacuously (checked by hand: forcing `[]` at the line extracts the call); with the adapter's answer every read, one-shot and recurring, with the wrap removed, over `panic`, `effect-adapter` and `panic-packages`: no violation",
  },
  {
    key: "call-flows.ts:146", site: "src/lower/call-flows.ts|const properties = certain(() => walk.adapter.properties(type)).map((symbol) => certain(() => walk.adapter.typeOfSymbol(symbol)))", query: "properties", how: "kill",
    reached: { target: "panic-packages/rest", decl: "input.ts#callTakesHolder", outcome: "refused:TSL-E305" },
    text: "`callTakesHolder`: a lost property table reads as no properties, so the parameter `{ inner: Len; tag?: any }` holds no record and R8 relates the `Holder` argument (the call is extracted). Census with the wrap removed, run `PANIC_SITE=src/lower/call-flows.ts:148 PANIC_SITE_ALL=1 PANIC_SAMPLES=100000 PANIC_STATIC=0 PANIC_FIXTURES=panic,effect-adapter,panic-packages` (mode A, today's line 148): 30 violations at 9 of its 12 faulted positions in `panic-packages/rest` (every `callTakes*Holder` call); none at its 4 in `panic` or its 68 in `effect-adapter` (9 of 84 in all; the handoff table's `148 C K5/31` is the by-caller run `PANIC_BY_CALLER=1` of the broad census, not this one)",
  },
  {
    key: "call-flows.ts:146", site: "src/lower/call-flows.ts|const properties = certain(() => walk.adapter.properties(type)).map((symbol) => certain(() => walk.adapter.typeOfSymbol(symbol)))", query: "typeOfSymbol", how: "proof",
    reached: { target: "panic-packages/rest", decl: "input.ts#callTakesHolder", outcome: "refused:TSL-E305" },
    text: "a lost property type is `undefined`, and the walk's last line reads an `undefined` member as \"not shown to hold no record\" (`member !== undefined && ...`): the answer can only become false (a residual, a refusal). Census with the wrap removed, every read one-shot and recurring over `panic`, `effect-adapter` and `panic-packages` (the four holders): no violation",
  },
  {
    key: "call-flows.ts:147", site: "src/lower/call-flows.ts|const indexed = certain(() => walk.adapter.indexInfos(type)).map((info) => info.value)", query: "indexInfos", how: "kill",
    reached: { target: "panic-packages/rest", decl: "input.ts#callTakesIndexHolder", outcome: "refused:TSL-E305" },
    text: "`callTakesIndexHolder`: a lost index-signature list hides the `Len` values of `{ [k: string]: Len; tag?: any }`, the nested parameter holds no record and R8 relates the argument (extracted). Census with the wrap removed, run `PANIC_SITE=src/lower/call-flows.ts:149 PANIC_SITE_ALL=1 PANIC_SAMPLES=100000 PANIC_STATIC=0 PANIC_FIXTURES=panic,effect-adapter,panic-packages` (mode A, today's line 149): 10 violations at 5 of its 12 faulted positions in `panic-packages/rest` (one-shot at the nested read, recurring from it and from each earlier read); none at its 4 in `panic` or its 68 in `effect-adapter` (5 of 84 in all: the handoff table's `149 A K5/84`)",
  },
  {
    key: "call-flows.ts:148", site: "src/lower/call-flows.ts|const signatures = certain(() => walk.adapter.callSignatures(type)).flatMap((signature) => [certain(() => walk.adapter.signatureShape(signature).returnType)])", query: "callSignatures", how: "kill",
    reached: { target: "panic-packages/rest", decl: "input.ts#callTakesCallHolder", outcome: "refused:TSL-E305" },
    text: "`callTakesCallHolder`: a lost signature list hides the `Len` result of `{ (): Len; tag?: any }`, the nested parameter holds no record and R8 relates the argument (extracted). Census with the wrap removed, run `PANIC_SITE=src/lower/call-flows.ts:150 PANIC_SITE_ALL=1 PANIC_SAMPLES=100000 PANIC_STATIC=0 PANIC_FIXTURES=panic,effect-adapter,panic-packages` (mode A, today's line 150): 14 violations at 7 of its 12 faulted positions in `panic-packages/rest`; none at the 4 in `panic` or the 68 in `effect-adapter`; the line's other wrap, `returnType`, adds 2 and 40 positions without a violation (7 of 126 in all: the handoff table's `150 A K7/126`)",
  },
  {
    key: "call-flows.ts:148", site: "src/lower/call-flows.ts|const signatures = certain(() => walk.adapter.callSignatures(type)).flatMap((signature) => [certain(() => walk.adapter.signatureShape(signature).returnType)])", query: "signatureShape(...).returnType", how: "proof",
    reached: { target: "panic-packages/rest", decl: "input.ts#callTakesCallHolder", outcome: "refused:TSL-E305" },
    text: "a lost return type is `undefined`, read by the walk's last line as \"not shown to hold no record\": the answer can only become false. Census with the wrap removed, every read one-shot and recurring over `panic`, `effect-adapter` and `panic-packages` (`callTakesCallHolder` reads it): no violation",
  },
  {
    // The argument split of R2 (`argumentConstituents`), listed UNREACHED until T-CHK-40: a package callee reaches it. Its key is today's line.
    key: "call-flows.ts:239", site: "src/lower/call-flows.ts|const kept = certain(() => walk.adapter.unionParts(source))", query: "unionParts", how: "proof",
    reached: { target: "panic-packages/rest", decl: "input.ts#callTakesLenOrTag", outcome: "refused:TSL-E309" },
    text: "a miss answers `[source]` (the adapter's fallback is the union itself), so the argument is related whole, as one constituent whose checker type is the union: a parameter member keeps it only when the WHOLE union is assignable to that member (which every constituent then is too), and with no such member every member of the parameter must be related (F2, the stricter rule); the split exists to let `undefined` land at the parameter's `undefined`. The second case keeps the whole only where each constituent would also have kept that member; it is argued, not proven for every mapped shape (the whole's mapped type is related where each constituent's was), and stays pinned by the source scan. Inputs (`panic-packages/rest`): `callTakesLenOrTag` (`Len1 | undefined` into `Len | { tag?: any } | undefined`, related; since T-P3-10 the declaration is then refused TSL-E309 by R-External, after the lowering read the wrap) and `callTakesLenOrTagList` (`number[] | undefined` there, refused TSL-E305), every read one-shot and recurring with the wrap removed: no violation",
  },
]

describe("every certain wrap of the relation's record walk is killed by name or argued (T-CHK-40)", () => {
  it.skipIf(!STATIC)("each wrap of the walk's lines has exactly one entry, and each kill has a named kill", () => {
    const all = sites()
    for (const site of new Set(RELATION_WALK.map((entry) => entry.site))) {
      const found = all.find((candidate) => candidate.id === site)
      expect(found, `${site}: the line moved, changed or was removed`).toBeDefined()
      // One entry per wrap: a wrap added to one of these lines needs its own entry.
      const wraps = site.split("|")[1]!.split("certain(() => ").length - 1
      expect(RELATION_WALK.filter((entry) => entry.site === site).length, site).toBe(wraps)
    }
    for (const entry of RELATION_WALK.filter((candidate) => candidate.how === "kill")) {
      expect(NAMED_KILLS.some((kill) => kill.site === entry.site && kill.target === entry.reached.target), `${entry.key} ${entry.query}: no named kill`).toBe(true)
    }
    // The walk's own lines: every `certain` line of `isInert` and `holdsNoRecord` is in the table.
    const source = readFileSync(`${root}/packages/front/src/lower/call-flows.ts`, "utf8")
    const body = (name: string): string[] => {
      const start = source.indexOf(`function ${name}(`)
      return source.slice(start, source.indexOf("\n}\n", start)).split("\n").map((line) => line.trim()).filter((line) => line.includes("certain("))
    }
    expect([...body("isInert"), ...body("holdsNoRecord")].map((line) => `src/lower/call-flows.ts|${line}`).filter((id) => !RELATION_WALK.some((entry) => entry.site === id) && UNREACHED[id] === undefined)).toEqual([])
  })

  for (const entry of RELATION_WALK) {
    it.skipIf(ONLY_FIXTURES !== undefined && !ONLY_FIXTURES.includes(entry.reached.target.split("/")[0]!))(`${entry.key} ${entry.query}: the declaration that reaches it still lowers as stated`, async () => {
      const found = Object.entries((await traceOf(entry.reached.target)).outcomes).find(([decl]) => decl.endsWith(entry.reached.decl))
      expect(found, `${entry.reached.target} has no declaration ${entry.reached.decl}`).toBeDefined()
      expect(found![1]).toBe(entry.reached.outcome)
    })
  }
})

/** T-CHK-47: the 64 survivors of the T-CHK-40 census that no table above covered (C09.50). The census removed each `certain` of
 * `call-flows.ts`, `expr.ts`, `module.ts` and `types.ts` in turn and faulted the reads of its line (`PANIC_SITE=<file:line> PANIC_STATIC=0`,
 * mode A `PANIC_SITE_ALL=1 PANIC_SAMPLES=100000`, mode C `PANIC_BY_CALLER=1`); these survived it. Each now has a fixture that kills it
 * (`kill`: a `NAMED_KILLS` entry faults its killing read, and the named kill fails BY NAME with the wrap removed) or a written argument
 * (`proof`) from the adapter's fallback answer (`tsapi.ts`: a contained miss answers `undefined`, `[]`, `[type]`, `""` or `false`) that the
 * miss refuses, or lowers the same, for every input. `key` is the T-CHK-40 census row (tree `7208702d`), `#2` the second wrap of its
 * line; `wrap` is the wrap's position on today's line and `query` the start of its wrapped expression; `reached` names a declaration
 * whose lowering reads the wrap (found by faulting the line with the wrap in place: the declaration is refused `TSL-E241`). A proof
 * that names counter-inputs ran them with the wrap removed and every read of the line faulted, one-shot and recurring: no violation. */
interface CensusWrap {
  readonly key: string
  readonly site: string
  readonly wrap: number
  readonly query: string
  readonly how: "kill" | "proof"
  readonly reached: { readonly target: string; readonly decl: string; readonly outcome: string }
  readonly text: string
}
const CENSUS_KEYS = [
  "call-flows.ts:168", "call-flows.ts:221", "call-flows.ts:308", "call-flows.ts:339", "call-flows.ts:363", "call-flows.ts:364", "call-flows.ts:375", "call-flows.ts:406",
  "call-flows.ts:469", "call-flows.ts:471", "call-flows.ts:612", "call-flows.ts:613",
  "expr.ts:264", "expr.ts:264#2", "expr.ts:265", "expr.ts:270", "expr.ts:272", "expr.ts:405", "expr.ts:667", "expr.ts:1181", "expr.ts:1202", "expr.ts:1237",
  "expr.ts:1326", "expr.ts:1328", "expr.ts:1328#2", "expr.ts:1400", "expr.ts:1406", "expr.ts:1440", "expr.ts:1447", "expr.ts:1469", "expr.ts:1470", "expr.ts:1485",
  "expr.ts:1490", "expr.ts:1530", "expr.ts:1840",
  "module.ts:823", "module.ts:824", "module.ts:976", "module.ts:1503", "module.ts:1642", "module.ts:1665", "module.ts:1668", "module.ts:1669",
  "types.ts:554", "types.ts:605", "types.ts:610", "types.ts:611", "types.ts:652", "types.ts:691", "types.ts:798", "types.ts:882", "types.ts:923", "types.ts:1037",
  "types.ts:1098", "types.ts:1208", "types.ts:1210", "types.ts:1334", "types.ts:1412", "types.ts:1602", "types.ts:1672", "types.ts:1863", "types.ts:1870",
  "types.ts:2138", "types.ts:2436",
] as const
/** The argument shared by the relation's reads of an ARGUMENT's checker type (`Site.source`). */
const SOURCE_UNKNOWN =
  "a miss leaves the argument's checker type unknown (`source: undefined`) where the unfaulted run had one. A site's source decides only two things: `argumentConstituents` splits the argument by its union parts only when it has a source (without one the argument is related whole, by every member of a union parameter: the F2 rule), and `relateToUnion` keeps only the parameter members the source is assignable to (without one, ALL members must be related: the residual or flow of any one decides). `elementsOfChecker` with no element source answers \"unknown\", which relates only when the parameter's element holds no declared record, where no flow can be found either. Every other reader passes the source down (an element, a member, a result), so an unknown source can only add refusals"
const MESSAGE_ONLY_RELATION = "the text only words the TSL-E305 message of a residual the relation returns either way (`typeText` of the residual, or the type parameter named after `via`); no verdict reads it"
const UNRESOLVED_DETAIL =
  "`unresolvedDetail` only words the TSL-E213 message of an identifier or a callee that resolves to nothing the program holds (its two callers return `refuseExpr(ctx, \"TSL-E213\", ..., unresolvedDetail(...))`), so a miss changes the wording of a refusal raised either way"
const KEY_CROSS_CHECK =
  "the constant-key evaluation (`constantKeyValue`, `valueOfSymbol`, `constInitializerOf`, `objectMemberInitializer`): every miss there answers `NotConstant` (a name with no symbol, no declaration, no source file, no `const` initializer), so the key is refused TSL-E214; and a key value is accepted only when it equals the checker type's own literal (`literalKeyOf` compares them), so no path a miss takes can accept another key"
const EXACT_INDEX =
  "`exactLiteralIndex` records, per checker type id, the cooked text of the source literals of that type; a miss only leaves a literal out (no parent: not an expression; no type, no reported value, no ids: skipped), and a type id with no entry has no exact value, so `exactStringLiteralOf` answers undefined and the literal is refused (TSL-E100, TSL-E214). Leaving out one of two DISAGREEING literals of one type id could turn `null` into a value, but the checker keeps the exact UTF-16 units of a literal type (two distinct lone surrogates are two types), so two literals of one type id never disagree"
const REFUSED_ENUM = "`panic-survivors` `idMixed` (`Mixed.A | Mixed.B`, two string members of an enum refused for a numeric member): the union's parts are the enum's member literals, both strings, so without the refused-enum check (T-CHK-26) they map as the synthesized string enum `Enum(a, b)` and the declaration is extracted (refused TSL-E114 unfaulted). The check misses only when the read misses for EVERY part, so the kill is a recurring panic from the line's first read"
const REST_RECORD = "`externalParameters` records the external's rest parameter"
// An outcome `refused:TSL-E309` (T-P3-10) comes from R-External, an ownership pass that runs after the lowering: the declaration
// still lowers through the wrap, and is refused because it hands a parameter to a package callee with no `modifies` clause.
const CENSUS_SURVIVORS: readonly CensusWrap[] = [
  {
    key: "call-flows.ts:168", site: "src/lower/call-flows.ts|const residualOf = (walk: Walk, type: CheckerType, kind: string = residualKind(walk, type)): Settled => ({ k: \"residual\", kind, typeText: certain(() => walk.adapter.typeText(type, walk.at)) })", wrap: 1, query: "walk.adapter.typeText(type, walk.at)", how: "proof",
    reached: { target: "panic-packages/rest", decl: "input.ts#callTakesHolder", outcome: "refused:TSL-E305" },
    text: `${MESSAGE_ONLY_RELATION}: a miss is \`""\`, the residual stays a residual and \`libraryCallFlowRefusal\` refuses TSL-E305 with an empty type text. Census reruns: \`rest\` (four holders), \`generic-constraint/package\` (\`circularArray\`, \`nestedCircular\`), \`literal-node-text\`, \`effect-adapter\``,
  },
  {
    key: "call-flows.ts:221", site: "src/lower/call-flows.ts|const parts = certain(() => walk.adapter.unionParts(param))", wrap: 1, query: "walk.adapter.unionParts(param)", how: "proof",
    reached: { target: "generic-constraint/package", decl: "input.ts#eitherLen", outcome: "refused:TSL-E309" },
    text: "`unionRule`: a miss answers `[param]` (the adapter's fallback is the union itself, not `[]`), so each constituent is related to the union one level deeper: `isAssignable` of a constituent to the whole union holds (the program type-checks), the next `unionRule` reads the parts again and decides as the unfaulted run did, and a recurring miss ends at the depth bound (`depth > MAX_DEPTH`: a residual, refused). The same argument as `RELATION_WALK` call-flows.ts:143. Counter-inputs: `panic` (`unionParam`, `values`, `mapFromEntries`), `rest` (`callUnionRest`, `callTakesLenOrTag`, `callTakesLenOrTagList`), `generic-constraint/package` (`eitherArray`, `eitherLen`)",
  },
  {
    key: "call-flows.ts:308", site: "src/lower/call-flows.ts|const name = certain(() => walk.adapter.referenceName(source))", wrap: 1, query: "walk.adapter.referenceName(source)", how: "proof",
    reached: { target: "generic-constraint/package", decl: "input.ts#iterLens", outcome: "refused:TSL-E309" },
    text: `\`elementSource\`: a miss skips the Map case and asks \`elementArgument\`, whose own \`referenceName\` read (a different line) answers \`Map\`, which the catalogue gives no element argument (\`libTypeFacts\`), so the element source is undefined; for any other container that second read gives the element the unfaulted run had. So ${SOURCE_UNKNOWN}. Counter-inputs: \`panic\` (\`mapFromEntries\`), \`expr\` (\`newMapFromMap\`), \`generic-constraint/package\` (the \`iter*\`, \`chained*\`, \`many*\`, \`nested*\` calls), \`panic-survivors\` (\`mkSet\`)`,
  },
  {
    key: "call-flows.ts:339", site: "src/lower/call-flows.ts|const slots = source === undefined || value.k !== \"tuple\" ? undefined : certain(() => walk.adapter.tupleElements(source))", wrap: 1, query: "walk.adapter.tupleElements(source)", how: "proof",
    reached: { target: "generic-constraint/package", decl: "input.ts#iterTupleLens", outcome: "refused:TSL-E309" },
    text: `\`suppliedSites\` of a tuple argument: a miss leaves every slot's source undefined, so ${SOURCE_UNKNOWN}. Counter-inputs: \`generic-constraint/package\` (\`iterTupleArray\`, \`iterTupleLens\`), \`effect-adapter\` (\`allRow\`)`,
  },
  {
    key: "call-flows.ts:363", site: "src/lower/call-flows.ts|const member = certain(() => walk.adapter.properties(source)).find((symbol) => walk.adapter.symbolName(symbol) === name)", wrap: 1, query: "walk.adapter.properties(source)", how: "proof",
    reached: { target: "generic-constraint/package", decl: "input.ts#nestedBoxLen", outcome: "refused:TSL-E309" },
    text: `\`memberSource\`: a miss is \`[]\`, no member is found and the member's source is undefined, so ${SOURCE_UNKNOWN}. Counter-inputs: \`panic\` (\`fromString\`, \`values\`), \`expr\` (\`newMapFromMap\`), \`generic-constraint/package\` (\`nestedBoxArray\`, \`nestedBoxLen\`)`,
  },
  {
    key: "call-flows.ts:364", site: "src/lower/call-flows.ts|return member === undefined ? undefined : certain(() => walk.adapter.typeOfSymbol(member))", wrap: 1, query: "walk.adapter.typeOfSymbol(member)", how: "proof",
    reached: { target: "generic-constraint/package", decl: "input.ts#nestedBoxLen", outcome: "refused:TSL-E309" },
    text: `\`memberSource\`: a miss is undefined, the member's source, so ${SOURCE_UNKNOWN}. Counter-inputs: as call-flows.ts:363`,
  },
  {
    key: "call-flows.ts:375", site: "src/lower/call-flows.ts|const slots = certain(() => walk.adapter.tupleElements(param))", wrap: 1, query: "walk.adapter.tupleElements(param)", how: "kill",
    reached: { target: "panic-packages/rest", decl: "input.ts#callTakesLenAnyPair", outcome: "refused:TSL-E305" },
    text: "`panic-packages/rest` `callTakesLenAnyPair` (`readonly [Len, any]`, a tuple parameter the mapper refuses, given `[[1, 2], 1]`): R5 (`tupleRule`) finds the array at the record slot (refused TSL-E305); a lost slot list reads as \"not a tuple\" (`NOT_APPLICABLE`) and the next rule relates the argument by the tuple's NUMERIC INDEX SIGNATURE, whose value `Len | any` is `any`: inert, the call is extracted. Siblings `callTakesLenRest` (a rest slot) and `callTakesOptLen` (an optional record slot) stay refused either way (their index value keeps the record)",
  },
  {
    key: "call-flows.ts:406", site: "src/lower/call-flows.ts|const slots = source === undefined ? undefined : certain(() => walk.adapter.tupleElements(source))", wrap: 1, query: "walk.adapter.tupleElements(source)", how: "proof",
    reached: { target: "generic-constraint/package", decl: "input.ts#iterTupleLens", outcome: "refused:TSL-E309" },
    text: `\`tupleParts\`: a miss leaves the argument's slot sources undefined, so ${SOURCE_UNKNOWN}. Counter-inputs: \`panic\` (\`mapFromEntries\`), \`expr\` (\`newMapFromMap\`), \`generic-constraint/package\` (\`iterTupleLens\`), \`effect-adapter\``,
  },
  {
    key: "call-flows.ts:469", site: "src/lower/call-flows.ts|const signatures = source === undefined ? [] : certain(() => walk.adapter.callSignatures(source))", wrap: 1, query: "walk.adapter.callSignatures(source)", how: "proof",
    reached: { target: "panic-packages/rest", decl: "input.ts#callWithCallableOk", outcome: "extracted:" },
    text: `\`returnTypeOf\`: a miss is \`[]\`, not one signature, so the result's source (a callback argument's result, a Map's \`entries()\`, a string's \`charAt\`) is undefined, and ${SOURCE_UNKNOWN}. Counter-inputs: \`panic\` (\`replaceCallback\`, \`fromString\`), \`rest\` (\`callWithCallable\`, \`callWithCallableOk\`, \`callWithOverloads\`, \`callWithOverloadsOk\`, \`callWithAny\`), \`generic-constraint/package\` (\`nestedMakerArray\`, \`nestedVisitorLens\`)`,
  },
  {
    key: "call-flows.ts:471", site: "src/lower/call-flows.ts|return only === undefined ? undefined : certain(() => walk.adapter.signatureShape(only).returnType)", wrap: 1, query: "walk.adapter.signatureShape(only).returnType", how: "proof",
    reached: { target: "panic-packages/rest", decl: "input.ts#callWithCallableOk", outcome: "extracted:" },
    text: `\`returnTypeOf\`: a miss is undefined, the result's source, so ${SOURCE_UNKNOWN}. Counter-inputs: as call-flows.ts:469`,
  },
  {
    key: "call-flows.ts:612", site: "src/lower/call-flows.ts|const constraint = certain(() => adapter.baseConstraint(declaredParam))", wrap: 1, query: "adapter.baseConstraint(declaredParam)", how: "proof",
    reached: { target: "generic-constraint/package", decl: "input.ts#iterLens", outcome: "refused:TSL-E309" },
    text: "`parameterThrough`: a miss is undefined, so a parameter declared as a CONSTRAINED own type parameter is read as `unanswered` (`declaresConstraint` is true) instead of through its constraint. The constraint reading only adds flows and otherwise falls back to the instantiated reading; `unanswered` is a residual (TSL-E305) unless the argument holds no non-record value at all (R9a), and an argument with no non-record value has no flow in any reading. So a miss refuses where the constraint reading related, or relates where every reading relates: never an acceptance the unfaulted run refused. Counter-inputs: `generic-constraint/package` (every `iter*`, `chained*`, `free*`, `second*`, `many*`, `nested*` call, constrained, unconstrained and circular), `panic` (`arrayOf`, `unionParam`), `panic-packages` (`needsTwin`)",
  },
  {
    key: "call-flows.ts:613", site: "src/lower/call-flows.ts|if (constraint !== undefined) return { k: \"constraint\", param: constraint, typeParameter: certain(() => adapter.typeText(declaredParam)) }", wrap: 1, query: "adapter.typeText(declaredParam)", how: "proof",
    reached: { target: "generic-constraint/package", decl: "input.ts#iterLens", outcome: "refused:TSL-E309" },
    text: `${MESSAGE_ONLY_RELATION}: \`typeParameter\` is read only for the \`via\` text of the flow message. Counter-inputs: \`generic-constraint/package\`, \`literal-node-text\`, \`effect-adapter\``,
  },
  {
    key: "expr.ts:264", site: "src/lower/expr.ts|const at = shorthand === undefined ? certain(() => ctx.adapter.symbolAt(node)) : certain(() => ctx.adapter.shorthandValueSymbol(shorthand))", wrap: 1, query: "ctx.adapter.symbolAt(node)", how: "proof",
    reached: { target: "panic-packages/rest", decl: "input.ts#hostNum", outcome: "refused:TSL-E213" },
    text: `${UNRESOLVED_DETAIL}. Counter-inputs: \`rest\` (\`hostNum\`, \`hostNum2\`), \`expr\` (\`usesEnum\`), \`module-statements\``,
  },
  {
    key: "expr.ts:264#2", site: "src/lower/expr.ts|const at = shorthand === undefined ? certain(() => ctx.adapter.symbolAt(node)) : certain(() => ctx.adapter.shorthandValueSymbol(shorthand))", wrap: 2, query: "ctx.adapter.shorthandValueSymbol(shorthand)", how: "proof",
    reached: { target: "panic-packages/rest", decl: "input.ts#hostNum", outcome: "refused:TSL-E213" },
    text: `${UNRESOLVED_DETAIL}. The census faulted every read of the line with this wrap removed (the shorthand branch included where a fixture reaches it)`,
  },
  {
    key: "expr.ts:265", site: "src/lower/expr.ts|const symbol = at === undefined ? undefined : certain(() => ctx.adapter.canonicalSymbol(at))", wrap: 1, query: "ctx.adapter.canonicalSymbol(at)", how: "proof",
    reached: { target: "panic-packages/rest", decl: "input.ts#hostNum", outcome: "refused:TSL-E213" },
    text: `${UNRESOLVED_DETAIL}. Counter-inputs: \`rest\` (\`hostNum\`, \`hostNum2\`)`,
  },
  {
    key: "expr.ts:270", site: "src/lower/expr.ts|const declaration = symbol === undefined ? undefined : certain(() => ctx.adapter.primaryDeclaration(symbol))", wrap: 1, query: "ctx.adapter.primaryDeclaration(symbol)", how: "proof",
    reached: { target: "module-statements", decl: "module-statements/ambient2.ts#aeVal", outcome: "refused:TSL-E213" },
    text: `${UNRESOLVED_DETAIL}. Counter-inputs: \`expr\` (\`usesEnum\`), \`module-statements\` (\`aeVal\`, \`anVal\`, \`hostVal\`)`,
  },
  {
    key: "expr.ts:272", site: "src/lower/expr.ts|if (declaration !== undefined && certain(() => ctx.adapter.sourceFileOf(declaration))?.fileName.toLowerCase() === ctx.sf.fileName.toLowerCase()) {", wrap: 1, query: "ctx.adapter.sourceFileOf(declaration)", how: "proof",
    reached: { target: "module-statements", decl: "module-statements/ambient2.ts#aeVal", outcome: "refused:TSL-E213" },
    text: `${UNRESOLVED_DETAIL}. Counter-inputs: as expr.ts:270`,
  },
  {
    key: "expr.ts:405", site: "src/lower/expr.ts|const canonical = certain(() => ctx.adapter.canonicalSymbol(symbol))", wrap: 1, query: "ctx.adapter.canonicalSymbol(symbol)", how: "kill",
    reached: { target: "panic-packages/rest", decl: "input.ts#mkSetNamed", outcome: "extracted:" },
    text: "`panic-packages/rest` `mkSetNamed` (`import Set = globalThis.Map`, then `new Set<string, number>()`): `esConstructorOrigin` names the constructor by the canonical symbol (`Map`); a lost alias read (`canonicalSymbol`'s miss keeps the alias) names it by the alias, so the call records `lib:es/Set#constructor` for a Map (a different accepted fragment). `mkMapAlias` (an alias named `MapAlias`) is refused instead: no ES constructor has that name",
  },
  {
    key: "expr.ts:667", site: "src/lower/expr.ts|const declared = certain(() => ctx.adapter.typeOfSymbol(rest.symbol))", wrap: 1, query: "ctx.adapter.typeOfSymbol(rest.symbol)", how: "proof",
    reached: { target: "panic", decl: "panic/input.ts#callRestP", outcome: "extracted:" },
    text: "`lowerRestArguments`: a miss is undefined, and the next line refuses the call TSL-E214 (\"the rest parameter has no checker type\"): the miss is a refusal",
  },
  {
    key: "expr.ts:1181", site: "src/lower/expr.ts|const type = certain(() => ctx.adapter.typeAt(node))#2", wrap: 1, query: "ctx.adapter.typeAt(node)", how: "proof",
    reached: { target: "panic", decl: "panic/input.ts#mergeOkExact", outcome: "extracted:" },
    text: "`checkMergeSource`: a miss is undefined, and the next line refuses the spread TSL-E216 (\"a value without a checker type\")",
  },
  {
    key: "expr.ts:1202", site: "src/lower/expr.ts|const declarations = certain(() => ctx.adapter.declarationsOf(property))", wrap: 1, query: "ctx.adapter.declarationsOf(property)", how: "proof",
    reached: { target: "panic", decl: "panic/input.ts#mergeOkExact", outcome: "extracted:" },
    text: "`optionalKeyIsAbsentOrValue`: `declarationsOf` resolves each declaration handle under its own containment, so a miss drops declarations, and the next line answers false when fewer resolve than the symbol has paths (\"unprovable\"): the optional key may hold `undefined`, the spread is refused TSL-E216",
  },
  {
    key: "expr.ts:1237", site: "src/lower/expr.ts|const type = certain(() => ctx.adapter.typeAt(node))#3", wrap: 1, query: "ctx.adapter.typeAt(node)", how: "proof",
    reached: { target: "panic", decl: "panic/input.ts#mergeOptAlias", outcome: "refused:TSL-E216" },
    text: "`typeNodeMayBeUndefined`: a miss is undefined and the next line answers true (\"may be undefined\"), so the spread is refused TSL-E216",
  },
  {
    key: "expr.ts:1326", site: "src/lower/expr.ts|const type = certain(() => ctx.adapter.typeAt(expression))", wrap: 1, query: "ctx.adapter.typeAt(expression)", how: "proof",
    reached: { target: "expr", decl: "expr/input.ts#constKeyed", outcome: "extracted:" },
    text: "`literalKeyOf`: a miss leaves no checker literal (`literal` undefined), so a numeric key fails `literal !== computed` and a string key fails `typeof literal !== \"string\"`: both refuse TSL-E214",
  },
  {
    key: "expr.ts:1328", site: "src/lower/expr.ts|const literal = type === undefined ? undefined : (certain(() => ctx.adapter.stringLiteralText(type)) ?? certain(() => ctx.adapter.literalValue(type)))", wrap: 1, query: "ctx.adapter.stringLiteralText(type)", how: "proof",
    reached: { target: "expr", decl: "expr/input.ts#constKeyed", outcome: "extracted:" },
    text: "`literalKeyOf`: a miss is undefined and the `??` asks `literalValue`, which answers the same reported value for a string literal type (the API's lossy `value`), `undefined` for a non-literal; a string key is then compared through `exactStringLiteralOf` (its own `stringLiteralText` read, another line), so the accepted key is the exact literal or a refusal (TSL-E214), as unfaulted. Counter-inputs: `literal-node-text` (`swapP`, `swapQ`, `keyA`, lone surrogates and BOMs), `panic` (`shorthandKey`, `enumAuto`), `module-statements`",
  },
  {
    key: "expr.ts:1328#2", site: "src/lower/expr.ts|const literal = type === undefined ? undefined : (certain(() => ctx.adapter.stringLiteralText(type)) ?? certain(() => ctx.adapter.literalValue(type)))", wrap: 2, query: "ctx.adapter.literalValue(type)", how: "proof",
    reached: { target: "panic", decl: "panic/keys.ts#enumAuto", outcome: "refused:TSL-E104" },
    text: "`literalKeyOf`: asked only when the type has no string literal value; a miss is undefined, so a numeric key fails `literal !== computed` and anything else fails `typeof literal !== \"string\"`: TSL-E214",
  },
  {
    key: "expr.ts:1400", site: "src/lower/expr.ts|return valueOfSymbol(ctx, node, certain(() => ctx.adapter.symbolAt(node)), depth)", wrap: 1, query: "ctx.adapter.symbolAt(node)", how: "proof",
    reached: { target: "expr", decl: "expr/input.ts#constKeyed", outcome: "extracted:" },
    text: `a miss is undefined: \`valueOfSymbol\` answers NotConstant (\"a name that resolves to no declaration\"); ${KEY_CROSS_CHECK}`,
  },
  {
    key: "expr.ts:1406", site: "src/lower/expr.ts|const symbol = certain(() => ctx.adapter.symbolAt(view.name))", wrap: 1, query: "ctx.adapter.symbolAt(view.name)", how: "proof",
    reached: { target: "literal-node-text", decl: "literal-node-text/input.ts#enumKey", outcome: "extracted:" },
    text: `a miss is undefined, so a member read \`Q.M\` is not taken as an enum member or a namespace \`const\` and is read as a member of a constant object literal (\`objectMemberInitializer\`): an enum (\`E.A\`) or an import namespace (\`KM.K\`) is no \`const\` object literal, so it answers NotConstant; a qualifier that IS one gives the member's initializer, which is what the property denotes. And ${KEY_CROSS_CHECK}. Counter-inputs: \`literal-node-text\` (\`enumKey\`, \`memberKey\`, \`nsKey\`), \`rest\` (\`hostKey\`, \`hostKey2\`: \`s.KEYLIT\` of a package)`,
  },
  {
    key: "expr.ts:1440", site: "src/lower/expr.ts|return certain(() => ctx.adapter.sourceFileOf(node))", wrap: 1, query: "ctx.adapter.sourceFileOf(node)", how: "proof",
    reached: { target: "expr", decl: "expr/input.ts#constKeyed", outcome: "extracted:" },
    text: `\`sourceFileOf\` (expr.ts's own helper): a miss is undefined, and both callers answer NotConstant (\"a template whose source file is unknown\", \"an object literal whose source file is unknown\"); ${KEY_CROSS_CHECK}`,
  },
  {
    key: "expr.ts:1447", site: "src/lower/expr.ts|const symbol = certain(() => ctx.adapter.canonicalSymbol(initial))", wrap: 1, query: "ctx.adapter.canonicalSymbol(initial)", how: "proof",
    reached: { target: "literal-node-text", decl: "literal-node-text/input.ts#importKey", outcome: "extracted:" },
    text: `\`valueDeclarationOf\`: \`canonicalSymbol\`'s miss stops at the import alias, whose primary declaration is the import specifier in the program's own file (no \`.d.ts\`, no \`declare\`): it is returned, but it is neither an \`EnumMember\` nor a \`VariableDeclaration\`, so \`valueOfSymbol\` asks \`constInitializerOf\`, which reads \`canonicalSymbol\` again (a one-shot miss: now the target, an ambient package constant refused as before) or meets the same specifier (a recurring miss: NotConstant). ${KEY_CROSS_CHECK}. Counter-inputs: \`literal-node-text\` (\`importKey\`), \`rest\` (\`hostKey\`, \`hostKey2\`), \`panic\` (\`ambientKeyed\`)`,
  },
  {
    key: "expr.ts:1469", site: "src/lower/expr.ts|const type = certain(() => ctx.adapter.typeAt(ref))", wrap: 1, query: "ctx.adapter.typeAt(ref)", how: "proof",
    reached: { target: "panic", decl: "panic/keys.ts#enumAuto", outcome: "refused:TSL-E104" },
    text: "an auto-numbered enum member's value: a miss is undefined, the value is undefined and the next line answers NotConstant (\"an enum member without a constant value\"): the key is refused TSL-E214",
  },
  {
    key: "expr.ts:1470", site: "src/lower/expr.ts|const value = type === undefined ? undefined : certain(() => ctx.adapter.literalValue(type))", wrap: 1, query: "ctx.adapter.literalValue(type)", how: "proof",
    reached: { target: "panic", decl: "panic/keys.ts#enumAuto", outcome: "refused:TSL-E104" },
    text: "as expr.ts:1469: a miss is undefined, not a number, so NotConstant and TSL-E214",
  },
  {
    key: "expr.ts:1485", site: "src/lower/expr.ts|const init = constInitializerOf(ctx, certain(() => ctx.adapter.symbolAt(node)))", wrap: 1, query: "ctx.adapter.symbolAt(node)", how: "proof",
    reached: { target: "panic", decl: "panic/keys.ts#shorthandKey", outcome: "extracted:" },
    text: `\`constantObjectLiteral\` of an identifier: a miss is undefined and \`constInitializerOf\` answers NotConstant (\"a name that resolves to no declaration\"); ${KEY_CROSS_CHECK}`,
  },
  {
    key: "expr.ts:1490", site: "src/lower/expr.ts|const symbol = certain(() => ctx.adapter.symbolAt((node as unknown as { readonly name: Node }).name))", wrap: 1, query: "ctx.adapter.symbolAt((node as unknown as { readonly name: Node }).name)", how: "proof",
    reached: { target: "literal-node-text", decl: "literal-node-text/input.ts#nsKey", outcome: "extracted:" },
    text: `\`constantObjectLiteral\` of a member read: a miss is undefined, so the member is read through \`objectMemberInitializer\` (a namespace import's \`KM.OBJ\` then asks for \`KM\` as a constant object literal: NotConstant; a \`const\` object's member gives what the property denotes); ${KEY_CROSS_CHECK}`,
  },
  {
    key: "expr.ts:1530", site: "src/lower/expr.ts|const init = constInitializerOf(ctx, certain(() => ctx.adapter.shorthandValueSymbol(property)))", wrap: 1, query: "ctx.adapter.shorthandValueSymbol(property)", how: "proof",
    reached: { target: "panic", decl: "panic/keys.ts#shorthandKey", outcome: "extracted:" },
    text: `a shorthand member \`{ m }\`: a miss is undefined, \`constInitializerOf\` answers NotConstant and \`objectMemberInitializer\` returns it; ${KEY_CROSS_CHECK}`,
  },
  {
    key: "expr.ts:1840", site: "src/lower/expr.ts|const type = certain(() => ctx.adapter.typeAt(node))#4", wrap: 1, query: "ctx.adapter.typeAt(node)", how: "proof",
    reached: { target: "expr", decl: "expr/input.ts#nonNullCast", outcome: "extracted:" },
    text: "`typeAtHandle`: a miss is undefined and the next line throws (`lower: no checker type`); the per-declaration boundary (`contained` in `lower/module.ts`) catches every throw and refuses the declaration TSL-E241, as it does the `CheckerPanicError` of the wrap",
  },
  {
    key: "module.ts:823", site: "src/lower/module.ts|const defaultNode = certain(() => ctx.adapter.typeParameterDefault(parameter as unknown as Node))", wrap: 1, query: "ctx.adapter.typeParameterDefault(parameter as unknown as Node)", how: "proof",
    reached: { target: "mono-defaults", decl: "mono-defaults/types.ts#Box", outcome: "refused:TSL-E122" },
    text: "`typeParameterDefaultsNote` only words the TSL-E122 message of a generic class, which is refused whole whatever its defaults are (the caller returns `refuseStmt(ctx, \"TSL-E122\", ...)`; a generic interface or alias is `typeOnly` since T-P6-13 and never asks): a miss leaves a default out of the note",
  },
  {
    key: "module.ts:824", site: "src/lower/module.ts|if (defaultNode !== undefined) defaulted.push(`${identifierText(parameter.name) ?? \"?\"} = ${certain(() => ctx.adapter.nodeText(defaultNode)).replace(/\\s+/g, \" \")}`)", wrap: 1, query: "ctx.adapter.nodeText(defaultNode)", how: "proof",
    reached: { target: "mono-defaults", decl: "mono-defaults/types.ts#Box", outcome: "refused:TSL-E122" },
    text: "as module.ts:823: the default's text only words the TSL-E122 message of a declaration refused either way",
  },
  {
    key: "module.ts:976", site: "src/lower/module.ts|const symbol = certain(() => ctx.adapter.symbolAt(parameter.name))", wrap: 1, query: "ctx.adapter.symbolAt(parameter.name)", how: "proof",
    reached: { target: "hardening", decl: "hardening/input.ts#usePlan", outcome: "extracted:" },
    text: "a monomorphized instance's type parameter: a miss is undefined and the next line calls `bug(...)`, which throws; the per-declaration boundary (`contained`) refuses the instance TSL-E241 (and its callers TSL-E217), as for the `CheckerPanicError` of the wrap",
  },
  {
    key: "module.ts:1503", site: "src/lower/module.ts|const returnType = signature === undefined ? undefined : certain(() => ctx.adapter.signatureShape(signature).returnType)", wrap: 1, query: "ctx.adapter.signatureShape(signature).returnType", how: "proof",
    reached: { target: "panic-packages/rest", decl: "input.ts#callIdOf", outcome: "extracted:" },
    text: "an external's result: a miss is undefined and the result is read from the call node instead (`typeAt(ctx, current)`): the checker types a call expression by the return type of the signature it resolved for it (the same `getResolvedSignature` the line reads), and a type the mapper refuses is `opaque` on both paths. Counter-inputs (`rest`): `callIdOf` (a generic result), `callMaybeTwice` (an optional call of a possibly undefined function), `callOverNum` (the second overload), `callLiteralOf` (a literal result), and every other external call of `rest`, `panic` (`mapRest`, `rawJoin`), `generic-constraint/package`, `expr`, `module-statements`",
  },
  {
    key: "module.ts:1642", site: "src/lower/module.ts|const tupleish = (type: TypeRef): boolean => certain(() => ctx.adapter.intersectionParts(type)).some((member) => decodeTuple(member) !== undefined)", wrap: 1, query: "ctx.adapter.intersectionParts(type)", how: "kill",
    reached: { target: "panic-packages/rest", decl: "input.ts#callBrandedTupleOrArrayRest", outcome: "extracted:" },
    text: `\`panic-packages/rest\` \`callBrandedTupleOrArrayRest\` (\`...a: ([number, number] & { brand: 1 }) | number[]\`): ${REST_RECORD} as \`array<opaque>\` (a union with a tuple member is no positional list); a lost intersection list reads the branded member as itself (\`[type]\`), which decodes as no tuple, so the union has no tuple member and the list is recorded \`array<num>\` from the rest's element type (another external, another accepted fragment)`,
  },
  {
    key: "module.ts:1665", site: "src/lower/module.ts|const unionMembers = certain(() => ctx.adapter.unionParts(restType))", wrap: 1, query: "ctx.adapter.unionParts(restType)", how: "kill",
    reached: { target: "panic-packages/rest", decl: "input.ts#callTupleOrArrayRest", outcome: "extracted:" },
    text: `\`panic-packages/rest\` \`callTupleOrArrayRest\` (\`...a: [number, number] | number[]\`): ${REST_RECORD} as \`array<opaque>\`; a lost part list reads the union as one member (\`[restType]\`), so it is not taken for a union with a tuple member and the list is recorded \`array<num>\`. \`callUnionRest\` (\`[number] | [string, boolean]\`) does not discriminate: its element type \`string | number | boolean\` maps to nothing, so both records are \`array<opaque>\``,
  },
  {
    key: "module.ts:1668", site: "src/lower/module.ts|const memberIsArray = members.map((member) => certain(() => ctx.adapter.typeFacts(member).has(\"array\")))", wrap: 1, query: "ctx.adapter.typeFacts(member).has(\"array\")", how: "kill",
    reached: { target: "panic-packages/rest", decl: "input.ts#callTupleAndArrayRest", outcome: "refused:TSL-E214" },
    text: `\`panic-packages/rest\` \`callTupleAndArrayRest\` (\`...a: [number, number] & readonly number[]\`): a tuple intersected with an array intersects position by position, which one list cannot state (refused TSL-E214); a lost \`array\` fact hides the array member, and the tuple's positions are recorded instead (extracted)`,
  },
  {
    key: "module.ts:1669", site: "src/lower/module.ts|const text = certain(() => ctx.adapter.typeText(restType, at))", wrap: 1, query: "ctx.adapter.typeText(restType, at)", how: "proof",
    reached: { target: "panic-packages/rest", decl: "input.ts#callTupleAndArrayRest", outcome: "refused:TSL-E214" },
    text: "the rest type's text is read only for the message of the TSL-E214 refusal two statements below: a miss words it with an empty type",
  },
  {
    key: "types.ts:554", site: "src/types/naming.ts|const parent = certain(() => adapter.parentOf(node))", wrap: 1, query: "adapter.parentOf(node)", how: "proof",
    reached: { target: "panic", decl: "panic/schemas.ts#useLone", outcome: "extracted:" },
    text: `\`isLiteralExpression\`: a miss answers false, so the literal is left out of the index. ${EXACT_INDEX}. Census: mode C (\`PANIC_BY_CALLER=1\`), 19 positions over \`panic\`, \`panic-survivors\`, \`checker-string-fidelity\`, \`literal-node-text\`: no violation`,
  },
  {
    key: "types.ts:605", site: "src/types/naming.ts|const types = certain(() => adapter.typesAt(nodes))", wrap: 1, query: "adapter.typesAt(nodes)", how: "proof",
    reached: { target: "panic", decl: "panic/schemas.ts#useLone", outcome: "extracted:" },
    text: `\`exactLiteralIndex\`: a miss answers \`undefined\` for every node of the file, each is skipped. ${EXACT_INDEX}`,
  },
  {
    key: "types.ts:610", site: "src/types/naming.ts|if (type === undefined || certain(() => adapter.stringLiteralText(type)) !== checkerImage(exact)) continue", wrap: 1, query: "adapter.stringLiteralText(type)", how: "proof",
    reached: { target: "panic", decl: "panic/schemas.ts#useLone", outcome: "extracted:" },
    text: `\`exactLiteralIndex\`: a miss is undefined, never the image of a cooked text, so the literal is skipped. ${EXACT_INDEX}`,
  },
  {
    key: "types.ts:611", site: "src/types/naming.ts|for (const id of certain(() => adapter.literalTypeIds(type))) record(id, exact)", wrap: 1, query: "adapter.literalTypeIds(type)", how: "proof",
    reached: { target: "panic", decl: "panic/schemas.ts#useLone", outcome: "extracted:" },
    text: `\`exactLiteralIndex\`: a miss answers \`[type.id]\` (the adapter's fallback), the literal's own type id without its fresh or regular twin, so the twin is left out. ${EXACT_INDEX}`,
  },
  {
    key: "types.ts:652", site: "src/types/naming.ts|const type = certain(() => adapter.typeAt(expression))", wrap: 1, query: "adapter.typeAt(expression)", how: "proof",
    reached: { target: "checker-string-fidelity", decl: "checker-string-fidelity/input.ts#keysOf", outcome: "extracted:" },
    text: "`exactPropertyName` of a computed name: a miss is undefined, `exact` is undefined and the function answers undefined (the name is unknown), which every caller refuses (`inexactNameRefusal`, TSL-E100)",
  },
  {
    key: "types.ts:691", site: "src/types/naming.ts|return certain(() => ctx.adapter.stringLiteralText(type)) !== undefined && exactStringLiteralOf(ctx, type) === undefined", wrap: 1, query: "ctx.adapter.stringLiteralText(type)", how: "proof",
    reached: { target: "panic", decl: "panic/input.ts#mapFromEntries", outcome: "extracted:" },
    text: "`inexactStringLiteral`: a miss answers false (\"not an inexact literal\"); its two callers only choose a refusal's wording: `mapUnion` returns TSL-E103 (inexact literal) or, in the statements after it, TSL-E117 or TSL-E103 (every path from there refuses), and the no-common-tag refusal of `mapDiscriminatedUnion` words TSL-E103 by it. Census: mode C, 59 positions over 14 fixtures: no violation",
  },
  {
    key: "types.ts:798", site: "src/types/naming.ts|return certain(() => adapter.nodeText(name)).trim()", wrap: 1, query: "adapter.nodeText(name)", how: "proof",
    reached: { target: "panic", decl: "panic/empties.ts#emptyOk", outcome: "extracted:" },
    text: "`propertyNameOf`'s last resort, for a node whose `text` the API does not serve: a miss is `\"\"`. Every read of the line the fixtures make comes from the alias-name lookup of `mapType` (`propertyNameOf(ctx.adapter, at)`; callers counted over `panic`, `checker-string-fidelity` and `effect-adapter`: 350, 334 and 583 reads, all from there), and there a `\"\"` is retried by the next statement, which reads the node's text again (types.ts:1037, a read of its own) and looks it up as before. The other callers pass a declaration's own name (a property signature's non-computed name, an enum member's name, a variable's name: identifiers and literals, which carry `text`), so they do not reach the fallback; argued, not proven, for a handle that serves no `text` there (the schema-wrapper quirk of T-P1-17). Census: mode C, 107 positions over 18 fixtures: no violation",
  },
  {
    key: "types.ts:882", site: "src/types/naming.ts|const memberType = certain(() => ctx.adapter.typeAt(signature.type))", wrap: 1, query: "ctx.adapter.typeAt(signature.type)", how: "proof",
    reached: { target: "panic", decl: "panic/schemas.ts#useNested", outcome: "extracted:" },
    text: "`mapAliasTargetNode` of an alias's type literal: a miss returns undefined for the WHOLE literal, and pass 5 of the collection then does not cache the alias (`aliases`), so every reference maps the alias's checker type (`mapType`), which registers the same anonymous record (`registerAnonymousRecord` by field names and mapped field types). Counter-inputs (`panic-survivors`): `Deep` and `Deep2` (an index-signature literal member beside `number` and `string` members, and nested), `RefMembers`, `RefMembers2`, and the aliases of `panic`",
  },
  {
    key: "types.ts:923", site: "src/types/naming.ts|const refSymbol = typeName === undefined ? undefined : certain(() => ctx.adapter.symbolAt(typeName))", wrap: 1, query: "ctx.adapter.symbolAt(typeName)", how: "proof",
    reached: { target: "panic-survivors", decl: "panic-survivors/input.ts#useRefMembers2", outcome: "extracted:" },
    text: "`mapAliasTargetNode` of a type reference: a miss leaves no name, so the syntactic cases (a refused enum, a collected declaration, the library containers) are skipped and the reference's checker type is mapped (`mapType` of `typeAt(targetNode)`): an enum the collection refused re-refuses there (TSL-E114: not a collectable string enum, or the refused-enum check of a union), a collected declaration maps to its `ref` through the symbol cache, a container by `mapObject`. Counter-inputs (`panic-survivors`): `RefMembers` (a refused enum member, `ReadonlyArray<number>`, `Array<string>`), `RefMembers2` (`ReadonlySet<number>`, an interface); `generic-constraint/package` and `types` reach the line too",
  },
  {
    key: "types.ts:1037", site: "src/types/map-type.ts|referenceName = certain(() => adapter.nodeText(at)).trim()", wrap: 1, query: "adapter.nodeText(at)", how: "proof",
    reached: { target: "module-statements", decl: "module-statements/dynkey.ts#KEY", outcome: "extracted:" },
    text: "the alias-name lookup for a node whose `text` is not served (`propertyNameOf` answered `\"\"`): a miss is `\"\"`, the lookup in `aliases` is skipped and the type maps by its checker handle (the rest of `mapType`). The cache holds what pass 5 of the collection mapped from the alias's declaration node: a union alias is reached again through its alias symbol (`ids` or `namedAliases`, the same `ref` or the same named union), a type literal as the same anonymous record (types.ts:882), an intersection or a tuple by the same member mapping; a schema alias (`typeof X.Type`) has a wrapper handle that hides its members, which refuses. Argued, with the census (mode A, 10 positions over `module-statements` and `mono`) and the probes over `module-statements` and `mono` with the wrap removed, every read one-shot and recurring: no violation",
  },
  {
    key: "types.ts:1098", site: "src/types/map-type.ts|const aliasSymbol = certain(() => adapter.aliasSymbol(type))", wrap: 1, query: "adapter.aliasSymbol(type)", how: "proof",
    reached: { target: "panic-survivors", decl: "panic-survivors/input.ts#pickBoth", outcome: "extracted:" },
    text: "a union's alias symbol in `mapType`: a miss leaves no alias name, so the collected-alias `ref` and the named-union branch are skipped and the union is mapped by its parts (`mapUnion` with the caller's name hint). Not shown equivalent by an argument for every input (an unnamed tagged union takes a structural id); no input built reaches the branch with a collected alias that the alias-name lookup of `mapType` had not already resolved: the reads the fixtures make are of unnamed unions (`boolean`, an option, a literal union of a parameter) or of a union whose name the lookup resolved. Attempts (`panic-survivors`): `pickBoth` and `firstBoth` (the tagged alias `Both` met through an inferred result), `passColor` and `pickColor` (a literal union alias the same way), with the wrap removed and every read one-shot and recurring: no violation. Census: mode C, 340 positions over 16 fixtures: no violation",
  },
  {
    key: "types.ts:1208", site: "src/types/map-type.ts|const partSymbol = certain(() => ctx.adapter.typeSymbol(part))", wrap: 1, query: "ctx.adapter.typeSymbol(part)", how: "kill",
    reached: { target: "panic-survivors", decl: "input.ts#idMixed", outcome: "refused:TSL-E114" },
    text: REFUSED_ENUM,
  },
  {
    key: "types.ts:1210", site: "src/types/map-type.ts|const ownerSymbol = certain(() => ctx.adapter.parentSymbol(partSymbol))", wrap: 1, query: "ctx.adapter.parentSymbol(partSymbol)", how: "kill",
    reached: { target: "panic-survivors", decl: "input.ts#idMixed", outcome: "refused:TSL-E114" },
    text: REFUSED_ENUM,
  },
  {
    key: "types.ts:1334", site: "src/types/map-type.ts|const memberName = memberNode === undefined ? undefined : certain(() => ctx.adapter.nodeText(memberNode)).trim()", wrap: 1, query: "ctx.adapter.nodeText(memberNode)", how: "proof",
    reached: { target: "checker-string-fidelity", decl: "checker-string-fidelity/input.ts#shapeOf", outcome: "extracted:" },
    text: "the schema-text tag read of a union member (pass 1 of `mapDiscriminatedUnion`), asked when the member's property table has no string-literal tag for the attempt: a miss is `\"\"`, `schemaMemberShape` finds no `const` of that name and the attempt fails, as it does whenever the member's text names no schema const (every plain TypeScript member: its text is a type literal or a type name with no `Schema.Struct` const). It differs only for a member whose text names a schema const that tags it, with a second tag candidate in the same struct (the next attempt would then re-read the text and tag by that candidate). Argued: no input built reaches that case unfaulted: `panic-packages` `Wrapped` (`SA | SB`, schema consts) is refused TSL-E103 unfaulted, and a variant with a second candidate (`Schema.Struct({ _tag, kind, ... })`, tried during this task) is refused the same way. Census: mode A, 54 positions over `panic`, `panic-survivors`, `checker-string-fidelity`: no violation",
  },
  {
    key: "types.ts:1412", site: "src/types/map-type.ts|if (namedId !== undefined && certain(() => ctx.adapter.typeText(propType)) === nameHint) {", wrap: 1, query: "ctx.adapter.typeText(propType)", how: "proof",
    reached: { target: "panic-survivors", decl: "panic-survivors/input.ts#bothTag", outcome: "extracted:" },
    text: "the self-reference shortcut of pass 2 (a field whose type prints as the union's own name maps to the pre-registered `ref`): a miss is `\"\"`, never the name, so the field is mapped by `mapPropertyField` instead; a field whose type IS the named union reaches it again by that name (pre-registered in `ids` before pass 2: the alias-name lookup or the alias symbol answers the same `ref`), and any other field never took the shortcut. Census: mode A, 96 positions over 6 fixtures (`panic` `LoneTag` and `Shape`, `panic-collect`, `panic-survivors` `Both` and `Inner`): no violation",
  },
  {
    key: "types.ts:1602", site: "src/types/structural.ts|const refName = certain(() => ctx.adapter.referenceName(type))", wrap: 1, query: "ctx.adapter.referenceName(type)", how: "proof",
    reached: { target: "panic", decl: "panic/input.ts#lateCaptureMap", outcome: "extracted:" },
    text: "`mapObject`: a miss leaves no reference name, so a `Map`, `ReadonlyMap`, `Set`, `ReadonlySet` or `Record` reference is mapped as an object type by its members: the library interfaces carry methods whose types mention the interface itself, so the walk refuses (TSL-E118, a recursive type with no declaration; TSL-E100), and `Record<K, V>` maps by its index signature or its properties, never to another accepted shape. Attempts (`panic-survivors`): `sizeOfMap`, `sizeOfSet`, `recAB` (`Record<\"a\" | \"b\", number>`), `mkMap`, `mkSet`, `useRefMembers2`, with the wrap removed and every read one-shot and recurring: refusals only. Census: mode C, 102 positions over 18 fixtures: no violation",
  },
  {
    key: "types.ts:1672", site: "src/types/structural.ts|const widened = certain(() => ctx.adapter.nonNullable(type))", wrap: 1, query: "ctx.adapter.nonNullable(type)", how: "proof",
    reached: { target: "panic", decl: "panic/schemas.ts#emptyObj", outcome: "extracted:" },
    text: "the rescue pass of `mapObject` (an object type with no properties and no index signatures): a miss is undefined and the rescue is skipped. The rescue changes the result only when the non-nullable view is ANOTHER type with properties, a native acquisition-path quirk no input reaches (the two lines after it are in `UNREACHED`): for every object type the sweep maps, `getNonNullableType` answers the type itself (same id), so the unfaulted run skips the rescue too. Counter-inputs: `panic` (`emptyObj`, `objObj`, `globals`), `expr` (`emptyOrRecord`, `newError`), `generic-constraint/package` (`explicitEmpty`). Census: mode A, 38 positions: no violation",
  },
  {
    key: "types.ts:1863", site: "src/types/structural.ts|certain(() => ctx.adapter.indexInfos(type)).length === 0 &&", wrap: 1, query: "ctx.adapter.indexInfos(type)", how: "kill",
    reached: { target: "panic-packages/rest", decl: "input.ts#applyCallIdx", outcome: "refused:TSL-E230" },
    text: "`panic-packages/rest` `applyCallIdx` (`{ (n: number): number; readonly [k: string]: number }`): a call signature beside an index signature is no plain function type (refused TSL-E230, T-CHK-29); a lost index-signature list reads it as one, and it is mapped as the function `(num) => num` (extracted)",
  },
  {
    key: "types.ts:1870", site: "src/types/structural.ts|const symbol = certain(() => ctx.adapter.typeSymbol(type))", wrap: 1, query: "ctx.adapter.typeSymbol(type)", how: "kill",
    reached: { target: "panic-packages/rest", decl: "input.ts#applyNumFn", outcome: "refused:TSL-E230" },
    text: "`panic-packages/rest` `applyNumFn` (`s.NumFn`, an interface of the package with one call signature and nothing else): a declared interface is read as a record wherever it is mapped (refused TSL-E230: a callable interface); a lost type symbol makes `declaredInterfaceName` answer undefined, the type is taken for a plain function type and mapped as `(num) => num` (extracted)",
  },
  {
    key: "types.ts:2138", site: "src/types/collect.ts|const initType = certain(() => ctx.adapter.typeAt(initializer))", wrap: 1, query: "ctx.adapter.typeAt(initializer)", how: "proof",
    reached: { target: "expr", decl: "expr/input.ts#Level", outcome: "typeOnly:" },
    text: "an enum member's initializer type (pass 3 of the collection): a miss is undefined, the value is not a string and the enum is not string-only, so it is refused (TSL-E114, `refusedEnums`) instead of collected: every reference to it, and every union of its members (the refused-enum check of `mapUnion`), is refused. A miss only refuses. Counter-inputs: `types` (`Color2`, `Mixed`, `Pair2`), `expr` (`Level`, `Color2`), `literal-node-text` (`K`, `E`). Census: mode A, 54 positions: no violation",
  },
  {
    key: "types.ts:2436", site: "src/types/schema.ts|const memberSymbol = certain(() => ctx.adapter.typeSymbol(member))", wrap: 1, query: "ctx.adapter.typeSymbol(member)", how: "proof",
    reached: { target: "checker-string-fidelity", decl: "checker-string-fidelity/input.ts#shapeOf", outcome: "extracted:" },
    text: "`schemaMemberShape`: the symbol is read for every call but used only when no `memberName` is given (`memberName ?? symbolName(memberSymbol)`), and both callers (the two passes of `mapDiscriminatedUnion`) pass the member's text as `memberName`: the answer, and so its miss, is never read",
  },
]

describe("every census survivor of the four files is killed by name or argued (T-CHK-47)", () => {
  it("every T-CHK-40 census survivor without an entry elsewhere has exactly one entry", () => {
    expect(CENSUS_SURVIVORS.map((entry) => entry.key)).toEqual([...CENSUS_KEYS])
  })

  it.skipIf(!STATIC)("each entry names a wrap that still exists, by its position on the line and its query, and each kill has a named kill", () => {
    const all = sites()
    for (const entry of CENSUS_SURVIVORS) {
      const found = all.find((candidate) => candidate.id === entry.site)
      expect(found, `${entry.key}: the line moved, changed or was removed`).toBeDefined()
      expect(found!.wrapped, entry.key).toBe(true)
      // The n-th `certain(() => ` span of the line wraps the query: a wrap added before it, or a changed query, fails here.
      const spans = entry.site.split("|").slice(1).join("|").split("certain(() => ").slice(1)
      expect(spans[entry.wrap - 1]?.startsWith(entry.query), `${entry.key}: wrap ${entry.wrap} of the line is not \`${entry.query}\``).toBe(true)
      if (entry.how === "kill") {
        expect(NAMED_KILLS.some((kill) => kill.site === entry.site && kill.target === entry.reached.target), `${entry.key}: no named kill`).toBe(true)
      }
    }
    expect(new Set(CENSUS_SURVIVORS.map((entry) => `${entry.site}|${entry.wrap}`)).size, "two entries for one wrap").toBe(CENSUS_SURVIVORS.length)
    // No wrap is argued twice: an entry here is not also in another table.
    const elsewhere = new Set([...SURVIVORS, ...RETIRED].flatMap((entry) => entry.sites))
    for (const id of [...RELATION_WALK.map((entry) => entry.site), ...MONO_EQUIVALENT.map((entry) => entry.site), ...Object.keys(UNREACHED)]) elsewhere.add(id)
    expect(CENSUS_SURVIVORS.filter((entry) => elsewhere.has(entry.site)).map((entry) => entry.key)).toEqual([])
  })

  for (const entry of CENSUS_SURVIVORS) {
    it.skipIf(ONLY_FIXTURES !== undefined && !ONLY_FIXTURES.includes(entry.reached.target.split("/")[0]!))(`${entry.key} (${entry.how}): the declaration that reaches it still lowers as stated`, async () => {
      const found = Object.entries((await traceOf(entry.reached.target)).outcomes).find(([decl]) => decl.endsWith(entry.reached.decl))
      expect(found, `${entry.reached.target} has no declaration ${entry.reached.decl}`).toBeDefined()
      expect(found![1]).toBe(entry.reached.outcome)
    })
  }
})

describe("a panic while a record class is collected refuses the class and what uses it (T-P6-102)", () => {
  /** What a panic that interrupts the collection of each class in its own module changes: every other row stands. */
  const REFUSED: Readonly<Record<string, Readonly<Record<string, string>>>> = {
    Holder: {
      "input.ts#Holder": "refused:TSL-E241",
      "input.ts#Holder.constructor": "none",
      "input.ts#buildHolder": "refused:TSL-E205",
      "input.ts#readHolder": "refused:TSL-E241",
      "shelf.ts#Shelf": "refused:TSL-E217",
      "user.ts#Full": "refused:TSL-E217",
      "user.ts#Stored": "refused:TSL-E217",
      "user.ts#Merged": "refused:TSL-E217",
      "user.ts#Merged.constructor": "refused:TSL-E217",
      "user.ts#buildImported": "refused:TSL-E217",
      "user.ts#readImported": "refused:TSL-E217",
      "user.ts#countShelves": "refused:TSL-E217",
      "user.ts#countInline": "refused:TSL-E217",
      "user.ts#countStored": "refused:TSL-E217",
      "user.ts#countMerged": "refused:TSL-E217",
      "user.ts#countMixed": "refused:TSL-E217",
      "user.ts#noHolders": "refused:TSL-E217",
    },
    Unit: {
      "input.ts#Unit": "refused:TSL-E241",
      "input.ts#Unit.constructor": "none",
      "input.ts#Unit.one": "none",
      "input.ts#buildUnit": "refused:TSL-E205",
    },
    Gauge: {
      "input.ts#Gauge": "refused:TSL-E241",
      "input.ts#Gauge.constructor": "none",
      "input.ts#Gauge.doubled": "none",
      "input.ts#Gauge.top": "none",
      "input.ts#readDoubled": "refused:TSL-E205",
      "input.ts#callTop": "refused:TSL-E217",
      "user.ts#callImportedTop": "refused:TSL-E217",
    },
  }
  const skipped = ONLY_FIXTURES !== undefined && !ONLY_FIXTURES.includes("panic-classes")
  const short = (id: string): string => id.slice(id.lastIndexOf("/") + 1)

  it.skipIf(skipped)("the unfaulted run admits every declaration but a mutable class", async () => {
    const base = await traceOf("panic-classes")
    expect(Object.entries(base.outcomes).filter(([, outcome]) => outcome !== "extracted:" && outcome !== "typeOnly:").map(([id, outcome]) => `${short(id)} ${outcome}`)).toEqual(["user.ts#Mixed refused:TSL-E121"])
  })

  it.skipIf(skipped)("each read of the collection, faulted once: the class, its members and its users are refused, and nothing else", async () => {
    const base = await traceOf("panic-classes")
    const interrupted: Record<string, number> = {}
    for (const [at, key] of base.keys.entries()) {
      if (!/^src\/types\/(?:collect|context)\.ts:/.test(consumerOf(key))) continue
      const faulty = await run({ fixture: "panic-classes" }, at)
      expect(faulty.error, key).toBeUndefined()
      const program = JSON.parse(faulty.program) as { readonly modules: readonly { readonly types: readonly { readonly id: string }[] }[]; readonly diagnostics: readonly { readonly code: string; readonly message: string; readonly span: { readonly file: string } }[] }
      // No reference is left to a type the program does not declare, whichever module's collection was interrupted.
      const declared = new Set(program.modules.flatMap((module) => module.types.map((type) => type.id)))
      const named = [...JSON.stringify(program.modules).matchAll(/"(?:decl|record)":"(t:[^"]+)"/g)].map((match) => match[1]!)
      expect(named.filter((id) => !declared.has(id)), key).toEqual([])
      const lost = Object.keys(REFUSED).find((name) => Object.entries(faulty.outcomes).some(([id, outcome]) => id.endsWith(`input.ts#${name}`) && outcome.startsWith("refused:")))
      if (lost === undefined) continue
      interrupted[lost] = (interrupted[lost] ?? 0) + 1
      const changed = Object.entries(base.outcomes).filter(([id, outcome]) => faulty.outcomes[id] !== outcome)
      expect(Object.fromEntries(changed.map(([id]) => [short(id), faulty.outcomes[id] ?? "none"])), key).toEqual(REFUSED[lost])
      // One located refusal per named user, none for the anonymous record of `countInline` or for `Mixed`, refused in any run.
      const uses = program.diagnostics.filter((d) => d.code === "TSL-E217").map((d) => `${short(d.span.file)}#${/: (\S+) uses /.exec(d.message)?.[1]}`)
      expect(uses.sort(), key).toEqual(Object.entries(REFUSED[lost]!).filter(([, outcome]) => outcome === "refused:TSL-E217").map(([id]) => id).sort())
      expect(program.diagnostics.filter((d) => d.code === "TSL-E241").map((d) => d.message), key).toEqual([expect.stringContaining(`the collection of the type declaration ${lost} failed`)])
    }
    expect(Object.keys(interrupted).sort()).toEqual(["Gauge", "Holder", "Unit"])
  }, 600_000)

  it.skipIf(skipped)("either half of a class merged with an interface, faulted: the class is never the record of its own fields", async () => {
    const base = await traceOf("panic-classes")
    const merged = Object.keys(base.outcomes).find((id) => id.endsWith("user.ts#Merged"))!
    const halves = new Set<string>()
    for (const [at, key] of base.keys.entries()) {
      if (!/^src\/types\/(?:collect|context)\.ts:/.test(consumerOf(key))) continue
      const faulty = await run({ fixture: "panic-classes" }, at)
      if (faulty.outcomes[merged] !== "refused:TSL-E241") continue
      expect(faulty.outcomes[`${merged}.constructor`.replace("t:", "v:")], key).toBeUndefined()
      const user = faulty.outcomes[merged.replace("t:", "v:").replace("#Merged", "#countMerged")]
      // The class half alone: the interface's record stands. The interface half: no record is left, and its user is refused.
      expect(faulty.items.get(merged), key).toBe(user === "extracted:" ? base.items.get(merged) : undefined)
      halves.add(user!)
    }
    expect([...halves].sort()).toEqual(["extracted:", "refused:TSL-E241"])
  }, 600_000)
})
