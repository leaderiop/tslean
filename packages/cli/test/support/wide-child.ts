/** Run in a child `node` process (default stack) by report-wide.test.ts F6: a wide input must never throw RangeError.
 * Usage: node --experimental-strip-types wide-child.ts <case>; prints `ok <n>` (n: violations or reasons found).
 * T-TRK-35: `claimInvariants` turns an exception inside `claimsViolations` (a stack overflow of a reintroduced call
 * spread among them) into ONE violation that starts with CLAIMS_INTERNAL, so counting violations cannot see it. Every
 * case that judges a document passes its violations through `noInternal` (the marker is a failure of the case, never
 * a count) and pins what it measured on the unmodified tree: an exact count where it depends on nothing but the wide
 * array, a located predicate (every wide element has its violation) where the rest depends on `world()`. */
import { CLAIMS_INTERNAL, claimInvariants, combineClaims, judgeSpec } from "../../src/claims.ts"
import { combine, plain, world } from "./claims-world.ts"

const gate: { checkClaims: (d: unknown) => string[] } = await import(String("../../../../scripts/check-report-claims.mjs"))
const checkClaims = gate.checkClaims
const N = Number(process.env.WIDE_N ?? 300_000)
const strings = (): string[] => Array.from({ length: N }, (_, i) => `s${i}`)
const bounded = (): unknown[] => Array.from({ length: N }, (_, i) => ({ module: "a.ts", fn: "f", verdict: "BOUNDED", query: `q${i}`, depth: 2 }))
/** 300,000 dependency ids of one declaration: the two existing declarations of the world plus ghosts no row has. */
const wideDeps = (): string[] => ["v:a.ts#g", "v:b.ts#h", ...Array.from({ length: N - 2 }, (_, i) => `v:ghost.ts#d${String(i).padStart(7, "0")}`)]
const theoremRow = (i: number): unknown => ({ name: `T${i}`, headline: { level: "PROVEN" } })

/** A violation that starts with CLAIMS_INTERNAL is the swallowed error of `claimsViolations` (its message, e.g.
 * `Maximum call stack size exceeded`, follows the marker): the child throws, so it exits non-zero with the message on
 * stderr, which report-wide.test.ts F6 rejects. */
const noInternal = (violations: readonly string[], label: string): readonly string[] => {
  const internal = violations.find((v) => v.startsWith(CLAIMS_INTERNAL))
  if (internal !== undefined) throw new Error(`${label}: ${CLAIMS_INTERNAL} (a swallowed error is a failure of the case, never a count): ${internal.slice(0, 500)}`)
  return violations
}
const expectCount = (n: number, expected: number, label: string): number => {
  if (n !== expected) throw new Error(`${label}: ${n} violations, expected ${expected} (measured on the unmodified tree, T-TRK-35)`)
  return n
}
/** The violations located at `<prefix>[<i>]` cover every i < N (each wide element has at least one of its own). */
const everyElementLocated = (violations: readonly string[], prefix: RegExp, label: string): void => {
  const seen = new Uint8Array(N)
  let distinct = 0
  for (const v of violations) {
    const m = prefix.exec(v)
    if (m === null) continue
    const i = Number(m[1])
    if (i < N && seen[i] === 0) {
      seen[i] = 1
      distinct++
    }
  }
  if (distinct !== N) throw new Error(`${label}: ${distinct} of ${N} wide elements have a located violation`)
}

