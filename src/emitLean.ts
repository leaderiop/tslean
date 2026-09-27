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
import type { ElirExpr, ElirFn, ElirIface, ElirModule, ElirStmt, ElirType } from "./elir.ts"

type SomeVars = Record<string, string>

// Verified against the real `lean` binary (a source identifier colliding
// with any of these breaks parsing, not just shadows a name) — see
// CCR-EL-051: `open` alone was the corpus's own live counterexample.
// Over-inclusion is free (leanId just appends `_`); under-inclusion is a
// silent-until-compiled Lean parse error, so this errs wide.
const LEAN_KEYWORDS = new Set([
  "from", "in", "at", "do", "match", "then", "end", "rec", "by", "have", "show", "suffices",
  "open", "namespace", "class", "return", "for", "let", "with", "where", "extends", "deriving",
  "private", "mut", "calc", "variable", "section", "import", "axiom", "instance", "unless", "try",
  "partial", "theorem", "structure", "inductive", "macro", "notation", "set_option", "protected",
  "abbrev", "universe", "noncomputable", "opaque", "example", "mutual", "syntax", "prefix", "infix",
  "postfix", "finally", "break", "continue", "unsafe", "Type", "Prop", "Sort", "fun", "if", "else",
  "scoped", "local", "attribute", "exists", "forall",
])

function leanId(name: string): string {
  return LEAN_KEYWORDS.has(name) ? name + "_" : name
}

