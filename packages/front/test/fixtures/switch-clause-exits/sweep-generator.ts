// T-CHK-34: the generator of the clause-ending sweep (NOT an extracted fixture: `tsconfig.json` lists `input.ts` only).
//
// The sweep builds switch clauses out of a small grammar of statements (adds, `return`, `throw`, `break`, `continue`,
// labelled `break`/`continue` of the enclosing loop, `if`/`else`, `try`/`catch`/`finally`, a nested `switch` with and
// without a default, and the loops `while (true)`, `for (;;)`, `do … while (true)`, `while (p)` and `for…of`), puts each
// clause into two templates (a `case 1:` that `case 2:` follows, and a `default:` above `case 2:`), and renders one
// function per clause. `case 2:` adds 7000, so a clause that falls through shows >= 7000 in Node.
//
// Two oracles judge the sweep (switch-clause-exits.test.ts):
//   * Node: every function runs on every input (the three flags, the clause's entry value). An extracted function must
//     never reach 7000: that is soundness, and it needs no model of the grammar.
//   * `canFallOut` below: an outcome-set semantics of the grammar (the completion kinds each statement can end with),
//     written without the TSIR. An extracted function must be exactly one whose clause cannot complete in that model.
//
// The enumeration is exhaustive over short clauses (every list of up to two atoms; every compound over atoms) and
// seeded-random (SEED) over depth-three clauses. Both are deterministic.

/** The seed of the random part; changing it changes the sweep. */
export const SEED = 34034

export type Stmt =
  | { readonly t: "add"; readonly k: number }
  | { readonly t: "ret"; readonly k: number }
  | { readonly t: "throw" }
  | { readonly t: "brk"; readonly target: string; readonly label: string | null }
  | { readonly t: "cont"; readonly target: string; readonly label: string | null }
  | { readonly t: "if"; readonly c: "p" | "q" | "s"; readonly a: readonly Stmt[]; readonly b: readonly Stmt[] | null }
  | { readonly t: "try"; readonly body: readonly Stmt[]; readonly handler: readonly Stmt[] | null; readonly fin: readonly Stmt[] | null }
  | { readonly t: "switch"; readonly id: string; readonly cases: readonly { readonly labels: readonly number[]; readonly body: readonly Stmt[] }[]; readonly def: { readonly body: readonly Stmt[]; readonly first: boolean } | null }
  | { readonly t: "loop"; readonly id: string; readonly kind: LoopKind; readonly label: string | null; readonly body: readonly Stmt[] }

export type LoopKind = "while-true" | "for-ever" | "do-true" | "while-p" | "for-of"
const LOOP_KINDS: readonly LoopKind[] = ["while-true", "for-ever", "do-true", "while-p", "for-of"]
const INFINITE: ReadonlySet<LoopKind> = new Set(["while-true", "for-ever", "do-true"])

/** The enclosing targets of a statement, outermost first: what an unlabelled `break` and `continue` resolve to. */
interface Target {
  readonly id: string
  readonly kind: "loop" | "switch"
  readonly label: string | null
}
const OUTER_LOOP: Target = { id: "L0", kind: "loop", label: "outerLoop" }
const CLAUSE_SWITCH: Target = { id: "S0", kind: "switch", label: null }
const ROOT: readonly Target[] = [OUTER_LOOP, CLAUSE_SWITCH]

let counter = 0
const fresh = (prefix: string): string => `${prefix}${(counter += 1)}`

// --- atoms -------------------------------------------------------------------------------------------------------------

const innermost = (ctx: readonly Target[]): Target => ctx[ctx.length - 1]!
const innermostLoop = (ctx: readonly Target[]): Target => [...ctx].reverse().find((t) => t.kind === "loop")!

/** The jumps and the plain statements available at this point. */
function atoms(ctx: readonly Target[], numbering: { n: number }): Stmt[] {
  const k = ((numbering.n += 1) % 37) + 1
  const out: Stmt[] = [
    { t: "add", k },
    { t: "ret", k },
    { t: "throw" },
    { t: "brk", target: innermost(ctx).id, label: null },
    { t: "cont", target: innermostLoop(ctx).id, label: null },
  ]
  // the outermost labelled loop is always in scope; a labelled inner loop adds its own
  for (const target of ctx) {
    if (target.label === null) continue
    out.push({ t: "brk", target: target.id, label: target.label })
    out.push({ t: "cont", target: target.id, label: target.label })
  }
  return out
}

