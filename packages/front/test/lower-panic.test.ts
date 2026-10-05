import { readdirSync, readFileSync, writeFileSync } from "node:fs"
import { describe, expect, it } from "vitest"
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
 * Environment (census and deep runs): `PANIC_SAMPLES=100000` faults every read (one-shot
 * and recurring); `PANIC_FIXTURES=a,b`, `PANIC_QUERIES=q1;q2` and `PANIC_SITE=file:line`
 * (with `PANIC_SITE_ALL=1` for every read of the line) narrow a run; `PANIC_STATIC=0`
 * skips the two source scans, so a mutation is judged by fault injection alone. */
const root = decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
/** The panic fixture first (it holds the refusals the property is built around); the others reach the
 * contained reads it does not. A key already swept in an earlier fixture is not swept again. */
interface Target {
  readonly fixture: string
  /** `onlyModule`: the project opens whole and one module is lowered (a census worker). */
  readonly only?: string
  /** The fixture is lowered with the test-only `keepEffectComputations` option, so the Effect adapter's lowered fragments are compared, not withheld (TSL-E400). */
  readonly keepEffects?: boolean
}
const FIXTURES: readonly Target[] = [
  { fixture: "panic" },
  { fixture: "panic", only: "packages/front/test/fixtures/panic/state.ts" },
  { fixture: "panic-packages" },
  ...["checker-string-fidelity", "literal-node-text", "expr", "hardening", "types", "module-statements"].map((fixture) => ({ fixture })),
  // T-CHK-05: the monomorphization planner (generic calls, imported generics, recursion) and the Effect adapter (ports, data classes, rows, refusals).
  { fixture: "mono" },
  { fixture: "effect-adapter", keepEffects: true },
]
const nameOf = (target: Target): string => (target.only === undefined ? target.fixture : `${target.fixture}[${target.only.split("/").pop()}]`)
const tsconfigOf = (fixture: string): string => `packages/front/test/fixtures/${fixture}/tsconfig.json`

interface Run {
  readonly outcomes: Readonly<Record<string, string>>
  /** id -> serialized item, for functions, constants and types of every module. */
  readonly items: ReadonlyMap<string, string>
  readonly externals: ReadonlyMap<string, string>
  readonly program: string
  readonly calls: number
  /** The key of each contained read, when traced. */
  readonly keys: readonly string[]
  /** The extraction itself threw (collecting the type declarations): loud, as the raw checker was. */
  readonly threw: boolean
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
    const options = { repoRoot: root, ...(target.only === undefined ? {} : { onlyModule: target.only }) }
    const result = await (target.keepEffects === true ? extractKeepingEffects(tsconfigOf(target.fixture), { ...options, keepEffectComputations: true }) : extractProgram(tsconfigOf(target.fixture), options))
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
  } catch {
    return { outcomes: {}, items: new Map(), externals: new Map(), program: "", calls, keys, threw: true }
  } finally {
    probeNativeReads(undefined)
  }
}

/** What a panic may not do: leave a declaration accepted with a lowered fragment
 * other than the unfaulted one, or accept what was refused. Refusing is loud. */