function atomic(s: string): string {
  return /^[A-Za-z_][A-Za-z0-9_.']*$/.test(s) ? s : `(${s})`
}

/** svc-0 (CCR-EL-043): the Lean field of port `Database` inside `Ports` is `database`. */
function svcField(tag: string): string {
  return tag.charAt(0).toLowerCase() + tag.slice(1)
}

function exprUsesSvc(e: ElirExpr): boolean {
  switch (e.k) {
    case "getService":
    case "portCall":
      return true
    case "call":
      return e.args.some(exprUsesSvc)
    case "prop":
      return exprUsesSvc(e.obj)
    case "find":
    case "filter":
      return exprUsesSvc(e.list) || exprUsesSvc(e.pred)
    case "map":
      return exprUsesSvc(e.list) || exprUsesSvc(e.body)
    case "optmap":
      return exprUsesSvc(e.opt) || exprUsesSvc(e.body)
    case "arr":
      return e.items.some(exprUsesSvc)
    case "spreadConcat":
      return exprUsesSvc(e.head) || (e.spread2 !== undefined && exprUsesSvc(e.spread2)) || e.tail.some(exprUsesSvc)
    case "obj":
      return e.fields.some((f) => exprUsesSvc(f.value))
    case "objupd":
      return exprUsesSvc(e.base) || e.fields.some((f) => exprUsesSvc(f.value))
    case "binop":
      return exprUsesSvc(e.l) || exprUsesSvc(e.r)
    case "ternary":
      return exprUsesSvc(e.cond) || exprUsesSvc(e.then) || exprUsesSvc(e.else)
    case "len":
      return exprUsesSvc(e.list)
    case "isSome":
    case "isNone":
    case "unwrap":
    case "optProp":
      return exprUsesSvc(e.opt)
    case "getD":
      return exprUsesSvc(e.opt) || exprUsesSvc(e.fallback)
    case "concatStr":
      return e.parts.some(exprUsesSvc)
    case "setNew":
      return exprUsesSvc(e.items)
    case "setHas":
      return exprUsesSvc(e.set) || exprUsesSvc(e.elem)
    case "every": case "some":
      return exprUsesSvc(e.list) || exprUsesSvc(e.pred)
    case "flatten":
      return exprUsesSvc(e.list)
    case "sortStrings":
      return exprUsesSvc(e.list)
    case "groupByFirst":
      return exprUsesSvc(e.list)
    case "soleOr":
      return exprUsesSvc(e.list) || exprUsesSvc(e.fallback)
    case "jsonTagIs":
      return exprUsesSvc(e.v)
    case "mathMax":
    case "mathMin":
    case "reachLt":
      return exprUsesSvc(e.l) || exprUsesSvc(e.r)
    case "strictPrefix":
      return exprUsesSvc(e.shorter) || exprUsesSvc(e.longer)
    case "strSplit":
      return exprUsesSvc(e.str) || exprUsesSvc(e.sep)
    case "lastD":
    case "dropLast":
      return exprUsesSvc(e.list)
    case "someLit":
      return exprUsesSvc(e.v)
    default:
      return false
  }
}

function stmtUsesSvc(s: ElirStmt): boolean {
  switch (s.k) {
    case "let":
      return exprUsesSvc(s.init)
    case "return":
      return exprUsesSvc(s.expr)
    case "if":
      return s.branches.some((b) => exprUsesSvc(b.cond) || b.stmts.some(stmtUsesSvc)) || s.elseStmts.some(stmtUsesSvc)
  }
}

function typeUsesUnknown(t: ElirType): boolean {
  switch (t.k) {
    case "name": return t.name === "Unknown"
    case "opt": return typeUsesUnknown(t.t)
    case "arr": return typeUsesUnknown(t.t)
    case "result": return typeUsesUnknown(t.ok) || typeUsesUnknown(t.err)
    case "fn": return typeUsesUnknown(t.ret) || t.params.some(typeUsesUnknown)
    case "strMap": return typeUsesUnknown(t.v)
  }
}

/** SUB-R-158: whether the module references the opaque `Unknown` type
 * anywhere — an interface field, a function param, or a function's return
 * type — so `axiom Unknown : Type` is only ever emitted when actually
 * needed. */
function moduleUsesUnknownType(m: ElirModule): boolean {
  return (
    m.ifaces.some((i) => i.fields.some((f) => typeUsesUnknown(f.type))) ||
    m.unions.some((u) => u.variants.some((v) => v.fields.some((f) => typeUsesUnknown(f.type)))) ||
    m.fns.some((fn) => typeUsesUnknown(fn.ret) || fn.params.some((p) => typeUsesUnknown(p.type))) ||
    m.aliases.some((a) => typeUsesUnknown(a.target))
  )
}

/** CCR-EL-067/068: whether any `structure`/`inductive` this module emits
 * has a BARE (non-`Option`-wrapped) `Unknown`-typed field — qadi's own
 * `Obligation.attributes` idiom (`Schema.Record(Schema.String,
 * Schema.Unknown)`, SUB-R-175) or `ValueRef.LiteralRef`'s own `value`
 * field (SUB-R-178). `deriving Inhabited` fails for such a structure (an
 * uninterpreted axiom type has no known inhabitant on its own), unlike
 * CCR-EL-061's own `Option Unknown` fields (`Option` is Inhabited via
 * `none` regardless of what it wraps) — so this gates a SEPARATE,
 * additional axiom (below) asserting `Unknown` is nonempty, emitted only
 * when a bare field actually needs it (a proof referencing that variant
 * needs `Unknown.witness` to construct one, even when the union's OWN
 * `deriving Inhabited` succeeds some other way — see `emitModule`'s union
 * loop). */
function moduleHasBareUnknownField(m: ElirModule): boolean {
  return (
    m.ifaces.some((i) => i.fields.some((f) => f.type.k === "name" && f.type.name === "Unknown")) ||
    m.unions.some((u) => u.variants.some((v) => v.fields.some((f) => f.type.k === "name" && f.type.name === "Unknown")))
  )
}

/** Shared by the struct/union Inhabited fallbacks (CCR-EL-067/068): the
 * total per-type default a non-matching match arm returns — `none` for
 * `Option`, the `Unknown` witness for the opaque axiom type, `default`
 * (Lean's own `Inhabited.default`) for everything else. */
function defaultForType(t: ElirType): string {
  if (t.k === "opt") return "none"
  if (t.k === "name" && t.name === "Unknown") return "Unknown.witness"
  return "default"
}

function typeUsesJson(t: ElirType): boolean {
  switch (t.k) {
    case "name": return t.name === "Json"
    case "opt": return typeUsesJson(t.t)
    case "arr": return typeUsesJson(t.t)
    case "result": return typeUsesJson(t.ok) || typeUsesJson(t.err)
    case "fn": return typeUsesJson(t.ret) || t.params.some(typeUsesJson)
    case "strMap": return typeUsesJson(t.v)
  }
}

function exprHasJsonTag(e: ElirExpr): boolean {
  if (e.k === "jsonTagIs" || e.k === "jsonUnwrap" || e.k === "jsonListContains" || e.k === "jsonObjValues" || e.k === "jsonObjSomeAttach" || e.k === "jsonObjGet" || e.k === "jsonObjHasOwn") return true
  if (e.k === "boolNot") return exprHasJsonTag(e.v)
  switch (e.k) {
    case "prop": return exprHasJsonTag(e.obj)
    case "call": return e.args.some(exprHasJsonTag)
    case "find": case "filter": case "every": case "some": case "everyAttach": case "someAttach":
      return exprHasJsonTag(e.list) || exprHasJsonTag(e.pred)
    case "map": return exprHasJsonTag(e.list) || exprHasJsonTag(e.body)
    case "arr": return e.items.some(exprHasJsonTag)
    case "spreadConcat":
      return exprHasJsonTag(e.head) || (e.spread2 !== undefined && exprHasJsonTag(e.spread2)) || e.tail.some(exprHasJsonTag)
    case "obj": return e.fields.some((f) => exprHasJsonTag(f.value))
    case "objupd": return exprHasJsonTag(e.base) || e.fields.some((f) => exprHasJsonTag(f.value))
    case "binop": return exprHasJsonTag(e.l) || exprHasJsonTag(e.r)
    case "ternary": return exprHasJsonTag(e.cond) || exprHasJsonTag(e.then) || exprHasJsonTag(e.else)
    case "unwrap": case "isSome": case "isNone": case "optProp": return exprHasJsonTag(e.opt)
    case "getD": return exprHasJsonTag(e.opt) || exprHasJsonTag(e.fallback)
    case "flatten": case "sortStrings": case "lastD": case "dropLast": case "groupByFirst": return exprHasJsonTag(e.list)
    case "soleOr": return exprHasJsonTag(e.list) || exprHasJsonTag(e.fallback)
    case "mathMax": case "mathMin": case "reachLt": return exprHasJsonTag(e.l) || exprHasJsonTag(e.r)
    default: return false
  }
}

function stmtHasJsonTag(s: ElirStmt): boolean {
  switch (s.k) {
    case "let": return exprHasJsonTag(s.init)
    case "return": return exprHasJsonTag(s.expr)
    case "if":
      return s.branches.some((b) => exprHasJsonTag(b.cond) || b.stmts.some(stmtHasJsonTag)) || s.elseStmts.some(stmtHasJsonTag)
  }
}

/** CCR-EL-068: the union's sibling to `exprHasJsonTag` — a SEPARATE walker
 * (not folded into `exprHasJsonTag`, which `moduleUsesJsonType` also reads
 * as "references the `Json` type") — used only at the `binop` site below to
 * decide Bool-level `&&`/`||` vs Lean's Prop-level `∧`/`∨`, for the exact
 * same reason `jsonTagIs`/`jsonUnwrap` need it (an inline match under an
 * `&&`/`||` forces a `Decidable` instance search that fails to resolve). */
function exprHasUnionTag(e: ElirExpr): boolean {
  if (e.k === "unionTagIs" || e.k === "unionUnwrap") return true
  switch (e.k) {
    case "prop": return exprHasUnionTag(e.obj)
    case "call": return e.args.some(exprHasUnionTag)
    case "find": case "filter": case "every": case "some": case "everyAttach": case "someAttach":
      return exprHasUnionTag(e.list) || exprHasUnionTag(e.pred)
    case "map": return exprHasUnionTag(e.list) || exprHasUnionTag(e.body)
    case "arr": return e.items.some(exprHasUnionTag)
    case "obj": return e.fields.some((f) => exprHasUnionTag(f.value))
    case "objupd": return exprHasUnionTag(e.base) || e.fields.some((f) => exprHasUnionTag(f.value))
    case "binop": return exprHasUnionTag(e.l) || exprHasUnionTag(e.r)
    case "ternary": return exprHasUnionTag(e.cond) || exprHasUnionTag(e.then) || exprHasUnionTag(e.else)
    case "unwrap": case "isSome": case "isNone": case "optProp": return exprHasUnionTag(e.opt)
    case "getD": return exprHasUnionTag(e.opt) || exprHasUnionTag(e.fallback)
    case "boolNot": return exprHasUnionTag(e.v)
    default: return false
  }
}

/** SUB-R-159/160: whether the module references `Json` anywhere — a type
 * annotation OR a `jsonTagIs` expression node (which references `Json`'s
 * constructors directly in its match arms regardless of the checked
 * value's own declared type) — so `inductive Json where ...` is only ever
 * emitted when actually needed. */
function moduleUsesJsonType(m: ElirModule): boolean {
  return (
    m.ifaces.some((i) => i.fields.some((f) => typeUsesJson(f.type))) ||
    m.fns.some((fn) => typeUsesJson(fn.ret) || fn.params.some((p) => typeUsesJson(p.type)) || fn.body.some(stmtHasJsonTag)) ||
    m.aliases.some((a) => typeUsesJson(a.target))
  )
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
    // CCR-EL-079 fix: `e` here was undefined — a real, pre-existing bug
    // this `case` had never actually been reached before landing. Every
    // function-typed interface field real qadi or this dialect's own
    // fixtures ever produced was on a SERVICE Shape interface, which
    // excludes itself from the general `structure X where` loop and routes
    // through a SEPARATE Ports-structure emitter (below) that inlines
    // `f.type.params`/`f.type.ret` directly, never calling this shared
    // `emitType` on a `{k:"fn"}` value at all. A PLAIN (non-service)
    // interface with a function-typed field — this fixture's own `Sink`,
    // the void-return fix's own witness — is the first thing that ever
    // reaches this case. Verified against the real `lean` binary once
    // fixed.
    case "fn":
      return `${t.params.map((p) => atomic(emitType(p, aliases))).join(" → ")}${t.params.length > 0 ? " → " : ""}${atomic(emitType(t.ret, aliases))}`
    // CCR-EL-086 (SUB-R-202): `ReadonlyMap<string, V>` — a String-keyed
    // insertion-ordered association list, never a real hash map (core Lean
    // has none, and this dialect never needs O(1) lookup).
    case "strMap":
      return `List (String × ${atomic(emitType(t.v, aliases))})`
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
      // svc-0 narrowing: a let bound to a portCall reads its OK payload
      // (name') — plain var reads consult the SomeVars map like unwraps do.
      if (sv[e.name] !== undefined) return sv[e.name]
      return leanId(e.name)
    case "prop":
      return `${atomic(emitExpr(e.obj, sv))}.${leanId(e.name)}`
    case "call":
      if (e.fn === "toString") return `toString ${atomic(emitExpr(e.args[0], sv))}`
      return `${e.fn} ${e.args.map((a) => atomic(emitExpr(a, sv))).join(" ")}`
    case "find":
      return `(${emitExpr(e.list, sv)}).find? (fun ${leanId(e.param)} => ${emitExpr(e.pred, sv)})`
    case "map":
      return `(${emitExpr(e.list, sv)}).map (fun ${leanId(e.param)} => ${emitExpr(e.body, sv)})`
    // CCR-EL-088 (SUB-R-205): emitter-internal — see elir.ts's own doc
    // comment on this kind for why `.attach` is needed here. `e.list` is
    // ascribed explicitly (never left to plain inference) whenever it's a
    // `unionUnwrap` (the ONLY shape this rewrite ever targets) — its own
    // `fieldType` is already known structurally, and without an explicit
    // ascription here Lean cannot resolve `p`'s own type at this depth
    // (verified by hand against the real compiler: the surrounding
    // `_ => default` branch's own `Inhabited` search needs a concrete
    // expected type from SOMEWHERE, and nothing else in this expression
    // supplies one before `.attach.map`'s own callback is elaborated).
    case "mapAttach": {
      const list = e.list.k === "unionUnwrap" ? `((${emitExpr(e.list, sv)}) : ${emitType(e.list.fieldType)})` : emitExpr(e.list, sv)
      return `(${list}).attach.map (fun p => ${emitExpr(e.body, { ...sv, [e.param]: "p.1" })})`
    }
    // SUB-R-206 (CCR-EL-089): `e.body` is a statement LIST (the reducer's
    // own `let`+`return` chain), reusing `emitStmts` exactly as a whole
    // function body would — `res` is hardcoded false since a `.reduce()`
    // callback is always a plain synchronous value, never Effect/Result-
    // wrapped. `.attach` carries the membership proof `p.2` the decreasing
    // goal needs, same reason `mapAttach` needs it.
    case "foldAttach":
      return `(${emitExpr(e.list, sv)}).attach.foldl (fun ${leanId(e.accParam)} p =>\n  ${emitStmts(e.body, { ...sv, [e.elemParam]: "p.1" }, 0, false)}) (${emitExpr(e.init, sv)})`
    case "filter":
      return `(${emitExpr(e.list, sv)}).filter (fun ${leanId(e.param)} => ${emitExpr(e.pred, sv)})`
    case "arr":
      return `[${e.items.map((i) => emitExpr(i, sv)).join(", ")}]`
    case "spreadConcat": {
      const rest = e.tail.length === 0 ? "" : ` ++ [${e.tail.map((t) => emitExpr(t, sv)).join(", ")}]`
      const mid = e.spread2 === undefined ? "" : ` ++ ${emitExpr(e.spread2, sv)}`
      return `(${emitExpr(e.head, sv)}${mid}${rest})`
    }
    case "obj":
      return `{ ${e.fields.map((f) => `${leanId(f.name)} := ${emitExpr(f.value, sv)}`).join(", ")} }`
    case "objupd":
      return `{ ${atomic(emitExpr(e.base, sv))} with ${e.fields.map((f) => `${leanId(f.name)} := ${emitExpr(f.value, sv)}`).join(", ")} }`
    case "binop": {
      // SUB-R-162/163 (CCR-EL-068 extends to unionTagIs/unionUnwrap): `&&`/
      // `||` normally emit as Lean's Prop-level `∧`/`∨`, which is fine for
      // the equality-style conditions used elsewhere — but when either
      // operand contains an inline jsonTagIs/jsonUnwrap/unionTagIs/
      // unionUnwrap match placed directly under an `if`, `∧`/`∨` force a
      // Decidable instance search that fails to resolve on the inline
      // match. Using Lean's Bool-level `&&`/`||` here needs no such
      // resolution.
      const boolOps = (e.op === "&&" || e.op === "||") &&
        (exprHasJsonTag(e.l) || exprHasJsonTag(e.r) || exprHasUnionTag(e.l) || exprHasUnionTag(e.r))
      const op = e.op === "===" ? "=" : e.op === "!==" ? "≠" : e.op === "&&" ? (boolOps ? "&&" : "∧") : e.op === "||" ? (boolOps ? "||" : "∨") : e.op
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
    case "optProp":
      return `${atomic(emitExpr(e.opt, sv))}.${e.flatten ? "bind" : "map"} (fun x => x.${leanId(e.name)})`
    case "getD":
      return `${atomic(emitExpr(e.opt, sv))}.getD ${atomic(emitExpr(e.fallback, sv))}`
    case "fail":
      return `Except.error ${atomic(emitExpr(e.err, sv))}`
    // svc-0 (CCR-EL-043): the port value and the named port call.
    case "getService":
      return `ports.${svcField(e.service)}`
    case "portCall":
      return `ports.${svcField(e.service)}.${leanId(e.op)}${e.args.length > 0 ? " " : ""}${e.args.map((a) => atomic(emitExpr(a, sv))).join(" ")}`
    case "concatStr":
      return e.parts.map((p) => atomic(emitExpr(p, sv))).join(" ++ ")
    case "fail":
      return `Except.error ${atomic(emitExpr(e.err, sv))}`
    // SUB-R-135/136/137/138: `new Set(...)`, `.has()`, `.every()`, `Math.max/min`.
    case "setNew":
      return `dedupStrings ${atomic(emitExpr(e.items, sv))}`
    case "setHas":
      return `${atomic(emitExpr(e.set, sv))}.contains ${atomic(emitExpr(e.elem, sv))}`
    case "every":
      return `(${emitExpr(e.list, sv)}).all (fun ${leanId(e.param)} => ${emitExpr(e.pred, sv)})`
    case "some":
      return `(${emitExpr(e.list, sv)}).any (fun ${leanId(e.param)} => ${emitExpr(e.pred, sv)})`
    // CCR-EL-059: emitter-internal rewrite of every/some — see elir.ts's own
    // doc comment on these two kinds for why `.attach` is needed at all.
    case "everyAttach":
      return `(${emitExpr(e.list, sv)}).attach.all (fun p => ${emitExpr(e.pred, { ...sv, [e.param]: "p.1" })})`
    case "someAttach":
      return `(${emitExpr(e.list, sv)}).attach.any (fun p => ${emitExpr(e.pred, { ...sv, [e.param]: "p.1" })})`
    case "flatten":
      return `${atomic(emitExpr(e.list, sv))}.flatten`
    case "sortStrings":
      // T-M0-07 (CCR-EL-111, EV-11): JS's default `.sort()` compares UTF-16
      // CODE UNITS, Lean `String`'s own `≤` compares CODE POINTS, and the two
      // disagree the moment an astral character meets U+E000–U+FFFF
      // (`["！", "😀"]` — JS 0xD83D < 0xFF01, Lean U+FF01 < U+1F600).
      // `utf16Le` is JS's order (ECMA-262 §22.1.3.29); its definition is
      // emitted module-locally below, exactly the way `dedupStrings` is.
      return `${atomic(emitExpr(e.list, sv))}.mergeSort utf16Le`
    // CCR-EL-086 (SUB-R-202): emitter-internal, never produced from
    // ordinary syntax — see elir.ts's own doc comment on this kind.
    case "groupByFirst":
      return `groupByFirst ${atomic(emitExpr(e.list, sv))}`
    // CCR-EL-088 (SUB-R-204): a total one-element-list pattern match — no
    // default value needed (unlike `lastD`), so this works for ANY element
    // type, not just String.
    case "soleOr":
      return `(match ${emitExpr(e.list, sv)} with | [only] => only | _ => ${emitExpr(e.fallback, sv)})`
    // SUB-R-159: an exhaustive 6-arm match, one boolean literal per Json
    // variant — always total by construction, never a partial/guessed arm.
    case "jsonTagIs": {
      const v = atomic(emitExpr(e.v, sv))
      const has = (t: string) => (e.tags.includes(t as (typeof e.tags)[number]) ? "true" : "false")
      return `(match ${v} with\n  | Json.null => ${has("null")}\n  | Json.bool _ => ${has("bool")}\n  | Json.num _ => ${has("num")}\n  | Json.str _ => ${has("str")}\n  | Json.arr _ => ${has("arr")}\n  | Json.obj _ => ${has("obj")})`
    }
    // SUB-R-162: a total per-tag payload projection — the non-matching
    // arms return a safe default, never reached at runtime since the
    // caller already proved the tag via a guard, but still a real match
    // arm rather than a partial extraction.
    case "jsonUnwrap": {
      const v = atomic(emitExpr(e.v, sv))
      const arms: Record<string, { pat: string; hit: string; miss: string }> = {
        bool: { pat: "Json.bool b", hit: "b", miss: "false" },
        num: { pat: "Json.num n", hit: "n", miss: "0.0" },
        str: { pat: "Json.str s", hit: "s", miss: "\"\"" },
        arr: { pat: "Json.arr xs", hit: "xs", miss: "[]" },
        obj: { pat: "Json.obj fields", hit: "fields", miss: "[]" },
        null: { pat: "Json.null", hit: "()", miss: "()" },
      }
      const arm = arms[e.tag]
      return `(match ${v} with\n  | ${arm.pat} => ${arm.hit}\n  | _ => ${arm.miss})`
    }
    case "jsonListContains":
      return `(${atomic(emitExpr(e.list, sv))}).contains ${atomic(emitExpr(e.elem, sv))}`
    // SUB-R-163: JS `.includes("")` is `true` for every string — core Lean
    // has no built-in substring-contains, so the empty-needle case is
    // handled explicitly rather than relying on `splitOn`'s own behavior.
    case "strContains":
      return `(${atomic(emitExpr(e.needle, sv))} = "" || (${atomic(emitExpr(e.str, sv))}.splitOn ${atomic(emitExpr(e.needle, sv))}).length > 1)`
    case "jsonObjValues":
      return `(${atomic(emitExpr(e.fields, sv))}.map (fun (p : String × Json) => p.2))`
    case "jsonObjSomeAttach":
      return `(${emitExpr(e.fields, sv)}).attach.any (fun p => ${emitExpr(e.pred, { ...sv, [e.param]: "p.1.2" })})`
    case "jsonObjGet":
      return `((${atomic(emitExpr(e.fields, sv))}).lookup ${atomic(emitExpr(e.key, sv))}).getD Json.null`
    case "jsonObjHasOwn":
      return `(${atomic(emitExpr(e.fields, sv))}).lookup ${atomic(emitExpr(e.key, sv))} |>.isSome`
    case "pair":
      return `(${emitExpr(e.l, sv)}, ${emitExpr(e.r, sv)})`
    case "strMapGet":
      return `(${atomic(emitExpr(e.map, sv))}).lookup ${atomic(emitExpr(e.key, sv))}`
    case "jsonObjCons":
      return `Json.obj ${atomic(emitExpr(e.fields, sv))}`
    // CCR-EL-090 (SUB-R-209): base (non-attach) form — `p` is a plain
    // element of `List (String × Json)` here, not a `.attach`-wrapped
    // subtype, so `.1`/`.2` reach the key/value directly. `res` is
    // hardcoded false for the same reason `foldAttach`'s own reducer
    // body is: a `.filterMap()` callback is always a plain synchronous
    // value, never Effect/Result-wrapped.
    case "filterMap":
      return `(${emitExpr(e.list, sv)}).filterMap (fun p => ${emitStmts(e.body, { ...sv, [e.keyParam]: "p.1", [e.valParam]: "p.2" }, 0, false)})`
    // CCR-EL-090 (SUB-R-209): emitter-internal — see elir.ts's own doc
    // comment on this kind for why `.attach` is needed here, and why the
    // explicit ascription below is needed whenever `e.list` is a
    // `jsonUnwrap` (mirroring `mapAttach`'s own identical reasoning for
    // `unionUnwrap`).
    case "jsonObjFilterMapAttach": {
      const list = e.list.k === "jsonUnwrap" ? `((${emitExpr(e.list, sv)}) : List (String × Json))` : emitExpr(e.list, sv)
      return `(${list}).attach.filterMap (fun p => ${emitStmts(e.body, { ...sv, [e.keyParam]: "p.1.1", [e.valParam]: "p.1.2" }, 0, false)})`
    }
    case "listGetD":
      return `(${atomic(emitExpr(e.list, sv))}).getD ${atomic(emitExpr(e.idx, sv))} ""`
    // SUB-R-176 (CCR-EL-068): the union's sibling to `jsonTagIs` — a
    // two-arm match (the target variant vs. everything else) instead of an
    // exhaustive per-tag enumeration, since (unlike `Json`'s fixed 6
    // variants) a module's own union shape isn't known to the emitter
    // ahead of time; `arity` (carried on the node) supplies exactly enough
    // wildcards to match the target constructor's own arg count.
    case "unionTagIs": {
      const v = atomic(emitExpr(e.v, sv))
      const wildcards = e.arity > 0 ? ` ${Array(e.arity).fill("_").join(" ")}` : ""
      return `(match ${v} with\n  | ${e.union}.${e.tag}${wildcards} => true\n  | _ => false)`
    }
    // SUB-R-177: the union's sibling to `jsonUnwrap` — a total per-field
    // projection (the non-matching arm returns a safe per-type default,
    // never reached at runtime given the caller's own tag guard). The
    // target constructor's OTHER fields (if any) still need a bound name in
    // the pattern — Lean has no named-argument pattern matching for a
    // general inductive — so every non-target field binds to `_`.
    case "unionUnwrap": {
      const v = atomic(emitExpr(e.v, sv))
      const pattern = e.fieldNames.map((n) => (n === e.field ? "v_" : "_")).join(" ")
      return `(match ${v} with\n  | ${e.union}.${e.tag}${pattern !== "" ? ` ${pattern}` : ""} => v_\n  | _ => ${defaultForType(e.fieldType)})`
    }
    // SUB-R-178: a tagged variant constructor — `fields` are already
    // reordered to the variant's OWN declaration order by the extractor.
    case "unionCons": {
      const args = e.fields.map((f) => atomic(emitExpr(f, sv))).join(" ")
      return `${e.union}.${e.tag}${args !== "" ? ` ${args}` : ""}`
    }
    case "boolNot":
      return `!${atomic(emitExpr(e.v, sv))}`
    case "mathMax":
      return `(max ${atomic(emitExpr(e.l, sv))} ${atomic(emitExpr(e.r, sv))})`
    case "mathMin":
      return `(min ${atomic(emitExpr(e.l, sv))} ${atomic(emitExpr(e.r, sv))})`
    // SUB-R-141: `Number.POSITIVE_INFINITY` and reach-typed `<`.
    case "posInf":
      return "none"
    case "reachLt":
      return `reachLt ${atomic(emitExpr(e.l, sv))} ${atomic(emitExpr(e.r, sv))}`
    case "strictPrefix": {
      const shorter = atomic(emitExpr(e.shorter, sv))
      const longer = atomic(emitExpr(e.longer, sv))
      return `(${shorter}.length < ${longer}.length ∧ ${shorter}.isPrefixOf ${longer})`
    }
    // SUB-R-144/145/146/147: String.split, the last-element and
    // drop-last idioms, and the reachFields literal wrap.
    case "strSplit":
      return `${atomic(emitExpr(e.str, sv))}.splitOn ${atomic(emitExpr(e.sep, sv))}`
    case "lastD":
      return `${atomic(emitExpr(e.list, sv))}.getLastD ""`
    case "dropLast":
      return `${atomic(emitExpr(e.list, sv))}.dropLast`
    case "someLit":
      return `some ${atomic(emitExpr(e.v, sv))}`
  }
}

/** Recursive presence check for `setNew` (SUB-R-135) — mirrors exprUsesSvc's
 * traversal shape. Module-level: `dedupStrings` is emitted once, only when
 * some fn/val in the module actually uses `new Set(...)`. */
function exprHasSetNew(e: ElirExpr): boolean {
  if (e.k === "setNew") return true
  switch (e.k) {
    case "call": return e.args.some(exprHasSetNew)
    case "prop": return exprHasSetNew(e.obj)
    case "find": case "filter": case "every": case "some": return exprHasSetNew(e.list) || exprHasSetNew(e.pred)
    case "flatten": return exprHasSetNew(e.list)
    case "sortStrings": return exprHasSetNew(e.list)
    case "groupByFirst": return exprHasSetNew(e.list)
    case "soleOr": return exprHasSetNew(e.list) || exprHasSetNew(e.fallback)
    case "jsonTagIs": return exprHasSetNew(e.v)
    case "map": return exprHasSetNew(e.list) || exprHasSetNew(e.body)
    case "optmap": return exprHasSetNew(e.opt) || exprHasSetNew(e.body)
    case "arr": return e.items.some(exprHasSetNew)
    case "spreadConcat":
      return exprHasSetNew(e.head) || (e.spread2 !== undefined && exprHasSetNew(e.spread2)) || e.tail.some(exprHasSetNew)
    case "obj": return e.fields.some((f) => exprHasSetNew(f.value))
    case "objupd": return exprHasSetNew(e.base) || e.fields.some((f) => exprHasSetNew(f.value))
    case "binop": return exprHasSetNew(e.l) || exprHasSetNew(e.r)
    case "ternary": return exprHasSetNew(e.cond) || exprHasSetNew(e.then) || exprHasSetNew(e.else)
    case "len": return exprHasSetNew(e.list)
    case "isSome": case "isNone": case "unwrap": case "optProp": return exprHasSetNew(e.opt)
    case "getD": return exprHasSetNew(e.opt) || exprHasSetNew(e.fallback)
    case "concatStr": return e.parts.some(exprHasSetNew)
    case "setHas": return exprHasSetNew(e.set) || exprHasSetNew(e.elem)
    case "mathMax": case "mathMin": return exprHasSetNew(e.l) || exprHasSetNew(e.r)
    case "fail": return exprHasSetNew(e.err)
    case "portCall": return e.args.some(exprHasSetNew)
    default: return false
  }
}

function stmtHasSetNew(s: ElirStmt): boolean {
  switch (s.k) {
    case "let": return exprHasSetNew(s.init)
    case "return": return exprHasSetNew(s.expr)
    case "if":
      return s.branches.some((b) => exprHasSetNew(b.cond) || b.stmts.some(stmtHasSetNew)) || s.elseStmts.some(stmtHasSetNew)
  }
}

/** Recursive presence check for `groupByFirst` (CCR-EL-086, SUB-R-202) —
 * same purpose as exprHasSetNew: emit the `groupByFirst`/`mapUpsertAppend`
 * helpers once per module, only when used. */
function exprHasGroupByFirst(e: ElirExpr): boolean {
  if (e.k === "groupByFirst") return true
  switch (e.k) {
    case "call": return e.args.some(exprHasGroupByFirst)
    case "prop": return exprHasGroupByFirst(e.obj)
    case "find": case "filter": case "every": case "some": return exprHasGroupByFirst(e.list) || exprHasGroupByFirst(e.pred)
    case "flatten": case "sortStrings": return exprHasGroupByFirst(e.list)
    case "jsonTagIs": return exprHasGroupByFirst(e.v)
    case "map": return exprHasGroupByFirst(e.list) || exprHasGroupByFirst(e.body)
    case "optmap": return exprHasGroupByFirst(e.opt) || exprHasGroupByFirst(e.body)
    case "arr": return e.items.some(exprHasGroupByFirst)
    case "spreadConcat":
      return exprHasGroupByFirst(e.head) || (e.spread2 !== undefined && exprHasGroupByFirst(e.spread2)) || e.tail.some(exprHasGroupByFirst)
    case "obj": return e.fields.some((f) => exprHasGroupByFirst(f.value))
    case "objupd": return exprHasGroupByFirst(e.base) || e.fields.some((f) => exprHasGroupByFirst(f.value))
    case "binop": return exprHasGroupByFirst(e.l) || exprHasGroupByFirst(e.r)
    case "ternary": return exprHasGroupByFirst(e.cond) || exprHasGroupByFirst(e.then) || exprHasGroupByFirst(e.else)
    case "len": return exprHasGroupByFirst(e.list)
    case "isSome": case "isNone": case "unwrap": case "optProp": return exprHasGroupByFirst(e.opt)
    case "getD": return exprHasGroupByFirst(e.opt) || exprHasGroupByFirst(e.fallback)
    case "concatStr": return e.parts.some(exprHasGroupByFirst)
    case "setNew": return exprHasGroupByFirst(e.items)
    case "setHas": return exprHasGroupByFirst(e.set) || exprHasGroupByFirst(e.elem)
    case "mathMax": case "mathMin": return exprHasGroupByFirst(e.l) || exprHasGroupByFirst(e.r)
    case "fail": return exprHasGroupByFirst(e.err)
    case "portCall": return e.args.some(exprHasGroupByFirst)
    default: return false
  }
}

function stmtHasGroupByFirst(s: ElirStmt): boolean {
  switch (s.k) {
    case "let": return exprHasGroupByFirst(s.init)
    case "return": return exprHasGroupByFirst(s.expr)
    case "if":
      return s.branches.some((b) => exprHasGroupByFirst(b.cond) || b.stmts.some(stmtHasGroupByFirst)) || s.elseStmts.some(stmtHasGroupByFirst)
  }
}

/** Recursive presence check for `sortStrings` (T-M0-07, CCR-EL-111) —
 * same purpose as exprHasSetNew: emit the `utf16Units`/`utf16Le` helpers
 * once per module, only when the module actually sorts strings. */
function exprHasSortStrings(e: ElirExpr): boolean {
  if (e.k === "sortStrings") return true
  switch (e.k) {
    case "call": return e.args.some(exprHasSortStrings)
    case "prop": return exprHasSortStrings(e.obj)
    case "find": case "filter": case "every": case "some": return exprHasSortStrings(e.list) || exprHasSortStrings(e.pred)
    case "flatten": case "groupByFirst": return exprHasSortStrings(e.list)
    case "jsonTagIs": return exprHasSortStrings(e.v)
    case "map": return exprHasSortStrings(e.list) || exprHasSortStrings(e.body)
    case "optmap": return exprHasSortStrings(e.opt) || exprHasSortStrings(e.body)
    case "arr": return e.items.some(exprHasSortStrings)
    case "spreadConcat":
      return exprHasSortStrings(e.head) || (e.spread2 !== undefined && exprHasSortStrings(e.spread2)) || e.tail.some(exprHasSortStrings)
    case "obj": return e.fields.some((f) => exprHasSortStrings(f.value))
    case "objupd": return exprHasSortStrings(e.base) || e.fields.some((f) => exprHasSortStrings(f.value))
    case "binop": return exprHasSortStrings(e.l) || exprHasSortStrings(e.r)
    case "ternary": return exprHasSortStrings(e.cond) || exprHasSortStrings(e.then) || exprHasSortStrings(e.else)
    case "len": return exprHasSortStrings(e.list)
    case "isSome": case "isNone": case "unwrap": case "optProp": return exprHasSortStrings(e.opt)
    case "getD": return exprHasSortStrings(e.opt) || exprHasSortStrings(e.fallback)
    case "concatStr": return e.parts.some(exprHasSortStrings)
    case "setNew": return exprHasSortStrings(e.items)
    case "setHas": return exprHasSortStrings(e.set) || exprHasSortStrings(e.elem)
    case "mathMax": case "mathMin": return exprHasSortStrings(e.l) || exprHasSortStrings(e.r)
    case "fail": return exprHasSortStrings(e.err)
    case "portCall": return e.args.some(exprHasSortStrings)
    default: return false
  }
}

function stmtHasSortStrings(s: ElirStmt): boolean {
  switch (s.k) {
    case "let": return exprHasSortStrings(s.init)
    case "return": return exprHasSortStrings(s.expr)
    case "if":
      return s.branches.some((b) => exprHasSortStrings(b.cond) || b.stmts.some(stmtHasSortStrings)) || s.elseStmts.some(stmtHasSortStrings)
  }
}

/** Recursive presence check for `reachLt` (SUB-R-141) — same purpose as
 * exprHasSetNew: emit the `reachLt` helper once per module, only when used. */
function exprHasReachLt(e: ElirExpr): boolean {
  if (e.k === "reachLt") return true
  switch (e.k) {
    case "call": return e.args.some(exprHasReachLt)
    case "prop": return exprHasReachLt(e.obj)
    case "find": case "filter": case "every": case "some": return exprHasReachLt(e.list) || exprHasReachLt(e.pred)
    case "flatten": return exprHasReachLt(e.list)
    case "sortStrings": return exprHasReachLt(e.list)
    case "groupByFirst": return exprHasReachLt(e.list)
    case "soleOr": return exprHasReachLt(e.list) || exprHasReachLt(e.fallback)
    case "jsonTagIs": return exprHasReachLt(e.v)
    case "map": return exprHasReachLt(e.list) || exprHasReachLt(e.body)
    case "optmap": return exprHasReachLt(e.opt) || exprHasReachLt(e.body)
    case "arr": return e.items.some(exprHasReachLt)
    case "spreadConcat":
      return exprHasReachLt(e.head) || (e.spread2 !== undefined && exprHasReachLt(e.spread2)) || e.tail.some(exprHasReachLt)
    case "obj": return e.fields.some((f) => exprHasReachLt(f.value))
    case "objupd": return exprHasReachLt(e.base) || e.fields.some((f) => exprHasReachLt(f.value))
    case "binop": return exprHasReachLt(e.l) || exprHasReachLt(e.r)
    case "ternary": return exprHasReachLt(e.cond) || exprHasReachLt(e.then) || exprHasReachLt(e.else)
    case "len": return exprHasReachLt(e.list)
    case "isSome": case "isNone": case "unwrap": case "optProp": return exprHasReachLt(e.opt)
    case "getD": return exprHasReachLt(e.opt) || exprHasReachLt(e.fallback)
    case "concatStr": return e.parts.some(exprHasReachLt)
    case "setHas": return exprHasReachLt(e.set) || exprHasReachLt(e.elem)
    case "mathMax": case "mathMin": return exprHasReachLt(e.l) || exprHasReachLt(e.r)
    case "fail": return exprHasReachLt(e.err)
    case "portCall": return e.args.some(exprHasReachLt)
    default: return false
  }
}

function stmtHasReachLt(s: ElirStmt): boolean {
  switch (s.k) {
    case "let": return exprHasReachLt(s.init)
    case "return": return exprHasReachLt(s.expr)
    case "if":
      return s.branches.some((b) => exprHasReachLt(b.cond) || b.stmts.some(stmtHasReachLt)) || s.elseStmts.some(stmtHasReachLt)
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

/** SUB-R-157's emitter half: `a === undefined || b === undefined` (any
 * number of operands chained) — recognizes the OR-of-`v = none`-equalities
 * shape `condOf`'s own fallback lowers such a condition to (a plain boolean
 * binop tree, not `isNone` nodes — see extract.ts's own `orOfUndefinedChecks`
 * doc comment for why). Returns the operand names in source order. */
function undefinedCheckVars(cond: ElirExpr): string[] | undefined {
  if (cond.k === "binop" && cond.op === "||") {
    const l = undefinedCheckVars(cond.l)
    const r = undefinedCheckVars(cond.r)
    return l === undefined || r === undefined ? undefined : [...l, ...r]
  }
  if (cond.k === "binop" && cond.op === "===" && cond.l.k === "var" && cond.r.k === "none") return [cond.l.name]
  return undefined
}

/** The multi-var sibling of `isNoneGuard` — `if (a === undefined || b ===
 * undefined) { return … }`. Only fires for 2+ names (a single-name OR is
 * unreachable here in practice, but `isNoneGuard` already owns that shape
 * regardless via its own `isNone`-node match). */
function isNoneGuardMulti(stmt: ElirStmt): string[] | undefined {
  if (
    stmt.k === "if" &&
    stmt.elseStmts.length === 0 &&
    stmt.branches.length === 1 &&
    stmt.branches[0].stmts.length === 1 &&
    stmt.branches[0].stmts[0].k === "return" &&
    (stmt.branches[0].stmts[0].expr.k === "none" || stmt.branches[0].stmts[0].expr.k === "fail")
  ) {
    const vars = undefinedCheckVars(stmt.branches[0].cond)
    return vars !== undefined && vars.length > 1 ? vars : undefined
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
    const guardVars = isNoneGuardMulti(s)
    if (guardVars !== undefined) {
      const guardTerm = emitStmts(s.branches[0].stmts, sv, 0, res)
      const restSv = { ...sv, ...Object.fromEntries(guardVars.map((v) => [v, `${v}'`])) }
      const rest = emitStmts(stmts, restSv, index + 1, res)
      return guardVars.reduceRight(
        (inner, v) => `(match ${emitExpr({ k: "var", name: v }, sv)} with\n| none => ${guardTerm}\n| some ${v}' =>\n  ${inner})`,
        rest,
      )
    }
  }
  switch (s.k) {
    case "return":
      // svc-0: a returned portCall IS the Except result — verbatim, never re-wrapped.
      if (res && s.expr.k !== "fail" && s.expr.k !== "portCall") return `Except.ok ${atomic(emitExpr(s.expr, sv))}`
      return emitExpr(s.expr, sv)
    case "let":
      if (s.init.k === "portCall") {
        // svc-0 (CCR-EL-043): `const x = yield* port.op(args)` binds the OK
        // payload; an op failure aborts the program with that error — the
        // yield* semantics, lowered as the narrowing idiom's sibling.
        const bound = `${leanId(s.name)}'`
        const rest = emitStmts(stmts, { ...sv, [s.name]: bound }, index + 1, res)
        return `(match ${emitExpr(s.init, sv)} with\n| Except.error e => Except.error e\n| Except.ok ${bound} =>\n  ${rest})`
      }
      // leanId: a source-level local name that collides with a Lean keyword
      // (e.g. qadi's `have`) must be escaped at the BINDING site too, not
      // just at reads — emitExpr's "var" case already escapes reads via the
      // same helper; leaving the binding raw would silently split the two.
      return `(let ${leanId(s.name)} := ${emitExpr(s.init, sv)};\n  ${emitStmts(stmts, sv, index + 1, res)})`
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
    case "foldAttach":
      return exprContainsCall(e.list, name) || exprContainsCall(e.init, name) || e.body.some((s) => stmtContainsCall(s, name))
    case "filterMap":
      return exprContainsCall(e.list, name) || e.body.some((s) => stmtContainsCall(s, name))
    case "pair":
      return exprContainsCall(e.l, name) || exprContainsCall(e.r, name)
    case "strMapGet":
      return exprContainsCall(e.map, name) || exprContainsCall(e.key, name)
    case "jsonObjCons":
      return exprContainsCall(e.fields, name)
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
    case "optProp": return exprContainsCall(e.opt, name)
    case "getD": return exprContainsCall(e.opt, name) || exprContainsCall(e.fallback, name)
    case "setNew": return exprContainsCall(e.items, name)
    case "setHas": return exprContainsCall(e.set, name) || exprContainsCall(e.elem, name)
    case "every": case "some": return exprContainsCall(e.list, name) || exprContainsCall(e.pred, name)
    case "flatten": return exprContainsCall(e.list, name)
    case "sortStrings": return exprContainsCall(e.list, name)
    case "groupByFirst": return exprContainsCall(e.list, name)
    case "soleOr": return exprContainsCall(e.list, name) || exprContainsCall(e.fallback, name)
    case "jsonTagIs": return exprContainsCall(e.v, name)
    case "mathMax": case "mathMin": case "reachLt": return exprContainsCall(e.l, name) || exprContainsCall(e.r, name)
    case "strictPrefix": return exprContainsCall(e.shorter, name) || exprContainsCall(e.longer, name)
    case "strSplit": return exprContainsCall(e.str, name) || exprContainsCall(e.sep, name)
    case "lastD": case "dropLast": return exprContainsCall(e.list, name)
    case "someLit": return exprContainsCall(e.v, name)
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
  const recArgs = [...new Set(stmtRecArgsSv(scanBody, name, scanSv))]
  const t0 = p0 !== undefined && p0.type.k === "opt" ? p0.type.t : undefined
  const iface = t0 !== undefined && t0.k === "name" ? m.ifaces.find((i) => i.name === t0.name) : undefined
  if (p0 === undefined || gv === undefined || recArgs.length === 0 || iface === undefined) {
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
  const recFields = [
    ...new Set(recArgs.map((a) => a.split(".").at(-1) ?? "").filter((f) => fields.includes(f))),
  ]
  const ihBinders = fields.filter((f) => recFields.includes(f)).map((f) => `${f}_ih`)
  const motive = fields
    .map((f) => (recFields.includes(f) ? `${f}_ih` : `sizeOf ${f}`))
    .join(" + ")
  const haveBlock = (recField: string) => [
    `      cases ${recField} with`,
    `      | none => simp only [${iface.name}._sizeOf_1, Option._sizeOf_1]; omega`,
    `      | some v =>`,
    `        simp only [${iface.name}._sizeOf_1, Option._sizeOf_1]`,
    `        have hveq : sizeOf v = ${iface.name}.rec (fun ${fields.join(" ")} ${ihBinders.join(" ")} => 1 + ${motive}) 1 (fun val val_ih => 1 + val_ih) v := rfl`,
    `        omega`,
  ]
  const decreasing = [
    `decreasing_by all_goals (`,
    `  simp_wf`,
    ...recArgs.map((a) => {
      const rf = a.split(".").at(-1) ?? ""
      return [
        `  have h_${rf} : ${a}._sizeOf_1 ≤ ${bound}._sizeOf_1 := by`,
        `    cases ${bound} with`,
        `    | mk ${fields.join(" ")} =>`,
        ...haveBlock(rf),
        ``,
      ]
    }).flat(),
    ...recArgs.map((a) => `  have hlink_${a.split(".").at(-1)} : sizeOf ${a} = ${a}._sizeOf_1 := rfl`),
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

/** Whether `fn`'s single parameter is a same-module interface (never
 * Option-wrapped — CCR-EL-041/042's fixed-arity template does not apply)
 * carrying exactly one field that is a `ReadonlyArray` of that SAME
 * interface — qadi's own Role.ts `inherits: ReadonlyArray<Role>` shape:
 * unbounded fan-out per node, rather than a fixed 1-2 Option-nested field.
 * Returns the interface and the self-referential list field's name, or
 * `undefined` if `fn` is not this shape (the caller falls back to the
 * existing Option-based template). */
function detectListRecursion(
  fn: ElirFn,
  m: ElirModule,
): { iface: ElirIface; recField: string } | undefined {
  const p0 = fn.params[0]
  if (p0 === undefined || p0.type.k !== "name") return undefined
  const iface = m.ifaces.find((i) => i.name === p0.type.name)
  if (iface === undefined) return undefined
  const recField = iface.fields.find(
    (f) => f.type.k === "arr" && f.type.t.k === "name" && f.type.t.name === iface.name,
  )
  if (recField === undefined) return undefined
  return { iface, recField: recField.name }
}

/** SUB-R-207 (CCR-EL-089): whether `stmts` contains a `setHas` node whose
 * own `elem` is exactly `p0Name` (the enclosing function's own first/
 * recursive parameter) — real qadi's own `seen.has(role)`-shaped identity-
 * membership guard (`permissionProvenance`'s own `seen.some((r) => r ===
 * role)`, recognized as `setHas` by `someAsSetHas`, src/extract.ts, since
 * it IS exactly `.has()`'s own functional-list equivalent). This is the
 * ONLY reason this dialect ever needs a same-module interface's own
 * equality instance — narrowly scoped to this exact trigger rather than
 * general same-module-interface-equality detection, matching this
 * dialect's "narrow over generalized-risky" discipline; walks exactly the
 * node kinds `visit`'s own body actually uses, the same bounded-by-need
 * posture `findRecMapParam` already documents. */
function findSelfSetHas(stmts: ReadonlyArray<ElirStmt>, p0Name: string): boolean {
  function walkExpr(e: ElirExpr): boolean {
    switch (e.k) {
      case "setHas":
        if (e.elem.k === "var" && e.elem.name === p0Name) return true
        return walkExpr(e.set) || walkExpr(e.elem)
      case "foldAttach": return walkExpr(e.list) || walkExpr(e.init) || e.body.some(walkStmt)
      case "prop": return walkExpr(e.obj)
      case "binop": return walkExpr(e.l) || walkExpr(e.r)
      default: return false
    }
  }
  function walkStmt(s: ElirStmt): boolean {
    switch (s.k) {
      case "let": return walkExpr(s.init)
      case "return": return walkExpr(s.expr)
      case "if":
        return s.branches.some((b) => walkExpr(b.cond) || b.stmts.some(walkStmt)) || s.elseStmts.some(walkStmt)
    }
  }
  return stmts.some(walkStmt)
}

/** SUB-R-207: whether `iface` is self-referential through a `List` of its
 * own type (the same structural gate `detectListRecursion` uses) — this is
 * exactly the shape `deriving DecidableEq`/`deriving BEq` FAILS to derive
 * (confirmed by hand against the real compiler: even the minimal
 * `structure Foo where xs : List Foo deriving DecidableEq` repro fails the
 * same way, Lean 4.34.0, no mathlib), so it needs the hand-written
 * `<iface>Eq` function below instead of a `deriving` clause. */
function ifaceSelfReferencesViaList(iface: ElirIface): { recField: string } | undefined {
  const f = iface.fields.find((f) => f.type.k === "arr" && f.type.t.k === "name" && f.type.t.name === iface.name)
  return f === undefined ? undefined : { recField: f.name }
}

/** SUB-R-207: whether module `m` contains a self-recursive function whose
 * first parameter is `iface` and whose own body needs `iface`'s equality
 * (`findSelfSetHas`). */
function moduleNeedsIfaceEq(iface: ElirIface, m: ElirModule): boolean {
  return m.fns.some((fn) => {
    const p0 = fn.params[0]
    return p0 !== undefined && p0.type.k === "name" && p0.type.name === iface.name && findSelfSetHas(fn.body, p0.name)
  })
}

/** SUB-R-207: same-module interfaces needing the hand-written recursive
 * `<iface>Eq` function (self-referential through `List`, `deriving`
 * cannot produce this — see `ifaceSelfReferencesViaList`'s own doc
 * comment). Throws (rather than silently emitting something wrong) if a
 * hand-eq'd interface's own recursive field points at ANOTHER interface
 * that is ITSELF self-referential — a doubly-nested shape out of this
 * round's scope (CCR-EL-089), never silently guessed at. */
function ifacesNeedingHandWrittenEq(m: ElirModule): ReadonlySet<string> {
  const out = new Set<string>()
  for (const iface of m.ifaces) {
    if (!moduleNeedsIfaceEq(iface, m)) continue
    if (ifaceSelfReferencesViaList(iface) === undefined) continue // handled by ifacesNeedingPlainBEq instead
    out.add(iface.name)
  }
  return out
}

/** SUB-R-207: same-module interfaces that need a plain `deriving BEq`
 * (never a hand-written function) because they are either (a) directly
 * compared for equality without being self-referential, or (b) a FIELD
 * TYPE of a hand-eq'd interface's own recursive field's element type
 * (real qadi's own `Role.permissions : List Permission` — `roleEq`
 * compares `a.permissions == b.permissions` directly, needing `BEq
 * Permission`). Throws if such a field type is ITSELF self-referential
 * (a doubly-nested shape this round doesn't build — see
 * `ifacesNeedingHandWrittenEq`'s own doc comment). */
function ifacesNeedingPlainBEq(m: ElirModule, handWritten: ReadonlySet<string>): ReadonlySet<string> {
  const out = new Set<string>()
  for (const iface of m.ifaces) {
    if (!handWritten.has(iface.name) && moduleNeedsIfaceEq(iface, m)) out.add(iface.name)
  }
  for (const name of handWritten) {
    const iface = m.ifaces.find((i) => i.name === name)
    if (iface === undefined) continue
    for (const f of iface.fields) {
      const t = f.type.k === "arr" ? f.type.t : f.type
      if (t.k !== "name" || t.name === name) continue
      const other = m.ifaces.find((i) => i.name === t.name)
      if (other === undefined) continue
      if (ifaceSelfReferencesViaList(other) !== undefined) {
        throw new Error(
          `emit: ${name}'s own recursive field references "${other.name}", which is ITSELF self-referential — a doubly-nested equality shape not built yet (CCR-EL-089's own hand-written-eq template only covers one level)`,
        )
      }
      out.add(other.name)
    }
  }
  return out
}

/** SUB-R-207: the hand-written `<iface>Eq` function + `instance : BEq
 * <iface>` for a self-referential-through-List interface — same
 * `.zip.attach`-based decreasing_by recipe as `foldAttach`'s own,
 * generalized to a PAIRWISE list comparison (`List.of_mem_zip` recovers
 * membership in the ORIGINAL list from membership in the zip) rather than
 * a single-list fold — spiked and verified by hand against the real
 * compiler before this template was written (CCR-EL-089). */
function emitIfaceEq(iface: ElirIface, recField: string): string[] {
  const name = iface.name
  const fnName = leanId(`${name.charAt(0).toLowerCase()}${name.slice(1)}Eq`)
  const fields = iface.fields.map((f) => leanId(f.name))
  const rf = leanId(recField)
  const conj = iface.fields
    .map((f) =>
      f.name === recField
        ? `(a.${rf}.zip b.${rf}).attach.all (fun p => ${fnName} p.1.1 p.1.2)`
        : `a.${leanId(f.name)} == b.${leanId(f.name)}`,
    )
    .join(" &&\n  ")
  return [
    `def ${fnName} (a b : ${name}) : Bool :=`,
    `  ${conj}`,
    `termination_by sizeOf a`,
    `decreasing_by`,
    `  all_goals (`,
    `    simp_wf`,
    `    have hmemz : p.1 ∈ a.${rf}.zip b.${rf} := p.2`,
    `    have hmem1 : p.1.1 ∈ a.${rf} := (List.of_mem_zip hmemz).1`,
    `    have hmem : sizeOf p.1.1 < sizeOf a.${rf} := List.sizeOf_lt_of_mem hmem1`,
    `    have hlink : sizeOf a.${rf} ≤ sizeOf a := by`,
    `      cases a with`,
    `      | mk ${fields.join(" ")} => simp`,
    `    omega)`,
    ``,
    `instance : BEq ${name} := ⟨${fnName}⟩`,
    ``,
  ]
}

/** Self-recursive fn over an unbounded-fan-out list field (SUB-R-149,
 * CCR-EL-054 addendum) — Role.ts's `flattenPermissions`/`roleNames` shape.
 * No leading guard: the top-level parameter is never `Option`-wrapped, so
 * termination is `sizeOf self` directly, with no case-split needed. The
 * decreasing tactic composes two facts that hold regardless of how many
 * non-recursive fields sit alongside the list one: `List.sizeOf_lt_of_mem`
 * (an element of a list is smaller than the list) and a plain `simp` (not
 * the `_sizeOf_1`-named-lemma spelling the Option template needs) linking
 * the list field's `sizeOf` to the whole structure's — verified by hand
 * against the real `lean` binary before this template was written. */
/** Finds the bound-variable name of the `.map((p) => fnName(p))` callback
 * over `self.<recField>` inside `fn`'s body. Lean's generated decreasing
 * goal keeps this exact name (it does not anonymize a named lambda
 * parameter) — verified by hand: an anonymous `rename_i x h` guess is
 * simply wrong here (there is only ever one fresh anonymous hypothesis,
 * the membership proof; the recursed-into element keeps its source name). */
function findRecMapParam(stmts: ReadonlyArray<ElirStmt>, fnName: string, recField: string): string | undefined {
  function walkExpr(e: ElirExpr): string | undefined {
    switch (e.k) {
      case "map":
        if (e.list.k === "prop" && e.list.name === recField && e.body.k === "call" && e.body.fn === fnName) {
          return e.param
        }
        return walkExpr(e.list) ?? walkExpr(e.body)
      case "flatten": return walkExpr(e.list)
      case "prop": return walkExpr(e.obj)
      case "call": for (const a of e.args) { const r = walkExpr(a); if (r !== undefined) return r } return undefined
      case "arr": case "items": for (const i of e.items) { const r = walkExpr(i); if (r !== undefined) return r } return undefined
      case "spreadConcat": {
        const h = walkExpr(e.head)
        if (h !== undefined) return h
        if (e.spread2 !== undefined) { const s = walkExpr(e.spread2); if (s !== undefined) return s }
        for (const t of e.tail) { const r = walkExpr(t); if (r !== undefined) return r }
        return undefined
      }
      default: return undefined
    }
  }
  function walkStmt(s: ElirStmt): string | undefined {
    switch (s.k) {
      case "let": return walkExpr(s.init)
      case "return": return walkExpr(s.expr)
      case "if":
        for (const b of s.branches) {
          const c = walkExpr(b.cond)
          if (c !== undefined) return c
          for (const x of b.stmts) {
            const r = walkStmt(x)
            if (r !== undefined) return r
          }
        }
        for (const x of s.elseStmts) {
          const r = walkStmt(x)
          if (r !== undefined) return r
        }
        return undefined
      default: return undefined
    }
  }
  for (const s of stmts) {
    const r = walkStmt(s)
    if (r !== undefined) return r
  }
  return undefined
}

/** SUB-R-206 (CCR-EL-089): finds a `foldAttach` node over `self.<recField>`
 * whose own reducer body recurses into `fnName` — real qadi's own
 * `permissionProvenance` sequential-fold-with-backtrack idiom (a curated
 * reformulation, CCR-EL-089's `permission-provenance` fixture). Unlike
 * `findRecMapParam` (which locates a `.map()` site to REWRITE into
 * `mapAttach` at emit time), the extractor's own `foldAttachCheck`
 * recognizer (src/extract.ts) already produces `foldAttach` directly from
 * `.reduce()` syntax — there is no intermediate node to rewrite here, only
 * to CONFIRM genuinely recurses (the same "detect the genuine shape, don't
 * assume it from the structural gate alone" posture CCR-EL-088's own
 * `mapRecursionShape` documents). Returns the reducer's own accumulator/
 * element parameter names — the emitted `decreasing_by` needs neither by
 * name (unlike `findRecMapParam`'s map-callback binder), but returning
 * them lets the caller emit a clear "unreachable" error otherwise. */
function findRecFoldSite(stmts: ReadonlyArray<ElirStmt>, fnName: string, recField: string): { accParam: string; elemParam: string } | undefined {
  function walkExpr(e: ElirExpr): { accParam: string; elemParam: string } | undefined {
    switch (e.k) {
      case "foldAttach": {
        if (e.list.k === "prop" && e.list.name === recField && e.body.some((s) => stmtContainsCall(s, fnName))) {
          return { accParam: e.accParam, elemParam: e.elemParam }
        }
        return walkExpr(e.list) ?? walkExpr(e.init)
      }
      case "flatten": case "map": return walkExpr(e.list)
      case "prop": return walkExpr(e.obj)
      case "call": for (const a of e.args) { const r = walkExpr(a); if (r !== undefined) return r } return undefined
      case "arr": case "items": for (const i of e.items) { const r = walkExpr(i); if (r !== undefined) return r } return undefined
      case "spreadConcat": {
        const h = walkExpr(e.head)
        if (h !== undefined) return h
        if (e.spread2 !== undefined) { const s = walkExpr(e.spread2); if (s !== undefined) return s }
        for (const t of e.tail) { const r = walkExpr(t); if (r !== undefined) return r }
        return undefined
      }
      default: return undefined
    }
  }
  function walkStmt(s: ElirStmt): { accParam: string; elemParam: string } | undefined {
    switch (s.k) {
      case "let": return walkExpr(s.init)
      case "return": return walkExpr(s.expr)
      case "if":
        for (const b of s.branches) {
          const c = walkExpr(b.cond)
          if (c !== undefined) return c
          for (const x of b.stmts) {
            const r = walkStmt(x)
            if (r !== undefined) return r
          }
        }
        for (const x of s.elseStmts) {
          const r = walkStmt(x)
          if (r !== undefined) return r
        }
        return undefined
      default: return undefined
    }
  }
  for (const s of stmts) {
    const r = walkStmt(s)
    if (r !== undefined) return r
  }
  return undefined
}

/** CCR-EL-059: whether `e` is a DIRECT recursive `.every()`/`.some()` call
 * over `self.<recField>` — no intermediate `.map()` (real qadi's own
 * `dispatchPredicate` And/Or idiom, Predicate.ts:
 * `p.predicates.every((inner) => evaluatePredicate(inner, row))`). Narrowly
 * matched: `pred` must be EXACTLY a call to `fnName` whose first argument is
 * the every/some node's own bound param, verbatim — the same
 * "verified-narrow over generalized-risky" discipline `resolveOptionalFieldSpread`
 * documents (a looser reading risks rewriting something that isn't actually
 * this shape). */
function isDirectRecEverySome(e: ElirExpr, fnName: string, recField: string): e is Extract<ElirExpr, { k: "every" | "some" }> {
  if (e.k !== "every" && e.k !== "some") return false
  if (e.list.k !== "prop" || e.list.name !== recField) return false
  const pred = e.pred
  return pred.k === "call" && pred.fn === fnName && pred.args[0]?.k === "var" && pred.args[0].name === e.param
}

/** Rebuilds `stmts`, rewriting EVERY direct-recursive `.every()`/`.some()`
 * call over `self.<recField>` (there may be more than one — And/Or/Negate
 * each contribute their own site) into its `everyAttach`/`someAttach`
 * equivalent — CCR-EL-059. Returns the original array unchanged (by
 * reference) when no site matches, so the caller can tell "nothing to
 * rewrite" from "rewrote nothing that changed anything" apart. Covers
 * exactly the statement/expression kinds `findRecMapParam` itself walks —
 * narrow by construction, matching that function's own scope. */
function rewriteEverySomeAttach(stmts: ReadonlyArray<ElirStmt>, fnName: string, recField: string): { body: ElirStmt[]; rewroteAny: boolean } {
  let rewroteAny = false
  function rwExpr(e: ElirExpr): ElirExpr {
    if (isDirectRecEverySome(e, fnName, recField)) {
      rewroteAny = true
      return e.k === "every"
        ? { k: "everyAttach", list: e.list, param: e.param, pred: e.pred }
        : { k: "someAttach", list: e.list, param: e.param, pred: e.pred }
    }
    switch (e.k) {
      case "map": return { ...e, list: rwExpr(e.list), body: rwExpr(e.body) }
      case "every": return { ...e, list: rwExpr(e.list), pred: rwExpr(e.pred) }
      case "some": return { ...e, list: rwExpr(e.list), pred: rwExpr(e.pred) }
      case "flatten": return { ...e, list: rwExpr(e.list) }
      case "prop": return { ...e, obj: rwExpr(e.obj) }
      case "call": return { ...e, args: e.args.map(rwExpr) }
      case "arr": return { ...e, items: e.items.map(rwExpr) }
      case "spreadConcat":
        return { ...e, head: rwExpr(e.head), spread2: e.spread2 !== undefined ? rwExpr(e.spread2) : undefined, tail: e.tail.map(rwExpr) }
      default: return e
    }
  }
  function rwStmt(s: ElirStmt): ElirStmt {
    switch (s.k) {
      case "let": return { ...s, init: rwExpr(s.init) }
      case "return": return { ...s, expr: rwExpr(s.expr) }
      case "if":
        return {
          ...s,
          branches: s.branches.map((b) => ({ ...b, cond: rwExpr(b.cond), stmts: b.stmts.map(rwStmt) })),
          elseStmts: s.elseStmts.map(rwStmt),
        }
      default: return s
    }
  }
  const body = stmts.map(rwStmt)
  return { body, rewroteAny }
}

/** CCR-EL-064: whether `fn` is self-recursive over the `Json` domain itself
 * (its first param is `Json`, upgraded from `Unknown` by SUB-R-160) —
 * a different recursion shape from `detectListRecursion`'s (a user
 * interface's own field): `Json`'s `arr`/`obj` variants are never a
 * registered `ElirIface`, so that detector never fires for them. */
function detectJsonSelfRecursion(fn: ElirFn): boolean {
  const p0 = fn.params[0]
  return p0 !== undefined && p0.type.k === "name" && p0.type.name === "Json"
}

/** CCR-EL-071 (E012, union-tag-dispatched self-recursion): whether `fn`'s
 * own SOLE parameter is a same-module `ElirUnion` — qadi's own
 * `evaluateMatcher`/`referencesAction` idiom (a curated if/else-if
 * reformulation over `unionTagIs`/`unionUnwrap`, SUB-R-176/177), recursing
 * directly into a variant's own nested-union field (`Matcher.FieldMatch`'s
 * `matcher`). Unlike the JSON domain's `arr`/`obj` fan-out (recursion
 * INSIDE a `.some()`/`.every()` over a LIST, needing `.attach`'s
 * membership-proof machinery, CCR-EL-064) or a user interface's own
 * self-referential List field (CCR-EL-055's `.map().flatten()` template),
 * this recursion targets a DIRECT constructor field — one structurally
 * smaller piece of the SAME inductive — the simplest recursion shape this
 * dialect has: `cases m <;> simp_all <;> omega` discharges every
 * decreasing-goal uniformly (spiked and verified against the real
 * compiler first), with no list-specific apparatus at all. */
function detectUnionFieldRecursion(fn: ElirFn, m: ElirModule): boolean {
  const p0 = fn.params[0]
  return fn.params.length === 1 && p0 !== undefined && p0.type.k === "name" && m.unions.some((u) => u.name === p0.type.name)
}

/** CCR-EL-088 (SUB-R-205): whether `body` (a `map` node's own callback
 * body) recurses back into `fnName`, and if so, on what shape of argument —
 * the bound var itself (`direct`), or a field projection of it (`fields`,
 * real qadi's own `Simplify.ts` `Rules` idiom: `simplify(rule.condition)`).
 * `undefined` when `body` doesn't recurse into `fnName` at all — an
 * ordinary `map` this rewrite leaves untouched. */
function mapRecursionShape(body: ElirExpr, fnName: string, boundVar: string): { direct: boolean; fields: Set<string> } | undefined {
  if (!exprContainsCall(body, fnName)) return undefined
  const fields = new Set<string>()
  let direct = false
  function walk(e: ElirExpr): void {
    if (e.k === "call" && e.fn === fnName) {
      for (const a of e.args) {
        if (a.k === "var" && a.name === boundVar) direct = true
        else if (a.k === "prop" && a.obj.k === "var" && a.obj.name === boundVar) fields.add(a.name)
      }
    }
    switch (e.k) {
      case "call": e.args.forEach(walk); return
      case "prop": walk(e.obj); return
      case "map": case "mapAttach": walk(e.list); walk(e.body); return
      case "obj": e.fields.forEach((f) => walk(f.value)); return
      case "objupd": walk(e.base); e.fields.forEach((f) => walk(f.value)); return
      case "unionCons": e.fields.forEach(walk); return
      case "arr": case "items": e.items.forEach(walk); return
      case "binop": walk(e.l); walk(e.r); return
      case "ternary": walk(e.cond); walk(e.then); walk(e.else); return
      case "soleOr": walk(e.list); walk(e.fallback); return
      default: return
    }
  }
  walk(body)
  return { direct, fields }
}

/** CCR-EL-088 (SUB-R-205): rewrites EVERY `map` call site inside `stmts`
 * whose own body recurses into `fnName` (per `mapRecursionShape`) to its
 * `mapAttach` equivalent — see elir.ts's own doc comment on that kind for
 * why. Collects, across every rewritten site, whether ANY of them recurses
 * on the bound var directly and which field names (if any) a recursion
 * goes through one projection deep — `emitUnionRecursiveDef` uses this to
 * generate exactly the `decreasing_by` alternatives this function's own
 * recursion shapes actually need, no more. */
function rewriteMapAttach(stmts: ReadonlyArray<ElirStmt>, fnName: string): { body: ElirStmt[]; direct: boolean; fields: Set<string> } {
  let direct = false
  const fields = new Set<string>()
  function rwExpr(e: ElirExpr): ElirExpr {
    if (e.k === "map") {
      const shape = mapRecursionShape(e.body, fnName, e.param)
      const list = rwExpr(e.list)
      if (shape !== undefined) {
        direct = direct || shape.direct
        for (const f of shape.fields) fields.add(f)
        return { k: "mapAttach", list, param: e.param, body: e.body }
      }
      return { ...e, list, body: rwExpr(e.body) }
    }
    switch (e.k) {
      case "call": return { ...e, args: e.args.map(rwExpr) }
      case "prop": return { ...e, obj: rwExpr(e.obj) }
      case "obj": return { ...e, fields: e.fields.map((f) => ({ ...f, value: rwExpr(f.value) })) }
      case "objupd": return { ...e, base: rwExpr(e.base), fields: e.fields.map((f) => ({ ...f, value: rwExpr(f.value) })) }
      case "unionCons": return { ...e, fields: e.fields.map(rwExpr) }
      case "arr": return { ...e, items: e.items.map(rwExpr) }
      case "binop": return { ...e, l: rwExpr(e.l), r: rwExpr(e.r) }
      case "ternary": return { ...e, cond: rwExpr(e.cond), then: rwExpr(e.then), else: rwExpr(e.else) }
      case "soleOr": return { ...e, list: rwExpr(e.list), fallback: rwExpr(e.fallback) }
      default: return e
    }
  }
  function rwStmt(s: ElirStmt): ElirStmt {
    switch (s.k) {
      case "let": return { ...s, init: rwExpr(s.init) }
      case "return": return { ...s, expr: rwExpr(s.expr) }
      case "if":
        return {
          ...s,
          branches: s.branches.map((b) => ({ ...b, cond: rwExpr(b.cond), stmts: b.stmts.map(rwStmt) })),
          elseStmts: s.elseStmts.map(rwStmt),
        }
      default: return s
    }
  }
  return { body: stmts.map(rwStmt), direct, fields }
}

function emitUnionRecursiveDef(fn: ElirFn, aliases: Record<string, ElirType>, res: boolean): string[] {
  const name = leanId(fn.name)
  const p0 = fn.params[0]
  const p0n = leanId(p0.name)
  const { body: rewrittenBody, direct, fields } = rewriteMapAttach(fn.body, fn.name)
  // CCR-EL-088 (SUB-R-205): a UNION self-recursive function that ALSO
  // recurses through a `.map()` over one of its own case-split fields
  // (real qadi's own `Simplify.ts` idiom, curated in CCR-EL-088's own
  // `simplify` fixture) — the plain `simp <;> omega` alternative below has
  // no fact linking a `.map()`-bound element's own `sizeOf` to the list
  // it came from, so it needs the SAME `List.sizeOf_lt_of_mem`-based
  // alternative `emitListRecursiveDef` already uses for the single-
  // interface case, generalized here to a per-branch union case-split
  // (`simp_wf` alone, unlike that template, does NOT surface an automatic
  // membership hypothesis at this depth — `p.2`, from the `.attach`
  // rewrite above, supplies it explicitly instead; spiked and verified by
  // hand against the real compiler before this template was written). One
  // alternative per distinct recursion SHAPE this function's own body
  // actually uses — never a same-shaped alternative for shapes it doesn't
  // have, so an existing union-only-direct-recursion function's emitted
  // Lean is BYTE-IDENTICAL to before this addition. */
  const listAlts: string[] = []
  if (direct) {
    listAlts.push(`    | (simp_wf; have hmem := List.sizeOf_lt_of_mem p.2; simp only [] at hmem; omega)`)
  }
  for (const f of fields) {
    const lf = leanId(f)
    listAlts.push(
      `    | (simp_wf; have hmem := List.sizeOf_lt_of_mem p.2; simp only [] at hmem;`,
      `       have hf : sizeOf p.1.${lf} ≤ sizeOf p.1 := by cases p.1; simp; omega`,
      `       omega)`,
    )
  }
  return [
    `def ${name} (${p0n} : ${emitType(p0.type, aliases)}) : ${emitType(fn.ret, aliases)} :=`,
    `  ${emitStmts(rewrittenBody, {}, 0, res)}`,
    `termination_by ${p0n}`,
    `decreasing_by`,
    // `simp_all`/bare `simp` on the WHOLE (hypotheses + goal) blows Lean's
    // own elaborator recursion depth once a union has 3+ recursing tags —
    // each additional tag stacks ANOTHER compound match-based hypothesis
    // (spiked and verified: 2 tags is fine, 3 hits "maximum recursion depth
    // has been reached" even at `maxRecDepth 20000`, so it's a genuine
    // combinatorial blowup, not merely "needs a bigger budget"). `first |
    // contradiction | (simp <;> omega)` is the fix: `contradiction` alone
    // (a cheap decision procedure, no lemma search) closes every
    // impossible-tag case directly via the match hypothesis's own defeq
    // reduction; only the ONE genuinely-possible case per goal falls
    // through to `simp <;> omega` (unfolds `sizeOf` on the isolated goal,
    // no hypotheses in the search at all) — scales to any number of tags.
    ...(listAlts.length === 0
      ? [`  all_goals (cases ${p0n} <;> first | contradiction | (simp <;> omega))`]
      : [`  all_goals (`, `    cases ${p0n} <;>`, `    first`, `    | contradiction`, `    | (simp <;> omega)`, ...listAlts, `  )`]),
  ]
}

/** Direct-recursive `.some()` over a guard-narrowed `arr`'s own `jsonUnwrap`
 * payload — real qadi's `exceedsJsonDepth` curated-reformulation idiom
 * (CCR-EL-064). */
function isDirectRecJsonArr(e: ElirExpr, fnName: string): e is Extract<ElirExpr, { k: "some" }> & { list: Extract<ElirExpr, { k: "jsonUnwrap" }> } {
  if (e.k !== "some" || e.list.k !== "jsonUnwrap" || e.list.tag !== "arr") return false
  const pred = e.pred
  return pred.k === "call" && pred.fn === fnName && pred.args[0]?.k === "var" && pred.args[0].name === e.param
}

/** Direct-recursive `.some()` over `Object.values(x)` on a guard-narrowed
 * `obj` — same idiom, the `obj` branch (CCR-EL-064). */
function isDirectRecJsonObj(e: ElirExpr, fnName: string): e is Extract<ElirExpr, { k: "some" }> & { list: Extract<ElirExpr, { k: "jsonObjValues" }> } {
  if (e.k !== "some" || e.list.k !== "jsonObjValues") return false
  const pred = e.pred
  return pred.k === "call" && pred.fn === fnName && pred.args[0]?.k === "var" && pred.args[0].name === e.param
}

/** CCR-EL-090 (SUB-R-209): direct-recursive `filterMap` over a narrowed
 * `obj`'s own `jsonUnwrap`'d fields — real qadi's `FieldPath.ts` `project`
 * curated-reformulation idiom (self-recursion confirmed at EMIT time
 * exactly like `mapRecursionShape`/`isDirectRecEverySome` — the extractor
 * itself only checks the structural shape, never whether the body
 * genuinely recurses). */
function isDirectRecJsonFilterMap(e: ElirExpr, fnName: string): e is Extract<ElirExpr, { k: "filterMap" }> {
  return e.k === "filterMap" && e.list.k === "jsonUnwrap" && e.list.tag === "obj" && e.body.some((s) => stmtContainsCall(s, fnName))
}

/** Rebuilds `stmts`, rewriting EVERY direct-recursive `.some()` site over
 * a narrowed `arr`/`obj` Json variant into its `someAttach`/
 * `jsonObjSomeAttach` equivalent (CCR-EL-064), and every direct-recursive
 * `filterMap` site into `jsonObjFilterMapAttach` (CCR-EL-090) — the same
 * "why `.attach`" rationale as `rewriteEverySomeAttach` (CCR-EL-059),
 * applied to the `Json` domain's own fan-out variants instead of a user
 * interface's field. */
function rewriteJsonRecAttach(stmts: ReadonlyArray<ElirStmt>, fnName: string): { body: ElirStmt[]; rewroteAny: boolean } {
  let rewroteAny = false
  function rwExpr(e: ElirExpr): ElirExpr {
    if (isDirectRecJsonArr(e, fnName)) {
      rewroteAny = true
      return { k: "someAttach", list: e.list, param: e.param, pred: e.pred }
    }
    if (isDirectRecJsonObj(e, fnName)) {
      rewroteAny = true
      return { k: "jsonObjSomeAttach", fields: e.list.fields, param: e.param, pred: e.pred }
    }
    if (isDirectRecJsonFilterMap(e, fnName)) {
      rewroteAny = true
      return { k: "jsonObjFilterMapAttach", list: e.list, keyParam: e.keyParam, valParam: e.valParam, body: e.body }
    }
    switch (e.k) {
      case "map": return { ...e, list: rwExpr(e.list), body: rwExpr(e.body) }
      case "every": return { ...e, list: rwExpr(e.list), pred: rwExpr(e.pred) }
      case "some": return { ...e, list: rwExpr(e.list), pred: rwExpr(e.pred) }
      case "flatten": return { ...e, list: rwExpr(e.list) }
      case "prop": return { ...e, obj: rwExpr(e.obj) }
      case "call": return { ...e, args: e.args.map(rwExpr) }
      case "arr": return { ...e, items: e.items.map(rwExpr) }
      default: return e
    }
  }
  function rwStmt(s: ElirStmt): ElirStmt {
    switch (s.k) {
      case "let": return { ...s, init: rwExpr(s.init) }
      case "return": return { ...s, expr: rwExpr(s.expr) }
      case "if":
        return {
          ...s,
          branches: s.branches.map((b) => ({ ...b, cond: rwExpr(b.cond), stmts: b.stmts.map(rwStmt) })),
          elseStmts: s.elseStmts.map(rwStmt),
        }
      default: return s
    }
  }
  const body = stmts.map(rwStmt)
  return { body, rewroteAny }
}

/** CCR-EL-065: a bounded-index self-recursion — `getByPath`'s curated-
 * reformulation shape: a base-case guard `if (i >= x.length) return …`
 * (`x` unrelated to the recursion target itself — `current`/`Json` CHANGES
 * to an unrelated child value each call, never shrinks, so CCR-EL-064's
 * `arr`/`obj` fan-out termination doesn't apply here), with a recursive
 * call incrementing `i` by exactly 1 somewhere in the body. Detected
 * structurally from the ALREADY-EXTRACTED `ElirFn` (not the raw AST): the
 * base case is is always `fn.body[0]`, a `binop ">="` between a bare `var`
 * and a `len` of another bare `var`. */
function detectBoundedIndexRecursion(fn: ElirFn): { idx: string; bound: string } | undefined {
  const first = fn.body[0]
  if (first === undefined || first.k !== "if") return undefined
  const cond = first.branches[0]?.cond
  if (cond === undefined || cond.k !== "binop" || cond.op !== ">=") return undefined
  if (cond.l.k !== "var" || cond.r.k !== "len" || cond.r.list.k !== "var") return undefined
  const idx = cond.l.name
  const bound = cond.r.list.name
  let found = false
  function walkExpr(e: ElirExpr): void {
    if (e.k === "call" && e.fn === fn.name) {
      for (const a of e.args) {
        if (a.k === "binop" && a.op === "+" && a.l.k === "var" && a.l.name === idx && a.r.k === "num" && a.r.v === 1) found = true
      }
    }
    switch (e.k) {
      case "call": case "portCall": for (const a of e.args) walkExpr(a); break
      case "prop": walkExpr(e.obj); break
      case "find": case "filter": case "every": case "some": walkExpr(e.list); walkExpr(e.pred); break
      case "map": walkExpr(e.list); walkExpr(e.body); break
      case "binop": walkExpr(e.l); walkExpr(e.r); break
      case "ternary": walkExpr(e.cond); walkExpr(e.then); walkExpr(e.else); break
      case "jsonTagIs": walkExpr(e.v); break
      case "jsonUnwrap": walkExpr(e.v); break
      case "jsonObjGet": case "jsonObjHasOwn": walkExpr(e.fields); walkExpr(e.key); break
      case "boolNot": walkExpr(e.v); break
      default: break
    }
  }
  function walkStmt(s: ElirStmt): void {
    switch (s.k) {
      case "let": walkExpr(s.init); break
      case "return": walkExpr(s.expr); break
      case "if":
        for (const b of s.branches) { walkExpr(b.cond); for (const x of b.stmts) walkStmt(x) }
        for (const x of s.elseStmts) walkStmt(x)
        break
    }
  }
  for (const s of fn.body) walkStmt(s)
  return found ? { idx, bound } : undefined
}

/** Emits the bounded-index recursion template (CCR-EL-065): the counter
 * `idx` strictly increases toward `bound.length`, so `bound.length - idx`
 * is a plain Nat well-founded measure — no `List`/`sizeOf`/`.attach`
 * reasoning at all, since neither the recursion TARGET value (which
 * changes to an unrelated child each call) nor `bound` itself needs to
 * shrink. Verified against the real compiler: after `simp_wf`, the goal is
 * pure Nat arithmetic the guard hypothesis already pins down. */
function emitBoundedIndexRecursiveDef(fn: ElirFn, aliases: Record<string, ElirType>, res: boolean, idx: string, bound: string): string[] {
  const name = leanId(fn.name)
  const paramList = fn.params.map((p) => `(${leanId(p.name)} : ${emitType(p.type, aliases)})`).join(" ")
  return [
    `def ${name} ${paramList} : ${emitType(fn.ret, aliases)} :=`,
    `  ${emitStmts(fn.body, {}, 0, res)}`,
    `termination_by ${leanId(bound)}.length - ${leanId(idx)}`,
    `decreasing_by all_goals (simp_wf; omega)`,
  ]
}

/** Self-recursive fn directly over the `Json` domain (CCR-EL-064) — the
 * `exceedsJsonDepth` curated-reformulation shape: fan-out via `.some()`
 * over a guard-narrowed `arr`'s elements or an `obj`'s field values,
 * `depth`-style extra params threaded through unchanged.
 *
 * One shared `decreasing_by` covers both fan-out sites uniformly (a
 * function may use either or both): `.attach`'s own membership proof
 * (`p.2`, matching `someAttach`'s established discipline) gives `sizeOf
 * p.val < sizeOf <the jsonUnwrap match's result>` directly, but NOT yet a
 * relation back to the original scrutinee `value` — the unwrap is a
 * SEPARATE match from the tag-check guard's own match (two independent
 * match expressions over the same `value`, not one unified structural
 * match the way a hand-written `match value with | .arr xs => …` would
 * give the elaborator directly) — verified by hand against the real
 * compiler: `cases value` (case-splitting the ORIGINAL scrutinee, not the
 * unwrap result) makes both matches reduce definitionally per-constructor,
 * closing every mismatched-tag case as an absurd guard hypothesis and
 * every matching case as a plain size fact `omega` can chain. The
 * product-snd-is-smaller step the `obj` site alone needs (`p.val : String ×
 * Json`, but the `arr` site's `p.val : Json` has no `.snd` at all) is
 * wrapped in `try` so it silently no-ops on the shape it doesn't type
 * against, rather than needing two hand-separated tactic branches. */
function emitJsonRecursiveDef(fn: ElirFn, aliases: Record<string, ElirType>, res: boolean): string[] {
  const name = leanId(fn.name)
  const p0 = fn.params[0]
  const p0n = leanId(p0.name)
  const restParams = fn.params.slice(1).map((p) => `(${leanId(p.name)} : ${emitType(p.type, aliases)})`).join(" ")
  const { body: rewrittenBody, rewroteAny } = rewriteJsonRecAttach(fn.body, fn.name)
  if (!rewroteAny) {
    throw new Error(
      `emit: ${fn.name} self-recurses over Json but no direct ".some((p) => ${fn.name}(p, ...))" call site over a guard-narrowed "arr"/"obj" variant, nor a recursive "filterMap" over an "obj" variant, was found — the Json-recursion template needs one of these exact shapes`,
    )
  }
  return [
    `def ${name} (${p0n} : ${emitType(p0.type, aliases)})${restParams.length > 0 ? ` ${restParams}` : ""} : ${emitType(fn.ret, aliases)} :=`,
    `  ${emitStmts(rewrittenBody, {}, 0, res)}`,
    `termination_by ${p0n}`,
    `decreasing_by`,
    `  all_goals (`,
    `    simp_wf`,
    `    have hmem := List.sizeOf_lt_of_mem p.2`,
    `    try (have hsnd : sizeOf p.val.snd ≤ sizeOf p.val := by cases p.val <;> simp)`,
    `    cases ${p0n} <;> simp_all <;> omega)`,
  ]
}

function emitListRecursiveDef(
  fn: ElirFn,
  aliases: Record<string, ElirType>,
  res: boolean,
  iface: ElirIface,
  recField: string,
): string[] {
  const name = leanId(fn.name)
  const p0 = fn.params[0]
  const p0n = leanId(p0.name)
  const fields = iface.fields.map((f) => f.name)
  const restParams = fn.params.slice(1).map((p) => `(${leanId(p.name)} : ${emitType(p.type, aliases)})`).join(" ")
  const mapParam = findRecMapParam(fn.body, fn.name, recField)
  if (mapParam !== undefined) {
    const elem = leanId(mapParam)
    return [
      `def ${name} (${p0n} : ${emitType(p0.type, aliases)})${restParams.length > 0 ? ` ${restParams}` : ""} : ${emitType(fn.ret, aliases)} :=`,
      `  ${emitStmts(fn.body, {}, 0, res)}`,
      `termination_by sizeOf ${p0n}`,
      `decreasing_by`,
      `  all_goals (`,
      `    simp_wf`,
      `    rename_i h`,
      `    have hmem : sizeOf ${elem} < sizeOf ${p0n}.${recField} := List.sizeOf_lt_of_mem h`,
      `    have hlink : sizeOf ${p0n}.${recField} ≤ sizeOf ${p0n} := by`,
      `      cases ${p0n} with`,
      `      | mk ${fields.join(" ")} => simp`,
      `    omega)`,
    ]
  }
  // SUB-R-206 (CCR-EL-089): a `.reduce()`-over-recField site the extractor
  // already produced as `foldAttach` directly (unlike the map/every/some
  // branches, nothing to rewrite here — only to confirm). Same
  // `.attach`-membership-proof decreasing_by recipe as the every/some
  // branch below (spiked and verified by hand against the real compiler
  // before this template was written, CCR-EL-089).
  const foldSite = findRecFoldSite(fn.body, fn.name, recField)
  if (foldSite !== undefined) {
    return [
      `def ${name} (${p0n} : ${emitType(p0.type, aliases)})${restParams.length > 0 ? ` ${restParams}` : ""} : ${emitType(fn.ret, aliases)} :=`,
      `  ${emitStmts(fn.body, {}, 0, res)}`,
      `termination_by sizeOf ${p0n}`,
      `decreasing_by`,
      `  all_goals (`,
      `    simp_wf`,
      `    have hmem : sizeOf p.1 < sizeOf ${p0n}.${recField} := List.sizeOf_lt_of_mem p.2`,
      `    have hlink : sizeOf ${p0n}.${recField} ≤ sizeOf ${p0n} := by`,
      `      cases ${p0n} with`,
      `      | mk ${fields.join(" ")} => simp`,
      `    omega)`,
    ]
  }
  // CCR-EL-059: direct recursion inside .every()/.some() over recField,
  // no .map() first — the harder shape CCR-EL-056 left open. Rewrite EVERY
  // matching call site (And/Or/Negate each contribute their own) to its
  // `.attach`-based equivalent before emission so the generated body itself
  // carries the membership proof the WF-recursion elaborator otherwise
  // never surfaces for a bare List.all/List.any call.
  const { body: rewrittenBody, rewroteAny } = rewriteEverySomeAttach(fn.body, fn.name, recField)
  if (!rewroteAny) {
    throw new Error(
      `emit: ${fn.name} recurses over "${recField}" but no ".${recField}.map((p) => ${fn.name}(p))", direct ".${recField}.every/some((p) => ${fn.name}(p, ...))", or ".${recField}.reduce(...)" call site was found — the list-recursion template needs one of these exact shapes`,
    )
  }
  return [
    `def ${name} (${p0n} : ${emitType(p0.type, aliases)})${restParams.length > 0 ? ` ${restParams}` : ""} : ${emitType(fn.ret, aliases)} :=`,
    `  ${emitStmts(rewrittenBody, {}, 0, res)}`,
    `termination_by sizeOf ${p0n}`,
    `decreasing_by`,
    `  all_goals (`,
    `    simp_wf`,
    `    have hmem : sizeOf p.1 < sizeOf ${p0n}.${recField} := List.sizeOf_lt_of_mem p.2`,
    `    have hlink : sizeOf ${p0n}.${recField} ≤ sizeOf ${p0n} := by`,
    `      cases ${p0n} with`,
    `      | mk ${fields.join(" ")} => simp`,
    `    omega)`,
  ]
}

function stmtRecArgs(s: ElirStmt, name: string, sv: SomeVars, out: string[]): void {
  switch (s.k) {
    case "let":
      exprRecArgs(s.init, name, sv, out)
      break
    case "return":
      exprRecArgs(s.expr, name, sv, out)
      break
    case "if":
      for (const b of s.branches) {
        exprRecArgs(b.cond, name, sv, out)
        for (const x of b.stmts) stmtRecArgs(x, name, sv, out)
      }
      for (const x of s.elseStmts) stmtRecArgs(x, name, sv, out)
      break
    default: break
  }
}

function exprRecArgs(e: ElirExpr, name: string, sv: SomeVars, out: string[]): void {
  switch (e.k) {
    case "call":
      if (e.fn === name && e.args[0] !== undefined) out.push(emitExpr(e.args[0], sv))
      for (const a of e.args) exprRecArgs(a, name, sv, out)
      break
    case "portCall":
      for (const a of e.args) exprRecArgs(a, name, sv, out)
      break
    case "prop":
      exprRecArgs(e.obj, name, sv, out)
      break
    case "find": case "filter": case "every": case "some":
      exprRecArgs(e.list, name, sv, out)
      exprRecArgs(e.pred, name, sv, out)
      break
    case "flatten":
      exprRecArgs(e.list, name, sv, out)
      break
    case "map":
      exprRecArgs(e.list, name, sv, out)
      exprRecArgs(e.body, name, sv, out)
      break
    case "arr": case "items":
      for (const i of e.items) exprRecArgs(i, name, sv, out)
      break
    case "spreadConcat":
      exprRecArgs(e.head, name, sv, out)
      if (e.spread2 !== undefined) exprRecArgs(e.spread2, name, sv, out)
      for (const i of e.tail) exprRecArgs(i, name, sv, out)
      break
    case "obj":
      for (const f of e.fields) exprRecArgs(f.value, name, sv, out)
      break
    case "objupd":
      exprRecArgs(e.base, name, sv, out)
      for (const f of e.fields) exprRecArgs(f.value, name, sv, out)
      break
    case "binop":
      exprRecArgs(e.l, name, sv, out)
      exprRecArgs(e.r, name, sv, out)
      break
    case "unwrap":
      exprRecArgs(e.opt, name, sv, out)
      break
    default: break
  }
}

function stmtRecArgsSv(stmts: ReadonlyArray<ElirStmt>, name: string, sv: SomeVars): string[] {
  const out: string[] = []
  for (const s of stmts) stmtRecArgs(s, name, sv, out)
  return out
}

/** The same-module `ElirIface`/`ElirUnion` name a field/variant-field type
 * references, unwrapping `Option`/`List` — `undefined` for a scalar
 * (`String`/`Nat`/`Bool`/`Unknown`) or anything else that isn't itself a
 * structure/union reference. */
function referencedTypeName(t: ElirType): string | undefined {
  if (t.k === "name") return t.name
  if (t.k === "opt" || t.k === "arr") return referencedTypeName(t.t)
  return undefined
}

/** CCR-EL-070 (E012, Rule↔Policy mutual recursion): the reference graph
 * among a module's own `ElirIface`/`ElirUnion` declarations (service
 * ifaces excluded — those lower to a `Ports` structure, never a plain
 * `structure`), and its strongly-connected components (Tarjan-sized
 * problem, but these graphs are tiny — module-local type systems, not
 * qadi-scale — so plain mutual-reachability is simpler and just as
 * correct). Returns only groups of size > 1: a SINGLE self-recursive type
 * (`ValueRef`, `Json`, `Policy` alone) needs no `mutual` block — Lean
 * already elaborates a single inductive/structure's own self-reference
 * natively — this is ONLY for a cycle spanning two or more SEPARATE
 * declarations (qadi's own `Rule`/`Policy` idiom: `Rule.condition :
 * Policy`, `Policy`'s `Rules` variant embeds `ReadonlyArray<Rule>`), which
 * Lean's ordinary top-to-bottom declaration order cannot express — each
 * would reference a not-yet-declared name. */
function computeMutualGroups(m: ElirModule): ReadonlyArray<ReadonlyArray<string>> {
  const svcIface = new Set(m.services.map((s) => s.iface))
  const nodes = [
    ...m.ifaces.filter((i) => !svcIface.has(i.name)).map((i) => i.name),
    ...m.unions.map((u) => u.name),
  ]
  const nodeSet = new Set(nodes)
  const edges = new Map<string, Set<string>>()
  for (const iface of m.ifaces) {
    if (svcIface.has(iface.name)) continue
    edges.set(iface.name, new Set(iface.fields.map((f) => referencedTypeName(f.type)).filter((n): n is string => n !== undefined && nodeSet.has(n))))
  }
  for (const union of m.unions) {
    const refs = new Set<string>()
    for (const v of union.variants) {
      for (const f of v.fields) {
        const n = referencedTypeName(f.type)
        if (n !== undefined && nodeSet.has(n)) refs.add(n)
      }
    }
    edges.set(union.name, refs)
  }
  const reachable = (from: string): Set<string> => {
    const seen = new Set<string>()
    const stack = [...(edges.get(from) ?? [])]
    while (stack.length > 0) {
      const n = stack.pop()!
      if (seen.has(n)) continue
      seen.add(n)
      for (const next of edges.get(n) ?? []) if (!seen.has(next)) stack.push(next)
    }
    return seen
  }
  const reach = new Map(nodes.map((n) => [n, reachable(n)] as const))
  const groups: string[][] = []
  const placed = new Set<string>()
  for (const n of nodes) {
    if (placed.has(n)) continue
    const group = nodes.filter((other) => other === n || (reach.get(n)!.has(other) && reach.get(other)!.has(n)))
    for (const g of group) placed.add(g)
    if (group.length > 1) groups.push(group)
  }
  return groups
}

export function emitModule(m: ElirModule): string {
  const aliases: Record<string, ElirType> = {}
  for (const a of m.aliases) aliases[a.name] = a.target
  const out: string[] = []
  const ns = `EL.${moduleNamespace(m.source)}`
  out.push(`/-! GENERATED by effect-lean emit (elir/0) — do not edit. Source: ${m.source}. Generated output is a pure function of the ELIR: no timestamps, no environment. -/`)
  out.push(`namespace ${ns}`)
  out.push("")
  // SUB-R-158: `unknown` lowers to a bare, uninterpreted Lean type — sound
  // because the dialect never claims anything about its structure, only
  // that a value of it flows through unchanged. Emitted once per module,
  // only when used, and BEFORE any structure that references it.
  if (moduleUsesUnknownType(m)) {
    out.push(`axiom Unknown : Type`)
    // CCR-EL-067: a bare (non-Option) Unknown structure field needs a
    // witness for `deriving Inhabited` to succeed — asserting the opaque
    // type is NONEMPTY (true in reality: real JS values populate it) is a
    // much weaker, still-sound claim than asserting anything about its
    // structure, and the axiom's own existence is already visible in
    // `#print axioms` wherever a proof actually depends on it.
    if (moduleHasBareUnknownField(m)) {
      out.push(`axiom Unknown.witness : Unknown`)
      out.push(`noncomputable instance : Inhabited Unknown := ⟨Unknown.witness⟩`)
    }
    out.push("")
  }
  // SUB-R-159/160: a genuine JSON value domain — real qadi's own
  // `isPlainObject`/`isObject`/`Array.isArray` narrowing idiom over
  // `unknown` needs an actual constructible value, not an opaque axiom
  // (`Unknown` stays for genuinely-opaque, never-inspected payloads like
  // `hasCustom`'s `params`). Emitted once per module, only when used.
  if (moduleUsesJsonType(m)) {
    out.push(`inductive Json where`)
    out.push(`  | null`)
    out.push(`  | bool (b : Bool)`)
    out.push(`  | num (n : Float)`)
    out.push(`  | str (s : String)`)
    out.push(`  | arr (xs : List Json)`)
    out.push(`  | obj (fields : List (String × Json))`)
    out.push(`  deriving Inhabited, BEq`)
    out.push("")
  }
  const svcIface = new Set(m.services.map((s) => s.iface))
  // CCR-EL-070: types spanning a genuine cross-declaration mutual-recursion
  // cycle (qadi's own `Rule`/`Policy` idiom) emit inside a `mutual … end`
  // block instead, below — excluded from the ordinary per-type loops here.
  const mutualGroups = computeMutualGroups(m)
  const inMutualGroup = new Set(mutualGroups.flat())
  // SUB-R-207 (CCR-EL-089): computed ONCE over the whole module, ahead of
  // the per-interface loop below — see each function's own doc comment.
  const handWrittenEq = ifacesNeedingHandWrittenEq(m)
  const plainBEq = ifacesNeedingPlainBEq(m, handWrittenEq)
  for (const iface of m.ifaces) {
    if (svcIface.has(iface.name) || inMutualGroup.has(iface.name)) continue // emitted as a svc-0 port structure, or in the mutual block, below
    const hasBareUnknown = iface.fields.some((f) => f.type.k === "name" && f.type.name === "Unknown")
    out.push(`structure ${iface.name} where`)
    for (const f of iface.fields) {
      // An Option field defaults to `none` — lets a literal omit it (the
      // `cond ? {} : { field }` optional-field idiom, SUB-R-127) without an
      // EmptyCollection instance; semantically inert (`deriving Inhabited`
      // already defaults an all-Option structure to none per field).
      const def = f.type.k === "opt" ? " := none" : ""
      out.push(`  ${leanId(f.name)} : ${emitType(f.type, aliases)}${def}`)
    }
    // CCR-EL-067: `deriving Inhabited` generates a COMPUTABLE default
    // instance, which fails to compile when a bare `Unknown` field's own
    // Inhabited instance is (necessarily) noncomputable — a manual
    // noncomputable instance, one per field, is the alternative.
    if (hasBareUnknown) {
      out.push("")
      out.push(`noncomputable instance : Inhabited ${iface.name} :=`)
      out.push(`  ⟨{ ${iface.fields.map((f) => `${leanId(f.name)} := ${defaultForType(f.type)}`).join(", ")} }⟩`)
    } else if (plainBEq.has(iface.name)) {
      out.push("  deriving Inhabited, BEq")
    } else {
      out.push("  deriving Inhabited")
    }
    out.push("")
    // SUB-R-207 (CCR-EL-089): a self-referential-through-List interface
    // (`ifaceSelfReferencesViaList`) needs the hand-written recursive
    // equality function instead — `deriving`/`BEq` cannot produce it (see
    // `ifaceSelfReferencesViaList`'s own doc comment).
    if (handWrittenEq.has(iface.name)) {
      const rec = ifaceSelfReferencesViaList(iface)
      if (rec === undefined) throw new Error(`emit: "${iface.name}" was marked as needing a hand-written equality function but is not self-referential through List — internal inconsistency`)
      out.push(...emitIfaceEq(iface, rec.recField))
    }
  }
  // CCR-EL-068 (SUB-R-176/177/178): a genuine discriminated union — qadi's
  // own `ValueRef` idiom (`Schema.Union([…])` over `Schema.TaggedStruct`
  // variants). Lowers to one Lean `inductive`, one constructor per variant,
  // each constructor's own fields positional (Lean has no named-argument
  // pattern matching for a general inductive, unlike an anonymous
  // structure literal) — `unionTagIs`/`unionUnwrap`/`unionCons` all rely on
  // this exact declaration order.
  for (const union of m.unions) {
    if (inMutualGroup.has(union.name)) continue // emitted in the mutual block below
    out.push(`inductive ${union.name} where`)
    for (const v of union.variants) {
      const args = v.fields.map((f) => `(${leanId(f.name)} : ${emitType(f.type, aliases)})`).join(" ")
      out.push(`  | ${v.tag}${args !== "" ? ` ${args}` : ""}`)
    }
    out.push(`  deriving Inhabited`)
    out.push("")
  }
  // CCR-EL-070 (E012, Rule↔Policy mutual recursion): a genuine cycle
  // spanning two or more SEPARATE `structure`/`inductive` declarations —
  // Lean's ordinary top-to-bottom order can't express it (each would
  // reference a not-yet-declared name), so the whole group goes inside one
  // `mutual … end` block, unions first then structures (verified against
  // the real compiler: `deriving Inhabited` INLINE inside the block fails
  // even for the member that doesn't itself need it — Lean's derive
  // handler can't see a mutual sibling's instance mid-block — so instead
  // EVERY member derives via a separate `deriving instance Inhabited for
  // <Name>` command AFTER the block closes, unions first: a union in this
  // shape (qadi's own `Policy`) always has at least one variant that
  // doesn't touch the struct side (`HasPermission`, …), so its OWN
  // Inhabited instance resolves without the struct's; the struct side
  // (`Rule`) then derives against the NOW-available union instance. A
  // member needing CCR-EL-067's own bare-Unknown noncomputable-instance
  // treatment inside a mutual group is out of scope (not the demonstrated
  // need) and throws rather than silently emitting something unverified.
  for (const group of mutualGroups) {
    const groupIfaces = m.ifaces.filter((i) => group.includes(i.name))
    const groupUnions = m.unions.filter((u) => group.includes(u.name))
    const bareUnknownMember = groupIfaces.find((i) => i.fields.some((f) => f.type.k === "name" && f.type.name === "Unknown"))
    if (bareUnknownMember !== undefined) {
      throw new Error(`emit: mutual-recursion group [${group.join(", ")}] includes "${bareUnknownMember.name}", which has a bare Unknown field — unsupported combination (CCR-EL-070 scope)`)
    }
    out.push(`mutual`)
    for (const union of groupUnions) {
      out.push(`inductive ${union.name} where`)
      for (const v of union.variants) {
        const args = v.fields.map((f) => `(${leanId(f.name)} : ${emitType(f.type, aliases)})`).join(" ")
        out.push(`  | ${v.tag}${args !== "" ? ` ${args}` : ""}`)
      }
      out.push("")
    }
    for (const iface of groupIfaces) {
      out.push(`structure ${iface.name} where`)
      for (const f of iface.fields) {
        const def = f.type.k === "opt" ? " := none" : ""
        out.push(`  ${leanId(f.name)} : ${emitType(f.type, aliases)}${def}`)
      }
      out.push("")
    }
    out.push(`end`)
    out.push("")
    for (const union of groupUnions) out.push(`deriving instance Inhabited for ${union.name}`)
    for (const iface of groupIfaces) out.push(`deriving instance Inhabited for ${iface.name}`)
    out.push("")
  }
  // SUB-R-135: `new Set(...)` lowers to a real, membership-preserving dedup
  // (never a silent identity — a Set construction changes observable
  // content). Core Lean has no `List.dedup`; emitted once per module, only
  // when the module actually uses `new Set(...)`.
  if (m.fns.some((fn) => fn.body.some(stmtHasSetNew)) || m.vals.some((v) => exprHasSetNew(v.init))) {
    out.push(`def dedupStrings : List String → List String`)
    out.push(`  | [] => []`)
    out.push(`  | x :: xs => if x ∈ xs then dedupStrings xs else x :: dedupStrings xs`)
    out.push("")
  }
  // T-M0-07 (CCR-EL-111): `sortStrings` lowers to `mergeSort utf16Le` —
  // JS compares UTF-16 code units, Lean `String`'s `≤` compares code
  // points, and the orders diverge for astral characters vs U+E000–U+FFFF
  // (EV-11). Emitted once per module, only when the module actually uses
  // `sortStrings` — the same "emitted once, only when used" posture
  // `dedupStrings` takes. The defs mirror `EffectLean.utf16Units`/
  // `utf16Le` in `lean/EffectLean/Core.lean` (the `#guard` copies); keep
  // the executable text identical.
  if (m.fns.some((fn) => fn.body.some(stmtHasSortStrings)) || m.vals.some((v) => exprHasSortStrings(v.init))) {
    out.push(`def utf16Units (c : Char) : List Nat :=`)
    out.push(`  let v := c.toNat`)
    out.push(`  if v < 0x10000 then [v]`)
    out.push(`  else [0xD800 + ((v - 0x10000) >>> 10), 0xDC00 + ((v - 0x10000) &&& 0x3FF)]`)
    out.push("")
    out.push(`def utf16UnitsOf (s : String) : List Nat := s.toList.flatMap utf16Units`)
    out.push("")
    out.push(`def utf16LeUnits : List Nat → List Nat → Bool`)
    out.push(`  | [], _ => true`)
    out.push(`  | _, [] => false`)
    out.push(`  | x :: xs, y :: ys => if x < y then true else if y < x then false else utf16LeUnits xs ys`)
    out.push("")
    out.push(`def utf16Le (a b : String) : Bool := utf16LeUnits (utf16UnitsOf a) (utf16UnitsOf b)`)
    out.push("")
  }
  // CCR-EL-086 (SUB-R-202): `groupByFirst` — real qadi's own `groupByHead`
  // idiom (`FieldPath.ts`), resynthesized. Monomorphic to `List (List
  // String)`-valued groups, the ONE instantiation `groupByHeadWalk`'s own
  // narrow structural recognizer ever produces — the same "narrow, exact
  // idiom" posture `dedupStrings`/`sortStrings` already take, not a
  // general-purpose polymorphic Map. `mapUpsertAppend` threads a single
  // accumulator LEFT TO RIGHT through the input list (`groupByFirstGo`),
  // matching a real `Map`'s own insertion-ordered iteration exactly: a new
  // key is appended at the END of the association list (never reordered
  // once inserted), and a repeated key's own values accumulate in
  // first-encountered order — the same order `groups.set`/`existing.push`
  // produce. Emitted once per module, only when the module actually uses
  // this idiom.
  if (m.fns.some((fn) => fn.body.some(stmtHasGroupByFirst)) || m.vals.some((v) => exprHasGroupByFirst(v.init))) {
    out.push(`def mapUpsertAppend (acc : List (String × List (List String))) (key : String) (value : List String) : List (String × List (List String)) :=`)
    out.push(`  match acc with`)
    out.push(`  | [] => [(key, [value])]`)
    out.push(`  | (k, vs) :: rest => if k = key then (k, vs ++ [value]) :: rest else (k, vs) :: mapUpsertAppend rest key value`)
    out.push("")
    out.push(`def groupByFirstGo (acc : List (String × List (List String))) : List (List String) → List (String × List (List String))`)
    out.push(`  | [] => acc`)
    out.push(`  | [] :: rest => groupByFirstGo acc rest`)
    out.push(`  | (h :: t) :: rest => groupByFirstGo (mapUpsertAppend acc h t) rest`)
    out.push("")
    out.push(`def groupByFirst (tails : List (List String)) : List (String × List (List String)) :=`)
    out.push(`  groupByFirstGo [] tails`)
    out.push("")
  }
  // SUB-R-141: `Option Nat` has no core-Lean `<` — `none` is unbounded, so
  // it is never less than anything, and is strictly greater than any bound.
  if (m.fns.some((fn) => fn.body.some(stmtHasReachLt)) || m.vals.some((v) => exprHasReachLt(v.init))) {
    out.push(`def reachLt (a b : Option Nat) : Bool :=`)
    out.push(`  match a, b with`)
    out.push(`  | some x, some y => x < y`)
    out.push(`  | none, _ => false`)
    out.push(`  | some _, none => true`)
    out.push("")
  }
  for (const alias of m.aliases) {
    out.push(`abbrev ${alias.name} := ${emitType(alias.target)}`)
    out.push("")
  }
  // svc-0 ports (CCR-EL-043): op results are `Except E ρ` — op errors are
  // values of the consuming function's E channel. Structures, never classes:
  // obligation proofs carry explicit contract hypotheses, zero instance search.
  for (const s of m.services) {
    const iface = m.ifaces.find((i) => i.name === s.iface)
    if (iface === undefined) throw new Error(`emit: service ${s.tag} references missing interface ${s.iface}`)
    out.push(`structure ${s.tag} (E : Type) where`)
    for (const f of iface.fields) {
      if (f.type.k === "fn") {
        const args = f.type.params.map((x) => atomic(emitType(x, aliases))).join(" → ")
        out.push(`  ${leanId(f.name)} : ${args}${args !== "" ? " → " : ""}Except E ${atomic(emitType(f.type.ret, aliases))}`)
      } else {
        out.push(`  ${leanId(f.name)} : ${emitType(f.type, aliases)}`)
      }
    }
    out.push("")
  }
  if (m.services.length > 0) {
    out.push(`-- The module's port record — the R of Effect R E A (PRD §25/§26).`)
    out.push(`structure Ports (E : Type) where`)
    for (const s of m.services) out.push(`  ${svcField(s.tag)} : ${s.tag} E`)
    out.push("")
  }
  for (const val of m.vals) {
    out.push(`def ${val.name} : ${emitType(val.type, aliases)} :=`)
    out.push(`  ${emitExpr(val.init)}`)
    out.push("")
  }
  // svc-0: functions that touch a port — or call another ports-consuming
  // function — take the module's Ports record as their first parameter.
  const consuming = new Set<string>()
  let changed = true
  while (changed) {
    changed = false
    for (const fn of m.fns) {
      if (consuming.has(fn.name)) continue
      const uses =
        fn.body.some(stmtUsesSvc) ||
        m.fns.some((g) => consuming.has(g.name) && fn.body.some((s) => stmtContainsCall(s, g.name)))
      if (uses) {
        consuming.add(fn.name)
        changed = true
      }
    }
  }
  for (const fn of m.fns) {
    if (fn.effect) out.push(`-- elir: effect wrapper erased (MOD-EL-001: immediate-yield gen lowers as identity)`)
    const res = fn.ret.k === "result"
    const recursive = fn.body.some((s) => stmtContainsCall(s, fn.name))
    const usesPorts = consuming.has(fn.name)
    if (recursive && usesPorts) {
      throw new Error(`emit: ${fn.name} is ports-consuming and recursive — unsupported in svc-0 (CCR-EL-043)`)
    }
    if (recursive && fn.params.length > 0) {
      const listRec = detectListRecursion(fn, m)
      const boundedIdx = detectBoundedIndexRecursion(fn)
      const decl =
        listRec !== undefined
          ? emitListRecursiveDef(fn, aliases, res, listRec.iface, listRec.recField)
          : boundedIdx !== undefined
            ? emitBoundedIndexRecursiveDef(fn, aliases, res, boundedIdx.idx, boundedIdx.bound)
            : detectJsonSelfRecursion(fn)
              ? emitJsonRecursiveDef(fn, aliases, res)
              : detectUnionFieldRecursion(fn, m)
                ? emitUnionRecursiveDef(fn, aliases, res)
                : emitRecursiveDef(fn, m, aliases, res)
      for (const line of decl) out.push(line)
      out.push("")
      continue
    }
    const portsSig =
      usesPorts && fn.ret.k === "result" ? `(ports : Ports ${emitType(fn.ret.err, aliases)}) ` : ""
    out.push(`def ${leanId(fn.name)} ${portsSig}${fn.params.map((p) => `(${leanId(p.name)} : ${emitType(p.type, aliases)})`).join(" ")} : ${emitType(fn.ret, aliases)} :=`)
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