/** Enter a loop: `body` is built with the loop on the target stack. */
function loopOf(kind: LoopKind, label: string | null, ctx: readonly Target[], build: (inner: readonly Target[]) => readonly Stmt[]): Stmt {
  const id = fresh("L")
  return { t: "loop", id, kind, label, body: build([...ctx, { id, kind: "loop", label }]) }
}

/** A nested switch: a case that could complete gets a `break` of the switch (a nested clause that falls through is the
 * nested clause's own refusal, not the question the sweep asks). */
function switchOf(ctx: readonly Target[], arms: readonly { readonly labels: readonly number[]; readonly body: (inner: readonly Target[]) => readonly Stmt[] }[], def: { readonly body: (inner: readonly Target[]) => readonly Stmt[]; readonly first: boolean } | null): Stmt {
  const id = fresh("S")
  const inner: readonly Target[] = [...ctx, { id, kind: "switch", label: null }]
  const closed = (body: readonly Stmt[]): readonly Stmt[] => (outcomes(body).has("n") ? [...body, { t: "brk", target: id, label: null }] : body)
  return {
    t: "switch",
    id,
    cases: arms.map((arm) => ({ labels: arm.labels, body: closed(arm.body(inner)) })),
    // a default that is not last must not complete either (T-CHK-32); the last one may
    def: def === null ? null : { first: def.first, body: def.first ? closed(def.body(inner)) : def.body(inner) },
  }
}

// --- the outcome-set semantics -------------------------------------------------------------------------------------------

/** The completions a statement list can end with: "n" (normal), "r" (return), "t" (throw), "b:<id>" and "c:<id>" (a
 * `break`/`continue` of the target `<id>`). Reachability is by path, not by value: every condition can be either. */
export function outcomes(list: readonly Stmt[]): Set<string> {
  const out = new Set<string>()
  for (const stmt of list) {
    const these = stmtOutcomes(stmt)
    for (const token of these) if (token !== "n") out.add(token)
    if (!these.has("n")) return out
  }
  out.add("n")
  return out
}

function stmtOutcomes(stmt: Stmt): Set<string> {
  switch (stmt.t) {
    case "add":
      return new Set(["n"])
    case "ret":
      return new Set(["r"])
    case "throw":
      return new Set(["t"])
    case "brk":
      return new Set([`b:${stmt.target}`])
    case "cont":
      return new Set([`c:${stmt.target}`])
    case "if":
      return new Set([...outcomes(stmt.a), ...outcomes(stmt.b ?? [])])
    case "try": {
      const core = new Set(outcomes(stmt.body))
      if (stmt.handler !== null) for (const token of outcomes(stmt.handler)) core.add(token)
      if (stmt.fin === null) return core
      const fin = outcomes(stmt.fin)
      // a finalizer that cannot complete replaces everything; one that can lets the interrupted completion continue
      if (!fin.has("n")) return fin
      for (const token of fin) if (token !== "n") core.add(token)
      return core
    }
    case "switch": {
      const arms = [...stmt.cases.map((c) => c.body), ...(stmt.def === null ? [] : [stmt.def.body])]
      const out = new Set<string>()
      for (const arm of arms) for (const token of outcomes(arm)) out.add(token === `b:${stmt.id}` ? "n" : token)
      // no default: a scrutinee that matches no clause runs none
      if (stmt.def === null) out.add("n")
      return out
    }
    case "loop": {
      const body = outcomes(stmt.body)
      const out = new Set<string>()
      for (const token of body) if (token !== "n" && token !== `c:${stmt.id}` && token !== `b:${stmt.id}`) out.add(token)
      if (!INFINITE.has(stmt.kind) || body.has(`b:${stmt.id}`)) out.add("n")
      return out
    }
  }
}

/** Can control reach the end of the clause? */
export const canFallOut = (clause: readonly Stmt[]): boolean => outcomes(clause).has("n")

/** Does the clause hold a `try` whose block and handler leave ONLY by `break`/`continue` of a loop (no normal completion,
 * no `return`; a `finally` that throws does not change it)? The translator emits Lean for such a `try` that does not
 * elaborate (`Invalid match expression: This pattern contains metavariables: Loop.Ctl.brk 1`: nothing fixes the type of the
 * control signal), a translator gap independent of the switch (T-CHK-36). The Lean probe of the sweep leaves them out. */