function violations(base: Run, faulty: Run): string[] {
  const out: string[] = []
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

/** The code that asked, from a key. */
const consumerOf = (key: string): string => key.split(" @ ")[1]!.split(" < ")[0]!

/** Per distinct asking line: a recurring panic from its first read and a one-shot panic at its
 * last. `PANIC_SAMPLES=100000` faults every read, one-shot and from each. */
const PER_KEY = Number(process.env.PANIC_SAMPLES ?? 2)
/** Census support: `PANIC_SITE=src/types.ts:1411` sweeps only the reads made from that line, with the shipped picks for it, and `PANIC_STATIC=0` skips the two source-scan cases, so a mutation of that line is judged by fault injection alone. */
const ONLY_SITE = process.env.PANIC_SITE
/** `PANIC_SITE_ALL=1`: with `PANIC_SITE`, fault every read of the line, one-shot and recurring. */
const SITE_ALL = process.env.PANIC_SITE_ALL === "1"
const STATIC = process.env.PANIC_STATIC !== "0"
const swept = new Set<string>()
function picks(keys: readonly string[]): Map<string, string[]> {
  // One unit per adapter query and asking line (`siteOf`): the caller of that line adds no new read.
  const where = new Map<string, number[]>()
  keys.forEach((key, index) => {
    const site = siteOf(key)
    const fresh = !swept.has(site) || PER_KEY > 1000 || SITE_ALL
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
    if (PER_KEY > 2 || SITE_ALL) {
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
        // The same text twice in a file is told apart by its order: `|text` first, `|text#2` second.
        const n = (seen.get(`${short}|${code}`) ?? 0) + 1
        seen.set(`${short}|${code}`, n)
        out.push({ at: `${short}:${i + 1}`, id: n === 1 ? `${short}|${code}` : `${short}|${code}#${n}`, wrapped, bare })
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
  "src/lower/call-flows.ts|const name = source === undefined ? undefined : certain(() => walk.adapter.referenceName(source))": "`new Map(m)` is refused by the catalogue form (T-BLT-03) before the flow relation runs, so no input of the sweep supplies a Map's entries to an iterable parameter; `call-flows.test.ts` drives it (`okMapFromMap`, `mapFromMap`) through `relateArgument` with a real checker. The read is `certain`, so a panic throws and the declaration is refused",
  "src/lower/call-flows.ts|return source === undefined || (name !== \"Map\" && name !== \"ReadonlyMap\") ? undefined : certain(() => walk.adapter.typeArguments(source))": "same as the line above: the Map's entries are supplied only to an iterable parameter the catalogue form has not already refused; `call-flows.test.ts` drives it through `relateArgument`. The read is `certain`, so a panic throws and the declaration is refused",
  "src/lower/call-flows.ts|const slots = certain(() => walk.adapter.tupleElements(param))": "no library callee a sweep fixture can call has a tuple parameter the mapper refuses (no input of the sweep's fixtures reaches one), and a user `declare function` callee is refused (TSL-E217) before the call node is built; `call-flows.test.ts` drives R5 through `relateArgument` with a real checker. The read is `certain`, so a panic throws and the declaration is refused",
  "src/mono.ts|const defaultType = certain(() => adapter.typeAt(typeParameter.default!))": "the planner reads a type parameter's default through `default`, but the TypeScript 7 AST names it `defaultType`, so the property is never present and `defaultOfType` returns before this read; a generic whose parameter takes a default therefore still refuses TSL-E122 (an existing defect, recorded in the T-CHK-05 handoff; fixing it would accept declarations the front end refuses today, which a read-migration does not do)",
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
  if (ONLY_FIXTURES !== undefined && !ONLY_FIXTURES.includes(target.fixture)) continue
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
    expect(named("area")).toBe("extracted:")
    expect(named("arrayOf")).toBe("refused:TSL-E305")
    expect(named("fromCallback")).toBe("refused:TSL-E305")
    expect(named("replaceCallback")).toBe("refused:TSL-E305")
    // `new Map(m)` is refused by the catalogue form (T-BLT-03) before the flow relation runs; T-BLT-08 admits it.
    expect(named("mapFromMap")).toBe("refused:TSL-E205")
    for (const name of ["fill", "mapSet", "fromString", "values", "unionParam"]) expect(named(name), name).toBe("refused:TSL-E305")
  })

  it.skipIf(base === undefined)("tracing changes nothing: the unprobed run is the traced run", async () => {
    const plain = await run({ fixture: "panic" }, undefined)
    expect(plain.outcomes).toEqual(base.outcomes)
    expect(plain.program).toBe(base.program)
    expect(base.calls).toBeGreaterThan(0)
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
          if (faulty.threw) continue
          for (const v of violations(base, faulty)) failures.push(`${traced.keys[at]} #${pick}: ${v}`)
        }
        expect(failures).toEqual([])
      },
      600_000,
    )
  }
})
