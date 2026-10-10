import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterAll, describe, expect, it } from "vitest"
import { extractProgram } from "../src/extract.ts"
import { extractProgram as extractKeepingEffects } from "../src/lower/module.ts"
import { probeNativeReads } from "../src/tsapi.ts"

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
}
const FIXTURES: readonly Target[] = [
  { fixture: "panic" },
  { fixture: "panic", only: "packages/front/test/fixtures/panic/state.ts" },
  { fixture: "panic-packages" },
  // T-CHK-13 (T-CHK-18 amendment): an empty tuple rest and a union-of-tuples rest on an external, in a package materialized in a temporary directory.
  { fixture: "panic-packages", package: "rest" },
  // T-CHK-13: the type collection and the service-port table (a port the checker cannot read is refused alone).
  { fixture: "panic-collect" },
  // T-CHK-13: inputs built against the survivors of the bounded sweep (the SURVIVORS table below).
  { fixture: "panic-survivors" },
  ...["checker-string-fidelity", "literal-node-text", "expr", "hardening", "types", "module-statements"].map((fixture) => ({ fixture })),
  // T-CHK-05: the monomorphization planner (generic calls, imported generics, recursion) and the Effect adapter (ports, data classes, rows, refusals).
  { fixture: "mono" },
  { fixture: "effect-adapter", keepEffects: true },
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
      own.push((m[1] ?? "?").replace(/^(Object|CheckerAdapter)\./, ""))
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
    const options = { repoRoot: project.repoRoot, ...(target.only === undefined ? {} : { onlyModule: target.only }) }
    const result = await (target.keepEffects === true ? extractKeepingEffects(project.tsconfig, { ...options, keepEffectComputations: true }) : extractProgram(project.tsconfig, options))
    const items = new Map<string, string>()
    const externals = new Map<string, string>()
    for (const m of result.program.modules) {
      for (const item of [...m.functions, ...m.constants, ...m.types]) items.set(item.id, JSON.stringify(item))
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
const swept = new Set<string>()
function picks(keys: readonly string[]): Map<string, string[]> {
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
const QUERIES = "symbolAt|symbolsAt|shorthandValueSymbol|canonicalSymbol|primaryDeclaration|declarationsOf|parentSymbol|typeAt|typesAt|typeOfSymbol|contextualType|nonNullable|typeText|literalValue|unionParts|intersectionParts|properties|typeArguments|tupleElements|indexInfos|referenceName|aliasDeclaration|typeSymbol|aliasSymbol|stringLiteralText|literalTypeIds|isAssignable|callSignatures|constructSignatures|resolvedSignature|parameterType|nodeText|parentOf|sourceFileOf"
/** Lazy reads too: a signature shape's fields and the `tuple`/`array` facts cost a native round trip when first asked for. */
const LAZY = String.raw`\bshape\.(?:parameters|rest|returnType)\b|\bsignatureShape\([^)]*\)\.(?:parameters|rest|returnType)\b|\.has\("(?:tuple|array)"\)`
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
  "src/types.ts|return typeDiagnostic(ctx, \"TSL-E113\", at, `${refName} key type ${ctx.adapter.typeText(members[0]!)}`)": MESSAGE_ONLY,
  "src/types.ts|? typeDiagnostic(ctx, \"TSL-E100\", at, adapter.stringLiteralText(type) !== undefined ? \"unknown literal value: the checker reports U+FFFD, which it also reports for a lone surrogate, and no literal of the source spells this type, so its exact UTF-16 code units are unknown\" : \"unknown literal value\")": MESSAGE_ONLY,
  "src/types.ts|`${parts.map((p) => ctx.adapter.typeText(p)).join(\" | \")}`,": MESSAGE_ONLY,
  "src/types.ts|`${parts.map((p) => ctx.adapter.typeText(p)).join(\" | \")}: \\`${ctx.adapter.typeText(rest[0]!)}\\` itself admits ${[...inside].map((k) => (k === \"undef\" ? \"undefined\" : \"null\")).join(\" and \")} beneath the \\`${none === \"undef\" ? \"undefined\" : \"null\"}\\` absent value (an instantiated type parameter or \\`void\\`)`,": MESSAGE_ONLY,
  "src/types.ts|rest.map((p) => ctx.adapter.typeText(p)).join(\" | \"),": MESSAGE_ONLY,
  "src/types.ts|return typeDiagnostic(ctx, \"TSL-E113\", at, `map key type ${ctx.adapter.typeText(args[0]!)}`)": MESSAGE_ONLY,
  "src/types.ts|return typeDiagnostic(ctx, \"TSL-E113\", at, `Record key type ${ctx.adapter.typeText(args[0]!)}`)": MESSAGE_ONLY,
  "src/types.ts|`recursive type ${ctx.adapter.typeText(type)} has no non-generic declaration to refer to`,": MESSAGE_ONLY,
  "src/types.ts|return refuse(\"TSL-E310\", at, ctx.sourceFile, accessorRefusal(ctx.adapter.typeText(type), ctx.adapter.symbolName(prop)), ctx.repoRoot)": MESSAGE_ONLY,
}

/** Sites no input of the sweep's fixtures reaches through a contained read. */
const UNREACHED: Readonly<Record<string, string>> = {
  "src/lower/call-flows.ts|const residualOf = (walk: Walk, type: CheckerType, kind: string = residualKind(walk, type)): Settled => ({ k: \"residual\", kind, typeText: certain(() => walk.adapter.typeText(type, walk.at)) })": "the type text is read only for a residual (R9b), and every library or package callee a sweep fixture calls has parameter types the rules relate, so no input of the sweep reaches a residual; `call-flows.test.ts` pins each residual's kind and type text (and the refusal message) through `relateArgument` with a real checker. The read is `certain`, so a panic throws and the declaration is refused",
  "src/lower/call-flows.ts|if (facts.has(\"intersection\")) return certain(() => walk.adapter.intersectionParts(type)).every((part) => holdsNoRecord(walk, part, depth + 1))": "no library callee a sweep fixture can call has an intersection-typed parameter, and a user `declare function` callee is refused (TSL-E217) before the call node is built, so the relation never reads an intersection here; `call-flows.test.ts` drives R3 and the intersection branch of `holdsNoRecord` through `relateArgument` with a real checker. The read is `certain`, so a panic throws and the declaration is refused",
  "src/lower/call-flows.ts|for (const part of certain(() => walk.adapter.intersectionParts(param))) {": "no library callee a sweep fixture can call has an intersection-typed parameter, and a user `declare function` callee is refused (TSL-E217) before the call node is built, so the relation never reads an intersection here; `call-flows.test.ts` drives R3 and the intersection branch of `holdsNoRecord` through `relateArgument` with a real checker. The read is `certain`, so a panic throws and the declaration is refused",
  "src/lower/call-flows.ts|const kept = certain(() => walk.adapter.unionParts(source))": "no library callee a sweep fixture can call has a union parameter the mapper refuses and an argument whose own checker type is a union, and a user `declare function` callee is refused (TSL-E217) before the call node is built; `call-flows.test.ts` drives the argument split (R2, F2) through `relateArgument` with a real checker. The read is `certain`, so a panic throws and the declaration is refused",
  "src/lower/call-flows.ts|const slots = source === undefined || value.k !== \"tuple\" ? undefined : certain(() => walk.adapter.tupleElements(source))": "no library callee a sweep fixture can call receives a tuple argument at a tuple parameter the mapper refuses, and a user `declare function` callee is refused (TSL-E217) before the call node is built; `call-flows.test.ts` drives the tuple slots' checker types through `relateArgument`. The read is `certain`, so a panic throws and the declaration is refused",
  "src/lower/call-flows.ts|if (facts.has(\"union\")) return characterSource(walk, certain(() => walk.adapter.unionParts(source))[0])": "a union of string literals reaches `characterSource` whole only at a parameter that is not itself a union, because a union parameter first splits the argument into its own constituents (`argumentConstituents`); every iterable-like library callee a sweep fixture calls (`Array.from`, `Array.of`, `new Set`, `new Map`) has a union parameter; `call-flows.test.ts` drives it (`charsAbsorbedByLiterals`, `okCharsOfLiterals`) through `relateArgument` with a real checker. The read is `certain`, so a panic throws and the declaration is refused",
  "src/lower/call-flows.ts|const slots = certain(() => walk.adapter.tupleElements(param))": "no library callee a sweep fixture can call has a tuple parameter the mapper refuses (no input of the sweep's fixtures reaches one), and a user `declare function` callee is refused (TSL-E217) before the call node is built; `call-flows.test.ts` drives R5 through `relateArgument` with a real checker. The read is `certain`, so a panic throws and the declaration is refused",
  "src/mono.ts|const defaultType = certain(() => adapter.typeAt(typeParameter.default!))": "the planner reads a type parameter's default through `default`, but the TypeScript 7 AST names it `defaultType`, so the property is never present and `defaultOfType` returns before this read; a generic whose parameter takes a default therefore still refuses TSL-E122 (an existing defect, recorded in the T-CHK-05 handoff; fixing it would accept declarations the front end refuses today, which a read-migration does not do)",
  "src/types.ts|const setAsideAlias = certain(() => adapter.aliasSymbol(type))": "asked only after the collection set a declaration aside (`unreadable` is empty in every unfaulted run, so no fixture of the sweep reaches it); `panic-survivors.test.ts` drives it (`area(s: Shape)` after a panic in `Shape`'s collection). The read is `certain`, so a panic throws and the declaration is refused",
  "src/types.ts|if (certain(() => facts.has(\"tuple\"))) {": "equivalent: `facts.has(\"array\")` at the previous `if` settles both lazy facts (`FactSet.#settle` reads `isTupleType` and `isArrayType` together), so a panic in `isTupleType` already threw there; this line makes no contained read of its own",
  "src/types.ts|const memberName = memberNode === undefined ? undefined : certain(() => ctx.adapter.nodeText(memberNode)).trim()#2": "the second pass re-reads the member text the first pass read at the same member, and only a union whose members the checker hides behind a schema wrapper reaches it (a member the first pass could tag only from the schema const text); no fixture built here does (a wrapper alias union refuses before the mapper sees member nodes). A panic here yields `\"\"`, `schemaMemberShape` returns undefined, `usable` is false and the union is refused (TSL-E103) after the rollback, and the read is `certain` besides",
  "src/types.ts|const widenedProps = certain(() => ctx.adapter.properties(widened))": "the rescue pass needs a handle whose property table is empty but whose non-nullable view has properties (a native acquisition-path quirk named in the comment above it); `unknown`, `{}` and `object` parameters, the schema and the effect fixtures do not produce one, so no input of the sweep reaches it. The read is `certain`, so a panic throws and the declaration is refused",
  "src/types.ts|if (widenedProps.length > 0 || certain(() => ctx.adapter.indexInfos(widened)).length > 0) {": "same rescue pass as the line above (`indexInfos` of the widened view); unreached for the same reason, `certain` for the same reason",
}

const bases = new Map<string, Run>()
const traces = new Map<string, Run>()
const groups: { readonly target: Target; readonly query: string; readonly indices: string[] }[] = []
/** `PANIC_FIXTURES=panic,expr` restricts a deep run (`PANIC_SAMPLES=100000`) to some fixtures. */
const ONLY_FIXTURES = process.env.PANIC_FIXTURES?.split(",")
const ONLY_QUERIES = process.env.PANIC_QUERIES?.split(";")
for (const target of FIXTURES) {
  if (ONLY_FIXTURES !== undefined && !ONLY_FIXTURES.includes(target.fixture) && !ONLY_FIXTURES.includes(nameOf(target))) continue
  // The traced run is the unfaulted run: the probe only counts and records.
  const traced = await run(target, undefined, true)
  bases.set(nameOf(target), traced)
  traces.set(nameOf(target), traced)
  for (const [query, indices] of picks(traced.keys)) if (ONLY_QUERIES === undefined || ONLY_QUERIES.includes(query)) groups.push({ target, query, indices })
}
if (process.env.PANIC_REACH_DUMP !== undefined) {
  const reach: Record<string, string[]> = {}
  for (const [name, trace] of traces) for (const key of new Set(trace.keys)) (reach[consumerOf(key)] ??= []).includes(name.split("[")[0]!) || reach[consumerOf(key)]!.push(name.split("[")[0]!)
  writeFileSync(process.env.PANIC_REACH_DUMP, JSON.stringify(reach))
}
const base = bases.get("panic")!
afterAll(() => {
  for (const dir of materialized.values()) rmSync(dir, { recursive: true, force: true })
})

describe("a contained checker panic never accepts what the lowering refuses (T-CHK-04)", () => {
  it.skipIf(base === undefined)("the fixture is refused where it must be", () => {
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

  it.skipIf(base === undefined)("tracing changes nothing: the unprobed run is the traced run", async () => {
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

  it.skipIf(!STATIC)("every contained read and certain wrap of the swept files is reached by the fixtures", () => {
    const reached = new Set<string>()
    for (const trace of traces.values()) for (const key of new Set(trace.keys)) reached.add(consumerOf(key))
    const all = sites()
    const missed = all.filter((site) => !reached.has(site.at) && UNREACHED[site.id] === undefined && BARE[site.id] === undefined)
    expect(missed.map((site) => `${site.at}: ${site.id.split("|")[1]}`), "add a fixture declaration that reaches each, or justify it in UNREACHED").toEqual([])
    const ids = new Set(all.map((site) => site.id))
    expect(Object.keys(UNREACHED).filter((id) => !ids.has(id)), "UNREACHED entries that no longer exist").toEqual([])
    expect(all.filter((site) => reached.has(site.at) && UNREACHED[site.id] !== undefined).map((site) => site.at), "UNREACHED entries that are now reached").toEqual([])
  })

  for (const { target, query, indices } of groups) {
    it(
      `${nameOf(target)}: ${query} (${indices.length} panic positions)`,
      async () => {
        const failures: string[] = []
        const base = bases.get(nameOf(target))!
        const traced = traces.get(nameOf(target))!
        for (const pick of [...new Set(indices)].sort((a, b) => parseInt(a) - parseInt(b))) {
          const at = parseInt(pick)
          const faulty = await run(target, at, false, pick.endsWith("s"))
          const where = `${traced.keys[at]} #${pick} (${ordinalOf(traced, at)})`
          for (const v of entryFailures(base, faulty)) failures.push(`${where}: ${v}`)
        }
        expect(failures).toEqual([])
      },
      600_000,
    )
  }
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
    text: "`declaredTypeOf` is asked only when `typeAt(node)` of a local reference is unmappable, and a miss keeps that unmappable (diagnostic-shaped) type; `lowerFunctionLike` refuses any function that still carries one (the function-level guard that the comment at the call names), and a local binding exists only inside a function body, so there is no accepting path around the guard. Attempts: `hardening` and `mono` reach the line; faulted at every read, one-shot and recurring: no violation",
  },
  {
    key: "expr.ts:849", how: "proof",
    sites: ["src/lower/expr.ts|const symbol = certain(() => ctx.adapter.symbolAt(target))", "src/lower/expr.ts|const symbol = certain(() => ctx.adapter.symbolAt(target))#2"],
    text: "(a) `esConstructorOrigin`: a miss gives no ES constructor origin, so `new Map(...)` is taken for a user class, whose lowering refuses an unknown class (the library constructor has no class declaration of the program). (b) `extCallReceiverNode`: a miss reads the qualifier as a value and returns it as the receiver node; lowering the qualifier (a namespace, class, enum or function identifier) as a value refuses it (TSL-E213), the refusal the same call gets when the qualifier is lowered for the receiver. Attempts: `panic` and `expr` (a), `panic-packages` and `panic-packages/rest` (b), every read: no violation",
  },
  {
    key: "expr.ts:1262", how: "proof", sites: ["src/lower/expr.ts|const contextual = certain(() => ctx.adapter.contextualType(node))"],
    text: "all four callers (the conditional, the spread merge, the array literal, `contextualRecordFor` of an object literal) ask for the contextual type only after `typeAt(node)` was unmappable, and every one of them refuses (the embedded diagnostic, or TSL-E214 \"object literal without a mapped record type\") when it answers undefined: a miss can only refuse. Attempts (`panic-survivors`: `mkOpt`, `mkOpt2`, `arrOpt`, `callOpt`, `spreadOpt`, `holdOpt`; `partialLit` of `panic`): no violation",
  },
  {
    key: "expr.ts:1431", how: "fixture",
    sites: ["src/lower/expr.ts|if (declaration === undefined || certain(() => ctx.adapter.sourceFileOf(declaration))?.fileName.endsWith(\".d.ts\") === true) return undefined"],
    check: { target: "panic-packages/rest", decl: "input.ts#hostKey2", outcome: "refused:TSL-E214" },
    text: "`panic-packages/rest` `hostKey2` (reviewer counter-fixture to the T-CHK-13 proof \"a host constant has no initializer\"): a declaration file may hold `export const KEYLIT2 = \"n\"` with a literal initializer and no `declare` keyword (the file is ambient as a whole). With the source-file read lost the `.d.ts` test is skipped, the declaration is read as in-program and the key lowers with the host's value (`{ [s.KEYLIT2]: v }` is extracted instead of refused TSL-E214). The `declare const` form (`hostKey`) is caught by the `declare` modifier test that follows, so it does not discriminate",
  },
  {
    key: "types.ts:744", how: "fixture", sites: ["src/types.ts|const flat = members.flatMap((member) => certain(() => ctx.adapter.unionParts(member)))"],
    check: { target: "effect-adapter", decl: "data.ts#AnyFailure", outcome: "typeOnly:", item: { id: "data.ts#AnyFailure", contains: '"tagField":"_tag"' } },
    text: "`effect-adapter` `AnyFailure = AppError | Missing` (a union alias flattening another union alias, T-CHK-05): without the part list of the nested alias, the flattened members are the alias itself and the tagged union is mapped from the wrong members (the T-CHK-04 sweep did not have this fixture). `panic-survivors` `Outer`/`OuterSame` are the attempts to build it from plain records: they refuse either way (see types.ts:998)",
  },
  {
    key: "types.ts:998", how: "proof", sites: ["src/types.ts|return mapUnion(ctx, certain(() => adapter.unionParts(type)), at, depth, aliasName)"],
    text: "a miss returns the part list `[type]`, the union ITSELF as its only part. `mapUnion` of one part that is a union: it is neither `undefined` nor `null`, `literalParts` is undefined (a union has no literal value: `isLiteralType` is false for a union type), and a union is not an `object` fact, so neither the discriminated-union branch nor the literal branch applies and the last statement returns TSL-E103 (a refusal, never a mapped union). Exhaustive faults over `panic`, `panic-survivors` and `checker-string-fidelity`: no violation",
  },
  {
    key: "types.ts:1004", how: "proof", sites: ["src/types.ts|return mapIntersection(ctx, certain(() => adapter.intersectionParts(type)), at, depth)"],
    text: "a miss returns `[type]`, the intersection ITSELF; `mapIntersection` starts by refusing TSL-E108 when a member has no `object` fact, and an intersection type carries the `intersection` flag and never the `object` flag, so the single member fails that test before any property is read. Attempts (`panic-survivors`: `Inter2`, `InterOpt`, `InterNarrow`, `InterSame`, `InterConflict`, `InterEmpty`), every read: refused TSL-E108 or identical",
  },
  { key: "types.ts:1158", how: "fixture", sites: ["src/types.ts|const props = certain(() => ctx.adapter.properties(member))"], check: { target: "panic-survivors", decl: "input.ts#bothTag", outcome: "extracted:", item: { id: "input.ts#Both", contains: '"tagField":"_tag"' } }, text: TAG_SCAN },
  { key: "types.ts:1162", how: "fixture", sites: ["src/types.ts|const tagType = certain(() => ctx.adapter.typeOfSymbol(tagSymbol))"], check: { target: "panic-survivors", decl: "input.ts#bothTag", outcome: "extracted:", item: { id: "input.ts#Both", contains: '"tagField":"_tag"' } }, text: TAG_SCAN },
  { key: "types.ts:1203", how: "fixture", sites: ["src/types.ts|const checkerProps = certain(() => ctx.adapter.properties(member))"], check: { target: "panic-survivors", decl: "input.ts#bothTag", outcome: "extracted:", item: { id: "input.ts#Both", contains: '"tagField":"_tag"' } }, text: TAG_SCAN },
  { key: "types.ts:1206", how: "fixture", sites: ["src/types.ts|const tagType = certain(() => ctx.adapter.typeOfSymbol(checkerTagSymbol))"], check: { target: "panic-survivors", decl: "input.ts#bothTag", outcome: "extracted:", item: { id: "input.ts#Both", contains: '"tagField":"_tag"' } }, text: TAG_SCAN },
  {
    key: "types.ts:1238", how: "fixture", sites: ["src/types.ts|const propType = certain(() => ctx.adapter.typeOfSymbol(prop))"],
    check: { target: "panic-survivors", decl: "input.ts#bothTag", outcome: "extracted:", item: { id: "input.ts#Both", contains: '"tagField":"_tag"' } },
    text: "`panic-survivors` `Both`: a field type that cannot be read makes the `_tag` attempt unusable (`usable = false`) and the union is re-tagged by `kind`; the same fixture as the tag scan",
  },
  {
    key: "types.ts:1319", how: "proof", sites: ["src/types.ts|const propType = certain(() => ctx.adapter.typeOfSymbol(prop))#2"],
    text: "the intersection merge: a miss returns TSL-E116 \"no type found for property\" for the whole intersection, a refusal; no accepting path reads the property type otherwise. Attempts (`panic-survivors` intersections, `types`), every read: no violation",
  },
  {
    key: "types.ts:1288", how: "proof", sites: ["src/types.ts|const inexactTag = members.some((m) => certain(() => ctx.adapter.properties(m)).some((p) => {"],
    text: "the read only chooses the wording of a TSL-E103 raised either way: it runs in the statement that returns `typeDiagnostic(ctx, \"TSL-E103\", ...)` whichever `inexactTag` is; a miss changes the message, not the outcome",
  },
  {
    key: "types.ts:1291", how: "proof", sites: ["src/types.ts|const t = certain(() => ctx.adapter.typeOfSymbol(p))"],
    text: "same statement as types.ts:1288: the type read is used only by `inexactStringLiteral` to choose the wording of the TSL-E103 that is returned either way",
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
  { site: "src/types.ts|return certain(() => ctx.adapter.typeArguments(type))", target: "panic", read: 33, sticky: false },
  // The union parts of an unnamed union (the rest parameter of an external).
  { site: "src/types.ts|return mapUnion(ctx, certain(() => adapter.unionParts(type)), at, depth, nameHint)", target: "panic-packages/rest", read: 0, sticky: true },
  // The `array` fact of a type, settled together with `tuple`.
  { site: 'src/types.ts|if (certain(() => facts.has("array"))) {', target: "panic-packages/rest", read: 0, sticky: true },
  // The property table of an object type.
  { site: "src/types.ts|let properties = certain(() => ctx.adapter.properties(type))", target: "panic", read: 0, sticky: true },
  // The tag scan and the field mapping of a union whose members carry two tag candidates (`Both`): the `_tag` attempt is unusable and the union is re-tagged `kind`.
  { site: "src/types.ts|const props = certain(() => ctx.adapter.properties(member))", target: "panic-survivors", read: 1, sticky: false },
  { site: "src/types.ts|const tagType = certain(() => ctx.adapter.typeOfSymbol(tagSymbol))", target: "panic-survivors", read: 1, sticky: false },
  { site: "src/types.ts|const checkerProps = certain(() => ctx.adapter.properties(member))", target: "panic-survivors", read: 1, sticky: false },
  { site: "src/types.ts|const tagType = certain(() => ctx.adapter.typeOfSymbol(checkerTagSymbol))", target: "panic-survivors", read: 1, sticky: false },
  { site: "src/types.ts|const propType = certain(() => ctx.adapter.typeOfSymbol(prop))", target: "panic-survivors", read: 0, sticky: false },
  // The parts of a union alias flattened into another union (`AnyFailure = AppError | Missing`).
  { site: "src/types.ts|const flat = members.flatMap((member) => certain(() => ctx.adapter.unionParts(member)))", target: "effect-adapter", read: 0, sticky: true },
  // The parameter symbols and the return type of a signature (`String#replace`'s callback parameter, `replaceCallback`).
  { site: "src/types.ts|const type = certain(() => ctx.adapter.typeOfSymbol(parameter))", target: "panic", read: 24, sticky: false },
  { site: "src/types.ts|const returnType = certain(() => shape.returnType)", target: "panic", read: 20, sticky: false },
  // The source file of a constant's declaration (a package declaration file holds `export const K = "n"` with an initializer): a lost read makes a host constant in-program (`hostKey2`).
  { site: "src/lower/expr.ts|if (declaration === undefined || certain(() => ctx.adapter.sourceFileOf(declaration))?.fileName.endsWith(\".d.ts\") === true) return undefined", target: "panic-packages/rest", read: 0, sticky: true },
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
        const traced = traces.get(kill.target)!
        const reads = traced.keys.flatMap((key, index) => (consumerOf(key) === site!.at ? [index] : []))
        const at = reads[kill.read < 0 ? reads.length + kill.read : kill.read]
        expect(at, `${kill.target} makes ${reads.length} reads at ${site!.at}`).toBeDefined()
        console.log("NAMED", kill.site.slice(-40), reads.length, at, traced.keys[at!])
        const faulty = await run(target, at, false, kill.sticky)
        expect(entryFailures(bases.get(kill.target)!, faulty)).toEqual([])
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
    it.skipIf(ONLY_FIXTURES !== undefined && !ONLY_FIXTURES.includes(entry.check!.target.split("/")[0]!))(`${entry.key}: the fixture input is still there and lowers as the entry says`, () => {
      const check = entry.check!
      const base = bases.get(check.target)!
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