const cases: Record<string, () => number> = {
  "claims.theorems": () => {
    const d = plain(combine(world()))
    const at = d.declarations.findIndex((x: any) => x.theorems.length > 0)
    d.declarations[at].theorems = Array.from({ length: N }, (_, i) => theoremRow(i))
    // 8 shape violations per {name, headline} row (supporting, contradiction, ref, evidence, ...), nothing else
    const violations = noInternal(checkClaims(d), "claims.theorems checkClaims")
    if (!violations.every((v) => v.startsWith(`declarations[${at}].theorems[`))) throw new Error("claims.theorems: a violation is not located at the wide theorems")
    return expectCount(violations.length, 8 * N, "claims.theorems")
  },
  "claims.declarations.theorems.strings": () => {
    const d = plain(combine(world()))
    const at = d.declarations.findIndex((x: any) => x.theorems.length > 0)
    d.declarations[at].theorems = strings()
    // one shape violation per string row
    const violations = noInternal(claimInvariants(d), "claims.declarations.theorems.strings claimInvariants")
    if (!violations.every((v) => /^declarations\[\d+\]\.theorems\[\d+\]: not a theorem record$/.test(v))) throw new Error("claims.declarations.theorems.strings: a violation is not a located shape violation")
    return expectCount(violations.length, N, "claims.declarations.theorems.strings")
  },
  "verify.theorems": () => {
    const w = world()
    w.verify.theorems = Array.from({ length: N }, (_, i) => ({ name: `T${i}`, about: [], boundaries: [], assumptions: [], kernelChecked: true, axioms: [] }))
    const d = combineClaims(w.verify, w.smt, w.drt, w.divergences, w.inputs)
    return noInternal(d.verdictReasons, "verify.theorems verdictReasons").length
  },
  // 300,000 shaped theorems each about a declaration whose row does not list them: one binding violation each
  "verify.theorems.about": () => {
    const w = world()
    w.verify.theorems = Array.from({ length: N }, (_, i) => ({ name: `T${i}`, about: ["v:a.ts#f"], boundaries: [], assumptions: [], kernelChecked: true, axioms: [] }))
    const d = combineClaims(w.verify, w.smt, w.drt, w.divergences, w.inputs)
    const reasons = noInternal(d.verdictReasons, "verify.theorems.about verdictReasons")
    const violations = noInternal(checkClaims(plain(d)), "verify.theorems.about checkClaims")
    // the binding violations of the theorems (theoremBindingViolations); how many per theorem depends on world()
    everyElementLocated(violations, /^declarations\[\d+\]\.theorems\[(\d+)\]/, "verify.theorems.about checkClaims")
    return reasons.length + violations.length
  },
  // 300,000 well-formed module entries no declaration refers to: one coverage violation each
  "verify.modules.valid": () => {
    const w = world()
    w.verify.project.modules = Array.from({ length: N }, (_, i) => ({ path: `m${String(i).padStart(7, "0")}.ts`, tsirHash: "a".repeat(64) }))
    const d = combineClaims(w.verify, w.smt, w.drt, w.divergences, w.inputs)
    const reasons = noInternal(d.verdictReasons, "verify.modules.valid verdictReasons")
    const violations = noInternal(checkClaims(plain(d)), "verify.modules.valid checkClaims")
    // exactly one coverage violation (moduleCoverageViolations) per wide module; the rest depends on world()
    const coverage = violations.filter((v) => /^modules: m\d{7}\.ts is referred to by no declaration, smt row, DRT function or register entry$/.test(v)).length
    expectCount(coverage, N, "verify.modules.valid coverage violations")
    return reasons.length + violations.length
  },
  "smt.functions.bounded": () => {
    const w = world()
    w.smt.functions = bounded()
    return noInternal(combineClaims(w.verify, w.smt, w.drt, w.divergences, w.inputs).verdictReasons, "smt.functions.bounded verdictReasons").length
  },
  // T-CLAIM-09: 300,000 shaped bench entries (module and function named, none a bench function): one violation each
  "smt.bench.entries": () => {
    const w = world()
    w.smt.bench = { set: "wide", entries: Array.from({ length: N }, (_, i) => ({ module: "bench.ts", fn: `x${i}`, bug: "emod-vs-tmod", verdict: "BOUNDED" })), confirmedCount: 0 }
    const direct = noInternal(claimInvariants(w.smt), "smt.bench.entries claimInvariants").length
    return direct + noInternal(combineClaims(w.verify, w.smt, w.drt, w.divergences, w.inputs).verdictReasons, "smt.bench.entries verdictReasons").length
  },
  "judgeSpec.bounded": () => {
    const j = judgeSpec(Array.from({ length: N }, (_, i) => ({ query: `q${i}`, tier: "bounded", depth: 2 + (i % 7) }) as never)) as { level: string; depth: number }
    if (j.level !== "BOUNDED" || j.depth !== 2) throw new Error(`wrong judgement ${JSON.stringify(j)}`)
    return 1
  },
  // theoremBoundaries walks `deps` of the declaration a theorem is about (combineClaims, then claimInvariants on the result)
  "verify.declarations.deps": () => {
    const w = world()
    w.verify.declarations.find((x: any) => x.id === "v:a.ts#f").deps = wideDeps()
    const d = combineClaims(w.verify, w.smt, w.drt, w.divergences, w.inputs)
    const f = d.declarations.find((x) => x.id === "v:a.ts#f")
    if (f === undefined || f.deps.length !== N || f.theorems.length !== 1) throw new Error("the wide-deps row was not located with its theorem")
    // ghost deps are legal: no reason at all (measured 0 on the unmodified tree)
    expectCount(noInternal(d.verdictReasons, "verify.declarations.deps verdictReasons").length, 0, "verify.declarations.deps verdictReasons")
    return 1
  },
  "claims.declarations.deps": () => {
    const d = plain(combine(world()))
    d.declarations.find((x: any) => x.id === "v:a.ts#f").deps = wideDeps()
    // claimInvariants turns a thrown error into a violation, so a clean document (ghost deps are legal) must have none
    const violations = [...noInternal(claimInvariants(d), "claims.declarations.deps claimInvariants"), ...noInternal(checkClaims(d), "claims.declarations.deps checkClaims")]
    if (violations.length > 0) throw new Error(`wide deps are a well-formed claims document, got: ${violations.slice(0, 3).join(" | ")}`)
    return 1
  },
  "drt.functions.strings": () => {
    const w = world()
    w.drt.functions = strings()
    return noInternal(combineClaims(w.verify, w.smt, w.drt, w.divergences, w.inputs).verdictReasons, "drt.functions.strings verdictReasons").length
  },
}
const name = process.argv[2] ?? ""
const run = cases[name]
if (run === undefined) throw new Error(`unknown case ${name}`)
console.log(`ok ${run()}`)
