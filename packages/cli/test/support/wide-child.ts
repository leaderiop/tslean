/** Run in a child `node` process (default stack) by report.test.ts F6: a wide input must never throw RangeError.
 * Usage: node --experimental-strip-types wide-child.ts <case>; prints `ok <n>` (n: violations or reasons found). */
import { claimInvariants, combineClaims, judgeSpec } from "../../src/claims.ts"
import { combine, plain, world } from "./claims-world.ts"

const gate: { checkClaims: (d: unknown) => string[] } = await import(String("../../../../scripts/check-report-claims.mjs"))
const checkClaims = gate.checkClaims
const N = Number(process.env.WIDE_N ?? 300_000)
const strings = (): string[] => Array.from({ length: N }, (_, i) => `s${i}`)
const bounded = (): unknown[] => Array.from({ length: N }, (_, i) => ({ module: "a.ts", fn: "f", verdict: "BOUNDED", query: `q${i}`, depth: 2 }))
/** 300,000 dependency ids of one declaration: the two existing declarations of the world plus ghosts no row has. */
const wideDeps = (): string[] => ["v:a.ts#g", "v:b.ts#h", ...Array.from({ length: N - 2 }, (_, i) => `v:ghost.ts#d${String(i).padStart(7, "0")}`)]
const theoremRow = (i: number): unknown => ({ name: `T${i}`, headline: { level: "PROVEN" } })

const cases: Record<string, () => number> = {
  "claims.theorems": () => {
    const d = plain(combine(world()))
    d.declarations.find((x: any) => x.theorems.length > 0).theorems = Array.from({ length: N }, (_, i) => theoremRow(i))
    return checkClaims(d).length
  },
  "claims.declarations.theorems.strings": () => {
    const d = plain(combine(world()))
    d.declarations.find((x: any) => x.theorems.length > 0).theorems = strings()
    return claimInvariants(d).length
  },
  "verify.theorems": () => {
    const w = world()
    w.verify.theorems = Array.from({ length: N }, (_, i) => ({ name: `T${i}`, about: [], boundaries: [], assumptions: [], kernelChecked: true, axioms: [] }))
    const d = combineClaims(w.verify, w.smt, w.drt, w.divergences, w.inputs)
    return d.verdictReasons.length
  },
  // 300,000 shaped theorems each about a declaration whose row does not list them: one binding violation each
  "verify.theorems.about": () => {
    const w = world()
    w.verify.theorems = Array.from({ length: N }, (_, i) => ({ name: `T${i}`, about: ["v:a.ts#f"], boundaries: [], assumptions: [], kernelChecked: true, axioms: [] }))
    const d = combineClaims(w.verify, w.smt, w.drt, w.divergences, w.inputs)
    return d.verdictReasons.length + checkClaims(plain(d)).length
  },
  // 300,000 well-formed module entries no declaration refers to: one coverage violation each
  "verify.modules.valid": () => {
    const w = world()
    w.verify.project.modules = Array.from({ length: N }, (_, i) => ({ path: `m${String(i).padStart(7, "0")}.ts`, tsirHash: "a".repeat(64) }))
    const d = combineClaims(w.verify, w.smt, w.drt, w.divergences, w.inputs)
    return d.verdictReasons.length + checkClaims(plain(d)).length
  },
  "smt.functions.bounded": () => {
    const w = world()
    w.smt.functions = bounded()
    return combineClaims(w.verify, w.smt, w.drt, w.divergences, w.inputs).verdictReasons.length
  },
  // T-CLAIM-09: 300,000 shaped bench entries (module and function named, none a bench function): one violation each
  "smt.bench.entries": () => {
    const w = world()
    w.smt.bench = { set: "wide", entries: Array.from({ length: N }, (_, i) => ({ module: "bench.ts", fn: `x${i}`, bug: "emod-vs-tmod", verdict: "BOUNDED" })), confirmedCount: 0 }
    const direct = claimInvariants(w.smt).length
    return direct + combineClaims(w.verify, w.smt, w.drt, w.divergences, w.inputs).verdictReasons.length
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
    return d.verdictReasons.length + 1
  },
  "claims.declarations.deps": () => {
    const d = plain(combine(world()))
    d.declarations.find((x: any) => x.id === "v:a.ts#f").deps = wideDeps()
    // claimInvariants turns a thrown error into a violation, so a clean document (ghost deps are legal) must have none
    const violations = [...claimInvariants(d), ...checkClaims(d)]
    if (violations.length > 0) throw new Error(`wide deps are a well-formed claims document, got: ${violations.slice(0, 3).join(" | ")}`)
    return 1
  },
  "drt.functions.strings": () => {
    const w = world()
    w.drt.functions = strings()
    return combineClaims(w.verify, w.smt, w.drt, w.divergences, w.inputs).verdictReasons.length
  },
}
const name = process.argv[2] ?? ""
const run = cases[name]
if (run === undefined) throw new Error(`unknown case ${name}`)
console.log(`ok ${run()}`)