export function hasTryLeavingOnlyByLoopJump(clause: readonly Stmt[]): boolean {
  const visit = (list: readonly Stmt[]): boolean =>
    list.some((stmt) => {
      switch (stmt.t) {
        case "if":
          return visit(stmt.a) || (stmt.b !== null && visit(stmt.b))
        case "try": {
          const tokens = outcomes([{ ...stmt, fin: null }])
          if (!tokens.has("n") && !tokens.has("r") && [...tokens].some((t) => t.startsWith("b:") || t.startsWith("c:"))) return true
          return visit(stmt.body) || (stmt.handler !== null && visit(stmt.handler)) || (stmt.fin !== null && visit(stmt.fin))
        }
        case "switch":
          return stmt.cases.some((c) => visit(c.body)) || (stmt.def !== null && visit(stmt.def.body))
        case "loop":
          return visit(stmt.body)
        default:
          return false
      }
    })
  return visit(clause)
}

// --- rendering -------------------------------------------------------------------------------------------------------------

const pad = (depth: number): string => "  ".repeat(depth)

function renderList(list: readonly Stmt[], depth: number, inTry = false): string[] {
  return list.flatMap((stmt) => renderStmt(stmt, depth, inTry))
}

/** `inTry`: the statement is inside a `try`, whose assignments to an outer variable the translator refuses (TSL-E505):
 * an "add" there is a call that cannot throw, so the shape still reaches Lean. */
function renderStmt(stmt: Stmt, depth: number, inTry: boolean): string[] {
  const p = pad(depth)
  switch (stmt.t) {
    case "add":
      return [inTry ? `${p}boom(false)` : `${p}r += ${stmt.k}`]
    case "ret":
      return [`${p}return r + ${stmt.k}`]
    case "throw":
      return [`${p}throw { _tag: "Zero" } as Zero`]
    case "brk":
      return [`${p}break${stmt.label === null ? "" : ` ${stmt.label}`}`]
    case "cont":
      return [`${p}continue${stmt.label === null ? "" : ` ${stmt.label}`}`]
    case "if": {
      const lines = [`${p}if (${stmt.c}) {`, ...renderList(stmt.a, depth + 1, inTry)]
      if (stmt.b === null) return [...lines, `${p}}`]
      // `else if` sugar when the else is a single `if`
      if (stmt.b.length === 1 && stmt.b[0]!.t === "if") {
        const inner = renderStmt(stmt.b[0]!, depth, inTry)
        return [...lines, `${p}} else ${inner[0]!.trimStart()}`, ...inner.slice(1)]
      }
      return [...lines, `${p}} else {`, ...renderList(stmt.b, depth + 1, inTry), `${p}}`]
    }
    case "try": {
      // the first statement can throw, so the handler is reachable
      const lines = [`${p}try {`, `${pad(depth + 1)}boom(s)`, ...renderList(stmt.body, depth + 1, true)]
      if (stmt.handler !== null) lines.push(`${p}} catch {`, ...renderList(stmt.handler, depth + 1, true))
      if (stmt.fin !== null) lines.push(`${p}} finally {`, ...renderList(stmt.fin, depth + 1, true))
      return [...lines, `${p}}`]
    }
    case "switch": {
      const lines = [`${p}switch (sel(p, q)) {`]
      const defLines = (def: NonNullable<typeof stmt.def>): string[] => [`${pad(depth + 1)}default:`, ...renderList(def.body, depth + 2, inTry)]
      if (stmt.def !== null && stmt.def.first) lines.push(...defLines(stmt.def))
      for (const arm of stmt.cases) {
        for (const label of arm.labels.slice(0, -1)) lines.push(`${pad(depth + 1)}case ${label}:`)
        lines.push(`${pad(depth + 1)}case ${arm.labels[arm.labels.length - 1]}:`, ...renderList(arm.body, depth + 2, inTry))
      }
      if (stmt.def !== null && !stmt.def.first) lines.push(...defLines(stmt.def))
      return [...lines, `${p}}`]
    }
    case "loop": {
      const head = stmt.label === null ? "" : `${stmt.label}: `
      // the budget keeps every loop finite in Node (it leaves by `return`, which is a jump to the clause anyway)
      const budget = [`${pad(depth + 1)}r += 1`, `${pad(depth + 1)}if (r > 300) {`, `${pad(depth + 2)}return r`, `${pad(depth + 1)}}`]
      const body = [...budget, ...renderList(stmt.body, depth + 1, inTry)]
      switch (stmt.kind) {
        case "while-true":
          return [`${p}${head}while (true) {`, ...body, `${p}}`]
        case "for-ever":
          return [`${p}${head}for (;;) {`, ...body, `${p}}`]
        case "do-true":
          return [`${p}${head}do {`, ...body, `${p}} while (true)`]
        case "while-p":
          return [`${p}${head}while (p) {`, ...body, `${p}}`]
        case "for-of":
          return [`${p}${head}for (const v of [1, 2]) {`, ...body, `${p}}`]
      }
    }
  }
}

