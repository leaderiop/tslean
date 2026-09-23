/**
 * Lean 4 emitter — ELIR (elir/0) → core-Lean definitions. No Mathlib, no
 * imports: String/List/Option/Nat come from the Lean 4 prelude, which keeps
 * the feasibility toolchain a single `lean` invocation (Lake lands at DP-1
 * with the multi-module proof layout).
 *
 * Determinism: output is a pure function of the ELIR — no timestamps, no
 * environment echoes (S26/S27 posture). Every ElirExpr node has exactly one
 * rendering (MOD-EL-001).
 *
 * Narrowing idiom: `if (v === undefined) { return none } REST` emits a Lean
 * `match v with | none => none | some v' => REST'`, where REST' reads v'
 * for every narrowed read of v — total by construction, no Option.get!.
 */
import type { ElirExpr, ElirFn, ElirModule, ElirStmt, ElirType } from "./elir.ts"

type SomeVars = Record<string, string>

const LEAN_KEYWORDS = new Set(["from", "in", "at", "do", "match", "then", "end", "rec", "by"])

function leanId(name: string): string {
  return LEAN_KEYWORDS.has(name) ? name + "_" : name
}

function atomic(s: string): string {
  return /^[A-Za-z_][A-Za-z0-9_.']*$/.test(s) ? s : `(${s})`
}

export function emitType(t: ElirType, aliases: Record<string, ElirType> = {}): string {
  switch (t.k) {
    case "name":
      return aliases[t.name] !== undefined ? emitType(aliases[t.name], aliases) : t.name
    case "opt":
      return `Option ${atomic(emitType(t.t, aliases))}`
    case "arr":
      return `List ${atomic(emitType(t.t, aliases))}`
    case "result":
      return `Except ${atomic(emitType(t.err, aliases))} ${atomic(emitType(t.ok, aliases))}`
  }
}

export function emitExpr(e: ElirExpr, sv: SomeVars = {}): string {
  switch (e.k) {
    case "str":
      return JSON.stringify(e.v)
    case "num":
      return String(e.v)
    case "bool":
      return String(e.v)
    case "none":
      return "none"
    case "var":
      return leanId(e.name)
    case "prop":
      return `${atomic(emitExpr(e.obj, sv))}.${e.name}`
    case "call":
      if (e.fn === "toString") return `toString ${atomic(emitExpr(e.args[0], sv))}`
      return `${e.fn} ${e.args.map((a) => atomic(emitExpr(a, sv))).join(" ")}`
    case "find":
      return `(${emitExpr(e.list, sv)}).find? (fun ${e.param} => ${emitExpr(e.pred, sv)})`
    case "map":
      return `(${emitExpr(e.list, sv)}).map (fun ${e.param} => ${emitExpr(e.body, sv)})`
    case "filter":
      return `(${emitExpr(e.list, sv)}).filter (fun ${e.param} => ${emitExpr(e.pred, sv)})`
    case "arr":
      return `[${e.items.map((i) => emitExpr(i, sv)).join(", ")}]`
    case "spreadConcat": {
      const rest = e.tail.length === 0 ? "" : ` ++ [${e.tail.map((t) => emitExpr(t, sv)).join(", ")}]`
      const mid = e.spread2 === undefined ? "" : ` ++ ${emitExpr(e.spread2, sv)}`
      return `(${emitExpr(e.head, sv)}${mid}${rest})`
    }
    case "obj":
      return `{ ${e.fields.map((f) => `${f.name} := ${emitExpr(f.value, sv)}`).join(", ")} }`
    case "objupd":
      return `{ ${atomic(emitExpr(e.base, sv))} with ${e.fields.map((f) => `${f.name} := ${emitExpr(f.value, sv)}`).join(", ")} }`
    case "binop": {
      const op = e.op === "===" ? "=" : e.op === "!==" ? "≠" : e.op === "&&" ? "∧" : e.op === "||" ? "∨" : e.op
      return `(${emitExpr(e.l, sv)} ${op} ${emitExpr(e.r, sv)})`
    }
    case "ternary":
      return `(if ${emitExpr(e.cond, sv)} then ${emitExpr(e.then, sv)} else ${emitExpr(e.else, sv)})`
    case "len":
      return `${atomic(emitExpr(e.list, sv))}.length`
    case "isSome":
      return `${atomic(emitExpr(e.opt, sv))}.isSome`
    case "isNone":
      return `${atomic(emitExpr(e.opt, sv))}.isNone`
    case "unwrap": {
      if (e.opt.k === "var" && sv[e.opt.name] !== undefined) return sv[e.opt.name]
      return `${atomic(emitExpr(e.opt, sv))}.get!`
    }
    case "optmap":
      return `Option.map (fun ${e.param} => ${emitExpr(e.body, sv)}) ${atomic(emitExpr(e.opt, sv))}`
    case "concatStr":
      return e.parts.map((p) => atomic(emitExpr(p, sv))).join(" ++ ")
    case "fail":
      return `Except.error ${atomic(emitExpr(e.err, sv))}`
  }
}

/** The `if (v === undefined) return <short-circuit>` guard idiom: then-branch
 * is exactly one return (bare none, or the E-channel fail), no else.
 * Everything after is Some-narrowed. The match renders total by construction,
 * no Option.get!. */
function isNoneGuard(stmt: ElirStmt): string | undefined {
  if (
    stmt.k === "if" &&
    stmt.elseStmts.length === 0 &&
    stmt.branches.length === 1 &&
    stmt.branches[0].cond.k === "isNone" &&
    stmt.branches[0].cond.opt.k === "var" &&
    stmt.branches[0].stmts.length === 1 &&
    stmt.branches[0].stmts[0].k === "return" &&
    (stmt.branches[0].stmts[0].expr.k === "none" || stmt.branches[0].stmts[0].expr.k === "fail")
  ) {
    return stmt.branches[0].cond.opt.name
  }
  return undefined
}

function emitStmts(stmts: ReadonlyArray<ElirStmt>, sv: SomeVars, index: number, res: boolean): string {
  const s = stmts[index]
  if (s === undefined) return `()` // unreachable in the v0 dialect: every path returns
  if (s.k === "if") {
    const guardVar = isNoneGuard(s)
    if (guardVar !== undefined) {
      const bound = `${guardVar}'`
      const guardTerm = emitStmts(s.branches[0].stmts, sv, 0, res)
      const rest = emitStmts(stmts, { ...sv, [guardVar]: bound }, index + 1, res)
      return `(match ${emitExpr({ k: "var", name: guardVar }, sv)} with\n| none => ${guardTerm}\n| some ${bound} =>\n  ${rest})`
    }
  }
  switch (s.k) {
    case "return":
      if (res && s.expr.k !== "fail") return `Except.ok ${atomic(emitExpr(s.expr, sv))}`
      return emitExpr(s.expr, sv)
    case "let":
      return `(let ${s.name} := ${emitExpr(s.init, sv)};\n  ${emitStmts(stmts, sv, index + 1, res)})`
    case "if": {
      const elseTerm = s.elseStmts.length > 0 ? emitStmts(s.elseStmts, sv, 0, res) : emitStmts(stmts, sv, index + 1, res)
      let term = elseTerm
      for (let i = s.branches.length - 1; i >= 0; i--) {
        const b = s.branches[i]
        term = `if ${emitExpr(b.cond, sv)} then\n  ${emitStmts(b.stmts, sv, 0, res)}\nelse\n  ${term}`
      }
      return term
    }
  }
}

function exprContainsCall(e: ElirExpr, name: string): boolean {
  switch (e.k) {
    case "var": case "str": case "num": case "bool": case "none": return false
    case "prop": return exprContainsCall(e.obj, name)
    case "call":
      return e.fn === name || e.args.some((a) => exprContainsCall(a, name))
    case "find": case "filter":
      return exprContainsCall(e.list, name) || exprContainsCall(e.pred, name)
    case "map":
      return exprContainsCall(e.list, name) || exprContainsCall(e.body, name)
    case "arr": case "items": return e.items.some((i) => exprContainsCall(i, name))
    case "spreadConcat":
      return exprContainsCall(e.head, name) ||
        (e.spread2 !== undefined && exprContainsCall(e.spread2, name)) ||
        e.tail.some((i) => exprContainsCall(i, name))
    case "obj": return e.fields.some((f) => exprContainsCall(f.value, name))
    case "objupd":
      return exprContainsCall(e.base, name) || e.fields.some((f) => exprContainsCall(f.value, name))
    case "binop":
      return exprContainsCall(e.l, name) || exprContainsCall(e.r, name)
    case "unwrap": return exprContainsCall(e.opt, name)
    default: return false
  }
}

function stmtContainsCall(s: ElirStmt, name: string): boolean {
  switch (s.k) {
    case "let": return exprContainsCall(s.init, name)
    case "return": return exprContainsCall(s.expr, name)
    case "if":
      return s.branches.some((b) => exprContainsCall(b.cond, name) || b.stmts.some((x) => stmtContainsCall(x, name))) ||
        s.elseStmts.some((x) => stmtContainsCall(x, name))
    default: return false
  }
}

/** First argument of the first self-call in e, rendered in sv — the
 * recursive-field path (e.g. `c'.left`) used by the decreasing template. */
function exprRecArg(e: ElirExpr, name: string, sv: SomeVars): string | undefined {
  switch (e.k) {
    case "var": case "str": case "num": case "bool": case "none": return undefined
    case "call": {
      if (e.fn === name && e.args[0] !== undefined) return emitExpr(e.args[0], sv)
      for (const a of e.args) {
        const r = exprRecArg(a, name, sv)
        if (r !== undefined) return r
      }
      return undefined
    }
    case "prop": return exprRecArg(e.obj, name, sv)
    case "find": case "filter":
      return exprRecArg(e.list, name, sv) ?? exprRecArg(e.pred, name, sv)
    case "map":
      return exprRecArg(e.list, name, sv) ?? exprRecArg(e.body, name, sv)
    case "arr": case "items": {
      for (const i of e.items) {
        const r = exprRecArg(i, name, sv)
        if (r !== undefined) return r
      }
      return undefined
    }
    case "spreadConcat": {
      const h = exprRecArg(e.head, name, sv)
      if (h !== undefined) return h
      if (e.spread2 !== undefined) {
        const s2 = exprRecArg(e.spread2, name, sv)
        if (s2 !== undefined) return s2
      }
      for (const i of e.tail) {
        const r = exprRecArg(i, name, sv)
        if (r !== undefined) return r
      }
      return undefined
    }
    case "obj": {
      for (const f of e.fields) {
        const r = exprRecArg(f.value, name, sv)
        if (r !== undefined) return r
      }
      return undefined
    }
    case "objupd": {
      const b = exprRecArg(e.base, name, sv)
      if (b !== undefined) return b
      for (const f of e.fields) {
        const r = exprRecArg(f.value, name, sv)
        if (r !== undefined) return r
      }
      return undefined
    }
    case "binop": return exprRecArg(e.l, name, sv) ?? exprRecArg(e.r, name, sv)
    case "unwrap": return exprRecArg(e.opt, name, sv)
    default: return undefined
  }
}
/** The recursive-path guard: `if (v === undefined) return <X>` — any single
 * return, no else. Wider than isNoneGuard's none/fail short-circuit: the
 * signature-match hoist is semantics-preserving for any X, and the recursion
 * needs the match form for the per-branch refined termination goal. */
function undefinedGuard(stmt: ElirStmt): string | undefined {
  if (
    stmt.k === "if" &&
    stmt.elseStmts.length === 0 &&
    stmt.branches.length === 1 &&
    stmt.branches[0].cond.k === "isNone" &&
    stmt.branches[0].cond.opt.k === "var" &&
    stmt.branches[0].stmts.length === 1 &&
    stmt.branches[0].stmts[0].k === "return"
  ) {
    return stmt.branches[0].cond.opt.name
  }
  return undefined
}

/** Self-recursive fn emitting the signature-match form: the leading
 * undefined-guard hoists into `| none => ret | some c' => rest` so the
 * termination goal is per-branch refined (the body-match form leaves the
 * scrutinee symbolic and Lean cannot link the measure). The decreasing
 * template discharges `recArg._sizeOf_1 ≤ c'._sizeOf_1` by double case-split
 * — Lean 4.34 generates no below for Option-nested structures — links the
 * `sizeOf`/`_sizeOf_1` spellings with rfl, and closes with omega. */
function emitRecursiveDef(fn: ElirFn, m: ElirModule, aliases: Record<string, ElirType>, res: boolean): string[] {
  const name = leanId(fn.name)
  const p0 = fn.params[0]
  const gv = fn.body[0] !== undefined ? undefinedGuard(fn.body[0]) : undefined
  const scanSv: SomeVars = gv !== undefined ? { [gv]: `${gv}'` } : {}
  const scanBody = gv !== undefined ? fn.body.slice(1) : fn.body
  const recArg = stmtRecArgSv(scanBody, name, scanSv)
  const t0 = p0 !== undefined && p0.type.k === "opt" ? p0.type.t : undefined
  const iface = t0 !== undefined && t0.k === "name" ? m.ifaces.find((i) => i.name === t0.name) : undefined
  if (p0 === undefined || gv === undefined || recArg === undefined || iface === undefined) {
    // not the hoistable shape: keep the annotated plain form
    return [
      `def ${name} ${fn.params.map((p) => `(${leanId(p.name)} : ${emitType(p.type, aliases)})`).join(" ")} : ${emitType(fn.ret, aliases)} :=`,
      `  ${emitStmts(fn.body, {}, 0, res)}`,
      `termination_by ${p0 !== undefined ? leanId(p0.name) : "_"}`,
      `decreasing_by all_goals decreasing_tactic`,
    ]
  }
  const bound = `${gv}'`
  const restBinders = fn.params.slice(1).map((p) => leanId(p.name))
  const guardTerm = emitStmts(fn.body[0].branches[0].stmts, {}, 0, res)
  const restBody = emitStmts(fn.body, { [gv]: bound }, 1, res)
  const arrow = fn.params.map((p) => emitType(p.type, aliases)).join(" → ")
  const termBinders = [leanId(p0.name), ...restBinders.map(() => "_")]
  const fields = iface.fields.map((f) => f.name)
  const recField = recArg.split(".").at(-1) ?? ""
  const ihBinders = fields.filter((f) => f === recField).map((f) => `${f}_ih`)
  const motive = fields
    .map((f) => (f === recField ? `${f}_ih` : `sizeOf ${f}`))
    .join(" + ")
  const decreasing = [
    `decreasing_by all_goals (`,
    `  simp_wf`,
    `  have h : ${recArg}._sizeOf_1 ≤ ${bound}._sizeOf_1 := by`,
    `    cases ${bound} with`,
    `    | mk ${fields.join(" ")} =>`,
    `      cases ${recField} with`,
    `      | none => simp only [${iface.name}._sizeOf_1, Option._sizeOf_1]; omega`,
    `      | some v =>`,
    `        simp only [${iface.name}._sizeOf_1, Option._sizeOf_1]`,
    `        have hveq : sizeOf v = ${iface.name}.rec (fun ${fields.join(" ")} ${ihBinders.join(" ")} => 1 + ${motive}) 1 (fun val val_ih => 1 + val_ih) v := rfl`,
    `        omega`,
    `  have h1 : sizeOf ${recArg} = ${recArg}._sizeOf_1 := rfl`,
    `  have h2 : sizeOf ${bound} = ${bound}._sizeOf_1 := rfl`,
    `  omega)`,
  ]
  return [
    `def ${name} : ${arrow} → ${emitType(fn.ret, aliases)}`,
    `  | none, ${restBinders.join(", ")} => ${guardTerm}`,
    `  | some ${bound}, ${restBinders.join(", ")} =>`,
    `    ${restBody}`,
    `termination_by ${termBinders.join(" ")} => sizeOf ${leanId(p0.name)}`,
    ...decreasing,
  ]
}

function stmtRecArg(s: ElirStmt, name: string, sv: SomeVars): string | undefined {
  switch (s.k) {
    case "let": return exprRecArg(s.init, name, sv)
    case "return": return exprRecArg(s.expr, name, sv)
    case "if":
      for (const b of s.branches) {
        const c = exprRecArg(b.cond, name, sv)
        if (c !== undefined) return c
        for (const x of b.stmts) {
          const r = stmtRecArg(x, name, sv)
          if (r !== undefined) return r
        }
      }
      for (const x of s.elseStmts) {
        const r = stmtRecArg(x, name, sv)
        if (r !== undefined) return r
      }
      return undefined
    default: return undefined
  }
}

function stmtRecArgSv(stmts: ReadonlyArray<ElirStmt>, name: string, sv: SomeVars): string | undefined {
  for (const s of stmts) {
    const r = stmtRecArg(s, name, sv)
    if (r !== undefined) return r
  }
  return undefined
}

export function emitModule(m: ElirModule): string {
  const aliases: Record<string, ElirType> = {}
  for (const a of m.aliases) aliases[a.name] = a.target
  const out: string[] = []
  const ns = `EL.${moduleNamespace(m.source)}`
  out.push(`/-! GENERATED by effect-lean emit (elir/0) — do not edit. Source: ${m.source}. Generated output is a pure function of the ELIR: no timestamps, no environment. -/`)
  out.push(`namespace ${ns}`)
  out.push("")
  for (const iface of m.ifaces) {
    out.push(`structure ${iface.name} where`)
    for (const f of iface.fields) out.push(`  ${f.name} : ${emitType(f.type, aliases)}`)
    out.push("  deriving Inhabited")
    out.push("")
  }
  for (const alias of m.aliases) {
    out.push(`abbrev ${alias.name} := ${emitType(alias.target)}`)
    out.push("")
  }
  for (const val of m.vals) {
    out.push(`def ${val.name} : ${emitType(val.type, aliases)} :=`)
    out.push(`  ${emitExpr(val.init)}`)
    out.push("")
  }
  for (const fn of m.fns) {
    if (fn.effect) out.push(`-- elir: effect wrapper erased (MOD-EL-001: immediate-yield gen lowers as identity)`)
    const res = fn.ret.k === "result"
    const recursive = fn.body.some((s) => stmtContainsCall(s, fn.name))
    if (recursive && fn.params.length > 0) {
      const decl = emitRecursiveDef(fn, m, aliases, res)
      for (const line of decl) out.push(line)
      out.push("")
      continue
    }
    out.push(`def ${leanId(fn.name)} ${fn.params.map((p) => `(${leanId(p.name)} : ${emitType(p.type, aliases)})`).join(" ")} : ${emitType(fn.ret, aliases)} :=`)
    out.push(`  ${emitStmts(fn.body, {}, 0, res)}`)
    out.push("")
  }
  out.push(`end ${ns}`)
  out.push("")
  return out.join("\n")
}

/** payment-service.ts -> PaymentService (Lean namespace segment). */
export function moduleNamespace(source: string): string {
  const base = source.split("/").at(-1) ?? source
  const stem = base.replace(/\.ts$/, "")
  return stem
    .split("-")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join("")
}