export type Template = "case" | "default"

/** One function: the clause in the template. Inputs: the clause is entered with `x = 1` (case) or `x = 3` (default). */
export function renderFunction(name: string, template: Template, clause: readonly Stmt[]): string {
  const body = renderList(clause, 4)
  const lines =
    template === "case"
      ? ["    switch (x) {", "      case 1:", ...body, "      case 2:", "        r += 7000", "        break", "      default:", "        r += 5", "    }"]
      : ["    switch (x) {", "      case 1:", "        r += 1", "        break", "      default:", ...body, "      case 2:", "        r += 7000", "        break", "    }"]
  return [
    `export const ${name} = (x: number, p: boolean, q: boolean, s: boolean): number => {`,
    "  let r = 0",
    "  outerLoop: for (let i = 0; i < 2; i += 1) {",
    ...lines,
    "    r += 10",
    "  }",
    "  return r",
    "}",
  ].join("\n")
}

export const HEADER = `// GENERATED by sweep-generator.ts (T-CHK-34): one function per switch clause. Do not edit; the test regenerates it.
export interface Zero {
  readonly _tag: "Zero"
}

/** Throws when \`s\`: the handler of a \`try\` is reachable. */
export const boom = (s: boolean): number => {
  if (s) {
    throw { _tag: "Zero" } as Zero
  }
  return 1
}

/** 0, 1 or 2: the scrutinee of a nested switch. */
export const sel = (p: boolean, q: boolean): number => {
  let n = 0
  if (p) {
    n += 1
  }
  if (q) {
    n += 1
  }
  return n
}
`

// --- the enumeration -------------------------------------------------------------------------------------------------------

function mulberry32(seed: number): () => number {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Every clause of the exhaustive part: lists of up to two atoms, then each compound over atoms. */
function exhaustive(): Stmt[][] {
  const numbering = { n: 0 }
  const clauses: Stmt[][] = []
  const A = (ctx: readonly Target[] = ROOT): Stmt[] => atoms(ctx, numbering)
  const root = A()
  for (const a of root) clauses.push([a])
  for (const a of root) for (const b of A()) clauses.push([a, b])
  // if / else
  for (const a of A()) {
    clauses.push([{ t: "if", c: "p", a: [a], b: null }])
    for (const b of A()) clauses.push([{ t: "if", c: "p", a: [a], b: [b] }])
  }
  // try with a handler, a finalizer, or both
  for (const body of A()) {
    for (const handler of A()) clauses.push([{ t: "try", body: [body], handler: [handler], fin: null }])
    for (const fin of A()) clauses.push([{ t: "try", body: [body], handler: null, fin: [fin] }])
    for (const handler of A()) for (const fin of A().filter((s) => s.t === "add" || s.t === "ret" || (s.t === "brk" && s.label === null))) clauses.push([{ t: "try", body: [body], handler: [handler], fin: [fin] }])
  }
  // a nested switch: with and without a default (last and first), one and two cases
  const atomsIn = (inner: readonly Target[]): Stmt[] => atoms(inner, numbering)
  const indexed = (inner: readonly Target[], i: number): Stmt => atomsIn(inner)[i]!
  const ATOMS_IN_SWITCH = atomsIn([...ROOT, { id: "SX", kind: "switch", label: null }]).length
  for (let i = 0; i < ATOMS_IN_SWITCH; i += 1) {
    for (let j = 0; j < ATOMS_IN_SWITCH; j += 1) {
      clauses.push([switchOf(ROOT, [{ labels: [0], body: (c) => [indexed(c, i)] }], { first: false, body: (c) => [indexed(c, j)] })])
    }
    clauses.push([switchOf(ROOT, [{ labels: [0], body: (c) => [indexed(c, i)] }], null)])
    clauses.push([switchOf(ROOT, [], { first: false, body: (c) => [indexed(c, i)] })])
    clauses.push([switchOf(ROOT, [{ labels: [0], body: (c) => [indexed(c, i)] }, { labels: [1, 2], body: (c) => [indexed(c, i)] }], { first: true, body: (c) => [indexed(c, 0)] })])
  }
  // loops over atoms
  for (const kind of LOOP_KINDS) {
    const count = atomsIn([...ROOT, { id: "LX", kind: "loop", label: null }]).length
    for (let i = 0; i < count; i += 1) clauses.push([loopOf(kind, null, ROOT, (c) => [indexed(c, i)])])
  }
  return clauses
}

/** A seeded random clause of the given depth. */
function randomList(rng: () => number, ctx: readonly Target[], depth: number, numbering: { n: number }): Stmt[] {
  const length = 1 + Math.floor(rng() * 2)
  return Array.from({ length }, () => randomStmt(rng, ctx, depth, numbering))
}

function randomStmt(rng: () => number, ctx: readonly Target[], depth: number, numbering: { n: number }): Stmt {
  const pick = <A>(items: readonly A[]): A => items[Math.floor(rng() * items.length)]!
  const compound = depth > 0 && rng() < 0.65
  if (!compound) return pick(atoms(ctx, numbering))
  const flag = pick(["p", "q", "s"] as const)
  switch (pick(["if", "if", "try", "try", "switch", "loop", "loop"] as const)) {
    case "if":
      return { t: "if", c: flag, a: randomList(rng, ctx, depth - 1, numbering), b: rng() < 0.7 ? randomList(rng, ctx, depth - 1, numbering) : null }
    case "try": {
      const handler = rng() < 0.7 ? randomList(rng, ctx, depth - 1, numbering) : null
      const fin = handler === null || rng() < 0.35 ? randomList(rng, ctx, depth - 1, numbering) : null
      return { t: "try", body: randomList(rng, ctx, depth - 1, numbering), handler, fin }
    }
    case "switch": {
      const two = rng() < 0.4
      const arms = [{ labels: [0], body: (c: readonly Target[]) => randomList(rng, c, depth - 1, numbering) }, ...(two ? [{ labels: [1, 2], body: (c: readonly Target[]) => randomList(rng, c, depth - 1, numbering) }] : [])]
      const def = rng() < 0.75 ? { first: rng() < 0.3, body: (c: readonly Target[]) => randomList(rng, c, depth - 1, numbering) } : null
      return switchOf(ctx, arms, def)
    }
    case "loop": {
      const kind = pick(LOOP_KINDS)
      const label = rng() < 0.4 ? fresh("lbl") : null
      return loopOf(kind, label, ctx, (inner) => randomList(rng, inner, depth - 1, numbering))
    }
  }
}

export interface SweepFunction {
  readonly name: string
  readonly template: Template
  readonly clause: readonly Stmt[]
  /** The value the clause is entered with. */
  readonly entry: number
  readonly source: string
}

/** The whole sweep: the exhaustive clauses, then the seeded random ones; each in the `case` template, and the `default`
 * template for every `DEFAULT_STRIDE`-th clause (the front-end test runs all of them, the Lean probe a stride). */
export const RANDOM_COUNT = 330
export const DEFAULT_STRIDE = 2

export function generateSweep(): { readonly functions: readonly SweepFunction[]; readonly source: string } {
  counter = 0
  const seen = new Set<string>()
  const clauses: Stmt[][] = []
  const add = (clause: Stmt[]): void => {
    const key = renderList(clause, 0).join("\n")
    if (seen.has(key)) return
    seen.add(key)
    clauses.push(clause)
  }
  for (const clause of exhaustive()) add(clause)
  const rng = mulberry32(SEED)
  const numbering = { n: 1000 }
  let attempts = 0
  const target = clauses.length + RANDOM_COUNT
  while (clauses.length < target && attempts < RANDOM_COUNT * 20) {
    attempts += 1
    add(randomList(rng, ROOT, 3, numbering))
  }
  const functions: SweepFunction[] = []
  clauses.forEach((clause, index) => {
    const name = `c${index}`
    functions.push({ name, template: "case", clause, entry: 1, source: renderFunction(name, "case", clause) })
    if (index % DEFAULT_STRIDE === 0) {
      const dname = `d${index}`
      functions.push({ name: dname, template: "default", clause, entry: 3, source: renderFunction(dname, "default", clause) })
    }
  })
  return { functions, source: `${HEADER}\n${functions.map((f) => f.source).join("\n\n")}\n` }
}

// `node --experimental-strip-types sweep-generator.ts` prints the sweep (for reading it; the test regenerates it in memory)
if (process.argv[1] !== undefined && process.argv[1].endsWith("sweep-generator.ts")) {
  console.log(generateSweep().source)
}
