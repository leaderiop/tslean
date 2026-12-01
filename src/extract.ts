/**
 * Extractor v0 — TypeScript (via the official TS 7 Go parser) → ELIR (elir/0).
 *
 * Parsing happens in tools/tsgoparse (Go bridge over
 * microsoft/TypeScript tsc/internal/parser); this module lowers the JSON AST
 * to ELIR. Supported: the MOD-EL-001 v0 dialect and nothing else — every
 * unsupported construct raises a located ExtractError.
 */
import { ExtractError } from "./elir.ts"
import type {
  Binop,
  ElirExpr,
  ElirFn,
  ElirIface,
  ElirModule,
  ElirParam,
  ElirStmt,
  ElirType,
  ElirUnion,
  ElirUnionVariant,
  JsonTag,
} from "./elir.ts"
import { lineColOf, parseFixture, type JNode, type ParsedFile } from "./parseTree.ts"
import { adapterFor, installedEffectVersion } from "./effect-adapter.ts"
import { dirname, resolve as resolvePath } from "node:path"

const PRIMITIVES: Record<string, string> = {
  StringKeyword: "String",
  NumberKeyword: "Nat",
  BooleanKeyword: "Bool",
}

const TYPE_KINDS = [
  "UnionType",
  "IntersectionType",
  "ArrayType",
  "TypeReference",
  "LiteralType",
  "StringKeyword",
  "NumberKeyword",
  "BooleanKeyword",
  "UndefinedKeyword",
  "UnknownKeyword",
  "IndexedAccessType",
]

const BINOP_TOKENS: Record<string, Binop> = {
  EqualsEqualsEqualsToken: "===",
  ExclamationEqualsEqualsToken: "!==",
  LessThanEqualsToken: "<=",
  GreaterThanEqualsToken: ">=",
  LessThanToken: "<",
  GreaterThanToken: ">",
  PlusToken: "+",
  MinusToken: "-",
  AmpersandAmpersandToken: "&&",
  BarBarToken: "||",
}

/** T-M0-08 (E027): operand nodes whose value is a primitive LITERAL —
 * identity against these is exact in the model (structural equality on
 * `none`/a widened `String`/`Nat`/`Bool` matches JS's value comparison),
 * so they disarm the object-identity refusal on the OTHER side. */
const BINOP_LITERAL_KINDS: Record<string, true> = {
  StringLiteral: true,
  NumericLiteral: true,
  BigIntLiteral: true,
  TrueKeyword: true,
  FalseKeyword: true,
  NullKeyword: true,
  UndefinedKeyword: true,
}

/** T-M0-08 (E027): an operand's DECLARED type, as far as this dialect
 * tracks types at all — a parameter's own `typeOf`-mapped annotation (via
 * `ctx.paramTypes`). Locals, call results and property chains return
 * undefined: the dialect has no general type inference (the same posture
 * every narrow recognizer here documents), so an unresolvable operand is
 * allowed, never guessed. */
function declaredBinopType(e: JNode | undefined, ctx: Ctx): ElirType | undefined {
  if (e === undefined || e.kind !== "Identifier") return undefined
  return ctx.paramTypes[e.text ?? ""]
}

/** T-M0-08 (E027): `String`/`Nat`/`Bool` are the model's primitives —
 * structural `=` on them IS JS `===` (values, not references; literal
 * unions already widened to `String` in `typeOf`). Everything else the
 * mapper can produce — a same-module interface, a union, `Unknown`/`Json`,
 * an array, a strMap, a fn — has JS reference semantics the model does
 * not share. An `opt` wrapper compares against `none` exactly when JS
 * compares against `undefined`, so it is judged by its own inner type. */
function isPrimitiveBinopType(t: ElirType): boolean {
  const inner = t.k === "opt" ? t.t : t
  return inner.k === "name" && (inner.name === "String" || inner.name === "Nat" || inner.name === "Bool")
}

/** T-M0-08 (E027): widen a type through the module's own type aliases —
 * the same resolution `emitType` applies with its alias map at emission —
 * so the identity refusal classifies a type the way the GENERATED MODEL
 * sees it (`type FieldStrategy = "A" | "B"` IS `String` there), not the
 * way the source spelled it. */
function widenAliasType(t: ElirType, aliases: Array<{ name: string; target: ElirType }>): ElirType {
  if (t.k === "opt") return { k: "opt", t: widenAliasType(t.t, aliases) }
  if (t.k === "arr") return { k: "arr", t: widenAliasType(t.t, aliases) }
  if (t.k === "name") {
    const alias = aliases.find((a) => a.name === t.name)
    if (alias !== undefined) return widenAliasType(alias.target, aliases)
  }
  return t
}

interface Ctx {
  readonly file: ParsedFile
  /** CCR-EL-080: this module's own fixture path — the base a cross-module
   * import specifier (`./Identity.ts`) resolves relative to. */
  readonly filePath: string
  /** Effect API recognition (DP-M02) — no Effect name may be hardcoded elsewhere. */
  readonly adapter: import("./effect-adapter.ts").EffectAdapter
  /** svc-0 tag table: tag name → service interface (CCR-EL-043). */
  readonly tags: Readonly<Record<string, string>>
  /** Same-module top-level `const NAME = (…) => …` initializers, by name —
   * a pre-pass index used to resolve a trailing object-literal spread's
   * callee (below) without requiring that callee to extract on its own. */
  readonly helpers: Readonly<Record<string, JNode>>
  /** Whole-file pre-pass (SUB-R-141): field names ever compared against
   * `Number.POSITIVE_INFINITY` anywhere in the module — see the interface
   * field-lowering override below for why. */
  readonly reachFields: ReadonlySet<string>
  /** The SAME `ifaces` array the main extraction loop pushes onto, in
   * source order — read (never pushed to) by SUB-R-129 to decide whether
   * `x?.field` needs Option.bind (the field is itself optional, so TS's
   * `?.` flattens two Option layers into one) or Option.map (the field is
   * plain). Reading the live array rather than a separate pre-pass index
   * means an interface's `extends`-inherited fields are always visible —
   * a separate snapshot taken before `extends` merging ran was exactly the
   * bug this comment now warns against re-introducing. */
  readonly ifaces: ReadonlyArray<ElirIface>
  /** The SAME `unions` array the main extraction loop pushes onto, in
   * source order (CCR-EL-068) — read (never pushed to) by `unionTagCheck`/
   * the object-literal `unionCons` recognizer to resolve a bare `"Tag"`
   * string to the union that owns it, and by the field-access unwrap to
   * resolve a narrowed identifier's own variant field list. Same "read the
   * live array, not a snapshot" discipline as `ifaces` above — a `type Y =
   * typeof X.Type` union alias always precedes, in source order, every
   * function that constructs or dispatches on it (qadi's own idiom), so
   * this is always populated by the time it's read. */
  readonly unions: ReadonlyArray<ElirUnion>
  /** MUTABLE: the currently-lowering top-level function's Option-typed
   * parameters, name → the interface name of what they wrap (only params
   * typed `Iface | undefined` are tracked; anything else has no entry).
   * Reset per top-level function — the dialect has no nested function
   * declarations, so this never needs to nest or be restored (SUB-R-129). */
  optionalReceivers: Record<string, string>
  /** MUTABLE: the currently-lowering top-level function's SAME-MODULE-
   * INTERFACE-typed parameters (both plain and Option-wrapped — a superset
   * of `optionalReceivers` above, which only tracks the Option-wrapped
   * subset), name → the interface name. CCR-EL-083 (SUB-R-194): lets `x.field
   * ?? fallback` (a REQUIRED param whose OWN field is optional — qadi's own
   * `config.permissions ?? []` idiom, `Role.ts`) resolve identically to
   * `x?.field ?? fallback` (SUB-R-132) once `field` is confirmed optional on
   * `x`'s interface: the field's own static type is already `Option T`
   * regardless of which accessor syntax read it, so a plain `prop` node is
   * just as valid a `getD` receiver as an `optProp` one. Reset per
   * top-level function, same discipline as `optionalReceivers`. */
  paramIfaces: Record<string, string>
  /** MUTABLE (T-M0-08, E027): the currently-lowering top-level function's
   * OWN parameter types, name → the `typeOf`-mapped annotation (post
   * json-retype). Read by the `===`/`!==` object-identity refusal to know
   * an identifier operand's declared type. A superset of `paramIfaces`
   * (which keeps only same-module-interface names). Reset per top-level
   * function, same discipline as `paramIfaces`; nested arrow parameters
   * (`.find((r) => …)`) are never tracked — the dialect has no general
   * type inference, so an untracked operand stays allowed rather than
   * guessed. */
  paramTypes: Record<string, ElirType>
  /** MUTABLE: names of the currently-lowering function's local consts
   * initialized by `new Set(...)` (SUB-R-135/136) — the only way `.has()`
   * is recognized as Set membership rather than falling through to E020.
   * Reset per top-level function, same discipline as optionalReceivers. */
  setVars: Record<string, true>
  /** MUTABLE: same-module function names already known (from THEIR OWN
   * extraction, earlier in source order) to return a `strMap` value
   * (SUB-R-202, CCR-EL-086's `groupByHeadWalk`) — populated once, at
   * that function's own extraction site, never reset (module-wide, not
   * per-function, since it's a fact about the FUNCTION's signature, not
   * the calling context). Read by CCR-EL-090's own `const deeper =
   * groupByHead(...)` tracking below. */
  strMapFns: Set<string>
  /** MUTABLE: the currently-lowering function's local consts known to
   * hold a `strMap` value (because their own initializer was a call to a
   * `ctx.strMapFns`-registered function) — CCR-EL-090 (SUB-R-208), the
   * `strMap` sibling to `setVars` above, same reset-per-top-level-
   * function discipline. */
  strMapVars: Record<string, true>
  /** MUTABLE (populated during interface extraction, read by class-form
   * service accessors, CCR-EL-057): iface name -> op name -> the op's FULL,
   * unstripped return type (`Except E R` as `{k:"result", ok, err}` when
   * error-carrying). The `iface.fields[].type` a Ports structure field uses
   * keeps only the OK type (the structure's own field type is `A -> Except
   * E R` with E supplied by the consuming function) — a real qadi static
   * accessor's own return type is never annotated (TypeScript infers it),
   * so this is where CCR-EL-057 derives it from instead: structurally, from
   * the port's own declared op signature, not general inference. */
  svcOpRet: Record<string, Record<string, ElirType>>
  /** MUTABLE (CCR-EL-063, SUB-R-162): name -> the `Json` tag a single-tag
   * `jsonTagCheck` guard (`Array.isArray(v)`, `typeof v === "string"`, …)
   * has just narrowed that identifier to, scoped to the guard's own
   * then-branch — qadi's own `lengthOf`/`containsValue` idiom (Matcher.ts):
   * `if (Array.isArray(value)) return value.length;`. Save/restored (a
   * plain local variable holding the pre-`if` snapshot, CCR-EL-065) around
   * each `if`'s own condition + then-branch + else-branch, so a NESTED `if`
   * (qadi's own `getByPath` curated-reformulation idiom: an inner
   * `Object.hasOwn` guard inside an outer `obj`-tag guard) still sees the
   * enclosing narrowing, while a SIBLING `if` at the same level never
   * inherits one it didn't itself establish — reads of the narrowed
   * identifier lower to `jsonUnwrap` (a total, default-on-mismatch
   * projection to the tag's own Lean payload type) instead of a bare `var`. */
  jsonNarrowed: Record<string, JsonTag>
  /** MUTABLE (CCR-EL-068, SUB-R-177): name -> the union/tag a single-tag
   * `unionTagCheck` guard (`ref._tag === "SubjectRef"`) has just narrowed
   * that identifier to, scoped to the guard's own then-branch — the
   * union's sibling to `jsonNarrowed`, same save/restore-around-each-`if`
   * discipline (and the same per-top-level-declaration RESET, learned from
   * the exact leak `jsonNarrowed` had before CCR-EL-065's own fix: a thrown
   * `ExtractError` mid-nested-if unwinds past a save/restore pair, so this
   * is also reset once per top-level declaration, never relying solely on
   * balanced save/restore). Reads of a narrowed identifier's OWN field
   * lower to `unionUnwrap` instead of a bare `prop`. */
  unionNarrowed: Record<string, { union: string; tag: string }>
}

/** Pre-pass: index every top-level single-declarator arrow-function const by
 * name, regardless of export or of whether it will itself extract — the
 * trailing-spread resolver below reads the callee's OWN source shape
 * directly, not a previously-lowered ElirFn. */
function indexHelpers(file: ParsedFile): Record<string, JNode> {
  const helpers: Record<string, JNode> = {}
  for (const statement of kids(file.root)) {
    if (statement.kind !== "VariableStatement") continue
    const list = firstOfKind(statement, "VariableDeclarationList")
    const decl = list === undefined ? undefined : firstOfKind(list, "VariableDeclaration")
    if (decl === undefined) continue
    const declKids = kids(decl)
    const nameNode = declKids[0]
    const init = lastChild(decl)
    if (nameNode?.text === undefined || init === undefined || init.kind !== "ArrowFunction") continue
    helpers[nameNode.text] = init
  }
  return helpers
}

/** Pre-pass (SUB-R-141): field names ever compared against
 * `Number.POSITIVE_INFINITY` anywhere in the module — a whole-tree walk
 * (not just top-level statements), since the comparison lives inside
 * function bodies. Structural, not name-hardcoded: a field earns the
 * `Option Nat` override by how the module's own code actually uses it. */
function indexReachFields(root: JNode): Set<string> {
  const fields = new Set<string>()
  const isPositiveInfinity = (n: JNode): boolean => {
    const c = kids(n)
    return (
      n.kind === "PropertyAccessExpression" &&
      c[0]?.kind === "Identifier" &&
      c[0]?.text === "Number" &&
      c[c.length - 1]?.text === "POSITIVE_INFINITY"
    )
  }
  const fieldNameOf = (n: JNode): string | undefined =>
    n.kind === "PropertyAccessExpression" ? kids(n)[kids(n).length - 1]?.text : undefined
  const walk = (n: JNode): void => {
    if (n.kind === "BinaryExpression") {
      const c = kids(n)
      const l = c[0]
      const r = c[c.length - 1]
      if (l !== undefined && r !== undefined) {
        if (isPositiveInfinity(r)) {
          const f = fieldNameOf(l)
          if (f !== undefined) fields.add(f)
        }
        if (isPositiveInfinity(l)) {
          const f = fieldNameOf(r)
          if (f !== undefined) fields.add(f)
        }
      }
    }
    for (const c of kids(n)) walk(c)
  }
  walk(root)
  return fields
}

/**
 * Resolves `...helperName(arg)` as a trailing element of an object literal
 * (E048 territory otherwise): `helperName` must be a same-module arrow with
 * one parameter `p` whose body is exactly `p === undefined ? {} : { field:
 * p }` (shorthand `{ p }` when `field === p`) — the `fields === undefined ?
 * {} : { fields }` idiom qadi uses throughout Policy.ts for optional-field
 * builders. This exact idiom is a pure passthrough: the helper's return
 * value's one field IS its own (already-Option-typed) parameter, verbatim,
 * under a different name — so the resolved field's value is simply the
 * call's own argument expression, unchanged. (A broader "any two-branch
 * ternary" reading was tried and rejected: without knowing whether the
 * field-value branch's expression is already Option-typed, a generic
 * lowering would sometimes double-wrap in `some` and fail to Lean-compile
 * — silently-wrong is worse than narrowly-refused.)
 *
 * SUB-R-155: also accepts the SAME ternary written INLINE at the spread
 * site — `...(x === undefined ? {} : { field: x })` — rather than factored
 * into a named helper (real qadi does both: Policy.ts's `hasSignature`
 * writes `...(options?.signerRole === undefined ? {} : { signerRole:
 * options.signerRole })` directly). Here the condition's own subject IS the
 * field's value expression (no call-argument substitution to do), matched
 * against the `else` branch's value by source text with `?.` normalized to
 * `.` — narrow textual equality, not general expression comparison, so any
 * mismatch refuses (E048) rather than guessing.
 */
function resolveOptionalFieldSpread(spreadExprNode: JNode, ctx: Ctx): { name: string; value: ElirExpr } {
  const fail048 = (node: JNode, why: string): never =>
    fail(
      ctx,
      node,
      "E048",
      `trailing object-literal spread must call a same-module helper of the shape \`(p) => p === undefined ? {} : { field: p }\`, or be an inline \`(x === undefined ? {} : { field: x })\` (${why})`,
    )
  const unwrapped = spreadExprNode.kind === "ParenthesizedExpression" ? kids(spreadExprNode)[0] : spreadExprNode
  if (unwrapped !== undefined && unwrapped.kind === "ConditionalExpression") {
    const meaningful = kids(unwrapped).filter((c) => !c.kind.endsWith("Token"))
    const [condNode, thenNode, elseNode] = meaningful
    if (condNode === undefined || thenNode === undefined || elseNode === undefined) {
      return fail048(unwrapped, "malformed conditional expression")
    }
    const condKids = kids(condNode)
    const hasUndefinedCheck =
      condNode.kind === "BinaryExpression" &&
      condKids.some((c) => c.kind === "EqualsEqualsEqualsToken") &&
      condKids.some((c) => c.kind === "Identifier" && c.text === "undefined")
    const subject = hasUndefinedCheck ? condKids.find((c) => !(c.kind === "Identifier" && c.text === "undefined") && c.kind !== "EqualsEqualsEqualsToken") : undefined
    if (subject === undefined) return fail048(condNode, "condition must be exactly `x === undefined`")
    const emptyBranch = (n: JNode): boolean => n.kind === "ObjectLiteralExpression" && kids(n).length === 0
    if (!emptyBranch(thenNode)) return fail048(unwrapped, "the `then` branch (x === undefined) must be `{}`")
    const props = elseNode.kind === "ObjectLiteralExpression" ? kids(elseNode) : undefined
    if (props === undefined || props.length !== 1) return fail048(unwrapped, "the `else` branch must be a single-field object literal")
    const p = props[0]
    const norm = (n: JNode): string => ctx.file.source.slice(n.pos, n.end).replace(/\?\./g, ".").trim()
    const subjectText = norm(subject)
    if (p.kind === "ShorthandPropertyAssignment") {
      const name = p.text ?? kids(p)[0]?.text ?? ""
      if (subject.kind === "Identifier" && subject.text === name) return { name, value: expr(subject, ctx) }
    } else if (p.kind === "PropertyAssignment") {
      const fieldName = kids(p)[0]?.text ?? ""
      const v = lastChild(p)
      if (fieldName !== "" && v !== undefined && norm(v) === subjectText) return { name: fieldName, value: expr(subject, ctx) }
    }
    return fail048(unwrapped, "the `else` branch's value must be the condition's own subject, unchanged")
  }
  if (unwrapped === undefined || unwrapped.kind !== "CallExpression") return fail048(spreadExprNode, "not a call or inline conditional")
  const callChildren = kids(unwrapped)
  const callee = callChildren[0]
  const callArgs = callChildren.slice(1)
  if (callee === undefined || callee.kind !== "Identifier") return fail048(spreadExprNode, "callee is not a plain identifier")
  if (callArgs.length !== 1) return fail048(spreadExprNode, "helper must take exactly one argument")
  const helper = ctx.helpers[callee.text ?? ""]
  if (helper === undefined) return fail048(spreadExprNode, `"${callee.text}" is not a same-module const arrow function`)
  const helperKids = kids(helper)
  const gtIndex = helperKids.findIndex((c) => c.kind === "EqualsGreaterThanToken")
  const params = gtIndex >= 0 ? helperKids.slice(0, gtIndex).filter((p) => p.kind === "Parameter") : []
  if (gtIndex < 0 || params.length !== 1) return fail048(spreadExprNode, "helper must take exactly one parameter")
  const paramName = firstOfKind(params[0], "Identifier")?.text ?? ""
  const bodyNode = helperKids[gtIndex + 1]
  const ternaryNode = bodyNode?.kind === "ParenthesizedExpression" ? kids(bodyNode)[0] : bodyNode
  if (paramName === "" || ternaryNode === undefined || ternaryNode.kind !== "ConditionalExpression") {
    return fail048(spreadExprNode, "helper body must be a single conditional expression")
  }
  const meaningful = kids(ternaryNode).filter((c) => !c.kind.endsWith("Token"))
  const [condNode, thenNode, elseNode] = meaningful
  if (condNode === undefined || thenNode === undefined || elseNode === undefined) {
    return fail048(spreadExprNode, "malformed conditional expression")
  }
  // cond must be exactly `paramName === undefined` or `undefined === paramName`.
  const condKids = kids(condNode)
  const condIsParamUndefinedCheck =
    condNode.kind === "BinaryExpression" &&
    condKids.some((c) => c.kind === "EqualsEqualsEqualsToken") &&
    condKids.some((c) => c.kind === "Identifier" && c.text === paramName) &&
    condKids.some((c) => c.kind === "Identifier" && c.text === "undefined")
  if (!condIsParamUndefinedCheck) return fail048(condNode, `condition must be exactly \`${paramName} === undefined\``)
  const emptyBranch = (n: JNode): boolean => n.kind === "ObjectLiteralExpression" && kids(n).length === 0
  // the non-empty branch must be `{ field: p }` or shorthand `{ p }` —
  // the helper's own parameter, passed through verbatim.
  const fieldBranch = (n: JNode): string | undefined => {
    if (n.kind !== "ObjectLiteralExpression") return undefined
    const props = kids(n)
    if (props.length !== 1) return undefined
    const p = props[0]
    if (p.kind === "ShorthandPropertyAssignment" && (p.text ?? kids(p)[0]?.text) === paramName) return paramName
    if (p.kind === "PropertyAssignment") {
      const n2 = kids(p)[0]?.text ?? ""
      const v = lastChild(p)
      if (n2 !== "" && v?.kind === "Identifier" && v.text === paramName) return n2
    }
    return undefined
  }
  // `cond` is truthy when the param IS undefined, so the empty branch is
  // `then` and the field branch is `else` — the negated ordering refuses.
  if (!emptyBranch(thenNode)) return fail048(spreadExprNode, "the `then` branch (param === undefined) must be `{}`")
  const fieldName = fieldBranch(elseNode)
  if (fieldName === undefined) return fail048(spreadExprNode, `the \`else\` branch must be \`{ ${paramName} }\` or \`{ field: ${paramName} }\``)
  return { name: fieldName, value: expr(callArgs[0], ctx) }
}

const ALL_JSON_TAGS: ReadonlyArray<JsonTag> = ["null", "bool", "num", "str", "arr", "obj"]

/** SUB-R-159: structural, recursive recognition of a `typeof`/
 * `Array.isArray`/`=== null` boolean check, or an `&&`/`!` combination of
 * them over the SAME subject — qadi's own `isPlainObject`/`isObject` idiom
 * (`typeof v === "object" && v !== null && !Array.isArray(v)`,
 * DecodeDepthGuard.ts/FieldPath.ts/Matcher.ts). Returns the checked
 * subject NODE (compared across `&&` operands by source text — narrow:
 * only combines checks that are provably about the exact same expression,
 * never a general boolean algebra) and the SET of `Json` tags selected.
 * `typeof v === "object"` alone means `{null, arr, obj}` — JS's own typeof
 * quirk, true for all three — narrowed further by whatever else is ANDed
 * with it, exactly the way real qadi's own idiom does it. */
function jsonTagCheck(node: JNode, ctx: Ctx): { v: JNode; tags: Set<JsonTag> } | undefined {
  if (node.kind === "ParenthesizedExpression") return jsonTagCheck(kids(node)[0], ctx)
  if (node.kind === "PrefixUnaryExpression") {
    let inner = lastChild(node)
    while (inner !== undefined && inner.kind === "ParenthesizedExpression") inner = lastChild(inner)
    const r = inner === undefined ? undefined : jsonTagCheck(inner, ctx)
    if (r === undefined) return undefined
    return { v: r.v, tags: new Set(ALL_JSON_TAGS.filter((t) => !r.tags.has(t))) }
  }
  if (node.kind === "CallExpression") {
    const c = kids(node)
    const callee = c[0]
    const calleeParts = callee === undefined ? [] : kids(callee)
    if (
      callee?.kind === "PropertyAccessExpression" &&
      calleeParts[0]?.kind === "Identifier" &&
      calleeParts[0]?.text === "Array" &&
      calleeParts[calleeParts.length - 1]?.text === "isArray" &&
      c.length === 2
    ) {
      return { v: c[1], tags: new Set<JsonTag>(["arr"]) }
    }
    return undefined
  }
  if (node.kind !== "BinaryExpression") return undefined
  const c = kids(node)
  const opTok = c.find((x) => BINOP_TOKENS[x.kind] !== undefined)
  const op = opTok === undefined ? undefined : BINOP_TOKENS[opTok.kind]
  const same = (a: JNode, b: JNode): boolean => ctx.file.source.slice(a.pos, a.end).trim() === ctx.file.source.slice(b.pos, b.end).trim()
  if (op === "&&") {
    const l = jsonTagCheck(c[0], ctx)
    const r = jsonTagCheck(c[c.length - 1], ctx)
    if (l === undefined || r === undefined || !same(l.v, r.v)) return undefined
    return { v: l.v, tags: new Set([...l.tags].filter((t) => r.tags.has(t))) }
  }
  if (op === "===" || op === "!==") {
    const left = c[0]
    const right = c[c.length - 1]
    if (left?.kind === "TypeOfExpression" && right?.kind === "StringLiteral") {
      const subject = kids(left)[0]
      if (subject === undefined) return undefined
      const litToTags: Record<string, ReadonlyArray<JsonTag>> = {
        string: ["str"],
        number: ["num"],
        boolean: ["bool"],
        object: ["null", "arr", "obj"],
      }
      const tags = litToTags[right.text ?? ""]
      if (tags === undefined) return undefined
      const selected = new Set(tags)
      return { v: subject, tags: op === "===" ? selected : new Set(ALL_JSON_TAGS.filter((t) => !selected.has(t))) }
    }
    if (right?.kind === "NullKeyword" && left !== undefined) {
      const selected = new Set<JsonTag>(["null"])
      return { v: left, tags: op === "===" ? selected : new Set(ALL_JSON_TAGS.filter((t) => !selected.has(t))) }
    }
  }
  return undefined
}

/** SUB-R-162's other half: collects EVERY single-tag `jsonTagCheck` result
 * across a top-level `&&`-chain, even when the operands check DIFFERENT
 * subjects — qadi's own `containsValue` idiom (Matcher.ts): `typeof value
 * === "string" && typeof needle === "string"` narrows BOTH `value` AND
 * `needle` independently, not one combined check the way `isPlainObject`'s
 * same-subject chain does. Only single-tag results narrow (a multi-tag
 * result, like a bare `typeof v === "object"`, leaves its subject
 * ambiguous and is skipped, not guessed). */
function collectJsonNarrowings(node: JNode, ctx: Ctx): Array<{ name: string; tag: JsonTag }> {
  const found: Array<{ name: string; tag: JsonTag }> = []
  function walk(n: JNode): void {
    // Try the WHOLE (sub)node combined first — an `isPlainObject`-style
    // same-subject `&&` chain (`typeof v === "object" && v !== null &&
    // !Array.isArray(v)`) only collapses to a single tag ("obj") once ALL
    // its conjuncts combine; no individual conjunct alone is single-tag
    // (each is multi-tag: "object" alone is {null,arr,obj}, `!== null`
    // alone is 5 tags, `!Array.isArray` alone is 5 tags). Only fall back to
    // splitting the chain apart (below) when the combined check itself
    // doesn't resolve — jsonTagCheck's own `&&` case already returns
    // `undefined` there because the two sides check DIFFERENT subjects
    // (`same()` fails), which is exactly `containsValue`'s own idiom
    // (`typeof value === "string" && typeof needle === "string"`).
    const whole = jsonTagCheck(n, ctx)
    if (whole !== undefined && whole.tags.size === 1 && whole.v.kind === "Identifier") {
      found.push({ name: whole.v.text ?? "", tag: [...whole.tags][0] })
      return
    }
    if (n.kind === "BinaryExpression") {
      const c = kids(n)
      const opTok = c.find((x) => BINOP_TOKENS[x.kind] !== undefined)
      if (opTok !== undefined && BINOP_TOKENS[opTok.kind] === "&&") {
        walk(c[0])
        walk(c[c.length - 1])
        return
      }
    }
  }
  walk(node)
  return found
}

/** SUB-R-160: which of a function's OWN `unknown`-typed parameters its body
 * actually narrows via `jsonTagCheck` (a `typeof`/`Array.isArray`/`===
 * null` check whose subject is exactly that bare parameter identifier) —
 * upgrading only those from the default opaque `Unknown` to the real `Json`
 * domain. A pure `unknown` passthrough (qadi's own `hasCustom` idiom) never
 * matches this and stays `Unknown`, preserving its genuinely-unconstrained
 * meaning (an opaque payload could be ANY value, not just JSON-shaped) —
 * the same "verified-narrow over generalized-risky" discipline the rest of
 * this file follows. A whole-tree walk (not just top-level statements),
 * since the narrowing check can sit inside a nested `if`/`return`. */
function detectJsonNarrowedParams(bodyNode: JNode, paramNames: ReadonlySet<string>, ctx: Ctx): Set<string> {
  const found = new Set<string>()
  function walk(n: JNode): void {
    const r = jsonTagCheck(n, ctx)
    if (r !== undefined && r.v.kind === "Identifier" && paramNames.has(r.v.text ?? "")) found.add(r.v.text ?? "")
    for (const c of kids(n)) walk(c)
  }
  walk(bodyNode)
  return found
}

/** SUB-R-160 addendum (CCR-EL-064): a param `detectJsonNarrowedParams`
 * itself doesn't narrow, but that the body passes VERBATIM (a bare
 * identifier argument, not a derived expression) — by exact position — to
 * an ALREADY-extracted same-module function whose own parameter at that
 * position is already `Json`-typed. Real qadi's own `exceedsJsonDepth`
 * (a thin, non-narrowing wrapper calling `exceedsJsonDepthRec(root, …)`)
 * idiom: `root` itself is never inspected, but the callee's signature soundly
 * REQUIRES `Json`, so leaving `root` at `Unknown` would be a genuine Lean
 * type mismatch, not merely a missed extraction. Deliberately narrower than
 * the "propagate through helper calls" heuristic CCR-EL-062 tried and
 * reverted: that one INFERRED narrowing from what a callee's body DOES
 * (risky — a callee might use its param in a way that doesn't actually
 * imply the caller's own argument is JSON-shaped, exactly what broke
 * `fieldsKey`); this one only ever matches an EXACT verbatim identifier
 * passthrough into a parameter position ALREADY independently proven
 * `Json` by the callee's own direct narrowing — never a guess. */
function detectJsonPassthroughParams(bodyNode: JNode, paramNames: ReadonlySet<string>, fns: ReadonlyArray<ElirFn>, ctx: Ctx): Set<string> {
  const found = new Set<string>()
  const isJson = (t: ElirType): boolean => (t.k === "opt" ? t.t : t).k === "name" && (t.k === "opt" ? t.t : t).name === "Json"
  function walk(n: JNode): void {
    if (n.kind === "CallExpression") {
      const c = kids(n)
      const callee = c[0]
      if (callee?.kind === "Identifier") {
        const callee_ = fns.find((f) => f.name === callee.text)
        if (callee_ !== undefined) {
          const args = c.slice(1)
          args.forEach((a, i) => {
            const param = callee_.params[i]
            if (a.kind === "Identifier" && paramNames.has(a.text ?? "") && param !== undefined && isJson(param.type)) {
              found.add(a.text ?? "")
            }
          })
        }
      }
    }
    for (const c of kids(n)) walk(c)
  }
  walk(bodyNode)
  return found
}

/** SUB-R-171 (CCR-EL-065): whether `bodyNode` contains a direct
 * self-recursive call to `fnName` anywhere — a bare structural check (any
 * `CallExpression` whose callee `Identifier` is exactly `fnName`), used
 * ONLY to gate the return-type upgrade below, narrowly, to a function that
 * is DEMONSTRABLY self-recursive (never a plain non-recursive helper). */
function bodyIsSelfRecursive(bodyNode: JNode, fnName: string): boolean {
  function walk(n: JNode): boolean {
    if (n.kind === "CallExpression") {
      const callee = kids(n)[0]
      if (callee?.kind === "Identifier" && callee.text === fnName) return true
    }
    return kids(n).some(walk)
  }
  return walk(bodyNode)
}

/** CCR-EL-066 (E012, "generic type machinery" — the schema-alias slice):
 * whether `expr`'s own builder-pattern chain (`Schema.String.check(…).pipe(…)`,
 * `Schema.String.pipe(…)`, etc.) bottoms out at `Schema.String` — walking
 * DOWN through nested `CallExpression`/`PropertyAccessExpression` receivers,
 * not by matching source text, so any chain of `.pipe`/`.check`/… hops
 * still resolves correctly regardless of how many are stacked. */
function schemaChainIsString(expr: JNode): boolean {
  if (expr.kind === "PropertyAccessExpression") {
    const k = kids(expr)
    const obj = k[0]
    const prop = k[k.length - 1]?.text
    if (obj?.kind === "Identifier" && obj.text === "Schema" && prop === "String") return true
    return obj !== undefined && schemaChainIsString(obj)
  }
  if (expr.kind === "CallExpression") {
    const callee = kids(expr)[0]
    return callee !== undefined && schemaChainIsString(callee)
  }
  return false
}

/** CCR-EL-066: whether `init` (a top-level const's OWN initializer
 * expression) ultimately builds a STRING-shaped Effect `Schema` —
 * `Schema.Literals([… all string literals …])` directly, a
 * `Schema.String`-rooted builder chain directly, or (one hop only) a call
 * to ANOTHER same-module const arrow function whose OWN body is one of
 * those two shapes (qadi's own `segmentBrand` helper idiom, Policy.ts:
 * `const segmentBrand = (tag) => Schema.String.check(…).pipe(Schema.brand(tag))`,
 * then `export const RoleName = segmentBrand("RoleName")`). */
function isStringSchemaExpr(init: JNode, ctx: Ctx): boolean {
  if (init.kind === "CallExpression") {
    const callee = kids(init)[0]
    const args = kids(init).slice(1)
    // `Schema.Literals([...string literals...])`
    if (
      callee?.kind === "PropertyAccessExpression" &&
      kids(callee)[0]?.kind === "Identifier" && kids(callee)[0].text === "Schema" &&
      kids(callee)[kids(callee).length - 1]?.text === "Literals" &&
      args[0]?.kind === "ArrayLiteralExpression" &&
      kids(args[0]).every((el) => el.kind === "StringLiteral")
    ) {
      return true
    }
    if (schemaChainIsString(init)) return true
    // one hop through a same-module helper call, e.g. `segmentBrand("RoleName")`
    if (callee?.kind === "Identifier") {
      const helperInit = topLevelConstInit(callee.text ?? "", ctx)
      if (helperInit?.kind === "ArrowFunction") {
        const arrowKids = kids(helperInit)
        const gtIdx = arrowKids.findIndex((c) => c.kind === "EqualsGreaterThanToken")
        const body = gtIdx >= 0 ? arrowKids[gtIdx + 1] : undefined
        if (body !== undefined && schemaChainIsString(body)) return true
      }
    }
    return false
  }
  return schemaChainIsString(init)
}

/** CCR-EL-066: whether the same-module top-level `const <name> = …` is a
 * string-shaped Schema (see `isStringSchemaExpr`) — used ONLY to decide a
 * `typeof X.Type` type-alias's widening (below), never to decide whether
 * `X` ITSELF, as a value, extracts (a `Schema.*` call is still E043 as a
 * value declaration on its own; SUB-R-174 below is the one that lets a
 * `Schema.Literals`/`Schema.String`-shaped const skip that entirely, since
 * it exists ONLY to back a type alias, never to be used as a runtime
 * value the pilot's verified subset actually calls). */
function isStringSchemaConst(name: string, ctx: Ctx): boolean {
  const init = topLevelConstInit(name, ctx)
  return init !== undefined && isStringSchemaExpr(init, ctx)
}

/** CCR-EL-080 (E012/E044 cross-module schema-const slice): a cache of
 * every foreign file this process has parsed, keyed by resolved absolute
 * path — a real qadi census re-derives the SAME handful of imported
 * schema-const modules (Identity.ts, above all) across every one of the
 * ~40 files that import from them, so caching avoids re-parsing one file
 * dozens of times. */
const foreignFileCache = new Map<string, ParsedFile>()

/** CCR-EL-080: `name`'s own import specifier in `ctx.file`, if any —
 * `{ name } from "./Mod.ts"` (a relative specifier only; a bare package
 * import like `"effect/Schema"` never names a same-repo schema const this
 * dialect could resolve, so it's not tracked). */
function importSourceOf(name: string, ctx: Ctx): string | undefined {
  for (const statement of kids(ctx.file.root)) {
    if (statement.kind !== "ImportDeclaration") continue
    const sk = kids(statement)
    const clause = sk.find((c) => c.kind === "ImportClause")
    const pathNode = sk.find((c) => c.kind === "StringLiteral")
    const specifier = pathNode?.text
    if (clause === undefined || specifier === undefined || !specifier.startsWith(".")) continue
    const named = kids(clause).find((c) => c.kind === "NamedImports")
    if (named === undefined) continue
    const hit = kids(named).some((spec) => spec.kind === "ImportSpecifier" && firstOfKind(spec, "Identifier")?.text === name)
    if (hit) return specifier
  }
  return undefined
}

/** CCR-EL-080: `name`'s own top-level `const` initializer, resolved
 * through ONE hop of a relative import if `name` isn't declared in
 * `ctx.file` itself — qadi's own `SubjectIdSchema`/`ResourceIdSchema`
 * idiom (Identity.ts, imported into `Errors.ts`/`AuthSubject.ts`/…).
 * Builds a "foreign" `Ctx` that only ever gets read through `.file` (every
 * function this feeds — `isStringSchemaExpr`/`topLevelConstInit` — never
 * touches anything else on `Ctx`), reusing the CURRENT ctx's other fields
 * since they're inert for this purpose. Deliberately ONE hop only — a
 * same-module reference already covers zero hops; a re-exported name
 * needing two is not (yet) evidenced by real qadi and stays refused
 * rather than walking an unbounded import chain. */
function isStringSchemaConstAcrossImport(name: string, ctx: Ctx): boolean {
  if (isStringSchemaConst(name, ctx)) return true
  const specifier = importSourceOf(name, ctx)
  if (specifier === undefined) return false
  const resolved = resolvePath(dirname(ctx.filePath), specifier)
  let foreignFile = foreignFileCache.get(resolved)
  if (foreignFile === undefined) {
    try {
      foreignFile = parseFixture(resolved)
    } catch {
      return false
    }
    foreignFileCache.set(resolved, foreignFile)
  }
  return isStringSchemaConst(name, { ...ctx, file: foreignFile, filePath: resolved })
}

/** CCR-EL-083 (E012, cross-module template-literal-type-alias slice): the
 * BODY of `name`'s own top-level `TypeAliasDeclaration` in `file`, if any —
 * `firstOfKind` only checks DIRECT children, so this correctly finds the
 * alias's own name `Identifier` (always a direct child, before any
 * `TypeParameter` siblings whose OWN nested identifiers would otherwise be
 * mistaken for it). */
function typeAliasNamed(name: string, file: ParsedFile): JNode | undefined {
  for (const statement of kids(file.root)) {
    if (statement.kind !== "TypeAliasDeclaration") continue
    if (firstOfKind(statement, "Identifier")?.text === name) return lastChild(statement)
  }
  return undefined
}

/** CCR-EL-083 (E012): whether `name` is a `TemplateLiteralType` alias
 * (qadi's own `PermissionKey<TResource, TAction> = \`${TResource}:${TAction}\``
 * idiom, Permission.ts) — a template literal type is ALWAYS a plain runtime
 * string, unconditionally, whatever its own type parameters resolve to
 * (the SAME "erase generics that don't affect runtime shape" reasoning
 * `Readonly<T>`/brand-intersection widening already use) — sound to widen
 * to `String` without resolving those parameters at all. */
function isTemplateLiteralAliasAcrossImport(name: string, ctx: Ctx): boolean {
  if (typeAliasNamed(name, ctx.file)?.kind === "TemplateLiteralType") return true
  const specifier = importSourceOf(name, ctx)
  if (specifier === undefined) return false
  const resolved = resolvePath(dirname(ctx.filePath), specifier)
  let foreignFile = foreignFileCache.get(resolved)
  if (foreignFile === undefined) {
    try {
      foreignFile = parseFixture(resolved)
    } catch {
      return false
    }
    foreignFileCache.set(resolved, foreignFile)
  }
  return typeAliasNamed(name, foreignFile)?.kind === "TemplateLiteralType"
}

/** CCR-EL-067 (E012, generic-type-machinery / Struct-alias slice): whether
 * `init` is a `Schema.Struct({...})` call — the field-record analog of
 * `isStringSchemaExpr`'s scalar-schema recognition, used by
 * `structSchemaFields` below. */
function isStructSchemaExpr(init: JNode): init is JNode & { kind: "CallExpression" } {
  if (init.kind !== "CallExpression") return false
  const callee = kids(init)[0]
  return (
    callee?.kind === "PropertyAccessExpression" &&
    kids(callee)[0]?.kind === "Identifier" && kids(callee)[0].text === "Schema" &&
    kids(callee)[kids(callee).length - 1]?.text === "Struct"
  )
}

/** CCR-EL-067: maps a single `Schema.Struct({...})` FIELD's own schema
 * expression to an `ElirType` — `Schema.String`/`Schema.Boolean`/
 * `Schema.Number` map to the obvious scalar; `Schema.optional(inner)` wraps
 * the inner mapping in `Option`; a `Schema.String`-rooted builder chain
 * (branded/refined strings, qadi's own `Signature.signerId` idiom) maps to
 * `String` via `schemaChainIsString`; `Schema.Unknown` and
 * `Schema.Record(Schema.String, Schema.Unknown)` (an open, string-keyed,
 * never-further-inspected attribute bag, qadi's own `Obligation.attributes`
 * idiom) both map to the CCR-EL-061 opaque `Unknown` axiom — the same
 * "never claim structure this dialect can't verify" reasoning `hasCustom`'s
 * `params?: unknown` already established. Any other shape (a nested
 * `Schema.Struct`/`Schema.Union`, an array schema, …) returns `undefined`
 * — refused, not guessed. */
function schemaFieldType(expr: JNode, ctx: Ctx): ElirType | undefined {
  if (expr.kind === "PropertyAccessExpression") {
    const k = kids(expr)
    const obj = k[0]
    const prop = k[k.length - 1]?.text
    if (obj?.kind === "Identifier" && obj.text === "Schema") {
      if (prop === "String") return { k: "name", name: "String" }
      if (prop === "Boolean") return { k: "name", name: "Bool" }
      if (prop === "Number") return { k: "name", name: "Nat" }
      if (prop === "Unknown") return { k: "name", name: "Unknown" }
    }
  }
  // CCR-EL-080 (E012/E044): a field naming a same-module OR (one hop)
  // imported string-shaped schema const DIRECTLY — qadi's own
  // `subjectId: SubjectIdSchema` idiom (Errors.ts, importing from
  // Identity.ts), as opposed to `isStringSchemaExpr`'s own "one hop
  // through a same-module helper CALL" (`segmentBrand("SubjectId")`).
  if (expr.kind === "Identifier" && isStringSchemaConstAcrossImport(expr.text ?? "", ctx)) {
    return { k: "name", name: "String" }
  }
  if (expr.kind === "CallExpression") {
    const callee = kids(expr)[0]
    const args = kids(expr).slice(1)
    if (
      callee?.kind === "PropertyAccessExpression" &&
      kids(callee)[0]?.kind === "Identifier" && kids(callee)[0].text === "Schema" &&
      kids(callee)[kids(callee).length - 1]?.text === "optional" &&
      args[0] !== undefined
    ) {
      const inner = schemaFieldType(args[0], ctx)
      return inner === undefined ? undefined : { k: "opt", t: inner }
    }
    // CCR-EL-080: `Schema.Array(inner)` — a field-level array schema,
    // qadi's own `UndischargedObligation.obligationIds: Schema.Array(
    // Schema.String)` idiom (Errors.ts). Mirrors `Schema.optional`'s own
    // one-hop inner-type recursion.
    if (
      callee?.kind === "PropertyAccessExpression" &&
      kids(callee)[0]?.kind === "Identifier" && kids(callee)[0].text === "Schema" &&
      kids(callee)[kids(callee).length - 1]?.text === "Array" &&
      args[0] !== undefined
    ) {
      const inner = schemaFieldType(args[0], ctx)
      return inner === undefined ? undefined : { k: "arr", t: inner }
    }
    if (
      callee?.kind === "PropertyAccessExpression" &&
      kids(callee)[0]?.kind === "Identifier" && kids(callee)[0].text === "Schema" &&
      (kids(callee)[kids(callee).length - 1]?.text === "Record" || kids(callee)[kids(callee).length - 1]?.text === "Defect")
    ) {
      // CCR-EL-080: `Schema.Defect()` — an arbitrary caught exception/
      // defect value, qadi's own `Schema.TaggedError` `cause` field idiom
      // (Errors.ts). Opaque and never-further-inspected, the SAME
      // reasoning `Schema.Record(Schema.String, Schema.Unknown)` already
      // established for the CCR-EL-061 `Unknown` axiom.
      return { k: "name", name: "Unknown" }
    }
    // covers a direct Schema.String-rooted chain AND one hop through a
    // same-module helper call (qadi's own `segmentBrand("SubjectId")`
    // field-level idiom, Signature.ts's `signerId`).
    if (isStringSchemaExpr(expr, ctx)) return { k: "name", name: "String" }
    return undefined
  }
  return undefined
}

/** CCR-EL-067: the same-module top-level `const <name> = Schema.Struct({…})`'s
 * OWN fields, mapped via `schemaFieldType` — `undefined` if `name` isn't
 * such a const, OR if ANY field's schema doesn't resolve (a partial
 * interface would silently misrepresent the real shape; the whole alias
 * refuses instead, E012, exactly like every other narrow-verified rule in
 * this file). */
function structSchemaFields(name: string, ctx: Ctx): ReadonlyArray<ElirParam> | undefined {
  const init = topLevelConstInit(name, ctx)
  if (init === undefined || !isStructSchemaExpr(init)) return undefined
  const arg = kids(init).slice(1)[0]
  return schemaObjectFields(arg, ctx)
}

/** Shared by `structSchemaFields` and `taggedStructVariant` (CCR-EL-068):
 * an `ObjectLiteralExpression`'s OWN properties, each mapped via
 * `schemaFieldType` — `undefined` if `arg` isn't an object literal, OR if
 * ANY field's schema doesn't resolve (refuses the WHOLE thing rather than
 * registering a partial shape, the same posture every other rule here
 * takes). An empty `{}` is a legal zero-field result (a nullary
 * `Schema.TaggedStruct` variant, qadi's own `SubjectIdRef`/`ActionRef`
 * idiom, Matcher.ts). */
function schemaObjectFields(arg: JNode | undefined, ctx: Ctx): ElirParam[] | undefined {
  if (arg?.kind !== "ObjectLiteralExpression") return undefined
  const fields: ElirParam[] = []
  for (const prop of kids(arg)) {
    if (prop.kind !== "PropertyAssignment") return undefined
    const fieldName = firstOfKind(prop, "Identifier")?.text
    const fieldExpr = lastChild(prop)
    if (fieldName === undefined || fieldExpr === undefined) return undefined
    const fieldType = schemaFieldType(fieldExpr, ctx)
    if (fieldType === undefined) return undefined
    fields.push({ name: fieldName, type: fieldType })
  }
  return fields
}

/** The initializer expression of a same-module top-level `const <name> =
 * …`, or `undefined` if there is none. */
function topLevelConstInit(name: string, ctx: Ctx): JNode | undefined {
  for (const s of kids(ctx.file.root)) {
    if (s.kind !== "VariableStatement") continue
    const list = firstOfKind(s, "VariableDeclarationList")
    const decl = list === undefined ? undefined : firstOfKind(list, "VariableDeclaration")
    if (decl === undefined) continue
    const declKids = kids(decl)
    if (declKids[0]?.kind === "Identifier" && declKids[0].text === name) return lastChild(decl)
  }
  return undefined
}

/** CCR-EL-068 (E012, generic-type-machinery / Schema.Union slice): whether
 * `init` is a `Schema.TaggedStruct("Tag", {…})` call — qadi's own ValueRef
 * variant idiom (Matcher.ts). */
function isTaggedStructExpr(init: JNode): init is JNode & { kind: "CallExpression" } {
  if (init.kind !== "CallExpression") return false
  const callee = kids(init)[0]
  return (
    callee?.kind === "PropertyAccessExpression" &&
    kids(callee)[0]?.kind === "Identifier" && kids(callee)[0].text === "Schema" &&
    kids(callee)[kids(callee).length - 1]?.text === "TaggedStruct"
  )
}

/** CCR-EL-068: a `Schema.TaggedStruct("Tag", {…})` call's own tag literal
 * and OWN fields (mapped via `schemaFieldType`, `schemaObjectFields`) —
 * `undefined` if `init` isn't that shape, the tag isn't a plain string
 * literal, or any field doesn't resolve. */
function taggedStructVariant(init: JNode, ctx: Ctx): { tag: string; fields: ReadonlyArray<ElirParam> } | undefined {
  if (!isTaggedStructExpr(init)) return undefined
  const args = kids(init).slice(1)
  const tagNode = args[0]
  if (tagNode?.kind !== "StringLiteral") return undefined
  const fields = schemaObjectFields(args[1], ctx)
  if (fields === undefined) return undefined
  return { tag: tagNode.text ?? "", fields }
}

/** CCR-EL-068: whether `init` is a `Schema.Union([…])` call — qadi's own
 * `ValueRef` idiom. */
function isSchemaUnionExpr(init: JNode): init is JNode & { kind: "CallExpression" } {
  if (init.kind !== "CallExpression") return false
  const callee = kids(init)[0]
  return (
    callee?.kind === "PropertyAccessExpression" &&
    kids(callee)[0]?.kind === "Identifier" && kids(callee)[0].text === "Schema" &&
    kids(callee)[kids(callee).length - 1]?.text === "Union"
  )
}

/** CCR-EL-068: the same-module top-level `const <name> = Schema.Union([…])`'s
 * OWN variants — every array element must be a bare Identifier referencing
 * ANOTHER same-module top-level `Schema.TaggedStruct("Tag", {…})` const
 * (qadi's own idiom: the variants are always separate named consts, never
 * inlined into the array). `undefined` if `name` isn't such a const, OR if
 * ANY element doesn't resolve, OR if two variants share a tag — refuses the
 * WHOLE alias rather than a partial union, same posture as every other rule
 * here. */
function unionVariants(name: string, ctx: Ctx): ReadonlyArray<{ tag: string; fields: ReadonlyArray<ElirParam> }> | undefined {
  const init = topLevelConstInit(name, ctx)
  if (init === undefined || !isSchemaUnionExpr(init)) return undefined
  const arrArg = kids(init).slice(1)[0]
  if (arrArg?.kind !== "ArrayLiteralExpression") return undefined
  const variants: Array<{ tag: string; fields: ReadonlyArray<ElirParam> }> = []
  const seen = new Set<string>()
  for (const el of kids(arrArg)) {
    if (el.kind !== "Identifier") return undefined
    const elInit = topLevelConstInit(el.text ?? "", ctx)
    const variant = elInit === undefined ? undefined : taggedStructVariant(elInit, ctx)
    if (variant === undefined || seen.has(variant.tag)) return undefined
    seen.add(variant.tag)
    variants.push(variant)
  }
  return variants.length > 0 ? variants : undefined
}

/** CCR-EL-068 (SUB-R-176/177): structural recognition of `x._tag ===
 * "Tag"` (either operand order) where `"Tag"` names a variant of a KNOWN
 * same-module union — qadi's own `ValueRef` tag-dispatch idiom (a curated
 * if/else-if reformulation of `Match.type<ValueRef>().pipe(Match.tag(…))`,
 * which this dialect doesn't parse; same semantics, different surface
 * syntax, the same "curated reformulation" precedent CCR-EL-064/065 already
 * established). Returns the checked subject NODE (`x`), the union it
 * belongs to, and the tag — single-tag equality only, no `&&`/`!`
 * composition (unlike `jsonTagCheck`'s typeof-based set algebra, a union
 * tag is one exact string, never a composable set). */
function unionTagCheck(node: JNode, ctx: Ctx): { v: JNode; union: string; tag: string } | undefined {
  if (node.kind !== "BinaryExpression") return undefined
  const c = kids(node)
  const opTok = c.find((x) => BINOP_TOKENS[x.kind] !== undefined)
  if (opTok === undefined || BINOP_TOKENS[opTok.kind] !== "===") return undefined
  const left = c[0]
  const right = c[c.length - 1]
  const pair =
    left?.kind === "PropertyAccessExpression" && right?.kind === "StringLiteral" ? { subj: left, tagNode: right } :
    right?.kind === "PropertyAccessExpression" && left?.kind === "StringLiteral" ? { subj: right, tagNode: left } :
    undefined
  if (pair === undefined) return undefined
  const subjKids = kids(pair.subj)
  const fieldName = subjKids[subjKids.length - 1]?.text
  if (fieldName !== "_tag") return undefined
  const subject = subjKids[0]
  const tag = pair.tagNode.text ?? ""
  if (subject === undefined) return undefined
  const union = ctx.unions.find((u) => u.variants.some((v) => v.tag === tag))
  if (union === undefined) return undefined
  return { v: subject, union: union.name, tag }
}

/** CCR-EL-072 (E033, `switch` statement support): strips qadi's own
 * "TypeScript exhaustiveness check" idiom from a `default:` clause's own
 * body — `const name: never = <expr>; void name; …rest` (Matcher.ts's
 * `resolveRef`: `const exhaustive: never = ref; void exhaustive; return
 * undefined;`) — a compile-time-only assertion (a new `ValueRef` tag
 * fails TYPE-CHECKING here, nothing runtime) with no lowering of its own;
 * dropped rather than refused, the same "carries no runtime behavior"
 * reasoning SUB-R-174's schema-const wiring skip already established.
 * Only the EXACT two-statement `const _: never = _; void _;` prefix is
 * recognized — anything else in a default clause is extracted normally. */
function stripNeverExhaustivenessIdiom(bodyNodes: ReadonlyArray<JNode>): ReadonlyArray<JNode> {
  const first = bodyNodes[0]
  const second = bodyNodes[1]
  if (first === undefined || first.kind !== "VariableStatement" || second === undefined || second.kind !== "ExpressionStatement") {
    return bodyNodes
  }
  const list = firstOfKind(first, "VariableDeclarationList")
  const decl = list === undefined ? undefined : firstOfKind(list, "VariableDeclaration")
  const declKids = decl === undefined ? [] : kids(decl)
  const isNeverConst = declKids.some((c) => c.kind === "NeverKeyword")
  const voidExpr = firstOfKind(second, "VoidExpression")
  if (!isNeverConst || voidExpr === undefined) return bodyNodes
  return bodyNodes.slice(2)
}

/** CCR-EL-069 (E011, "hand-written discriminated union" front door): a
 * type alias whose OWN value is a union of INLINE `TypeLiteral` members,
 * each with a `_tag: "..."` string-literal `PropertySignature` as its OWN
 * first member — qadi's own `Matcher`/`Policy`/`Predicate`/`TraceDiff`
 * idiom: `export type Matcher = | { readonly _tag: "Eq"; readonly ref:
 * ValueRef } | …;`, hand-written directly (NOT derived from a
 * `Schema.Union` via `typeof X.Type` — SUB-R-176's own front door; the two
 * are independent — a hand-written type asserted against a SEPARATE
 * `Schema.TaggedStruct`-backed value, real qadi's own idiom, needs only
 * this one, the `Schema.*` value staying wiring per SUB-R-174).
 * Self-recursive fields (a member referencing the alias's OWN name,
 * directly or through `ReadonlyArray<Name>`) resolve via plain `typeOf`,
 * which never validates a referenced name's existence — the same reason a
 * same-module interface field can already reference its own enclosing
 * interface. `undefined` when `typeNode` isn't this shape at all (a
 * DIFFERENT unsupported union — the caller falls through to E011); a
 * field's own type failing to resolve is NOT swallowed here — `typeOf`'s
 * own `ExtractError` propagates so the diagnostic names the real
 * unsupported shape, the same "refuse narrowly, never guess" posture every
 * other rule in this file takes. */
function inlineTaggedUnionVariants(typeNode: JNode, ctx: Ctx): ReadonlyArray<ElirUnionVariant> | undefined {
  if (typeNode.kind !== "UnionType") return undefined
  const members = kids(typeNode)
  if (members.length === 0 || !members.every((m) => m.kind === "TypeLiteral")) return undefined
  const variants: ElirUnionVariant[] = []
  const seen = new Set<string>()
  for (const member of members) {
    const props = kids(member).filter((p) => p.kind === "PropertySignature")
    const variant = tagFirstMemberVariant(props, ctx)
    if (variant === undefined || seen.has(variant.tag)) return undefined
    seen.add(variant.tag)
    variants.push(variant)
  }
  return variants
}

/** Shared by `inlineTaggedUnionVariants` (a union member's own
 * `PropertySignature` list) and `interfaceTaggedVariant` (CCR-EL-073, an
 * `InterfaceDeclaration`'s own member list): whether `props`' FIRST entry is
 * `_tag: "<Literal>"` and every remaining entry's own type resolves via
 * `typeOf` — the same "first-property tag, `undefined` on any structural or
 * field-level mismatch" contract `inlineTaggedUnionVariants` already
 * documents, factored out so a same-module tagged INTERFACE (not just an
 * inline `TypeLiteral` union member) can be read the identical way. */
function tagFirstMemberVariant(props: ReadonlyArray<JNode>, ctx: Ctx): ElirUnionVariant | undefined {
  const first = props[0]
  if (first === undefined) return undefined
  const firstName = firstOfKind(first, "Identifier")?.text
  const firstTypeNode = kids(first).find((c) => c.kind === "LiteralType")
  const tagLit = firstTypeNode === undefined ? undefined : firstOfKind(firstTypeNode, "StringLiteral")
  if (firstName !== "_tag" || tagLit === undefined) return undefined
  const fields = propSignatureFields(props.slice(1), ctx)
  if (fields === undefined) return undefined
  return { tag: tagLit.text ?? "", fields }
}

/** Shared by `tagFirstMemberVariant` and `classTaggedDataDeclOf`
 * (CCR-EL-073): a list of `PropertySignature` nodes' own (name, type)
 * pairs, each type mapped via `typeOf` and wrapped in `Option` when marked
 * `?` — `undefined` if any entry isn't a plain typed `PropertySignature`. */
function propSignatureFields(props: ReadonlyArray<JNode>, ctx: Ctx): ElirParam[] | undefined {
  const fields: ElirParam[] = []
  for (const p of props) {
    if (p.kind !== "PropertySignature") return undefined
    const fName = firstOfKind(p, "Identifier")?.text
    const fTypeNode = kids(p).find((c) => TYPE_KINDS.includes(c.kind))
    if (fName === undefined || fTypeNode === undefined) return undefined
    let fType = typeOf(fTypeNode, ctx)
    const optional = kids(p).some((c) => c.kind === "QuestionToken")
    if (optional && fType.k !== "opt") fType = { k: "opt", t: fType }
    fields.push({ name: fName, type: fType })
  }
  return fields
}

/** CCR-EL-073 (E011 named-member-union / E044 class-tagged-data slice): a
 * same-module `_tag`-discriminated declaration's own (tag, fields) —
 * `undefined` when `name` names neither. Two source shapes:
 *
 * - `export interface X { readonly _tag: "X"; …fields }` — read directly via
 *   `tagFirstMemberVariant` over the interface's OWN declared members (no
 *   heritage/`extends` support here — a tagged interface with a base type is
 *   out of scope until real qadi shows one).
 * - `export class X extends Schema.TaggedError<X>()("Tag", {…}) {}` /
 *   `Schema.TaggedClass<X>()("Tag", {…})` / `Data.TaggedError("Tag")<{…}>` /
 *   `Data.TaggedClass("Tag")<{…}>` — read via `classTaggedDataDeclOf`.
 *
 * This is what lets a NAMED union member (as opposed to SUB-R-179's inline
 * `TypeLiteral` member) resolve to a real variant — qadi's own
 * `EvaluationError`/`QadiError`/`Decision`/`SinkRecord` idiom, where each
 * member is a separately-declared tagged interface or tagged-data class. */
function taggedDeclVariant(name: string, ctx: Ctx): ElirUnionVariant | undefined {
  for (const statement of kids(ctx.file.root)) {
    if (statement.kind === "InterfaceDeclaration") {
      const nameNode = firstOfKind(statement, "Identifier")
      if (nameNode?.text !== name) continue
      if (kids(statement).some((c) => c.kind === "HeritageClause")) return undefined
      const props = kids(statement).filter((m) => m.kind === "PropertySignature")
      return tagFirstMemberVariant(props, ctx)
    }
    if (statement.kind === "ClassDeclaration") {
      const nameNode = firstOfKind(statement, "Identifier")
      if (nameNode?.text !== name) continue
      const decl = classTaggedDataDeclOf(statement, ctx)
      return decl === undefined ? undefined : { tag: decl.tag, fields: decl.fields }
    }
  }
  return undefined
}

/** CCR-EL-073: whether `typeNode` is a union of same-module NAMED
 * `_tag`-discriminated declarations (`taggedDeclVariant`) and/or references
 * to an EARLIER same-module union alias (flattened in, source-order —
 * `unionsSoFar` is exactly the `unions` array as built up to this point in
 * the module, the same source-order convention `interface X extends Y`
 * already relies on). `undefined` for any other shape — a mixed union with
 * even one non-tagged, non-union member refuses via the caller's own E011,
 * never partially registered. */
function namedTaggedUnionVariants(
  typeNode: JNode,
  ctx: Ctx,
  unionsSoFar: ReadonlyArray<ElirUnion>,
): ReadonlyArray<ElirUnionVariant> | undefined {
  if (typeNode.kind !== "UnionType") return undefined
  const members = kids(typeNode)
  if (members.length === 0 || !members.every((m) => m.kind === "TypeReference" && kids(m).length === 1)) {
    return undefined
  }
  const variants: ElirUnionVariant[] = []
  const seen = new Set<string>()
  for (const member of members) {
    const name = firstOfKind(member, "Identifier")?.text
    if (name === undefined) return undefined
    const priorUnion = unionsSoFar.find((u) => u.name === name)
    const memberVariants = priorUnion !== undefined ? priorUnion.variants : (() => {
      const v = taggedDeclVariant(name, ctx)
      return v === undefined ? undefined : [v]
    })()
    if (memberVariants === undefined) return undefined
    for (const v of memberVariants) {
      if (seen.has(v.tag)) return undefined
      seen.add(v.tag)
      variants.push(v)
    }
  }
  return variants
}

/** SUB-R-171 addendum: whether `bodyNode` calls an ALREADY-extracted
 * same-module function whose own return type is already `Json`/`Option
 * Json` — `getByPath`'s own non-recursive wrapper around `getByPathAt`
 * (CCR-EL-065). The same "verbatim passthrough into an already-established
 * Json position" reasoning SUB-R-166 already applies to parameters,
 * applied here to a call appearing anywhere in the body instead. */
function bodyCallsJsonReturningFn(bodyNode: JNode, fns: ReadonlyArray<ElirFn>): boolean {
  const isJson = (t: ElirType): boolean => (t.k === "opt" ? t.t : t).k === "name" && (t.k === "opt" ? t.t : t).name === "Json"
  function walk(n: JNode): boolean {
    if (n.kind === "CallExpression") {
      const callee = kids(n)[0]
      if (callee?.kind === "Identifier") {
        const target = fns.find((f) => f.name === callee.text)
        if (target !== undefined && isJson(target.ret)) return true
      }
    }
    return kids(n).some(walk)
  }
  return walk(bodyNode)
}

/** Rewrites a parameter's `Unknown` type (bare or `Option`-wrapped) to
 * `Json` — SUB-R-160's other half, applied only to the names
 * `detectJsonNarrowedParams` found. */
function jsonRetype(t: ElirType): ElirType {
  if (t.k === "opt") return { k: "opt", t: jsonRetype(t.t) }
  if (t.k === "name" && t.name === "Unknown") return { k: "name", name: "Json" }
  return t
}

/** SUB-R-206 (CCR-EL-089): whether `bodyExpr` is exactly `<paramName> ===
 * <other>` (or `<other> === <paramName>`) — a `.some()` callback body
 * structurally IDENTICAL to `setHas`'s own `.has()` shape (real qadi's own
 * `seen.has(role)`-as-a-functional-list idiom). Returns `undefined` for
 * anything else — a compound predicate, a different comparison operator,
 * or a comparison not involving the bound param at all — which falls
 * through to the ordinary `some` node. */
function someAsSetHas(bodyExpr: JNode, paramName: string, list: ElirExpr, ctx: Ctx): ElirExpr | undefined {
  if (bodyExpr.kind !== "BinaryExpression") return undefined
  const bkids = kids(bodyExpr)
  if (!bkids.some((c) => c.kind === "EqualsEqualsEqualsToken")) return undefined
  const operands = bkids.filter((c) => c.kind !== "EqualsEqualsEqualsToken")
  if (operands.length !== 2) return undefined
  const [a, b] = operands
  if (a === undefined || b === undefined) return undefined
  if (a.kind === "Identifier" && a.text === paramName) return { k: "setHas", set: list, elem: expr(b, ctx) }
  if (b.kind === "Identifier" && b.text === paramName) return { k: "setHas", set: list, elem: expr(a, ctx) }
  return undefined
}

/** SUB-R-206 (CCR-EL-089): whether a `.reduce(reducerNode, initNode)` call
 * on `receiverNode` matches real qadi's own `Role.ts`
 * `permissionProvenance` sequential-fold-with-backtrack idiom (a curated
 * reformulation) — narrowly gated, in order:
 *
 * 1. `receiverNode` is `<X>.<field>` where `<X>` is an identifier whose
 *    same-module interface type is already tracked (`ctx.paramIfaces`,
 *    populated per top-level function — SUB-R-194), and `<field>` is that
 *    SAME interface's own self-referential `ReadonlyArray<Self>` field —
 *    exactly `detectListRecursion`'s own gate (src/emitLean.ts), applied
 *    here at extraction time instead.
 * 2. `reducerNode` is a 2-parameter arrow function with a BLOCK body (not
 *    a single expression — every OTHER higher-order-function recognizer in
 *    this file requires a single expression; the block's own statements
 *    route through the already-generic `stmts()`, the SAME function used
 *    for whole function bodies).
 * 3. `initNode` is an object literal with at least two fields (an
 *    accumulator STARTING as a record, never a bare number/string) — this,
 *    combined with gate 1's receiver requirement, is already enough to
 *    leave `fixtures/corpus/negative/E020-unsupported-method.ts`'s own
 *    plain-number `.reduce()` untouched (its receiver is a bare parameter,
 *    never a same-module-interface field access, so it never reaches this
 *    function at all).
 *
 * Whether the reducer's own body actually recurses back into the enclosing
 * function is NOT checked here — confirmed at EMIT time instead
 * (`findRecFoldSite`, src/emitLean.ts), the same "detect the genuine
 * shape, don't assume it from the structural gate alone" posture CCR-EL-
 * 088's own `mapRecursionShape`/`rewriteMapAttach` already take for
 * `.map()`. */
function foldAttachCheck(
  receiverNode: JNode | undefined,
  reducerNode: JNode | undefined,
  initNode: JNode | undefined,
  ctx: Ctx,
): ElirExpr | undefined {
  if (receiverNode === undefined || reducerNode === undefined || initNode === undefined) return undefined
  if (receiverNode.kind !== "PropertyAccessExpression") return undefined
  const rk = kids(receiverNode)
  const base = rk[0]
  const field = rk[rk.length - 1]
  if (base === undefined || field === undefined || base.kind !== "Identifier") return undefined
  const baseIface = ctx.paramIfaces[base.text ?? ""]
  if (baseIface === undefined) return undefined
  const iface = ctx.ifaces.find((i) => i.name === baseIface)
  const recField = iface?.fields.find(
    (f) => f.name === field.text && f.type.k === "arr" && f.type.t.k === "name" && f.type.t.name === baseIface,
  )
  if (recField === undefined) return undefined
  if (reducerNode.kind !== "ArrowFunction") return undefined
  const params = kids(reducerNode).filter((p) => p.kind === "Parameter")
  if (params.length !== 2) return undefined
  const accParam = firstOfKind(params[0], "Identifier")?.text
  const elemParam = firstOfKind(params[1], "Identifier")?.text
  if (accParam === undefined || elemParam === undefined) return undefined
  const bodyNode = lastChild(reducerNode)
  if (bodyNode === undefined || bodyNode.kind !== "Block") return undefined
  if (initNode.kind !== "ObjectLiteralExpression" || kids(initNode).length < 2) return undefined
  const body = stmts(kids(bodyNode), [], ctx)
  return { k: "foldAttach", list: expr(receiverNode, ctx), accParam, elemParam, init: expr(initNode, ctx), body }
}

/** CCR-EL-090 (SUB-R-209): post-processes a `filterMap` callback's own
 * extracted RETURN statements into `Option (String × Json)`-shaped
 * values — `undefined` stays `none`; a 2-element array literal (real
 * qadi's own `[key, value]` idiom, written that way because TS has no
 * tuple-construction syntax distinct from an array literal) becomes a
 * `pair`, wrapped `someLit`-style; anything else (defensive — no branch
 * in this round's own fixture takes this path) is wrapped `someLit` as
 * given. Needed because Lean's own `α → Option α` coercion (confirmed
 * empirically: a plain top-level function body's own `if`/`match`
 * branches DO get this for free, `getByPathAt`'s own `return current`)
 * does NOT reach inside a `.filterMap()` callback's own lambda body. */
function wrapFilterMapReturns(stmts: ReadonlyArray<ElirStmt>): ElirStmt[] {
  function wrapExpr(e: ElirExpr): ElirExpr {
    if (e.k === "none") return e
    // A `cond ? thenBranch : elseBranch` return (real qadi's own
    // `starOne ? [key, …] : undefined` idiom) needs EACH branch wrapped
    // on its own — the ternary itself is not an Option-shaped value to
    // wrap wholesale.
    if (e.k === "ternary") return { ...e, then: wrapExpr(e.then), else: wrapExpr(e.else) }
    if (e.k === "arr" && e.items.length === 2) {
      return { k: "someLit", v: { k: "pair", l: e.items[0], r: e.items[1] } }
    }
    return { k: "someLit", v: e }
  }
  function wrapStmt(s: ElirStmt): ElirStmt {
    switch (s.k) {
      case "return": return { k: "return", expr: wrapExpr(s.expr) }
      case "let": return s
      case "if":
        return {
          ...s,
          branches: s.branches.map((b) => ({ ...b, stmts: b.stmts.map(wrapStmt) })),
          elseStmts: s.elseStmts.map(wrapStmt),
        }
    }
  }
  return stmts.map(wrapStmt)
}

/** CCR-EL-090 (SUB-R-209): whether `entriesCallNode.map(arrowNode)` matches
 * real qadi's own `FieldPath.ts` `project` curated-reformulation's
 * fields-first reconstruction idiom — narrowly gated, in order:
 *
 * 1. `entriesCallNode` is EXACTLY `Object.entries(x)`, where `x` is a
 *    guard-narrowed `obj`-tag identifier (`ctx.jsonNarrowed`) — never a
 *    standalone `Object.entries(...)` recognized on its own.
 * 2. `arrowNode` is a single-parameter arrow whose OWN parameter is a
 *    2-element ARRAY-DESTRUCTURING pattern (`([key, child]) => …`) with a
 *    BLOCK body (routed through the same generic `stmts()` every function
 *    body and `foldAttach`'s own reducer already use).
 *
 * Self-recursion (does the body call back into the enclosing function) is
 * NOT checked here — confirmed at EMIT time instead
 * (`isDirectRecJsonFilterMap`, src/emitLean.ts), the same posture
 * `foldAttachCheck`/CCR-EL-088's own `mapRecursionShape` already take. */
function filterMapCheck(entriesCallNode: JNode, arrowNode: JNode | undefined, ctx: Ctx): ElirExpr | undefined {
  const ekids = kids(entriesCallNode)
  const callee = ekids[0]
  if (callee === undefined || callee.kind !== "PropertyAccessExpression") return undefined
  const ck = kids(callee)
  if (ck[0]?.kind !== "Identifier" || ck[0].text !== "Object") return undefined
  if (ck[ck.length - 1]?.text !== "entries") return undefined
  const entriesArgs = ekids.slice(1)
  if (entriesArgs.length !== 1) return undefined
  const xNode = entriesArgs[0]
  const xName = xNode?.kind === "Identifier" ? xNode.text : undefined
  if (xName === undefined || ctx.jsonNarrowed[xName] !== "obj") return undefined

  if (arrowNode === undefined || arrowNode.kind !== "ArrowFunction") return undefined
  const params = kids(arrowNode).filter((p) => p.kind === "Parameter")
  if (params.length !== 1) return undefined
  const pattern = kids(params[0]).find((c) => c.kind === "ArrayBindingPattern")
  if (pattern === undefined) return undefined
  const elems = kids(pattern).filter((c) => c.kind === "BindingElement")
  if (elems.length !== 2) return undefined
  const keyParam = firstOfKind(elems[0], "Identifier")?.text
  const valParam = firstOfKind(elems[1], "Identifier")?.text
  if (keyParam === undefined || valParam === undefined) return undefined

  const bodyNode = lastChild(arrowNode)
  if (bodyNode === undefined || bodyNode.kind !== "Block") return undefined
  const body = wrapFilterMapReturns(stmts(kids(bodyNode), [], ctx))
  // `xNode` is a `ctx.jsonNarrowed`-tracked identifier, so `expr(xNode,
  // ctx)` ALREADY produces the unwrapped `jsonUnwrap` payload directly
  // (the same auto-unwrap every other obj-narrowed read in this file
  // relies on) — wrapping it in a SECOND `jsonUnwrap` here would nest two
  // matches and fail to typecheck.
  return {
    k: "filterMap",
    list: expr(xNode, ctx),
    keyParam,
    valParam,
    body,
  }
}

/** SUB-R-142/143: `a.length === b.length && a.every((x, i) => x === b[i])`
 * is list equality; `a.length < b.length && a.every((x, i) => x === b[i])`
 * is strict-prefix — qadi's own `samePath`/`isStrictPrefix` idiom
 * (FieldPath.ts). Recognized as ONE whole-expression shape rather than
 * building general two-parameter arrows + array indexing: the dialect has
 * no `ElementAccessExpression` support otherwise, and this is the only
 * place real qadi ever needs it. Returns undefined for anything else,
 * including a superficially similar `&&` whose `.every` doesn't match this
 * exact cross-referencing pattern — those fall through to ordinary binop
 * handling and, if truly unsupported, an honest E-code. */
function recognizeLengthEveryIdiom(node: JNode, ctx: Ctx): ElirExpr | undefined {
  const c = kids(node)
  if (!c.some((x) => x.kind === "AmpersandAmpersandToken")) return undefined
  const lenCmp = c[0]
  const everyCall = c[c.length - 1]
  if (lenCmp === undefined || lenCmp.kind !== "BinaryExpression") return undefined
  const lenKids = kids(lenCmp)
  const opTok = lenKids.find((x) => BINOP_TOKENS[x.kind] !== undefined)
  const op = opTok === undefined ? undefined : BINOP_TOKENS[opTok.kind]
  if (op !== "===" && op !== "<") return undefined
  const lengthOperand = (n: JNode | undefined): JNode | undefined => {
    if (n === undefined || n.kind !== "PropertyAccessExpression") return undefined
    const k = kids(n)
    return k[k.length - 1]?.text === "length" ? k[0] : undefined
  }
  const aObj = lengthOperand(lenKids[0])
  const bObj = lengthOperand(lenKids[lenKids.length - 1])
  if (aObj === undefined || bObj === undefined || aObj.kind !== "Identifier" || bObj.kind !== "Identifier") return undefined
  if (everyCall === undefined || everyCall.kind !== "CallExpression") return undefined
  const ec = kids(everyCall)
  const callee = ec[0]
  if (callee === undefined || callee.kind !== "PropertyAccessExpression") return undefined
  const calleeKids = kids(callee)
  if (calleeKids[calleeKids.length - 1]?.text !== "every") return undefined
  const receiver = calleeKids[0]
  if (receiver === undefined || receiver.kind !== "Identifier" || receiver.text !== aObj.text) return undefined
  const arrow = ec[1]
  if (arrow === undefined || arrow.kind !== "ArrowFunction") return undefined
  const arrowKids = kids(arrow)
  const params = arrowKids.filter((x) => x.kind === "Parameter")
  if (params.length !== 2) return undefined
  const p1 = firstOfKind(params[0], "Identifier")?.text
  const p2 = firstOfKind(params[1], "Identifier")?.text
  const body = lastChild(arrow)
  if (body === undefined || body.kind !== "BinaryExpression" || p1 === undefined || p2 === undefined) return undefined
  const bodyKids = kids(body)
  const bodyOpTok = bodyKids.find((x) => BINOP_TOKENS[x.kind] !== undefined)
  if (bodyOpTok === undefined || BINOP_TOKENS[bodyOpTok.kind] !== "===") return undefined
  const lhs = bodyKids[0]
  const rhs = bodyKids[bodyKids.length - 1]
  if (lhs === undefined || lhs.kind !== "Identifier" || lhs.text !== p1) return undefined
  if (rhs === undefined || rhs.kind !== "ElementAccessExpression") return undefined
  const rhsKids = kids(rhs)
  const idxReceiver = rhsKids[0]
  const idxExpr = rhsKids[rhsKids.length - 1]
  if (idxExpr === undefined || idxExpr.kind !== "Identifier" || idxExpr.text !== p2) return undefined
  if (idxReceiver === undefined || idxReceiver.kind !== "Identifier" || idxReceiver.text !== bObj.text) return undefined
  if (op === "===") return { k: "binop", op: "===", l: expr(aObj, ctx), r: expr(bObj, ctx) }
  return { k: "strictPrefix", shorter: expr(aObj, ctx), longer: expr(bObj, ctx) }
}

/** SUB-R-204 (CCR-EL-088): the WHOLE `arr.length === 1 ? arr[0] : …`
 * ternary — `condNode` is the ternary's own condition, `thenNode` its own
 * `whenTrue` branch. Returns `arr`'s own lowered `ElirExpr` (the caller
 * wraps it in `soleOr` with the ternary's `whenFalse` branch) when both
 * sides structurally agree on the SAME identifier; `undefined` on any
 * deviation, falling through to the generic ternary. */
function soleOrCheck(condNode: JNode, thenNode: JNode, ctx: Ctx): ElirExpr | undefined {
  if (condNode.kind !== "BinaryExpression") return undefined
  const condKids = kids(condNode)
  const opTok = condKids.find((x) => BINOP_TOKENS[x.kind] !== undefined)
  if (opTok === undefined || BINOP_TOKENS[opTok.kind] !== "===") return undefined
  const lenOperand = condKids[0]
  const oneLit = condKids[condKids.length - 1]
  if (lenOperand === undefined || lenOperand.kind !== "PropertyAccessExpression") return undefined
  const lenKids = kids(lenOperand)
  if (lenKids[lenKids.length - 1]?.text !== "length") return undefined
  const arrNode = lenKids[0]
  if (arrNode === undefined || arrNode.kind !== "Identifier") return undefined
  if (oneLit === undefined || oneLit.kind !== "NumericLiteral" || oneLit.text !== "1") return undefined
  const thenRead = thenNode.kind === "NonNullExpression" ? kids(thenNode)[0] : thenNode // T-P6-27: `arr[0]!` reads as `arr[0]`
  if (thenRead?.kind !== "ElementAccessExpression") return undefined
  const thenKids = kids(thenRead)
  const idxReceiver = thenKids[0]
  const idxExpr = thenKids[thenKids.length - 1]
  if (idxReceiver === undefined || idxReceiver.kind !== "Identifier" || idxReceiver.text !== arrNode.text) return undefined
  if (idxExpr === undefined || idxExpr.kind !== "NumericLiteral" || idxExpr.text !== "0") return undefined
  return expr(arrNode, ctx)
}

function fail(ctx: Ctx, node: JNode, code: string, message: string): never {
  const { line, column } = lineColOf(ctx.file, node.pos)
  throw new ExtractError(code, line, column, message)
}

const kids = (node: JNode): ReadonlyArray<JNode> => node.children ?? []

const firstOfKind = (node: JNode, kind: string): JNode | undefined =>
  kids(node).find((c) => c.kind === kind)

const lastChild = (node: JNode): JNode | undefined => {
  const list = kids(node)
  return list[list.length - 1]
}

/**
 * SUB-R-154: `SomeIface & { field?: T; ... }` — qadi's own
 * `FieldOptions & { readonly depth?: number }` idiom (Policy.ts's
 * `hasRelationship`) — merges a same-module interface's fields with an
 * inline object-literal type's fields into a fresh, synthesized interface,
 * registered in `ctx.ifaces` exactly like a real `interface` declaration so
 * every downstream mechanism (`?.` optional-property lowering, Lean struct
 * emission) treats it identically. The synthesized name is a deterministic
 * function of the merged field names (sorted, capitalized, concatenated,
 * `Options`-suffixed) so two intersections with the same shape share one
 * interface rather than emitting duplicates. Refuses (E012) rather than
 * guessing when a member isn't a same-module interface or an inline
 * object-literal type, or when merged field names collide — the same
 * "narrowly-refused over silently-wrong" discipline as SUB-R-127/128's
 * `resolveOptionalFieldSpread`.
 */
function mergeIntersectionType(node: JNode, ctx: Ctx): ElirType {
  const fieldsFromMember = (m: JNode): Array<{ name: string; type: ElirType }> => {
    if (m.kind === "TypeReference") {
      const typeNameNode = kids(m)[0]
      const name = typeNameNode?.kind === "QualifiedName" ? kids(typeNameNode).map((p) => p.text ?? "").join(".") : typeNameNode?.text ?? ""
      const iface = ctx.ifaces.find((i) => i.name === name)
      if (iface === undefined) fail(ctx, m, "E012", `intersection member "${name}" is not a same-module interface declared earlier in this file`)
      return iface.fields
    }
    if (m.kind === "TypeLiteral") {
      return kids(m)
        .filter((c) => c.kind === "PropertySignature")
        .map((p) => {
          const name = firstOfKind(p, "Identifier")?.text ?? ""
          const typeNode = kids(p).find((c) => TYPE_KINDS.includes(c.kind))
          if (name === "" || typeNode === undefined) fail(ctx, p, "E040", "intersection member's inline object type must have typed properties")
          const optional = kids(p).some((c) => c.kind === "QuestionToken")
          const t0 = typeOf(typeNode, ctx)
          return { name, type: optional && t0.k !== "opt" ? { k: "opt" as const, t: t0 } : t0 }
        })
    }
    fail(ctx, m, "E012", "intersection types are only supported between a same-module interface and an inline object-literal type")
  }
  const merged = kids(node).flatMap(fieldsFromMember)
  const seen = new Set<string>()
  for (const f of merged) {
    if (seen.has(f.name)) fail(ctx, node, "E012", `intersection type has a duplicate field "${f.name}" across its members`)
    seen.add(f.name)
  }
  const synthName = `${[...merged].map((f) => f.name).sort().map((n) => n[0].toUpperCase() + n.slice(1)).join("")}Options`
  if (ctx.ifaces.find((i) => i.name === synthName) === undefined) ctx.ifaces.push({ name: synthName, fields: merged })
  return { k: "name", name: synthName }
}

function typeOf(node: JNode, ctx: Ctx): ElirType {
  switch (node.kind) {
    case "IntersectionType":
      return mergeIntersectionType(node, ctx)
    case "UnionType": {
      const members = kids(node)
      const allString = members.every((m) => m.kind === "LiteralType" && firstOfKind(m, "StringLiteral") !== undefined)
      if (allString) return { k: "name", name: "String" }
      // SUB-R-153: `string | NamedType` widens to plain String, the same
      // way an all-string-literal union already does — qadi's own
      // `hasSignature(meaning: string | SignatureMeaning)` idiom
      // (Policy.ts): the value stays an open `Schema.String` at the wire
      // level, and `SignatureMeaning` only narrows the TS parameter for
      // editor autocomplete. Gated to a bare TypeReference partner (never
      // another primitive keyword like `number`/`boolean`) so this never
      // silently erases a member with genuinely different runtime shape.
      if (members.length === 2) {
        const strMember = members.find((m) => m.kind === "StringKeyword")
        const otherMember = members.find((m) => m !== strMember)
        if (strMember !== undefined && otherMember?.kind === "TypeReference") return { k: "name", name: "String" }
      }
      const parts = members.map((m) => typeOf(m, ctx))
      const defined = parts.filter((p) => !(p.k === "name" && p.name === "Undefined"))
      if (parts.length === 2 && defined.length === 1) return { k: "opt", t: defined[0] }
      fail(ctx, node, "E011", `only "T | undefined" unions and string-literal unions are supported (got ${parts.length} members)`)
    }
    case "ArrayType":
      return { k: "arr", t: typeOf(kids(node)[0], ctx) }
    case "TypeReference": {
      const typeNameNode = kids(node)[0]
      if (typeNameNode === undefined) fail(ctx, node, "E012", "type reference without a name")
      const name = typeNameNode.kind === "QualifiedName"
        ? kids(typeNameNode).map((p) => p.text ?? "").join(".")
        : typeNameNode.text ?? ""
      const args = kids(node).slice(1)
      if (name === ctx.adapter.api.effectType && args.length >= 1 && args.length <= 3) {
        if (args.length === 1) return typeOf(args[0], ctx) // effect wrapper erased (MOD-EL-001)
        // 3-arg form Effect<A, E, R>: the R channel is carried structurally by
        // svc-0's portCall nodes, not the annotation (CCR-EL-043) — ignored here.
        return { k: "result", ok: typeOf(args[0], ctx), err: typeOf(args[1], ctx) } // E channel kept as a value (CCR-EL-008)
      }
      if ((name === "ReadonlyArray" || name === "Array") && args.length === 1) {
        return { k: "arr", t: typeOf(args[0], ctx) }
      }
      // CCR-EL-076 (E012): `Readonly<T>` is TypeScript-only immutability —
      // no runtime meaning, erases to `T`'s own resolved type. Qadi's own
      // `Readonly<Record<string, unknown>>` idiom (AttributeResolver.ts,
      // FieldPath.ts, Obligation.ts, Resource.ts, …) composes with the
      // `Record` rule below through this unwrap.
      if (name === "Readonly" && args.length === 1) return typeOf(args[0], ctx)
      // CCR-EL-076 (E012): `Record<string, unknown>` — an open, string-keyed,
      // never-further-inspected bag of unknown-shaped values, qadi's own
      // `attributes`/`Frame.value`/`Resource` idiom. Maps to the SAME
      // CCR-EL-061 opaque `Unknown` axiom `Schema.Record(Schema.String,
      // Schema.Unknown)` already maps to (`schemaFieldType`) — the plain-
      // TypeScript spelling of the identical "open bag" shape. Any OTHER
      // `Record<K, V>` (a narrower value type, or function-valued, qadi's
      // own `customPredicateFromRecord` idiom) still refuses — claiming
      // structure this dialect can't verify would be unsound, not just
      // narrow.
      if (name === "Record" && args.length === 2 && args[0]?.kind === "StringKeyword" && args[1]?.kind === "UnknownKeyword") {
        return { k: "name", name: "Unknown" }
      }
      // CCR-EL-083 (SUB-R-196): `ReadonlySet<T>` — qadi's own
      // `flattenPermissions`/`roleNames` return-type idiom (Role.ts).
      // SUB-R-135's own `dedupStrings`-based `setNew` representation is
      // String-only, so this is sound ONLY when `T` itself resolves to
      // `String` (directly, or via the template-literal-alias widening
      // below) — any other element type genuinely can't be represented by
      // this dialect's Set encoding and stays refused rather than guessed.
      if (name === "ReadonlySet" && args.length === 1) {
        const inner = typeOf(args[0], ctx)
        if (inner.k === "name" && inner.name === "String") return { k: "arr", t: inner }
        fail(ctx, node, "E012", '"ReadonlySet<T>" is only in the v0 dialect when T is String-shaped (SUB-R-135\'s dedupStrings Set representation is String-only)')
      }
      // CCR-EL-083 (SUB-R-197): a template-literal-type alias — same-module
      // or ONE cross-module import hop (qadi's own `PermissionKey`,
      // Permission.ts, imported bare into Role.ts) — widens to `String`
      // unconditionally; see `isTemplateLiteralAliasAcrossImport`'s own doc
      // comment for why this is sound regardless of the alias's own type
      // parameters or how many/few are supplied at this reference site.
      if (isTemplateLiteralAliasAcrossImport(name, ctx)) return { k: "name", name: "String" }
      if (args.length === 0) return { k: "name", name }
      fail(ctx, node, "E012", `generic type "${name}" is not in the v0 dialect`)
    }
    case "StringKeyword":
      return { k: "name", name: "String" }
    case "NumberKeyword":
      return { k: "name", name: "Nat" }
    case "BooleanKeyword":
      return { k: "name", name: "Bool" }
    case "UndefinedKeyword":
      return { k: "name", name: "Undefined" }
    // CCR-EL-079 (E014): `void` — qadi's own svc-0 fire-and-forget op idiom
    // (`record: (record: SinkRecord) => Effect.Effect<void>`, DecisionSink.ts/
    // DecisionCache.ts). Maps to Lean's own prelude `Unit` — a genuine core
    // type (nullary constructor `()`, `deriving Inhabited` free), not
    // another opaque axiom.
    case "VoidKeyword":
      return { k: "name", name: "Unit" }
    // SUB-R-159: `value is X` (a type-predicate return annotation) — a pure
    // TS-side narrowing hint with no runtime meaning of its own; the
    // function itself still just returns a `boolean` (qadi's own
    // `isPlainObject`/`isObject` idiom, `value is Record<string, unknown>`).
    case "TypePredicate":
      return { k: "name", name: "Bool" }
    // SUB-R-158: `unknown` — an opaque, structurally-uninspected value
    // (qadi's own `hasCustom(params?: unknown)` idiom, Policy.ts: the name
    // is resolved by an externally-registered predicate at evaluation
    // time, never inspected here). Lowers to a bare, uninterpreted Lean
    // type (`axiom Unknown : Type`, emitted once per module, only when
    // used) — sound because nothing is ever claimed about its structure,
    // only that a value flows through unchanged. Any USE beyond pure
    // passthrough (a `typeof` narrowing, `Array.isArray`, property access)
    // still refuses elsewhere in the v0 dialect exactly as it does today —
    // this rule only unblocks the parameter/field type annotation itself.
    case "UnknownKeyword":
      return { k: "name", name: "Unknown" }
    case "LiteralType": {
      const inner = kids(node)[0]
      if (inner !== undefined && inner.kind === "StringLiteral") return { k: "name", name: "String" }
      fail(ctx, node, "E013", "non-string literal types are not in the v0 dialect")
    }
    // CCR-EL-074 (E014): `X["_tag"]` — qadi's own `Trace.policyTag:
    // Policy["_tag"]` idiom (Decision.ts). Widens to `String` UNCONDITIONALLY,
    // without resolving `X` at all: for ANY TypeScript discriminated union,
    // `X["_tag"]` is BY CONSTRUCTION a union of that union's own tag string
    // literals — always string-literal-shaped, regardless of which union `X`
    // actually is. This is load-bearing precisely because `X` is routinely a
    // CROSS-MODULE type this per-file dialect never resolves (`Policy` here
    // is imported from a separate file) — the same "never validate a
    // referenced name's existence" posture `typeOf`'s own `TypeReference`
    // case already takes, extended to the one indexed-access shape that's
    // sound to widen WITHOUT that resolution. Any OTHER indexed property
    // (`Trace["policyTag"]`, TraceDiff.ts's own idiom) still refuses — its
    // actual type genuinely depends on `X`'s own shape, which a cross-module
    // reference means this dialect can't see.
    case "IndexedAccessType": {
      const idxNode = kids(node)[1]
      const idxLit = idxNode?.kind === "LiteralType" ? firstOfKind(idxNode, "StringLiteral") : undefined
      if (idxLit?.text === "_tag") return { k: "name", name: "String" }
      fail(ctx, node, "E014", `indexed access type "X[${JSON.stringify(idxLit?.text ?? "?")}]" is only supported as X["_tag"] (sound without resolving X — always string-literal-shaped for any discriminated union); any other property name needs X's own shape, which a cross-module reference means this dialect can't see`)
    }
    default:
      fail(ctx, node, "E014", `type "${node.text ?? node.kind}" is not in the v0 dialect`)
  }
}

/** A parameter's type, honoring the `name?: T` shorthand marker the same
 * way interface members do (SUB-R-018's `T | undefined` → `Option T`) —
 * `TYPE_KINDS`-based lookup alone only sees the explicit union form, not
 * this shorthand, which is qadi's own convention throughout Policy.ts. */
function paramType(p: JNode, typeNode: JNode, ctx: Ctx): ElirType {
  const t = typeOf(typeNode, ctx)
  const optional = kids(p).some((c) => c.kind === "QuestionToken")
  return optional && t.k !== "opt" ? { k: "opt", t } : t
}

/** CCR-EL-077 (E042 inline-object-param slice): a function parameter typed
 * by an INLINE, ANONYMOUS `{ …fields }` object-literal type (`TypeLiteral`
 * is never in `TYPE_KINDS`, so the ordinary lookup never finds a type node
 * for it at all) — qadi's own `makeSubject(config: {…})`/
 * `decisionSinkRing(options: {…})` idiom, an options-bag param rather than
 * a reference to a separately-declared interface. Synthesizes an
 * anonymous interface (name `${PascalCase(fnName)}${PascalCase(paramName)}`,
 * fields mapped via `propSignatureFields` — the SAME mapping a plain
 * interface's own members already use) and registers it in `ifaces`
 * exactly like any other same-module interface — a parameter typed this
 * way is therefore indistinguishable, downstream, from one typed by an
 * explicitly-declared interface of the same shape (field access,
 * `ctx.optionalReceivers`'s `?.` narrowing on an Option-wrapped one, …).
 * `undefined` when `p` has neither a `TYPE_KINDS` type node NOR a bare
 * `TypeLiteral` one, OR when any field doesn't resolve — the caller
 * refuses (E042) either way, never partially. */
function pascal(s: string): string {
  return s === "" ? "" : s[0].toUpperCase() + s.slice(1)
}

function resolveParamType(p: JNode, fnName: string, pName: string, ctx: Ctx, ifaces: ElirIface[]): ElirType | undefined {
  const typeNode = kids(p).find((c) => TYPE_KINDS.includes(c.kind))
  if (typeNode !== undefined) return paramType(p, typeNode, ctx)
  const lit = kids(p).find((c) => c.kind === "TypeLiteral")
  if (lit === undefined) return undefined
  const fields = propSignatureFields(kids(lit).filter((m) => m.kind === "PropertySignature"), ctx)
  if (fields === undefined) return undefined
  const syntheticName = pascal(fnName) + pascal(pName)
  ifaces.push({ name: syntheticName, fields })
  const optional = kids(p).some((c) => c.kind === "QuestionToken")
  const base: ElirType = { k: "name", name: syntheticName }
  return optional ? { k: "opt", t: base } : base
}

/** CCR-EL-079 (E014 return-position slice): the RETURN-position sibling of
 * `resolveParamType` — qadi's own `fieldsKey(fields): Readonly<{ fields?:
 * ReadonlyArray<string> }>`/`depthKey(depth): Readonly<{ depth?: number
 * }>` idiom (Policy.ts): a return type that's a bare `{ …fields }`
 * `TypeLiteral`, or one wrapped in `Readonly<…>` (erased first, same as
 * any other `Readonly<T>` position). Synthesizes an anonymous interface
 * named `${PascalCase(fnName)}Result`, mapped the SAME way
 * `resolveParamType` maps a param's own inline object type. Falls through
 * to plain `typeOf` for any other return-type shape, unchanged. */
function resolveReturnType(retNode: JNode, fnName: string, ctx: Ctx, ifaces: ElirIface[]): ElirType {
  const rk = kids(retNode)
  const lit = retNode.kind === "TypeLiteral"
    ? retNode
    : retNode.kind === "TypeReference" && rk[0]?.kind === "Identifier" && rk[0].text === "Readonly" && rk[1]?.kind === "TypeLiteral"
      ? rk[1]
      : undefined
  if (lit !== undefined) {
    const fields = propSignatureFields(kids(lit).filter((m) => m.kind === "PropertySignature"), ctx)
    if (fields !== undefined) {
      const syntheticName = pascal(fnName) + "Result"
      ifaces.push({ name: syntheticName, fields })
      return { k: "name", name: syntheticName }
    }
  }
  return typeOf(retNode, ctx)
}

function expr(node: JNode, ctx: Ctx): ElirExpr {
  const slice = () => JSON.stringify(ctx.file.source.slice(node.pos, node.end).slice(0, 60))
  switch (node.kind) {
    case "StringLiteral":
      return { k: "str", v: node.text ?? "" }
    case "NumericLiteral":
      return { k: "num", v: Number(node.text ?? "") }
    case "TrueKeyword":
      return { k: "bool", v: true }
    case "FalseKeyword":
      return { k: "bool", v: false }
    case "Identifier": {
      if (node.text === "undefined") return { k: "none" }
      const name = node.text ?? ""
      // SUB-R-162: a read of a guard-narrowed identifier is its underlying
      // variant payload, not the raw `Json` value.
      const tag = ctx.jsonNarrowed[name]
      if (tag !== undefined) return { k: "jsonUnwrap", v: { k: "var", name }, tag }
      return { k: "var", name }
    }
    case "PropertyAccessExpression": {
      const children = kids(node)
      const nameNode = children[children.length - 1]
      if (nameNode === undefined) fail(ctx, node, "E019", "property access without a name")
      // SUB-R-141: `Number.POSITIVE_INFINITY` — the only value a
      // reachFields-overridden `Option Nat` field is ever compared against
      // besides itself. Lean: `none` (unbounded).
      if (children[0]?.kind === "Identifier" && children[0]?.text === "Number" && nameNode.text === "POSITIVE_INFINITY") {
        return { k: "posInf" }
      }
      if (nameNode.text === "length") return { k: "len", list: expr(children[0], ctx) }
      const fieldName = nameNode.text ?? ""
      // SUB-R-177 (CCR-EL-068): a read of a `unionTagCheck`-narrowed
      // identifier's OWN field — the union's sibling to SUB-R-162's
      // `jsonUnwrap`. Checked before the `?.` handling below (a narrowed
      // union var is always read with plain `.`) and before the generic
      // `prop` fallback.
      if (children[0]?.kind === "Identifier" && !children.some((c) => c.kind === "QuestionDotToken")) {
        const narrowed = ctx.unionNarrowed[children[0].text ?? ""]
        if (narrowed !== undefined && fieldName !== "_tag") {
          const variant = ctx.unions.find((u) => u.name === narrowed.union)?.variants.find((v) => v.tag === narrowed.tag)
          const field = variant?.fields.find((f) => f.name === fieldName)
          if (variant !== undefined && field !== undefined) {
            return {
              k: "unionUnwrap",
              v: expr(children[0], ctx),
              union: narrowed.union,
              tag: narrowed.tag,
              field: fieldName,
              fieldNames: variant.fields.map((f) => f.name),
              fieldType: field.type,
            }
          }
        }
      }
      // SUB-R-129: `x?.field` where `x` is a tracked Option-typed param —
      // bind (flatten) when `field` is itself optional on x's interface,
      // map (wrap) otherwise. Plain `x.field` (no QuestionDotToken) is
      // untouched, including on an UNTRACKED optional receiver (E049).
      if (children.some((c) => c.kind === "QuestionDotToken")) {
        const recvNode = children[0]
        const recvName = recvNode?.kind === "Identifier" ? recvNode.text : undefined
        const ifaceName = recvName === undefined ? undefined : ctx.optionalReceivers[recvName]
        if (ifaceName === undefined) {
          fail(
            ctx,
            node,
            "E049",
            `\`?.\` receiver must be a same-module-interface-typed, Option-typed parameter tracked for this function (SUB-R-129) — "${recvName ?? node.text ?? ""}" is not`,
          )
        }
        const iface = ctx.ifaces.find((i) => i.name === ifaceName)
        if (iface === undefined) {
          fail(ctx, node, "E049", `\`?.\` receiver's interface "${ifaceName}" is not a recorded same-module interface`)
        }
        const field = iface.fields.find((f) => f.name === fieldName)
        if (field === undefined) {
          fail(ctx, node, "E049", `interface "${ifaceName}" has no field "${fieldName}"`)
        }
        return { k: "optProp", opt: expr(recvNode, ctx), name: fieldName, flatten: field.type.k === "opt" }
      }
      return { k: "prop", obj: expr(children[0], ctx), name: fieldName }
    }
    case "CallExpression": {
      // SUB-R-159: `Array.isArray(v)`, standalone (not part of an `&&`/`!`
      // combination handled by the BinaryExpression/PrefixUnaryExpression
      // cases below).
      const jsonTag = jsonTagCheck(node, ctx)
      if (jsonTag !== undefined) return { k: "jsonTagIs", v: expr(jsonTag.v, ctx), tags: [...jsonTag.tags] }
      const children = kids(node)
      const callee = children[0]
      if (callee === undefined) fail(ctx, node, "E021", "call without a callee")
      if (callee.kind === "PropertyAccessExpression") {
        const nameParts = kids(callee)
        const methodNode = nameParts[nameParts.length - 1]
        const methodName = methodNode?.text ?? ""
        const receiverNode = nameParts[0]
        const args = children.slice(1)
        // SUB-R-138: Math.max/Math.min, exactly two arguments.
        if (receiverNode?.kind === "Identifier" && receiverNode.text === "Math") {
          if ((methodName === "max" || methodName === "min") && args.length === 2) {
            return { k: methodName === "max" ? "mathMax" : "mathMin", l: expr(args[0], ctx), r: expr(args[1], ctx) }
          }
          fail(ctx, node, "E053", `"Math.${methodName}" is not in the v0 dialect (only Math.max/Math.min with two arguments)`)
        }
        // CCR-EL-078 (E020): `Number.isInteger(x)`/`Number.isFinite(x)` —
        // qadi's own `Number.isInteger(permits) && permits > 0`
        // (RetryingLayer.ts/DecisionSinkFeed.ts) and `Gte`/`Lt`'s own
        // `Number.isFinite` Infinity guard (Matcher.ts, CCR-QD-115) idiom.
        // Lowers to the CONSTANT `true`, never inspecting `x` — SOUND given
        // an already-established convention, not a new approximation: every
        // TS `number` this dialect ever sees is ALREADY erased to `Nat`
        // (SUB-R's own number-to-Nat mapping), and a Lean `Nat` cannot
        // represent a fractional value OR `Infinity` in the first place —
        // there is no `Nat` value for which either predicate could ever be
        // false. The claim this makes is narrower than the real function's
        // (it says nothing about what happens for a REAL `Infinity`/
        // non-integer `number` input, which the `Nat` erasure already
        // doesn't model), but it is not WRONG about any input the Lean
        // representation can actually receive — the guard reduces to
        // exactly the behavior the real function has on every input this
        // dialect claims to cover.
        if (
          receiverNode?.kind === "Identifier" && receiverNode.text === "Number" &&
          (methodName === "isInteger" || methodName === "isFinite") && args.length === 1
        ) {
          return { k: "bool", v: true }
        }
        // CCR-EL-078 (E020): `Number.isNaN(x)` — qadi's own
        // `clampRelationshipDepth` idiom (Evaluate.ts). Lowers to the
        // CONSTANT `false`, for the identical reason: a Lean `Nat` cannot
        // represent `NaN`, so the predicate is false for every input this
        // dialect's `Nat` erasure can ever receive.
        if (receiverNode?.kind === "Identifier" && receiverNode.text === "Number" && methodName === "isNaN" && args.length === 1) {
          return { k: "bool", v: false }
        }
        // SUB-R-165: `Object.values(x)` — only recognized on a guard-narrowed
        // "obj" identifier (qadi's own `exceedsJsonDepth` idiom,
        // DecodeDepthGuard.ts's curated reformulation), dropping the keys —
        // depth-checking (the only real qadi caller) never needs them, so no
        // key-preserving lowering is attempted; an un-narrowed receiver
        // still refuses (E020) rather than guessing.
        if (receiverNode?.kind === "Identifier" && receiverNode.text === "Object" && methodName === "values" && args.length === 1) {
          const argName = args[0]?.kind === "Identifier" ? args[0].text : undefined
          if (argName !== undefined && ctx.jsonNarrowed[argName] === "obj") {
            return { k: "jsonObjValues", fields: expr(args[0], ctx) }
          }
        }
        // SUB-R-168: `Object.hasOwn(x, key)` — only recognized on a guard-
        // narrowed "obj" identifier (qadi's own `getByPath` curated-
        // reformulation idiom) — an un-narrowed receiver still refuses
        // (E020) rather than guessing.
        if (receiverNode?.kind === "Identifier" && receiverNode.text === "Object" && methodName === "hasOwn" && args.length === 2) {
          const argName = args[0]?.kind === "Identifier" ? args[0].text : undefined
          if (argName !== undefined && ctx.jsonNarrowed[argName] === "obj") {
            return { k: "jsonObjHasOwn", fields: expr(args[0], ctx), key: expr(args[1], ctx) }
          }
        }
        // SUB-R-136: `.has(x)` on a const tracked as `new Set(...)` (SUB-R-135).
        if (
          receiverNode?.kind === "Identifier" &&
          ctx.setVars[receiverNode.text ?? ""] === true &&
          methodName === "has" &&
          args.length === 1
        ) {
          return { k: "setHas", set: expr(receiverNode, ctx), elem: expr(args[0], ctx) }
        }
        // SUB-R-208 (CCR-EL-090): `.get(key)` on a const tracked as strMap
        // (a call to an already-known strMap-returning function, e.g.
        // `groupByHead`). Sibling to `.has()` above.
        if (
          receiverNode?.kind === "Identifier" &&
          ctx.strMapVars[receiverNode.text ?? ""] === true &&
          methodName === "get" &&
          args.length === 1
        ) {
          return { k: "strMapGet", map: expr(receiverNode, ctx), key: expr(args[0], ctx) }
        }
        // SUB-R-209 (CCR-EL-090): `Object.fromEntries(<list>)` — real
        // qadi's own `FieldPath.ts` `project` curated-reformulation's
        // final reconstruction step.
        if (receiverNode?.kind === "Identifier" && receiverNode.text === "Object" && methodName === "fromEntries" && args.length === 1) {
          return { k: "jsonObjCons", fields: expr(args[0], ctx) }
        }
        // SUB-R-209 (CCR-EL-090): `Object.entries(x).map(([a, b]) =>
        // body).filter((e) => e !== undefined)` — the WHOLE combined
        // shape, on a guard-narrowed `obj`-tag identifier `x`. The
        // trailing `.filter()` is REQUIRED (not just structurally
        // tolerated) — real qadi's own `unknown` domain has no
        // `filterMap`, so the curated fixture's own TS source, run
        // directly as JavaScript, needs it for real (a bare `.map()`
        // alone would leave `undefined` holes a plain JS `Object.
        // fromEntries` cannot iterate) — this recognizer folds the
        // filter away, since `filterMap`'s own Lean semantics already
        // drop every `none`. See `filterMapCheck`'s own doc comment for
        // the exact narrow gate.
        if (methodName === "filter" && receiverNode?.kind === "CallExpression") {
          const filterKids = kids(receiverNode)
          const mapReceiver = filterKids[0]
          const mapArrow = filterKids[1]
          if (mapReceiver?.kind === "PropertyAccessExpression") {
            const mk = kids(mapReceiver)
            if (mk[mk.length - 1]?.text === "map" && mk[0]?.kind === "CallExpression") {
              const fm = filterMapCheck(mk[0], mapArrow, ctx)
              if (fm !== undefined) return fm
            }
          }
        }
        // SUB-R-144: `str.split(sep)` — qadi's own parseFieldPath idiom.
        if (methodName === "split" && args.length === 1) {
          return { k: "strSplit", str: expr(receiverNode, ctx), sep: expr(args[0], ctx) }
        }
        // SUB-R-163: `x.includes(y)` — only recognized on a guard-narrowed
        // identifier (qadi's own `containsValue` idiom, Matcher.ts), since
        // the correct Lean lowering depends on WHICH variant `x` was
        // narrowed to (`List.contains` for `arr`, substring containment
        // for `str`) — an un-narrowed receiver refuses (E020) rather than
        // guessing.
        if (methodName === "includes" && args.length === 1) {
          const recvName = receiverNode?.kind === "Identifier" ? receiverNode.text : undefined
          const recvTag = recvName === undefined ? undefined : ctx.jsonNarrowed[recvName]
          if (recvTag === "arr") return { k: "jsonListContains", list: expr(receiverNode, ctx), elem: expr(args[0], ctx) }
          if (recvTag === "str") return { k: "strContains", str: expr(receiverNode, ctx), needle: expr(args[0], ctx) }
        }
        // SUB-R-146: `arr.slice(0, -1)` — "all but the last element", qadi's
        // own shapeOf idiom. The parser exposes no unary-minus token (a
        // PrefixUnaryExpression wraps only its operand), so the operator is
        // read from the raw source span — the same technique this file
        // already uses to tell `const` from `let`.
        if (methodName === "slice" && args.length === 2) {
          const a0 = args[0]
          const a1 = args[1]
          const isZero = a0?.kind === "NumericLiteral" && a0.text === "0"
          const isNegOne =
            a1?.kind === "PrefixUnaryExpression" &&
            kids(a1)[0]?.kind === "NumericLiteral" &&
            kids(a1)[0]?.text === "1" &&
            ctx.file.source.slice(a1.pos, a1.end).replace(/\s/g, "") === "-1"
          if (isZero && isNegOne) {
            return { k: "dropLast", list: expr(receiverNode, ctx) }
          }
        }
        // SUB-R-149: `xs.flat()` — flattens one level of nesting, qadi's
        // own Role.ts `flattenPermissions`/`roleNames` list-recursion idiom
        // (`self.inherits.map(f).flat()`).
        if (methodName === "flat" && args.length === 0) {
          return { k: "flatten", list: expr(receiverNode, ctx) }
        }
        // SUB-R-156: `xs.sort()` (no comparator — qadi's own idiom is always
        // the JS default lexicographic string sort, `[...xs].sort()`, never
        // a custom comparator) — `List.mergeSort xs (· ≤ ·)`, matching
        // JS's default ordering for strings.
        if (methodName === "sort" && args.length === 0) {
          return { k: "sortStrings", list: expr(receiverNode, ctx) }
        }
        // SUB-R-206 (CCR-EL-089): `self.<recField>.reduce((acc, elem) => {
        // … }, init)` — real qadi's own Role.ts `permissionProvenance`
        // sequential-fold-with-backtrack idiom (a curated reformulation).
        // See `foldAttachCheck`'s own doc comment for the exact narrow
        // structural gate — self-recursion itself is confirmed at EMIT
        // time (src/emitLean.ts's `findRecFoldSite`), the same "detect the
        // genuine shape, don't assume it from the structural gate alone"
        // posture CCR-EL-088's own `mapAttach` rewrite takes. Anything not
        // matching this exact shape (including qadi's own plain-number
        // `.reduce()`, `fixtures/corpus/negative/E020-unsupported-method.ts`)
        // falls through to the generic E020 refusal below.
        if (methodName === "reduce" && args.length === 2) {
          const fold = foldAttachCheck(receiverNode, args[0], args[1], ctx)
          if (fold !== undefined) return fold
        }
        const list = expr(receiverNode, ctx)
        const arrow = children[1]
        if (
          (methodName === "find" || methodName === "map" || methodName === "filter" || methodName === "every" || methodName === "some") &&
          arrow !== undefined &&
          arrow.kind === "ArrowFunction" &&
          kids(arrow).filter((p) => p.kind === "Parameter").length === 1
        ) {
          const param = kids(arrow).find((p) => p.kind === "Parameter")
          const paramName = param === undefined ? "" : (firstOfKind(param, "Identifier")?.text ?? "")
          const bodyExpr = lastChild(arrow)
          if (param === undefined || bodyExpr === undefined || paramName === "") {
            fail(ctx, arrow, "E020", "malformed arrow callback")
          }
          if (methodName === "find") return { k: "find", list, param: paramName, pred: expr(bodyExpr, ctx) }
          if (methodName === "filter") return { k: "filter", list, param: paramName, pred: expr(bodyExpr, ctx) }
          if (methodName === "every") return { k: "every", list, param: paramName, pred: expr(bodyExpr, ctx) }
          if (methodName === "some") {
            // SUB-R-206 (CCR-EL-089): `xs.some((x) => x === y)` — real
            // qadi's own `seen.has(role)`-shaped identity-membership guard
            // (`permissionProvenance`'s own `seen.some((r) => r ===
            // role)`), structurally IDENTICAL to `setHas`'s own `.has()`
            // shape — reuses that same node/emission (`List.contains`)
            // rather than inventing a separate one. Only a bare `x === y`
            // comparison qualifies; any other predicate falls through to
            // the ordinary `some` node below.
            const setHasEquiv = someAsSetHas(bodyExpr, paramName, list, ctx)
            if (setHasEquiv !== undefined) return setHasEquiv
            return { k: "some", list, param: paramName, pred: expr(bodyExpr, ctx) }
          }
          return { k: "map", list, param: paramName, body: expr(bodyExpr, ctx) }
        }
        fail(ctx, node, "E020", `method ".${methodName}()" is not in the v0 dialect (only .find/.map/.filter/.every/.some with a single-parameter arrow)`)
      }
      if (callee.kind === "Identifier") {
        return { k: "call", fn: callee.text ?? "", args: children.slice(1).map((a) => expr(a, ctx)) }
      }
      fail(ctx, node, "E021", "call targets must be local function names in the v0 dialect")
    }
    // SUB-R-145: `arr[arr.length - 1]` — "the last element", qadi's own
    // shapeOf idiom. The dialect has no general array indexing; this is the
    // one recognized shape, structurally, not by variable name.
    case "ElementAccessExpression": {
      const children = kids(node)
      const obj = children[0]
      const idx = children[1]
      const idxKids = idx !== undefined && idx.kind === "BinaryExpression" ? kids(idx) : []
      const opTok = idxKids.find((c) => BINOP_TOKENS[c.kind] !== undefined)
      const lenOperand = idxKids[0]
      const lenObj =
        lenOperand?.kind === "PropertyAccessExpression" && kids(lenOperand)[kids(lenOperand).length - 1]?.text === "length"
          ? kids(lenOperand)[0]
          : undefined
      const rhs = idxKids[idxKids.length - 1]
      const isLastIndex =
        obj !== undefined &&
        opTok !== undefined &&
        BINOP_TOKENS[opTok.kind] === "-" &&
        lenObj?.kind === "Identifier" &&
        obj.kind === "Identifier" &&
        lenObj.text === obj.text &&
        rhs?.kind === "NumericLiteral" &&
        rhs.text === "1"
      if (isLastIndex && obj !== undefined) {
        return { k: "lastD", list: expr(obj, ctx) }
      }
      // SUB-R-169: `x[key]` — a dynamic key lookup, only recognized on a
      // guard-narrowed "obj" identifier (qadi's own `getByPath` curated-
      // reformulation idiom) — `key` may be ANY expression (not just the
      // `arr.length-1` shape above), since a `Json.obj`'s payload is keyed
      // by string, not by position.
      if (obj !== undefined && idx !== undefined) {
        const objName = obj.kind === "Identifier" ? obj.text : undefined
        if (objName !== undefined && ctx.jsonNarrowed[objName] === "obj") {
          return { k: "jsonObjGet", fields: expr(obj, ctx), key: expr(idx, ctx) }
        }
      }
      // SUB-R-167: `arr[i]` where `i` is a bare identifier (never a numeric
      // literal — `xs[0]` still refuses below, E026-element-access.ts's own
      // negative-corpus witness) — qadi's own `getByPath` curated-
      // reformulation idiom (`parts[i]`, `parts : ReadonlyArray<string>`).
      // Lowers to `List.getD` with a `""` default (never reached at runtime
      // given the caller's own bounds guard, but still total by
      // construction) — matching `lastD`'s own established String-only
      // default; the same real-compiler gate `lastD` already relies on
      // catches a non-`String` list here too, so no extra scoping check is
      // done at extraction time.
      if (obj !== undefined && idx !== undefined && idx.kind === "Identifier") {
        return { k: "listGetD", list: expr(obj, ctx), idx: expr(idx, ctx) }
      }
      fail(ctx, node, "E026", `array indexing is only supported as "arr[arr.length - 1]" (SUB-R-145), "x[key]" on a guard-narrowed "obj" (SUB-R-169), or "arr[i]" on a String list (SUB-R-167) — got ${slice()}`)
    }
    case "NewExpression": {
      // SUB-R-135: `new Set(arr)` is the dialect's only recognized `new`.
      // CCR-EL-083 fix: an explicit generic type argument (`new
      // Set<PermissionKey>()`) appears as an ORDINARY positional child
      // between the callee and any real value argument (tsgo's own AST
      // shape — verified directly) — TYPE_KINDS-filtered out here so it's
      // never mistaken for a value argument (a real, pre-existing bug: it
      // used to fall straight through to `expr()` and fail there with a
      // confusing "expression kind TypeReference…" message instead of this
      // constructor's own E052). SUB-R-195: zero value args (`new
      // Set<T>()`, no seed array — qadi's own `flattenPermissions`/
      // `roleNames` idiom, Role.ts) is sound as an EMPTY set — identical to
      // `new Set([])`, since `setNew`'s own semantics are "dedup this
      // array's elements" and an empty array dedups to empty.
      const children = kids(node)
      const callee = children[0]
      const args = children.slice(1).filter((c) => !TYPE_KINDS.includes(c.kind))
      if (callee === undefined || callee.kind !== "Identifier" || callee.text !== "Set" || args.length > 1) {
        fail(ctx, node, "E052", `"new ${callee?.text ?? "?"}(...)" is not in the v0 dialect (only "new Set(arr)")`)
      }
      return { k: "setNew", items: args.length === 0 ? { k: "arr", items: [] } : expr(args[0], ctx) }
    }
    case "ArrayLiteralExpression": {
      const children = kids(node)
      const first = children[0]
      if (first !== undefined && first.kind === "SpreadElement") {
        const spreads = children.filter((e) => e.kind === "SpreadElement")
        if (spreads.length > 2) fail(ctx, children[2], "E022", "multiple spreads in one literal (max 2)")
        const spread2Node = spreads[1]
        const spread2 = spread2Node === undefined ? undefined : expr(kids(spread2Node)[0], ctx)
        return {
          k: "spreadConcat",
          head: expr(kids(first)[0], ctx),
          spread2,
          tail: children
            .slice(1)
            .filter((e) => e.kind !== "SpreadElement")
            .map((e) => expr(e, ctx)),
        }
      }
      const misplaced = children.find((e) => e.kind === "SpreadElement")
      if (misplaced !== undefined) {
        fail(ctx, misplaced, "E022", "spread after a plain element (spreads must lead the literal)")
      }
      return { k: "arr", items: children.map((e) => expr(e, ctx)) }
    }
    case "ObjectLiteralExpression": {
      const children = kids(node)
      const first = children[0]
      // SUB-R-178 (CCR-EL-068): `{ _tag: "Tag", ...fields }` — a tagged
      // variant CONSTRUCTOR literal, qadi's own `subject`/`resource`/
      // `literal` idiom (Matcher.ts). Recognized when the first property is
      // `_tag: <StringLiteral>` naming a KNOWN same-module union's variant —
      // checked before the generic object-literal fallback below, the same
      // "first property special-cases the whole node" precedent SUB-R-127's
      // spread-first check already establishes.
      if (
        first !== undefined && first.kind === "PropertyAssignment" &&
        kids(first)[0]?.kind === "Identifier" && kids(first)[0]?.text === "_tag" &&
        lastChild(first)?.kind === "StringLiteral"
      ) {
        const tag = lastChild(first)?.text ?? ""
        const union = ctx.unions.find((u) => u.variants.some((v) => v.tag === tag))
        const variant = union?.variants.find((v) => v.tag === tag)
        if (union !== undefined && variant !== undefined) {
          const provided = new Map<string, ElirExpr>()
          for (const p of children.slice(1)) {
            if (p.kind === "ShorthandPropertyAssignment") {
              const pName = p.text ?? kids(p)[0]?.text ?? ""
              provided.set(pName, { k: "var", name: pName })
            } else if (p.kind === "PropertyAssignment") {
              const pName = kids(p)[0]?.text ?? ""
              provided.set(pName, expr(lastChild(p), ctx))
            } else if (p.kind === "SpreadAssignment") {
              // SUB-R-127/128/155's trailing optional-field spread — qadi's
              // own `hasPermission`/`hasRole`/… idiom (Policy.ts) builds its
              // own `Policy` variant literals this way, the exact same shape
              // an ordinary struct literal already accepts; a union variant
              // constructor needs the identical treatment or every one of
              // these regresses from "extracts" to a bare E023 refusal the
              // moment its own union registers (found via the census: this
              // fixed an 8-declaration Policy.ts regression this CCR's own
              // union front door introduced).
              const resolved = resolveOptionalFieldSpread(kids(p)[0], ctx)
              provided.set(resolved.name, resolved.value)
            } else {
              fail(ctx, p, "E023", `"${tag}" variant literal supports name: value, shorthand, and the optional-field trailing spread only`)
            }
          }
          if (provided.size !== variant.fields.length || variant.fields.some((f) => !provided.has(f.name))) {
            fail(
              ctx,
              node,
              "E012",
              `"${tag}" variant literal must provide exactly its own fields (${variant.fields.map((f) => f.name).join(", ") || "none"})`,
            )
          }
          return {
            k: "unionCons",
            union: union.name,
            tag,
            fields: variant.fields.map((f) => provided.get(f.name)!),
          }
        }
      }
      if (first !== undefined && first.kind === "SpreadAssignment") {
        return {
          k: "objupd",
          base: expr(kids(first)[0], ctx),
          fields: children.slice(1).map((p) => {
            if (p.kind !== "PropertyAssignment") fail(ctx, p, "E023", "spread must be the first element of the literal")
            return { name: kids(p)[0].text ?? "", value: expr(lastChild(p), ctx) }
          }),
        }
      }
      return {
        k: "obj",
        fields: children.map((p) => {
          if (p.kind === "ShorthandPropertyAssignment") {
            const name = p.text ?? kids(p)[0]?.text ?? ""
            return { name, value: { k: "var", name } }
          }
          if (p.kind === "SpreadAssignment") return resolveOptionalFieldSpread(kids(p)[0], ctx)
          if (p.kind !== "PropertyAssignment") fail(ctx, p, "E023", "object literals support name: value and shorthand only")
          const parts = kids(p)
          const fieldName = parts[0]?.text ?? ""
          const valueNode = lastChild(p)
          // SUB-R-147: a numeric literal assigned to a reachFields-overridden
          // `Option Nat` field (SUB-R-141) — the field's type is already
          // known structurally, so this is a targeted wrap, not a general
          // Nat->Option synthesis.
          if (ctx.reachFields.has(fieldName) && valueNode?.kind === "NumericLiteral") {
            return { name: fieldName, value: { k: "someLit", v: expr(valueNode, ctx) } }
          }
          return { name: fieldName, value: expr(valueNode, ctx) }
        }),
      }
    }
    case "SpreadElement":
      return expr(kids(node)[0], ctx)
    case "BinaryExpression": {
      const children = kids(node)
      // SUB-R-159: `typeof v === "..."`, `v === null`/`v !== null`, or an
      // `&&` combination of these (with each other or with `Array.isArray`)
      // — checked before the other whole-expression idioms since it can
      // also compose via `&&` with itself (`typeof v === "object" && v
      // !== null`).
      const jsonTag = jsonTagCheck(node, ctx)
      if (jsonTag !== undefined) return { k: "jsonTagIs", v: expr(jsonTag.v, ctx), tags: [...jsonTag.tags] }
      // SUB-R-176 (CCR-EL-068): `x._tag === "Tag"` on a known-union-typed
      // identifier — checked alongside the jsonTagCheck idiom above, same
      // "structural, whole-expression recognition before the generic binop
      // fallthrough" posture.
      const unionTag = unionTagCheck(node, ctx)
      if (unionTag !== undefined) {
        const arity = ctx.unions.find((u) => u.name === unionTag.union)?.variants.find((v) => v.tag === unionTag.tag)?.fields.length ?? 0
        return { k: "unionTagIs", v: expr(unionTag.v, ctx), union: unionTag.union, tag: unionTag.tag, arity }
      }
      // SUB-R-142/143: `a.length === b.length && a.every((x,i) => x===b[i])`
      // (list equality) / the `<` sibling (strict prefix) — checked before
      // the generic `&&` fallthrough since neither side alone is meaningful
      // (the array-indexing inside `.every` has no standalone lowering).
      const lengthEvery = recognizeLengthEveryIdiom(node, ctx)
      if (lengthEvery !== undefined) return lengthEvery
      // `a ?? b` (SUB-R-132, extended CCR-EL-083/SUB-R-194): only when `a`
      // is provably Option-typed at the ELIR level — Lean's `.getD` needs
      // an actual Option receiver, and without general type inference this
      // dialect can't otherwise tell a plain value from an optional one.
      // Two shapes qualify: an `optProp` (`x?.field`, `x` itself Option-
      // typed) or a plain `prop` (`x.field`, no `?.`) whose `field` is
      // itself declared optional on `x`'s tracked same-module interface
      // (`ctx.paramIfaces`) — qadi's own `config.permissions ?? []` idiom
      // (`Role.ts`): `config` is a REQUIRED param, only its OWN field is
      // optional, so the field read's static type is already `Option T`
      // regardless of which accessor syntax read it.
      if (children.some((c) => c.kind === "QuestionQuestionToken")) {
        const lhs = expr(children[0], ctx)
        const lhsNode = children[0]
        const isPlainOptionField =
          lhs.k === "prop" &&
          lhsNode.kind === "PropertyAccessExpression" &&
          !kids(lhsNode).some((c) => c.kind === "QuestionDotToken") &&
          kids(lhsNode)[0]?.kind === "Identifier" &&
          (() => {
            const recvName = kids(lhsNode)[0]?.text ?? ""
            const ifaceName = ctx.paramIfaces[recvName]
            const field = ifaceName === undefined ? undefined : ctx.ifaces.find((i) => i.name === ifaceName)?.fields.find((f) => f.name === lhs.name)
            return field !== undefined && field.type.k === "opt"
          })()
        if (lhs.k !== "optProp" && !isPlainOptionField) {
          fail(ctx, node, "E051", '`??` is only supported with an `x?.field` left-hand side (SUB-R-132), or `x.field` where `field` is declared optional on `x`\'s tracked same-module interface (SUB-R-194) — its Option-typedness is otherwise not determinable in the v0 dialect')
        }
        return { k: "getD", opt: lhs, fallback: expr(lastChild(node), ctx) }
      }
      const opToken = children.find((c) => BINOP_TOKENS[c.kind] !== undefined)
      if (opToken === undefined) fail(ctx, node, "E024", `BinaryExpression without a supported operator token: "${ctx.file.source.slice(node.pos, node.end).slice(0, 60)}"`)
      // SUB-R-141: `a.reach < b.reach` on a reachFields-overridden field —
      // `Option Nat` has no core-Lean `<` instance (deliberately: "unbounded
      // is greater" is domain semantics, not a general order on Option),
      // so this exact shape lowers to a dedicated total helper instead of
      // the generic binop.
      if (BINOP_TOKENS[opToken.kind] === "<") {
        const l = children[0]
        const r = lastChild(node)
        const lField = l?.kind === "PropertyAccessExpression" ? kids(l)[kids(l).length - 1]?.text : undefined
        const rField = r?.kind === "PropertyAccessExpression" ? kids(r)[kids(r).length - 1]?.text : undefined
        if (lField !== undefined && lField === rField && ctx.reachFields.has(lField)) {
          return { k: "reachLt", l: expr(l, ctx), r: expr(r, ctx) }
        }
      }
      // T-M0-08 (E027): JS `===`/`!==` on object-typed operands is REFERENCE
      // identity; the model lowers this to structural `=` (emitLean's binop)
      // — two equal-looking distinct objects compare false in JS and true in
      // the model (08 review P-6). Refuse when EITHER operand's DECLARED
      // type is known non-primitive and the other side is not a literal:
      // identity against `undefined`/`null`/a tag string is exact in the
      // model (none/some and widened-primitive matches track JS), identity
      // between two objects never is. Unresolvable operands (locals, call
      // results, property chains — the dialect has no general type
      // inference) stay allowed, never guessed; primitives keep working.
      const eqOp = BINOP_TOKENS[opToken.kind]
      if (eqOp === "===" || eqOp === "!==") {
        const lNode = children[0]
        const rNode = lastChild(node)
        const lType = declaredBinopType(lNode, ctx)
        const rType = declaredBinopType(rNode, ctx)
        const lObject = lType !== undefined && !isPrimitiveBinopType(lType)
        const rObject = rType !== undefined && !isPrimitiveBinopType(rType)
        // Value-position `undefined` parses as an Identifier with the text
        // "undefined" (see orOfUndefinedChecks), not an UndefinedKeyword.
        const isLiteralOperand = (e: JNode | undefined): boolean =>
          e !== undefined && (BINOP_LITERAL_KINDS[e.kind] === true || (e.kind === "Identifier" && e.text === "undefined"))
        const lLiteral = isLiteralOperand(lNode)
        const rLiteral = isLiteralOperand(rNode)
        if ((lObject && !rLiteral) || (rObject && !lLiteral)) {
          fail(ctx, node, "E027", "`===`/`!==` between object-typed operands — JS compares references, the model's `=` compares structurally, so equal-looking distinct objects disagree. Compare primitives, compare against a literal (`undefined`/`null`/a tag string), or test identity via a primitive key")
        }
      }
      return { k: "binop", op: eqOp, l: expr(children[0], ctx), r: expr(lastChild(node), ctx) }
    }
    case "PrefixUnaryExpression": {
      // SUB-R-159: `!Array.isArray(v)` / `!isPlainObject(v)`-shaped negation
      // of a jsonTagCheck-recognized expression — checked before the
      // undefined-narrowing negation below (`inner.k === "isSome"`), which
      // never applies to a `jsonTagIs` result.
      const jsonTag = jsonTagCheck(node, ctx)
      if (jsonTag !== undefined) return { k: "jsonTagIs", v: expr(jsonTag.v, ctx), tags: [...jsonTag.tags] }
      const inner = expr(lastChild(node), ctx)
      if (inner.k === "isSome") return { k: "isNone", opt: inner.opt }
      if (inner.k === "isNone") return { k: "isSome", opt: inner.opt }
      // CCR-EL-065: `!Object.hasOwn(...)` — a general Bool negation, not an
      // undefined-narrowing one. Narrowly gated to the one Bool-returning
      // node kind this shape actually needs, not every ElirExpr kind, to
      // keep this fallback from silently accepting something unintended.
      if (inner.k === "jsonObjHasOwn") return { k: "boolNot", v: inner }
      // CCR-EL-081: `!(a && b)`/`!(a === b)`/… — a comparison or `&&`/`||`
      // combination is ALWAYS Bool-typed by construction in this dialect
      // (no numeric/bitwise `&`/`|` exist in `BINOP_TOKENS` at all, and
      // `&&`/`||` only ever combine boolean conditions throughout the
      // accepted subset) — qadi's own `!(Number.isInteger(capacity) &&
      // capacity > 0)` idiom (DecisionSinkFeed.ts). Excludes `+`/`-`
      // (`BINOP_TOKENS`'s only non-Bool-returning members) explicitly,
      // the same narrow-whitelist posture the `jsonObjHasOwn` case above
      // already takes.
      if (inner.k === "binop" && inner.op !== "+" && inner.op !== "-") return { k: "boolNot", v: inner }
      fail(ctx, node, "E025", 'unary "!" is supported only on undefined-narrowing conditions')
    }
    case "ConditionalExpression": {
      const meaningful = kids(node).filter((c) => !c.kind.endsWith("Token"))
      // SUB-R-204 (CCR-EL-088): `arr.length === 1 ? arr[0] : fallback` — the
      // WHOLE ternary, checked before the generic fallback below since
      // neither `arr.length === 1` nor `arr[0]` is meaningful alone (the
      // same "combo, not either half" posture the length/every idiom
      // above already takes).
      const sole = soleOrCheck(meaningful[0], meaningful[1], ctx)
      if (sole !== undefined) return { k: "soleOr", list: sole, fallback: expr(meaningful[2], ctx) }
      return { k: "ternary", cond: expr(meaningful[0], ctx), then: expr(meaningful[1], ctx), else: expr(meaningful[2], ctx) }
    }
    case "TemplateExpression": {
      const children = kids(node)
      const head = children[0]
      const parts: ElirExpr[] = [{ k: "str", v: head?.text ?? "" }]
      for (const span of children.slice(1)) {
        const spanKids = kids(span)
        // Interpolants are wrapped in toString so the Lean emission is
        // type-honest regardless of the interpolant's type (v0 corpus
        // interpolates Nat only).
        parts.push({ k: "call", fn: "toString", args: [expr(spanKids[0], ctx)] })
        parts.push({ k: "str", v: lastChild(span)?.text ?? "" })
      }
      return { k: "concatStr", parts: parts.filter((p) => !(p.k === "str" && p.v === "")) }
    }
    case "ParenthesizedExpression":
      return expr(kids(node)[0], ctx)
    case "NonNullExpression": // T-P6-27: a v0 index read is total (never an Option), so `xs[i]!` lowers as `xs[i]`; any other operand falls to E026
      if (kids(node)[0]?.kind === "ElementAccessExpression") return expr(kids(node)[0], ctx)
    default:
      fail(ctx, node, "E026", `expression kind "${node.kind}" is not in the v0 dialect: "${ctx.file.source.slice(node.pos, node.end).slice(0, 60)}"`)
  }
}

/** Narrowing conditions: `v !== undefined` -> isSome, `v === undefined` -> isNone.
 * Inside the matching branch, reads of `v` become unwraps; mutation between
 * check and read is impossible in the v0 dialect (no reassignment). */
function condOf(node: JNode, ctx: Ctx): { condExpr: ElirExpr; narrowed?: string } {
  if (node.kind === "PrefixUnaryExpression") {
    // !(v === undefined) — negated narrowing: isSome, then-branch positive.
    let inner = lastChild(node)
    while (inner !== undefined && inner.kind === "ParenthesizedExpression") inner = lastChild(inner)
    if (inner !== undefined && inner.kind === "BinaryExpression") {
      const r = condOf(inner, ctx)
      if (r.condExpr.k === "isSome") return { condExpr: { k: "isNone", opt: r.condExpr.opt }, narrowed: r.narrowed }
      if (r.condExpr.k === "isNone") return { condExpr: { k: "isSome", opt: r.condExpr.opt }, narrowed: r.narrowed }
    }
    return { condExpr: expr(node, ctx) }
  }
  if (node.kind !== "BinaryExpression") return { condExpr: expr(node, ctx) }
  const children = kids(node)
  const token = children[1]
  const op = token === undefined ? "" : (BINOP_TOKENS[token.kind] ?? "")
  if (op !== "===" && op !== "!==") return { condExpr: expr(node, ctx) }
  // In expression position TS-go parses undefined as an Identifier, not a keyword.
  const undefSide = children.find((c) => c.kind === "Identifier" && c.text === "undefined")
  const varSide = undefSide === undefined ? undefined : children.find((c) => c !== undefSide)
  if (undefSide !== undefined && varSide !== undefined && varSide.kind !== "Identifier") {
    fail(ctx, node, "E045", "undefined-narrowing requires a bare-identifier subject (property subjects are deferred)")
  }
  if (undefSide !== undefined && varSide !== undefined && varSide.kind === "Identifier") {
    const v: ElirExpr = { k: "var", name: varSide.text ?? "" }
  return { condExpr: op === "!==" ? { k: "isSome", opt: v } : { k: "isNone", opt: v }, narrowed: varSide.text ?? "" }
  }
  return { condExpr: expr(node, ctx) }
}

/** SUB-R-157: `a === undefined || b === undefined` (any number of operands
 * chained) — a guard-narrowing case `condOf`'s own OR-handling doesn't
 * cover: it lowers the WHOLE condition correctly as a plain boolean
 * `||`-of-equalities (semantically fine for the condition itself), but
 * returns no narrowed name at all, so nothing downstream marks `a`/`b` as
 * Some-narrowed for the guard's early-return continuation — qadi's own
 * `unionFields` idiom (Decision.ts): `if (a === undefined || b ===
 * undefined) return undefined`. This is checked SEPARATELY, structurally,
 * on the raw syntax (each operand must be exactly `ident === undefined`),
 * and used only to widen which names the trailing continuation narrows —
 * it does not change how the condition itself lowers. */
function orOfUndefinedChecks(node: JNode): string[] | undefined {
  if (node.kind === "ParenthesizedExpression") return orOfUndefinedChecks(kids(node)[0])
  if (node.kind !== "BinaryExpression") return undefined
  const kidsN = kids(node)
  const opTok = kidsN.find((c) => BINOP_TOKENS[c.kind] !== undefined)
  if (opTok === undefined) return undefined
  const op = BINOP_TOKENS[opTok.kind]
  if (op === "||") {
    const l = orOfUndefinedChecks(kidsN[0])
    const r = orOfUndefinedChecks(kidsN[kidsN.length - 1])
    return l === undefined || r === undefined ? undefined : [...l, ...r]
  }
  if (op !== "===") return undefined
  const undefSide = kidsN.find((c) => c.kind === "Identifier" && c.text === "undefined")
  const varSide = undefSide === undefined ? undefined : kidsN.find((c) => c !== undefSide && c.kind === "Identifier")
  return undefSide === undefined || varSide === undefined ? undefined : [varSide.text ?? ""]
}

function substituteUnwrap(e: ElirExpr, name: string): ElirExpr {
  switch (e.k) {
    case "var":
      return e.name === name ? { k: "unwrap", opt: e } : e
    case "prop":
      return { k: "prop", obj: substituteUnwrap(e.obj, name), name: e.name }
    case "call":
      return { k: "call", fn: e.fn, args: e.args.map((a) => substituteUnwrap(a, name)) }
    case "find":
      return { ...e, list: substituteUnwrap(e.list, name), pred: substituteUnwrap(e.pred, name) }
    case "map":
      return e.param === name ? e : { ...e, list: substituteUnwrap(e.list, name), body: substituteUnwrap(e.body, name) }
    case "arr":
      return { k: "arr", items: e.items.map((i) => substituteUnwrap(i, name)) }
    case "spreadConcat":
      return { k: "spreadConcat", head: substituteUnwrap(e.head, name), tail: e.tail.map((t) => substituteUnwrap(t, name)) }
    case "obj":
      return { k: "obj", fields: e.fields.map((f) => ({ name: f.name, value: substituteUnwrap(f.value, name) })) }
    case "objupd":
      return { k: "objupd", base: substituteUnwrap(e.base, name), fields: e.fields.map((f) => ({ name: f.name, value: substituteUnwrap(f.value, name) })) }
    case "binop":
      return { k: "binop", op: e.op, l: substituteUnwrap(e.l, name), r: substituteUnwrap(e.r, name) }
    case "ternary":
      return { k: "ternary", cond: substituteUnwrap(e.cond, name), then: substituteUnwrap(e.then, name), else: substituteUnwrap(e.else, name) }
    case "len":
      return { k: "len", list: substituteUnwrap(e.list, name) }
    case "isSome":
    case "isNone":
      return { k: e.k, opt: substituteUnwrap(e.opt, name) }
    case "unwrap":
      return { k: "unwrap", opt: substituteUnwrap(e.opt, name) }
    case "optmap":
      return e.param === name ? e : { ...e, opt: substituteUnwrap(e.opt, name), body: substituteUnwrap(e.body, name) }
    case "optProp":
      return { ...e, opt: substituteUnwrap(e.opt, name) }
    case "getD":
      return { k: "getD", opt: substituteUnwrap(e.opt, name), fallback: substituteUnwrap(e.fallback, name) }
    case "concatStr":
      return { k: "concatStr", parts: e.parts.map((p) => substituteUnwrap(p, name)) }
    default:
      return e
  }
}

function narrowedExpr(e: ElirExpr, narrowed: ReadonlyArray<string>): ElirExpr {
  return narrowed.reduce((acc, name) => substituteUnwrap(acc, name), e)
}

function stmts(
  nodes: ReadonlyArray<JNode>,
  narrowed: ReadonlyArray<string> = [],
  ctx: Ctx,
  svcVars: Readonly<Record<string, string>> = {},
): ElirStmt[] {
  const out: ElirStmt[] = []
  for (const node of nodes) {
    if (node.kind === "VariableStatement") {
      const list = firstOfKind(node, "VariableDeclarationList")
      if (list !== undefined && ctx.file.source.slice(list.pos, list.end).startsWith("let")) {
        fail(ctx, node, "E030", "declarations must be const (let is not in the v0 dialect)")
      }
      const decl = list === undefined ? undefined : firstOfKind(list, "VariableDeclaration")
      if (decl === undefined) fail(ctx, node, "E030", "declarations must be `const name = initializer`")
      const declKids = kids(decl)
      const nameNode = declKids[0]
      const init = lastChild(decl)
      if (nameNode === undefined || init === undefined || nameNode.kind !== "Identifier") {
        fail(ctx, decl, "E030", "declarations must be `const name = initializer`")
      }
      if (init.kind === "YieldExpression") {
        const y = yieldPort(init, ctx, svcVars)
        const n = nameNode.text ?? ""
        out.push({ k: "let", name: n, init: narrowedExpr(y.expr, narrowed) })
        if (y.bound !== undefined) svcVars = { ...svcVars, [n]: y.bound }
        continue
      }
      const initExpr = expr(init, ctx)
      // SUB-R-135: a const initialized by `new Set(...)` is tracked so a
      // later `.has()` on it resolves as Set membership (SUB-R-136).
      if (initExpr.k === "setNew") ctx.setVars[nameNode.text ?? ""] = true
      // CCR-EL-090 (SUB-R-208): a const initialized by a call to an
      // already-known strMap-returning same-module function (SUB-R-202)
      // is tracked so a later `.get()` on it resolves as strMap lookup.
      if (initExpr.k === "call" && ctx.strMapFns.has(initExpr.fn)) ctx.strMapVars[nameNode.text ?? ""] = true
      out.push({ k: "let", name: nameNode.text ?? "", init: narrowedExpr(initExpr, narrowed) })
      continue
    }
    if (node.kind === "IfStatement") {
      const ifKids = kids(node)
      const condNode = ifKids[0]
      const thenNode = ifKids[1]
      // SUB-R-134: `if (cond) return expr;` without braces — a single bare
      // return, and only a return (any other bare statement stays E031).
      const thenIsBareReturn = thenNode !== undefined && thenNode.kind === "ReturnStatement"
      if (condNode === undefined || thenNode === undefined || (thenNode.kind !== "Block" && !thenIsBareReturn)) {
        fail(ctx, node, "E031", "if branches must be blocks")
      }
      // SUB-R-162: save the ENCLOSING scope's narrowing (never blanket-
      // cleared) — restored verbatim once this `if` (condition, then-branch
      // AND else-branch) is fully processed. A NESTED `if` (qadi's own
      // `getByPath` curated-reformulation idiom: an inner `Object.hasOwn`
      // guard inside an outer `obj`-tag guard) needs the outer narrowing
      // still visible while lowering its OWN condition and body — restoring
      // to a blanket `{}` instead of the saved value would lose it. A
      // SIBLING `if` at the same level sees `savedNarrowed` exactly as
      // before (qadi's own sequential-sibling-guards idiom, `lengthOf`'s
      // `if (Array.isArray(value)) …; if (typeof value === "string") …`
      // — for a top-level `if`, `savedNarrowed` is `{}` either way, so this
      // generalization changes nothing for that case).
      const savedNarrowed = ctx.jsonNarrowed
      ctx.jsonNarrowed = { ...savedNarrowed }
      // CCR-EL-068: `unionNarrowed` gets the SAME save/restore-around-the-
      // whole-`if` discipline as `jsonNarrowed` above, for the same reason
      // (a nested `if`'s own condition/body can still see the enclosing
      // narrowing; a sibling `if` never inherits one it didn't establish).
      const savedUnionNarrowed = ctx.unionNarrowed
      ctx.unionNarrowed = { ...savedUnionNarrowed }
      const cRaw = condOf(condNode, ctx)
      const c = { condExpr: narrowedExpr(cRaw.condExpr, narrowed), narrowed: cRaw.narrowed }
      const negatedNarrow = condNode.kind === "PrefixUnaryExpression" && c.narrowed !== undefined
      const branchNarrowed = c.narrowed !== undefined && (opOf(condNode, ctx) === "!==" || negatedNarrow) ? c.narrowed : undefined
      const thenNodes = thenIsBareReturn ? [thenNode] : kids(thenNode)
      // SUB-R-162: every single-tag jsonTagCheck narrowing found across the
      // condition (an `&&`-chain may narrow several DIFFERENT identifiers
      // independently, qadi's own `containsValue` idiom) applies to the
      // THEN branch, layered on top of whatever the enclosing scope already
      // narrowed — restored to `savedNarrowed` (not leaked sideways) once
      // this `if` is done.
      for (const { name, tag } of collectJsonNarrowings(condNode, ctx)) ctx.jsonNarrowed[name] = tag
      // SUB-R-177: a single `x._tag === "Tag"` narrowing (no `&&`-chain
      // composition — see `unionTagCheck`'s own doc comment) applies to the
      // THEN branch the same way.
      const unionTag = unionTagCheck(condNode, ctx)
      if (unionTag !== undefined && unionTag.v.kind === "Identifier") {
        ctx.unionNarrowed[unionTag.v.text ?? ""] = { union: unionTag.union, tag: unionTag.tag }
      }
      const thenStmts = stmts(thenNodes, branchNarrowed === undefined ? narrowed : [...narrowed, branchNarrowed], ctx, svcVars)
      ctx.jsonNarrowed = savedNarrowed
      ctx.unionNarrowed = savedUnionNarrowed
      const branches: Array<{ cond: ElirExpr; stmts: ElirStmt[] }> = [{ cond: c.condExpr, stmts: thenStmts }]
      const elseNode = ifKids[2]
      let elseStmts: ElirStmt[] = []
      let trailing: JNode[] = []
      if (elseNode === undefined) {
        trailing = nodes.slice(nodes.indexOf(node) + 1)
      } else if (elseNode.kind === "IfStatement") {
        elseStmts = stmts([elseNode], narrowed, ctx, svcVars)
      } else if (elseNode.kind === "Block") {
        elseStmts = stmts(kids(elseNode), narrowed, ctx, svcVars)
      }
      out.push({ k: "if", branches, elseStmts })
      // Early-return guard on an Option: `if (v === undefined) { return … }`
      // narrows v to Some for the whole continuation (the emitter renders the
      // return-none shape as a total match; other early returns as ite).
      const pushed = out[out.length - 1]
      const isNoneGuard =
        pushed.k === "if" &&
        pushed.elseStmts.length === 0 &&
        pushed.branches.length === 1 &&
        pushed.branches[0].cond.k === "isNone" &&
        pushed.branches[0].cond.opt.k === "var" &&
        pushed.branches[0].stmts.length > 0 &&
        pushed.branches[0].stmts[pushed.branches[0].stmts.length - 1].k === "return"
      if (isNoneGuard) {
        const v = (pushed.branches[0].cond.opt as { k: "var"; name: string }).name
        if (trailing.length > 0) {
          out.push(...stmts(trailing, [...narrowed, v], ctx, svcVars))
          return out
        }
      }
      // SUB-R-157: the OR-of-undefined-checks sibling of the guard above —
      // `if (a === undefined || b === undefined) { return … }` narrows
      // EVERY named operand for the trailing continuation.
      const orNarrowedNames = isNoneGuard ? undefined : orOfUndefinedChecks(condNode)
      const isOrNoneGuard =
        orNarrowedNames !== undefined &&
        orNarrowedNames.length > 1 &&
        pushed.k === "if" &&
        pushed.elseStmts.length === 0 &&
        pushed.branches.length === 1 &&
        pushed.branches[0].stmts.length > 0 &&
        pushed.branches[0].stmts[pushed.branches[0].stmts.length - 1].k === "return"
      if (isOrNoneGuard && orNarrowedNames !== undefined) {
        if (trailing.length > 0) {
          out.push(...stmts(trailing, [...narrowed, ...orNarrowedNames], ctx, svcVars))
          return out
        }
      }
        // CCR-EL-043 fix: an else-less if consumes the rest of the block —
        // pushing trailing and continuing would visit those nodes twice (the
        // duplicates were invisible only because the emitter's if/else shaping
        // absorbed them).
        if (trailing.length > 0) {
          out.push(...stmts(trailing, narrowed, ctx, svcVars))
          return out
        }
        continue
    }
    if (node.kind === "SwitchStatement") {
      // CCR-EL-072 (SUB-R-180, E033): `switch (x._tag) { case "A": …; case
      // "B": …; default: … }` — qadi's own `evaluateMatcher`/`resolveRef`
      // idiom (Matcher.ts) — desugars to the EXACT SAME `ElirStmt` "if"
      // shape a hand-written if/else-if chain over `unionTagIs`/
      // `unionUnwrap` already produces (SUB-R-176/177), so the emitter
      // needs zero changes: every case becomes one `if`-branch (a
      // `unionTagIs` condition on the discriminant, narrowing it for that
      // one case's own body, exactly like the if-statement handling
      // above); an explicit `default:` becomes `elseStmts`; with NO
      // default, the switch must be EXHAUSTIVE over the matched union's
      // own variants (TypeScript's own compile-time guarantee — the
      // dialect re-verifies it structurally since it doesn't run tsc
      // itself) and the LAST case becomes `elseStmts` unconditionally
      // (mirroring how a hand-written exhaustive if-chain always ends in a
      // plain `else`, never one more `else if`).
      const switchKids = kids(node)
      const discriminantNode = switchKids[0]
      const caseBlock = switchKids[1]
      if (discriminantNode === undefined || caseBlock === undefined || caseBlock.kind !== "CaseBlock") {
        fail(ctx, node, "E033", "malformed switch statement")
      }
      const discKids = kids(discriminantNode)
      const discField = discKids[discKids.length - 1]?.text
      const subject = discKids[0]
      if (discriminantNode.kind !== "PropertyAccessExpression" || discField !== "_tag" || subject === undefined || subject.kind !== "Identifier") {
        fail(ctx, node, "E033", 'switch is only supported as a union-tag dispatch: "switch (x._tag) { case \\"Tag\\": … }"')
      }
      const subjName = subject.text ?? ""
      const clauses = kids(caseBlock)
      const caseClauses = clauses.filter((c) => c.kind === "CaseClause")
      const defaultClauses = clauses.filter((c) => c.kind === "DefaultClause")
      if (defaultClauses.length > 1 || clauses.length !== caseClauses.length + defaultClauses.length) {
        fail(ctx, node, "E033", "switch supports case/default clauses only, at most one default")
      }
      const bodyOfClause = (clause: JNode, dropFirst: boolean): ReadonlyArray<JNode> => {
        const ck = kids(clause)
        const raw = dropFirst ? ck.slice(1) : ck
        return raw.length === 1 && raw[0].kind === "Block" ? kids(raw[0]) : raw
      }
      const caseInfo = caseClauses.map((clause) => {
        const labelNode = kids(clause)[0]
        if (labelNode?.kind !== "StringLiteral") fail(ctx, clause, "E033", "switch case labels must be string literals")
        return { clause, tag: labelNode.text ?? "" }
      })
      const firstTag = caseInfo[0]?.tag
      const hasDefault = defaultClauses.length === 1
      // CCR-EL-073: with named-union flattening (SUB-R-181), a module can
      // now hold two unions where one's tag set is a strict subset of the
      // other's (qadi's own `EvaluationError` ⊂ `QadiError`) — every case
      // tag can then match MORE than one union, so resolution can no longer
      // stop at the FIRST union containing the first tag alone (that broke
      // on `errorCode`'s own `QadiError` switch, wrongly resolving to the
      // narrower `EvaluationError`). Instead: every candidate union must
      // contain EVERY case tag: with no default, require an EXACT match
      // (variant count === case count, the only way to verify
      // exhaustiveness); with a default, prefer the NARROWEST containing
      // union — flattening only ever GROWS a tag set, so the narrowest
      // match is the most specific real union the switch could target.
      const candidates = ctx.unions.filter((u) => caseInfo.every(({ tag }) => u.variants.some((v) => v.tag === tag)))
      if (candidates.length === 0) {
        fail(ctx, node, "E033", `switch discriminant "${subjName}._tag" does not narrow to a same-module union (no variant named "${firstTag ?? "?"}")`)
      }
      const union = hasDefault
        ? candidates.slice().sort((a, b) => a.variants.length - b.variants.length)[0]
        : candidates.find((u) => u.variants.length === caseInfo.length)
      if (union === undefined) {
        const narrowest = candidates.slice().sort((a, b) => a.variants.length - b.variants.length)[0]
        fail(ctx, node, "E033", `switch over "${narrowest.name}" has no default clause and doesn't cover all ${narrowest.variants.length} variants (${caseInfo.length} cases) — the dialect can't verify exhaustiveness`)
      }
      const branchCases = hasDefault ? caseInfo : caseInfo.slice(0, -1)
      const branches = branchCases.map(({ clause, tag }) => {
        const variant = union.variants.find((v) => v.tag === tag)
        if (variant === undefined) fail(ctx, clause, "E033", `switch case "${tag}" does not name a variant of "${union.name}"`)
        const cond: ElirExpr = { k: "unionTagIs", v: { k: "var", name: subjName }, union: union.name, tag, arity: variant.fields.length }
        const savedUnionNarrowed = ctx.unionNarrowed
        ctx.unionNarrowed = { ...savedUnionNarrowed, [subjName]: { union: union.name, tag } }
        const caseStmts = stmts(bodyOfClause(clause, true), narrowed, ctx, svcVars)
        ctx.unionNarrowed = savedUnionNarrowed
        return { cond, stmts: caseStmts }
      })
      const elseSource = hasDefault ? defaultClauses[0] : caseInfo[caseInfo.length - 1].clause
      const elseIsDefault = hasDefault
      const savedUnionNarrowedElse = ctx.unionNarrowed
      if (!elseIsDefault) {
        const lastTag = caseInfo[caseInfo.length - 1].tag
        ctx.unionNarrowed = { ...savedUnionNarrowedElse, [subjName]: { union: union.name, tag: lastTag } }
      }
      const elseBodyRaw = bodyOfClause(elseSource, !elseIsDefault)
      const elseBody = elseIsDefault ? stripNeverExhaustivenessIdiom(elseBodyRaw) : elseBodyRaw
      const elseStmts = stmts(elseBody, narrowed, ctx, svcVars)
      ctx.unionNarrowed = savedUnionNarrowedElse
      out.push({ k: "if", branches, elseStmts })
      continue
    }
    if (node.kind === "ReturnStatement") {
      const ret = kids(node)[0]
      if (ret !== undefined && ret.kind === "YieldExpression") {
        const call = kids(ret).find((c) => c.kind === "CallExpression")
        const callee = call === undefined ? undefined : kids(call)[0]
        const calleeName =
          callee === undefined || callee.kind !== "PropertyAccessExpression"
            ? ""
            : kids(callee).map((p) => p.text ?? "").join(".")
        if (call !== undefined && calleeName === ctx.adapter.api.fail) {
          const arg = kids(call).slice(1)[0]
          if (arg === undefined) fail(ctx, call, "E035", "Effect.fail without an error value")
          out.push({ k: "return", expr: { k: "fail", err: expr(arg, ctx) } })
          continue
        }
        const y = yieldPort(ret, ctx, svcVars)
        if (y.expr.k !== "portCall") {
          fail(ctx, ret, "E035", "a port value cannot be returned (return the result of `yield* port.op(x)`)")
        }
        out.push({ k: "return", expr: y.expr })
        continue
      }
      out.push({ k: "return", expr: narrowedExpr(expr(ret, ctx), narrowed) })
      continue
    }
    fail(ctx, node, "E033", `statement kind "${node.kind}" is not in the v0 dialect`)
  }
  return out
}

function opOf(node: JNode, ctx: Ctx): string {
  const token = kids(node)[1]
  if (token === undefined) return ""
  if (BINOP_TOKENS[token.kind] !== undefined) return BINOP_TOKENS[token.kind]
  fail(ctx, token, "E024", `operator "${token.kind}" is not in the v0 dialect`)
}

/** svc-0 (CCR-EL-043): resolve a `yield*` target — a Context.GenericTag
 * reference binds the port value; `port.op(args)` on an identifier bound to a
 * tag is a named port call. Everything else is the pre-existing E035. */
function yieldPort(
  node: JNode,
  ctx: Ctx,
  svcVars: Readonly<Record<string, string>>,
): { expr: ElirExpr; bound?: string } {
  const target = lastChild(node)
  if (target === undefined) fail(ctx, node, "E035", "yield* without a target")
  if (target.kind === "Identifier") {
    const tag = target.text ?? ""
    if (ctx.tags[tag] !== undefined) return { expr: { k: "getService", service: tag }, bound: tag }
    fail(ctx, node, "E035", `yield* target "${tag}" is neither a Context.GenericTag declaration nor a service-op call`)
  }
  if (target.kind === "CallExpression") {
    const callee = kids(target)[0]
    if (callee !== undefined && callee.kind === "PropertyAccessExpression") {
      const parts = kids(callee)
      const recv = parts[0]
      const op = parts[parts.length - 1]?.text ?? ""
      const recvName = recv !== undefined && recv.kind === "Identifier" ? recv.text ?? "" : ""
      // The service is the TAG (the Ports field name derives from it) — the
      // receiver is either a variable bound via `yield* Tag` or the tag itself.
      const svc = svcVars[recvName] ?? recvName
      if (ctx.tags[svc] !== undefined) {
        return {
          expr: { k: "portCall", service: svc, op, args: kids(target).slice(1).map((a) => expr(a, ctx)) },
        }
      }
      fail(ctx, target, "E020", `method ".${op}()" on "${recvName}" is not in the v0 dialect (svc-0 recognizes service receivers: a tag identifier or a value bound via \`yield* Tag\`)`)
    }
  }
  fail(ctx, node, "E035", "unsupported yield* form (svc-0 supports `yield* Tag` and `yield* port.op(x)`)")
}

/** svc-0 (CCR-EL-043): does this statement mention a port (getService/portCall)? */
function stmtUsesServices(s: ElirStmt): boolean {
  switch (s.k) {
    case "let":
      return exprUsesServices(s.init)
    case "return":
      return exprUsesServices(s.expr)
    case "if":
      return s.branches.some((b) => exprUsesServices(b.cond) || b.stmts.some(stmtUsesServices)) || s.elseStmts.some(stmtUsesServices)
  }
}

function exprUsesServices(e: ElirExpr): boolean {
  switch (e.k) {
    case "getService":
    case "portCall":
      return true
    case "find":
    case "filter":
      return exprUsesServices(e.list) || exprUsesServices(e.pred)
    case "map":
      return exprUsesServices(e.list) || exprUsesServices(e.body)
    case "optmap":
      return exprUsesServices(e.opt) || exprUsesServices(e.body)
    case "arr":
      return e.items.some(exprUsesServices)
    case "spreadConcat":
      return exprUsesServices(e.head) || (e.spread2 !== undefined && exprUsesServices(e.spread2)) || e.tail.some(exprUsesServices)
    case "obj":
      return e.fields.some((f) => exprUsesServices(f.value))
    case "objupd":
      return exprUsesServices(e.base) || e.fields.some((f) => exprUsesServices(f.value))
    case "binop":
      return exprUsesServices(e.l) || exprUsesServices(e.r)
    case "ternary":
      return exprUsesServices(e.cond) || exprUsesServices(e.then) || exprUsesServices(e.else)
    case "len":
      return exprUsesServices(e.list)
    case "isSome":
    case "isNone":
    case "unwrap":
    case "optProp":
      return exprUsesServices(e.opt)
    case "getD":
      return exprUsesServices(e.opt) || exprUsesServices(e.fallback)
    case "concatStr":
      return e.parts.some(exprUsesServices)
    case "call":
      return e.args.some(exprUsesServices)
    case "prop":
      return exprUsesServices(e.obj)
    default:
      return false
  }
}

function bodyOf(
  body: JNode,
  ctx: Ctx,
  svcVars: Readonly<Record<string, string>> = {},
): { stmts: ElirStmt[]; effect: boolean } {
  if (body.kind === "Block") {
    return { stmts: stmts(kids(body), undefined, ctx, svcVars), effect: false }
  }
  if (body.kind === "ParenthesizedExpression") {
    const inner = kids(body)[0]
    if (inner !== undefined && inner.kind === "ObjectLiteralExpression") {
      return { stmts: [{ k: "return", expr: expr(inner, ctx) }], effect: false }
    }
  }
  if (body.kind === "Block") {
    // CCR-EL-049: `function f(): R { return Effect.gen(function* () { … }) }`
    // — a block whose single statement returns the gen wrapper lowers as the
    // gen body itself (the immediate-yield identity, MOD-EL-001).
    const rets = body.children?.filter((c) => c.kind === "ReturnStatement") ?? []
    if (rets.length === 1) {
      const ret = rets[0]!
      const retExpr = kids(ret)[0]
      if (retExpr !== undefined && retExpr.kind === "CallExpression") {
        const callCallee = kids(retExpr)[0]
        if (callCallee !== undefined && qualifiedText(callCallee, ctx) === ctx.adapter.api.gen) {
          const innerFn = kids(retExpr).find((c) => c.kind === "FunctionExpression")
          const innerBlock = innerFn === undefined ? undefined : lastChild(innerFn)
          if (innerFn !== undefined && innerBlock !== undefined && innerBlock.kind === "Block") {
            return { stmts: stmts(kids(innerBlock), undefined, ctx, {}), effect: true }
          }
        }
      }
    }
  }
  if (body.kind === "CallExpression") {
    const children = kids(body)
    const callee = children[0]
    const calleeName = callee === undefined ? "" : qualifiedText(callee, ctx)
    if (calleeName === ctx.adapter.api.gen) {
      const innerFn = children[1]
      if (innerFn !== undefined && innerFn.kind === "FunctionExpression") {
        const kidsList = kids(innerFn)
        const block = lastChild(innerFn)
        if (block !== undefined && block.kind === "Block") {
          const out = { stmts: stmts(kids(block), undefined, ctx, svcVars), effect: true }
          return out
        }
      }
    }
  }
  // Expression-bodied arrows: the body IS the returned expression — expr()
  // validates it against the dialect (E02x codes for anything unsupported).
  return { stmts: [{ k: "return", expr: expr(body, ctx) }], effect: false }
}

/** svc-0 (CCR-EL-043): recognize `const Tag = Context.GenericTag<Iface>()` —
 * the port declaration. Returns undefined for any other statement. */
function tagDeclOf(statement: JNode, ctx: Ctx): { tag: string; iface: string } | undefined {
  if (statement.kind !== "VariableStatement") return undefined
  const decl = firstOfKind(statement, "VariableDeclarationList") === undefined
    ? undefined
    : firstOfKind(firstOfKind(statement, "VariableDeclarationList")!, "VariableDeclaration")
  if (decl === undefined) return undefined
  const nameNode = kids(decl)[0]
  const init = lastChild(decl)
  if (nameNode === undefined || init === undefined || init.kind !== "CallExpression") return undefined
  const callee = kids(init)[0]
  if (callee === undefined || qualifiedText(callee, ctx) !== ctx.adapter.api.genericTag) return undefined
  const ifaceNode = kids(init).find((c) => c.kind === "TypeReference")
  const ifaceName = ifaceNode === undefined ? "" : firstOfKind(ifaceNode, "Identifier")?.text ?? ""
  if (ifaceName === "") {
    fail(ctx, init, "E046", "Context.GenericTag requires its service interface type argument: Context.GenericTag<Iface>()")
  }
  const tag = nameNode.text ?? ""
  if (tag === "") fail(ctx, nameNode, "E046", "tag declaration without a name")
  return { tag, iface: ifaceName }
}

/** CCR-EL-087 (E043 Layer-wiring slice): recognize a bare `Layer.succeed(Tag,
 * value)` call, returning the tag's own identifier text. Used to detect DI
 * wiring — a concrete Layer never needs verification, since svc-0's Ports
 * structure is abstract everywhere a proof references it (see the
 * `layerSucceed` adapter field's own doc comment). Returns undefined for any
 * other call shape (including a non-Identifier first argument), so a
 * deviating call still falls through to the ordinary refusal path. */
function layerSucceedTagOf(node: JNode, ctx: Ctx): string | undefined {
  if (node.kind !== "CallExpression") return undefined
  const callKids = kids(node)
  const callee = callKids[0]
  if (callee === undefined || qualifiedText(callee, ctx) !== ctx.adapter.api.layerSucceed) return undefined
  const tagArg = callKids[1]
  if (tagArg === undefined || tagArg.kind !== "Identifier") return undefined
  return tagArg.text ?? ""
}

/** CCR-EL-087: the SAME wiring recognition as `layerSucceedTagOf`, extended
 * onto a `(...) => Layer.Layer<...>` builder — qadi's own
 * `signatureHistoryFromSignatures`/`decisionHistoryFromEvents`/… idiom
 * (a function that builds arbitrary local state, often a `Map`, then hands
 * back `Layer.succeed(Tag, {...})` as its LAST statement). None of that
 * local state is ever verification-relevant for the same reason the bare
 * form isn't, so the whole function body is skipped, not just its final
 * return — deliberately NOT attempting to lower the (possibly dialect-
 * exceeding, e.g. Map-building or function-valued-field) statements before
 * it. A concise (expression-bodied) arrow is checked directly; a block-
 * bodied arrow is checked only at its OWN last statement — a Layer builder
 * with a Layer.succeed return buried earlier/mid-body still refuses
 * honestly, rather than this guessing which branch is "the real one". */
function layerSucceedWiringArrowOf(node: JNode, ctx: Ctx): string | undefined {
  if (node.kind !== "ArrowFunction") return undefined
  const arrowKids = kids(node)
  const gtIdx = arrowKids.findIndex((c) => c.kind === "EqualsGreaterThanToken")
  const body = gtIdx >= 0 ? arrowKids[gtIdx + 1] : undefined
  if (body === undefined) return undefined
  if (body.kind !== "Block") return layerSucceedTagOf(body, ctx)
  const bodyStmts = kids(body)
  const last = bodyStmts[bodyStmts.length - 1]
  if (last === undefined || last.kind !== "ReturnStatement") return undefined
  const retExpr = lastChild(last)
  return retExpr === undefined ? undefined : layerSucceedTagOf(retExpr, ctx)
}

/** svc-0 class-form (CCR-EL-057): recognize
 * `class X extends Context.Service<X, Shape>()("tag") { … }` — Effect 4's
 * real service-class shape (qadi's own, used everywhere in core), a second
 * syntactic front door onto the SAME port registry `tagDeclOf`'s const form
 * feeds. The tag registered is the CLASS NAME (what `yield* X` and a static
 * accessor's `X.use(...)` both reference), not the string-literal argument,
 * which is wire-identity metadata svc-0 does not need. Returns undefined for
 * any other statement (including a class that does not extend
 * `Context.Service`, which is out of v0 scope and refused elsewhere). */
function classServiceDeclOf(statement: JNode, ctx: Ctx): { tag: string; iface: string } | undefined {
  if (statement.kind !== "ClassDeclaration") return undefined
  const nameNode = firstOfKind(statement, "Identifier")
  const heritage = kids(statement).find((c) => c.kind === "HeritageClause")
  if (nameNode === undefined || heritage === undefined) return undefined
  const exprWithArgs = kids(heritage).find((c) => c.kind === "ExpressionWithTypeArguments")
  const outerCall = exprWithArgs === undefined ? undefined : kids(exprWithArgs)[0]
  if (outerCall === undefined || outerCall.kind !== "CallExpression") return undefined
  const outerKids = kids(outerCall)
  const innerCall = outerKids[0]
  const tagArg = outerKids[1]
  if (innerCall === undefined || innerCall.kind !== "CallExpression" || tagArg === undefined || tagArg.kind !== "StringLiteral") {
    return undefined
  }
  const innerKids = kids(innerCall)
  const callee = innerKids[0]
  if (callee === undefined || qualifiedText(callee, ctx) !== ctx.adapter.api.genericTag) return undefined
  const typeRefs = innerKids.slice(1).filter((c) => c.kind === "TypeReference")
  const shapeRef = typeRefs[1]
  const ifaceName = shapeRef === undefined ? "" : firstOfKind(shapeRef, "Identifier")?.text ?? ""
  if (typeRefs.length !== 2 || ifaceName === "") {
    fail(
      ctx,
      innerCall,
      "E046",
      "class-form Context.Service requires both type arguments: Context.Service<Self, Shape>()(\"tag\")",
    )
  }
  const tag = nameNode.text ?? ""
  if (tag === "") fail(ctx, nameNode, "E046", "class-form service declaration without a name")
  return { tag, iface: ifaceName }
}

/** CCR-EL-073 (E044 class-tagged-data slice): recognize a class-form tagged
 * DATA declaration (as opposed to `classServiceDeclOf`'s class-form
 * SERVICE) — qadi's own `Errors.ts`/`Decision.ts`/`DecisionRecord.ts` idiom,
 * four call shapes:
 *
 * - `class X extends Schema.TaggedError<X>()("Tag", {…}) {}`
 * - `class X extends Schema.TaggedClass<X>()("Tag", {…}) {}`
 *   (a DOUBLE call — the outer call's own callee is itself a call; fields
 *   are a `Schema.Struct`-style object literal, mapped via
 *   `schemaObjectFields`, the same as a `Schema.TaggedStruct` variant.)
 * - `class X extends Data.TaggedError("Tag")<{…}> {}`
 * - `class X extends Data.TaggedClass("Tag")<{…}> {}`
 *   (a SINGLE call; the field `TypeLiteral` is the class's own type
 *   argument — a SIBLING of the call under `ExpressionWithTypeArguments`,
 *   not nested inside it — mapped via `propSignatureFields`, the same as a
 *   plain interface's own members.)
 *
 * Returns `undefined` for any other class (including a class-form service,
 * which the caller tries first) — the caller decides whether that is
 * refusable. The registered `tag` is the call's own string-literal argument
 * (the actual `_tag` runtime value), not necessarily the class name, though
 * every real qadi instance of this idiom keeps them identical. */
function classTaggedDataDeclOf(
  statement: JNode,
  ctx: Ctx,
): { name: string; tag: string; fields: ReadonlyArray<ElirParam> } | undefined {
  if (statement.kind !== "ClassDeclaration") return undefined
  const nameNode = firstOfKind(statement, "Identifier")
  const heritage = kids(statement).find((c) => c.kind === "HeritageClause")
  if (nameNode === undefined || heritage === undefined) return undefined
  const exprWithArgs = kids(heritage).find((c) => c.kind === "ExpressionWithTypeArguments")
  if (exprWithArgs === undefined) return undefined
  const ewaKids = kids(exprWithArgs)
  const call = ewaKids[0]
  if (call === undefined || call.kind !== "CallExpression") return undefined
  const callKids = kids(call)
  const name = nameNode.text ?? ""

  const inner = callKids[0]
  if (inner !== undefined && inner.kind === "CallExpression") {
    const innerCallee = kids(inner)[0]
    const head = innerCallee === undefined ? "" : qualifiedText(innerCallee, ctx)
    if (head !== "Schema.TaggedError" && head !== "Schema.TaggedClass") return undefined
    const tagArg = callKids[1]
    if (tagArg?.kind !== "StringLiteral") return undefined
    const fields = schemaObjectFields(callKids[2], ctx)
    if (fields === undefined) return undefined
    return { name, tag: tagArg.text ?? "", fields }
  }

  const callee = callKids[0]
  const head = callee === undefined ? "" : qualifiedText(callee, ctx)
  if (head !== "Data.TaggedError" && head !== "Data.TaggedClass") return undefined
  const tagArg = callKids[1]
  const fieldsLit = ewaKids[1]
  if (tagArg?.kind !== "StringLiteral" || fieldsLit === undefined || fieldsLit.kind !== "TypeLiteral") return undefined
  const fields = propSignatureFields(kids(fieldsLit).filter((p) => p.kind === "PropertySignature"), ctx)
  if (fields === undefined) return undefined
  return { name, tag: tagArg.text ?? "", fields }
}

/** CCR-EL-075 (E044 bare-data-wrapper slice): recognize `class X extends
 * Data.Class<Input> {}` — qadi's own `DecisionHistory.ts`/
 * `RelationshipResolver.ts` idiom (`ActedEvent`, `ActedAnywhere`,
 * `RelationshipEdge`), the UNTAGGED sibling of `classTaggedDataDeclOf`: no
 * call at all (`Data.Class` is used directly as a generic base, never
 * invoked), and no `_tag` — `X` copies `Input`'s OWN fields verbatim. `Input`
 * must be a SAME-MODULE interface already registered in `ctx.ifaces`
 * (source order, the same convention `interface X extends Y` and svc-0's
 * tag pre-pass already rely on) — `undefined` otherwise, including for any
 * OTHER class shape (the caller tries this last). */
function classDataWrapperDeclOf(
  statement: JNode,
  ctx: Ctx,
): { name: string; fields: ReadonlyArray<ElirParam> } | undefined {
  if (statement.kind !== "ClassDeclaration") return undefined
  const nameNode = firstOfKind(statement, "Identifier")
  const heritage = kids(statement).find((c) => c.kind === "HeritageClause")
  if (nameNode === undefined || heritage === undefined) return undefined
  const exprWithArgs = kids(heritage).find((c) => c.kind === "ExpressionWithTypeArguments")
  if (exprWithArgs === undefined) return undefined
  const ewaKids = kids(exprWithArgs)
  const base = ewaKids[0]
  if (base === undefined || qualifiedText(base, ctx) !== "Data.Class") return undefined
  const inputRef = ewaKids[1]
  const inputName = inputRef?.kind === "TypeReference" ? firstOfKind(inputRef, "Identifier")?.text : undefined
  const input = inputName === undefined ? undefined : ctx.ifaces.find((i) => i.name === inputName)
  if (input === undefined) return undefined
  return { name: nameNode.text ?? "", fields: input.fields }
}

/** svc-0 class-form (CCR-EL-057): `static readonly name = (params) =>
 * X.use((r) => r.op(args))` — the one-step-accessor idiom qadi's class-form
 * services use everywhere in place of `yield* Tag`. Lowers to the same
 * `portCall` ElirExpr the yield*-based path produces, in return position
 * (EL-COMP-002: "return-position: verbatim application" — no unwrap-match
 * needed, the op's own `Except E R` IS the function's return value).
 * Returns undefined for any class member that is not this exact shape —
 * the caller decides whether that is refusable or fine to skip (an empty
 * class body has no members to match in the first place). */
function classAccessorFnOf(member: JNode, ctx: Ctx, className: string, iface: string): ElirFn | undefined {
  if (member.kind !== "PropertyDeclaration") return undefined
  const mkids = kids(member)
  if (!mkids.some((c) => c.kind === "StaticKeyword")) return undefined
  const nameNode = firstOfKind(member, "Identifier")
  const arrow = lastChild(member)
  if (nameNode === undefined || arrow === undefined || arrow.kind !== "ArrowFunction") return undefined
  const arrowKids = kids(arrow)
  const gtIndex = arrowKids.findIndex((c) => c.kind === "EqualsGreaterThanToken")
  const params = arrowKids.slice(0, gtIndex).filter((p) => p.kind === "Parameter")
  const bodyExpr = arrowKids[gtIndex + 1]
  if (bodyExpr === undefined || bodyExpr.kind !== "CallExpression") return undefined
  const bkids = kids(bodyExpr)
  const callee = bkids[0]
  if (callee === undefined || callee.kind !== "PropertyAccessExpression") return undefined
  const ck = kids(callee)
  const recv = ck[0]
  const method = ck[ck.length - 1]?.text ?? ""
  if (recv === undefined || recv.kind !== "Identifier" || recv.text !== className || method !== "use") return undefined
  const cbArrow = bkids[1]
  if (cbArrow === undefined || cbArrow.kind !== "ArrowFunction") return undefined
  const cbParam = kids(cbArrow).find((p) => p.kind === "Parameter")
  const cbParamName = cbParam === undefined ? "" : firstOfKind(cbParam, "Identifier")?.text ?? ""
  const cbBody = lastChild(cbArrow)
  if (cbBody === undefined || cbBody.kind !== "CallExpression") return undefined
  const cbk = kids(cbBody)
  const opCallee = cbk[0]
  if (opCallee === undefined || opCallee.kind !== "PropertyAccessExpression") return undefined
  const opk = kids(opCallee)
  const opRecv = opk[0]
  const op = opk[opk.length - 1]?.text ?? ""
  if (opRecv === undefined || opRecv.kind !== "Identifier" || opRecv.text !== cbParamName) return undefined

  const retType = ctx.svcOpRet[iface]?.[op]
  if (retType === undefined) {
    fail(ctx, member, "E046", `"${className}.${op}" is not a declared operation of service interface "${iface}"`)
  }
  const paramTypes = params.map((p) => {
    const pName = firstOfKind(p, "Identifier")?.text ?? ""
    const typeNode = kids(p).find((c) => TYPE_KINDS.includes(c.kind))
    if (pName === "" || typeNode === undefined) fail(ctx, p, "E042", "service accessor parameters require explicit types")
    return { name: pName, type: paramType(p, typeNode, ctx) }
  })
  const args = cbk.slice(1).map((a) => expr(a, ctx))
  const portCallExpr: ElirExpr = { k: "portCall", service: className, op, args }
  return {
    name: nameNode.text ?? "",
    params: paramTypes,
    ret: retType,
    effect: false,
    body: [{ k: "return", expr: portCallExpr }],
  }
}

export function extractModule(fixturePath: string, censusMode = false): ElirModule {
  const adapter = adapterFor(installedEffectVersion())
  const file = parseFixture(fixturePath)
  // svc-0 pre-pass: the tag table must exist before bodies are lowered, so a
  // `yield* Tag` anywhere in the module resolves regardless of source order.
  const tags: Record<string, string> = {}
  const ifaces: ElirIface[] = []
  const unions: ElirUnion[] = []
  const ctx: Ctx = { file, filePath: fixturePath, adapter, tags, helpers: indexHelpers(file), reachFields: indexReachFields(file.root), ifaces, unions, optionalReceivers: {}, paramIfaces: {}, setVars: {}, strMapFns: new Set(), strMapVars: {}, svcOpRet: {}, jsonNarrowed: {}, unionNarrowed: {} }
  for (const statement of kids(file.root)) {
    const decl = tagDeclOf(statement, ctx) ?? classServiceDeclOf(statement, ctx)
    if (decl !== undefined) tags[decl.tag] = decl.iface
  }
  const aliases: Array<{ name: string; target: ElirType }> = []
  const vals: ElirVal[] = []
  const fns: ElirFn[] = []
  const services: ElirService[] = []
  // DP-M03 census (CCR-EL-048): per-declaration extraction accounting on
  // non-curated source. In census mode a refusal is RECORDED (with rollback
  // of the partial declaration) instead of aborting the module.
  const census: CensusRow[] = []
  for (const statement of kids(file.root)) {
    if (statement.kind === "ImportDeclaration" || statement.kind === "EndOfFile") continue
    const mark = { i: ifaces.length, u: unions.length, a: aliases.length, v: vals.length, f: fns.length, s: services.length }
    try {
      extractStatement(statement, ctx, ifaces, unions, aliases, vals, fns, services)
    } catch (e) {
      if (!(e instanceof ExtractError) || !censusMode) throw e
      ifaces.length = mark.i
      unions.length = mark.u
      aliases.length = mark.a
      vals.length = mark.v
      fns.length = mark.f
      services.length = mark.s
      const name = firstOfKind(statement, "Identifier")?.text ?? statement.kind
      census.push({ kind: statement.kind, name, code: e.code, message: e.message })
    }
  }
  return { irVersion: "elir/0", source: fixturePath.split("/").at(-1) ?? fixturePath, ifaces, unions, aliases, vals, fns, services, census }
}

/** Synthetic-node builder for {@link iterativeJsonDepthWalk}'s resynthesis:
 * `pos`/`end` always point at the REAL statement being resynthesized (never
 * an arbitrary/empty range) — `extractStatement`'s own `let`-vs-`const`
 * check (SUB-R-030) reads `ctx.file.source.slice(list.pos, list.end))`, and
 * every synthesized declaration stands in for a `const` in the real source,
 * so pointing at the real statement's own span is always safe (it, too, is
 * a `const`) without needing a separate "synthetic source text" side
 * channel. */
function synN(kind: string, at: JNode, children?: ReadonlyArray<JNode>, text?: string): JNode {
  return { kind, pos: at.pos, end: at.end, children, text }
}

/** Scans `ctx.file`'s own top-level statements for a same-module `const
 * <name> = (<p>: unknown): <p> is Record<string, unknown> => typeof <p> ===
 * "object" && <p> !== null && !Array.isArray(<p>)` — `DecodeDepthGuard.ts`/
 * `FieldPath.ts`'s own identically-shaped `isPlainObject` helper (their own
 * doc comments note the duplication: "matching FieldPath.ts's identically-
 * named predicate"). Verified structurally, never assumed from the call
 * site's identifier text alone — the same "refuse/resolve narrowly, never
 * guess" posture every other same-module-helper lookup in this file takes. */
function isPlainObjectHelperName(ctx: Ctx): string | undefined {
  for (const statement of kids(ctx.file.root)) {
    if (statement.kind !== "VariableStatement") continue
    const list = firstOfKind(statement, "VariableDeclarationList")
    const decl = list === undefined ? undefined : firstOfKind(list, "VariableDeclaration")
    if (decl === undefined) continue
    const nameNode = kids(decl)[0]
    if (nameNode?.kind !== "Identifier") continue
    const init = lastChild(decl)
    if (init?.kind !== "ArrowFunction") continue
    const ak = kids(init)
    const params = ak.filter((k) => k.kind === "Parameter")
    if (params.length !== 1) continue
    const pName = firstOfKind(params[0], "Identifier")?.text
    if (pName === undefined) continue
    const gtIdx = ak.findIndex((k) => k.kind === "EqualsGreaterThanToken")
    const body = gtIdx >= 0 ? ak[gtIdx + 1] : undefined
    if (body !== undefined && isPlainObjectBodyShape(body, pName)) return nameNode.text ?? ""
  }
  return undefined
}

/** `typeof <p> === "object" && <p> !== null && !Array.isArray(<p>)`,
 * structurally (left-associated `&&`). */
function isPlainObjectBodyShape(node: JNode, pName: string): boolean {
  if (node.kind !== "BinaryExpression") return false
  const k = kids(node)
  if (k.length !== 3 || k[1]?.kind !== "AmpersandAmpersandToken") return false
  const left = k[0]
  const right = k[2]
  if (left?.kind !== "BinaryExpression") return false
  const lk = kids(left)
  if (lk.length !== 3 || lk[1]?.kind !== "AmpersandAmpersandToken") return false
  const typeofCheck = lk[0]
  const notNullCheck = lk[2]
  if (typeofCheck?.kind !== "BinaryExpression") return false
  const tk = kids(typeofCheck)
  if (tk.length !== 3 || tk[1]?.kind !== "EqualsEqualsEqualsToken") return false
  if (tk[0]?.kind !== "TypeOfExpression" || firstOfKind(tk[0], "Identifier")?.text !== pName) return false
  if (tk[2]?.kind !== "StringLiteral" || tk[2].text !== "object") return false
  if (notNullCheck?.kind !== "BinaryExpression") return false
  const nk = kids(notNullCheck)
  if (nk.length !== 3 || nk[1]?.kind !== "ExclamationEqualsEqualsToken") return false
  if (nk[0]?.kind !== "Identifier" || nk[0].text !== pName || nk[2]?.kind !== "NullKeyword") return false
  if (right?.kind !== "PrefixUnaryExpression") return false
  const callExpr = kids(right)[0]
  if (callExpr?.kind !== "CallExpression") return false
  const ck = kids(callExpr)
  if (ck[0]?.kind !== "PropertyAccessExpression") return false
  const calleeK = kids(ck[0])
  if (calleeK[0]?.text !== "Array" || calleeK[1]?.text !== "isArray") return false
  return ck[1]?.kind === "Identifier" && ck[1].text === pName
}

/** `<dAssign>`'s value is `<frameVar>.depth + 1`. */
function isFrameDepthPlusOne(node: JNode | undefined, frameVar: string): boolean {
  if (node?.kind !== "BinaryExpression") return false
  const k = kids(node)
  if (k.length !== 3 || k[1]?.kind !== "PlusToken" || k[2]?.kind !== "NumericLiteral" || k[2].text !== "1") return false
  if (k[0]?.kind !== "PropertyAccessExpression") return false
  const lk = kids(k[0])
  return lk[0]?.text === frameVar && lk[1]?.text === "depth"
}

/** A `for (const x of <iterable>) <stackVar>.push({ value: …, depth:
 * <frameVar>.depth + 1 })` — braced or bare-statement body, both real
 * qadi's `exceedsJsonDepth` uses (SUB-R-193's own two branches). Returns
 * the loop variable's name. */
function forOfPushBody(forOf: JNode, stackVar: string): string | undefined {
  const fk = kids(forOf)
  if (fk.length !== 3) return undefined
  const [declList, , bodyStmt] = fk
  if (declList.kind !== "VariableDeclarationList") return undefined
  const decl = firstOfKind(declList, "VariableDeclaration")
  const loopVar = decl === undefined ? undefined : firstOfKind(decl, "Identifier")?.text
  if (loopVar === undefined) return undefined
  const stmtsList = bodyStmt.kind === "Block" ? kids(bodyStmt) : [bodyStmt]
  if (stmtsList.length !== 1 || stmtsList[0].kind !== "ExpressionStatement") return undefined
  const call = kids(stmtsList[0])[0]
  if (call?.kind !== "CallExpression") return undefined
  const ck = kids(call)
  if (ck[0]?.kind !== "PropertyAccessExpression") return undefined
  const calleeK = kids(ck[0])
  if (calleeK[0]?.text !== stackVar || calleeK[1]?.text !== "push") return undefined
  if (ck[1]?.kind !== "ObjectLiteralExpression") return undefined
  return loopVar
}

/** The array branch: `for (const item of <frameVar>.value) stack.push({
 * value: item, depth: frame.depth + 1 })`. */
function matchArrForOfPush(forOf: JNode, stackVar: string, frameVar: string): string | undefined {
  const iterable = kids(forOf)[1]
  if (iterable?.kind !== "PropertyAccessExpression") return undefined
  const ik = kids(iterable)
  if (ik[0]?.text !== frameVar || ik[1]?.text !== "value") return undefined
  const loopVar = forOfPushBody(forOf, stackVar)
  if (loopVar === undefined) return undefined
  const bodyStmt = kids(forOf)[2]
  const stmtsList = bodyStmt.kind === "Block" ? kids(bodyStmt) : [bodyStmt]
  const call = kids(stmtsList[0])[0]
  const obj = kids(call)[1]
  const assigns = kids(obj).filter((a) => a.kind === "PropertyAssignment")
  if (assigns.length !== 2) return undefined
  const vAssign = assigns.find((a) => firstOfKind(a, "Identifier")?.text === "value")
  const dAssign = assigns.find((a) => firstOfKind(a, "Identifier")?.text === "depth")
  if (vAssign === undefined || dAssign === undefined) return undefined
  const vExpr = lastChild(vAssign)
  if (vExpr?.kind !== "Identifier" || vExpr.text !== loopVar) return undefined
  return isFrameDepthPlusOne(lastChild(dAssign), frameVar) ? loopVar : undefined
}

/** The object branch: `for (const key of Object.keys(<frameVar>.value))
 * stack.push({ value: frame.value[key], depth: frame.depth + 1 })`. */
function matchObjForOfPush(forOf: JNode, stackVar: string, frameVar: string): string | undefined {
  const iterable = kids(forOf)[1]
  if (iterable?.kind !== "CallExpression") return undefined
  const ik = kids(iterable)
  if (ik[0]?.kind !== "PropertyAccessExpression") return undefined
  const ikCallee = kids(ik[0])
  if (ikCallee[0]?.text !== "Object" || ikCallee[1]?.text !== "keys") return undefined
  if (ik[1]?.kind !== "PropertyAccessExpression") return undefined
  const ikTarget = kids(ik[1])
  if (ikTarget[0]?.text !== frameVar || ikTarget[1]?.text !== "value") return undefined
  const loopVar = forOfPushBody(forOf, stackVar)
  if (loopVar === undefined) return undefined
  const bodyStmt = kids(forOf)[2]
  const stmtsList = bodyStmt.kind === "Block" ? kids(bodyStmt) : [bodyStmt]
  const call = kids(stmtsList[0])[0]
  const obj = kids(call)[1]
  const assigns = kids(obj).filter((a) => a.kind === "PropertyAssignment")
  if (assigns.length !== 2) return undefined
  const vAssign = assigns.find((a) => firstOfKind(a, "Identifier")?.text === "value")
  const dAssign = assigns.find((a) => firstOfKind(a, "Identifier")?.text === "depth")
  if (vAssign === undefined || dAssign === undefined) return undefined
  const vExpr = lastChild(vAssign)
  if (vExpr?.kind !== "ElementAccessExpression") return undefined
  const vek = kids(vExpr)
  if (vek[0]?.kind !== "PropertyAccessExpression") return undefined
  const vekTarget = kids(vek[0])
  if (vekTarget[0]?.text !== frameVar || vekTarget[1]?.text !== "value") return undefined
  if (vek[1]?.kind !== "Identifier" || vek[1].text !== loopVar) return undefined
  return isFrameDepthPlusOne(lastChild(dAssign), frameVar) ? loopVar : undefined
}

/** CCR-EL-082 (E033, SUB-R-193): real qadi's `exceedsJsonDepth`
 * (`DecodeDepthGuard.ts`) idiom, and its `SinkCodec.ts`/`Hydration.ts`
 * siblings per their own doc comments — an "iterative, explicit
 * array-backed stack of `{ value, depth }` frames, walked with `while
 * (stack.length > 0)`" DFS, deliberately not recursion, "so the guard
 * itself cannot be the thing that overflows" (`DecodeDepthGuard.ts`'s own
 * module doc). Structurally IDENTICAL, statement for statement, across
 * every real call site.
 *
 * This is a genuinely different capability from general `while`/mutable-
 * stack support (which this dialect still does not have, and which would
 * need a real termination-proof strategy for an ARBITRARY imperative walk —
 * a research-grade problem, not an extraction one): instead of interpreting
 * the iterative form literally, this recognizes the EXACT idiom
 * structurally (refusing, never guessing, on any deviation) and
 * RESYNTHESIZES it as the natural structurally-recursive Lean function the
 * source's own doc comment says it is behaviorally equivalent to — fan-out
 * via `.some()` over an `arr`'s elements / an `obj`'s field values, `depth`
 * threaded as an ordinary extra Nat parameter — the EXACT shape
 * `fixtures/apps/json-depth-guard.ts`'s `exceedsJsonDepthRec` (CCR-EL-064)
 * already proves sound and compiling: Lean's own structural recursion on
 * the `Json` argument needs no explicit stack to avoid a native call-stack
 * overflow the way V8 does, so the iterative rewrite's entire reason to
 * exist is a JS-runtime concern this dialect's target doesn't share.
 *
 * Returns the two statements to extract IN PLACE of the matched one — a
 * private recursive helper (never itself a v0 "declaration" a caller could
 * reference; real qadi's own two-param public signature is preserved
 * exactly) plus the public wrapper — or `undefined` on ANY structural
 * mismatch, so the caller falls through to the ordinary `bodyOf` attempt
 * (which fails with the plain E033 `WhileStatement` message unless some
 * OTHER already-supported shape happens to match). */
function iterativeJsonDepthWalk(
  fnName: string,
  rootParamName: string,
  maxDepthParamName: string,
  bodyNode: JNode,
  statement: JNode,
  ctx: Ctx,
): { helperStmt: JNode; wrapperStmt: JNode } | undefined {
  if (bodyNode.kind !== "Block") return undefined
  const top = kids(bodyNode)
  if (top.length !== 3) return undefined
  const [stackStmt, whileStmt, retFalseStmt] = top
  if (stackStmt.kind !== "VariableStatement" || whileStmt.kind !== "WhileStatement" || retFalseStmt.kind !== "ReturnStatement") return undefined
  if (kids(retFalseStmt)[0]?.kind !== "FalseKeyword") return undefined

  // `const <stackVar>: Array<{ value: unknown; depth: number }> = [{ value: <rootParamName>, depth: 0 }]`
  const stackList = firstOfKind(stackStmt, "VariableDeclarationList")
  const stackDecl = stackList === undefined ? undefined : firstOfKind(stackList, "VariableDeclaration")
  if (stackDecl === undefined) return undefined
  const stackDeclKids = kids(stackDecl)
  const stackNameNode = stackDeclKids[0]
  if (stackNameNode?.kind !== "Identifier") return undefined
  const stackVar = stackNameNode.text ?? ""
  const stackTypeNode = stackDeclKids.find((k) => k.kind === "TypeReference")
  if (stackTypeNode === undefined || firstOfKind(stackTypeNode, "Identifier")?.text !== "Array") return undefined
  const elemLit = kids(stackTypeNode).find((k) => k.kind === "TypeLiteral")
  if (elemLit === undefined) return undefined
  const elemProps = kids(elemLit).filter((k) => k.kind === "PropertySignature")
  if (elemProps.length !== 2) return undefined
  const valueField = elemProps.find((p) => firstOfKind(p, "Identifier")?.text === "value")
  const depthField = elemProps.find((p) => firstOfKind(p, "Identifier")?.text === "depth")
  if (valueField === undefined || depthField === undefined) return undefined
  if (!kids(valueField).some((k) => k.kind === "UnknownKeyword")) return undefined
  if (!kids(depthField).some((k) => k.kind === "NumberKeyword")) return undefined
  const stackInit = lastChild(stackDecl)
  if (stackInit?.kind !== "ArrayLiteralExpression") return undefined
  const initItems = kids(stackInit)
  if (initItems.length !== 1 || initItems[0].kind !== "ObjectLiteralExpression") return undefined
  const initAssigns = kids(initItems[0]).filter((k) => k.kind === "PropertyAssignment")
  if (initAssigns.length !== 2) return undefined
  const initValue = initAssigns.find((a) => firstOfKind(a, "Identifier")?.text === "value")
  const initDepth = initAssigns.find((a) => firstOfKind(a, "Identifier")?.text === "depth")
  if (initValue === undefined || initDepth === undefined) return undefined
  const initValueExpr = lastChild(initValue)
  if (initValueExpr?.kind !== "Identifier" || initValueExpr.text !== rootParamName) return undefined
  const initDepthExpr = lastChild(initDepth)
  if (initDepthExpr?.kind !== "NumericLiteral" || initDepthExpr.text !== "0") return undefined

  // `while (<stackVar>.length > 0) { … }`
  const whileKids = kids(whileStmt)
  const whileCond = whileKids[0]
  const whileBody = whileKids[1]
  if (whileCond === undefined || whileBody === undefined || whileBody.kind !== "Block") return undefined
  if (whileCond.kind !== "BinaryExpression") return undefined
  const wc = kids(whileCond)
  if (wc.length !== 3 || wc[1]?.kind !== "GreaterThanToken" || wc[2]?.kind !== "NumericLiteral" || wc[2].text !== "0") return undefined
  if (wc[0]?.kind !== "PropertyAccessExpression") return undefined
  const wcKids = kids(wc[0])
  if (wcKids[0]?.text !== stackVar || wcKids[1]?.text !== "length") return undefined

  const bodyStmts = kids(whileBody)
  if (bodyStmts.length !== 4) return undefined
  const [popStmt, undefGuard, depthGuard, dispatchIf] = bodyStmts

  // `const <frameVar> = <stackVar>.pop()`
  if (popStmt.kind !== "VariableStatement") return undefined
  const popList = firstOfKind(popStmt, "VariableDeclarationList")
  const popDecl = popList === undefined ? undefined : firstOfKind(popList, "VariableDeclaration")
  if (popDecl === undefined) return undefined
  const popNameNode = kids(popDecl)[0]
  if (popNameNode?.kind !== "Identifier") return undefined
  const frameVar = popNameNode.text ?? ""
  const popInit = lastChild(popDecl)
  if (popInit?.kind !== "CallExpression") return undefined
  const popInitKids = kids(popInit)
  if (popInitKids.length !== 1 || popInitKids[0].kind !== "PropertyAccessExpression") return undefined
  const popCallee = kids(popInitKids[0])
  if (popCallee[0]?.text !== stackVar || popCallee[1]?.text !== "pop") return undefined

  // `if (<frameVar> === undefined) break`
  if (undefGuard.kind !== "IfStatement") return undefined
  const ugKids = kids(undefGuard)
  if (ugKids.length !== 2 || ugKids[1]?.kind !== "BreakStatement") return undefined
  const ugCond = ugKids[0]
  if (ugCond?.kind !== "BinaryExpression") return undefined
  const ugc = kids(ugCond)
  if (ugc.length !== 3 || ugc[0]?.kind !== "Identifier" || ugc[0].text !== frameVar || ugc[1]?.kind !== "EqualsEqualsEqualsToken" || ugc[2]?.kind !== "Identifier" || ugc[2].text !== "undefined") return undefined

  // `if (<frameVar>.depth > <maxDepthParamName>) return true`
  if (depthGuard.kind !== "IfStatement") return undefined
  const dgKids = kids(depthGuard)
  if (dgKids.length !== 2 || dgKids[1]?.kind !== "ReturnStatement" || kids(dgKids[1])[0]?.kind !== "TrueKeyword") return undefined
  const dgCond = dgKids[0]
  if (dgCond?.kind !== "BinaryExpression") return undefined
  const dgc = kids(dgCond)
  if (dgc.length !== 3 || dgc[1]?.kind !== "GreaterThanToken") return undefined
  if (dgc[0]?.kind !== "PropertyAccessExpression") return undefined
  const dgcLeft = kids(dgc[0])
  if (dgcLeft[0]?.text !== frameVar || dgcLeft[1]?.text !== "depth") return undefined
  if (dgc[2]?.kind !== "Identifier" || dgc[2].text !== maxDepthParamName) return undefined

  // `if (Array.isArray(<frameVar>.value)) { … } else if (<isPlainObject>(<frameVar>.value)) { … }`
  if (dispatchIf.kind !== "IfStatement") return undefined
  const diKids = kids(dispatchIf)
  const arrCond = diKids[0]
  const arrThen = diKids[1]
  const elseNode = diKids[2]
  if (arrCond?.kind !== "CallExpression") return undefined
  const arrCondKids = kids(arrCond)
  if (arrCondKids[0]?.kind !== "PropertyAccessExpression") return undefined
  const arrCallee = kids(arrCondKids[0])
  if (arrCallee[0]?.text !== "Array" || arrCallee[1]?.text !== "isArray") return undefined
  if (arrCondKids[1]?.kind !== "PropertyAccessExpression") return undefined
  const arrTargetKids = kids(arrCondKids[1])
  if (arrTargetKids[0]?.text !== frameVar || arrTargetKids[1]?.text !== "value") return undefined
  if (arrThen?.kind !== "Block") return undefined
  const arrThenStmts = kids(arrThen)
  if (arrThenStmts.length !== 1 || arrThenStmts[0].kind !== "ForOfStatement") return undefined
  if (matchArrForOfPush(arrThenStmts[0], stackVar, frameVar) === undefined) return undefined

  if (elseNode?.kind !== "IfStatement") return undefined
  const eiKids = kids(elseNode)
  if (eiKids.length !== 2) return undefined
  const objCond = eiKids[0]
  const objThen = eiKids[1]
  if (objCond?.kind !== "CallExpression") return undefined
  const objCondKids = kids(objCond)
  const objCallee = objCondKids[0]
  if (objCallee?.kind !== "Identifier" || objCallee.text !== isPlainObjectHelperName(ctx)) return undefined
  if (objCondKids[1]?.kind !== "PropertyAccessExpression") return undefined
  const objTargetKids = kids(objCondKids[1])
  if (objTargetKids[0]?.text !== frameVar || objTargetKids[1]?.text !== "value") return undefined
  if (objThen?.kind !== "Block") return undefined
  const objThenStmts = kids(objThen)
  if (objThenStmts.length !== 1 || objThenStmts[0].kind !== "ForOfStatement") return undefined
  if (matchObjForOfPush(objThenStmts[0], stackVar, frameVar) === undefined) return undefined

  return synthJsonDepthWalk(fnName, rootParamName, maxDepthParamName, statement)
}

/** Builds the two synthetic top-level statements {@link
 * iterativeJsonDepthWalk} resolves to — matching `fixtures/apps/
 * json-depth-guard.ts`'s already-proven `exceedsJsonDepthRec`/
 * `exceedsJsonDepth` shape node for node (CCR-EL-064), verified by
 * construction against that fixture's own parsed AST during development. */
function synthJsonDepthWalk(fnName: string, rootParamName: string, maxDepthParamName: string, at: JNode): { helperStmt: JNode; wrapperStmt: JNode } {
  const helperName = `${fnName}Rec`
  const id = (text: string) => synN("Identifier", at, undefined, text)
  const num = (text: string) => synN("NumericLiteral", at, undefined, text)
  const pae = (obj: JNode, prop: string) => synN("PropertyAccessExpression", at, [obj, id(prop)])
  const call = (callee: JNode, args: ReadonlyArray<JNode>) => synN("CallExpression", at, [callee, ...args])
  const plus1 = (v: string) => synN("BinaryExpression", at, [id(v), synN("PlusToken", at), num("1")])
  const param = (name: string, typeKind: string) => synN("Parameter", at, [id(name), synN(typeKind, at)])
  const gt = synN("EqualsGreaterThanToken", at)
  const recCall = (arg0: JNode) => call(id(helperName), [arg0, id("maxDepth"), plus1("depth")])

  const depthGuard = synN("IfStatement", at, [
    synN("BinaryExpression", at, [id("depth"), synN("GreaterThanToken", at), id("maxDepth")]),
    synN("ReturnStatement", at, [synN("TrueKeyword", at)]),
  ])
  const arrBranch = synN("IfStatement", at, [
    call(pae(id("Array"), "isArray"), [id("value")]),
    synN("ReturnStatement", at, [call(pae(id("value"), "some"), [synN("ArrowFunction", at, [param("c", "UnknownKeyword"), gt, recCall(id("c"))])])]),
  ])
  const objGuard = synN("BinaryExpression", at, [
    synN("BinaryExpression", at, [
      synN("BinaryExpression", at, [synN("TypeOfExpression", at, [id("value")]), synN("EqualsEqualsEqualsToken", at), synN("StringLiteral", at, undefined, "object")]),
      synN("AmpersandAmpersandToken", at),
      synN("BinaryExpression", at, [id("value"), synN("ExclamationEqualsEqualsToken", at), synN("NullKeyword", at)]),
    ]),
    synN("AmpersandAmpersandToken", at),
    synN("PrefixUnaryExpression", at, [call(pae(id("Array"), "isArray"), [id("value")])]),
  ])
  const objBranch = synN("IfStatement", at, [
    objGuard,
    synN("Block", at, [
      synN("ReturnStatement", at, [
        call(pae(call(pae(id("Object"), "values"), [id("value")]), "some"), [synN("ArrowFunction", at, [param("v", "UnknownKeyword"), gt, recCall(id("v"))])]),
      ]),
    ]),
  ])
  const helperBody = synN("Block", at, [depthGuard, arrBranch, objBranch, synN("ReturnStatement", at, [synN("FalseKeyword", at)])])
  const helperArrow = synN("ArrowFunction", at, [
    param("value", "UnknownKeyword"),
    param("maxDepth", "NumberKeyword"),
    param("depth", "NumberKeyword"),
    synN("BooleanKeyword", at),
    gt,
    helperBody,
  ])
  const helperStmt = synN("VariableStatement", at, [
    synN("VariableDeclarationList", at, [synN("VariableDeclaration", at, [id(helperName), helperArrow])]),
  ])

  const wrapperArrow = synN("ArrowFunction", at, [
    param(rootParamName, "UnknownKeyword"),
    param(maxDepthParamName, "NumberKeyword"),
    synN("BooleanKeyword", at),
    gt,
    call(id(helperName), [id(rootParamName), id(maxDepthParamName), num("0")]),
  ])
  const wrapperStmt = synN("VariableStatement", at, [
    synN("ExportKeyword", at),
    synN("VariableDeclarationList", at, [synN("VariableDeclaration", at, [id(fnName), wrapperArrow])]),
  ])

  return { helperStmt, wrapperStmt }
}

/** CCR-EL-083 (E033, SUB-R-198): real qadi's `roleNames` idiom (`Role.ts`)
 * — an iterative DFS over a SELF-REFERENTIAL same-module interface
 * (`Role.inherits: ReadonlyArray<Role>`), with an explicit array-backed
 * stack AND an identity-keyed `seen` Set, guarding against re-visiting a
 * diamond-shared parent.
 *
 * Unlike {@link iterativeJsonDepthWalk}'s idiom, the `seen` Set here is
 * PROVABLY UNNECESSARY for correctness (only for performance): the result
 * accumulates into a `Set` (via `SUB-R-135`'s `dedupStrings`), and `Set`
 * union/insertion is idempotent — revisiting an already-seen node through a
 * second path contributes exactly the same elements again, which a dedup
 * absorbs for free. A plain, UNMEMOIZED structural recursion over `Role`'s
 * own recursive `inherits` field is therefore behaviorally identical to the
 * iterative walk for any FINITE DAG (real qadi's own module doc: "the
 * inheritance graph is a DAG by construction"), which is exactly the
 * curated reformulation `fixtures/apps/role-permissions.ts` (CCR-EL-055)
 * already proves sound and compiling — `self.inherits.map(recFn).flat()`,
 * `detectListRecursion`'s own already-built emission template (`src/
 * emitLean.ts`, "Role.ts's `flattenPermissions`/`roleNames` shape").
 *
 * Only the SINGLE-FIELD accumulate shape (`<result>.add(<current>.<field>)`
 * — `roleNames`'s own idiom) is recognized this round; `flattenPermissions`'s
 * sibling shape (`for (const p of current.permissions) keys.add(permissionKey(p))`,
 * a FOR-OF fan-out calling a CROSS-MODULE function per element) needs a
 * genuinely different, harder capability (cross-module function
 * resynthesis, not just cross-module type/const resolution) and stays
 * refused. */
function iterativeRoleSetWalk(
  fnName: string,
  selfParamName: string,
  ifaceName: string,
  recField: string,
  bodyNode: JNode,
  statement: JNode,
  ctx: Ctx,
): { helperStmt: JNode; wrapperStmt: JNode } | undefined {
  if (bodyNode.kind !== "Block") return undefined
  const top = kids(bodyNode)
  if (top.length !== 5) return undefined
  const [resultStmt, seenStmt, stackStmt, whileStmt, retStmt] = top
  if (
    resultStmt.kind !== "VariableStatement" || seenStmt.kind !== "VariableStatement" ||
    stackStmt.kind !== "VariableStatement" || whileStmt.kind !== "WhileStatement" || retStmt.kind !== "ReturnStatement"
  ) return undefined

  // `const <resultVar> = new Set<string>();` — a bare `NewExpression`, zero
  // value args, ONE type arg resolving to String (StringKeyword directly,
  // or a template-literal alias — SUB-R-197 — same as `ReadonlySet<T>`'s
  // own element-type gate above).
  const resultDecl = firstOfKind(firstOfKind(resultStmt, "VariableDeclarationList") ?? resultStmt, "VariableDeclaration")
  const resultNameNode = resultDecl === undefined ? undefined : kids(resultDecl)[0]
  if (resultNameNode?.kind !== "Identifier") return undefined
  const resultVar = resultNameNode.text ?? ""
  const resultInit = resultDecl === undefined ? undefined : lastChild(resultDecl)
  if (resultInit?.kind !== "NewExpression") return undefined
  const resultInitKids = kids(resultInit)
  if (resultInitKids[0]?.text !== "Set" || resultInitKids.length !== 2) return undefined
  const resultElemNode = resultInitKids[1]
  const resultElemIsString =
    resultElemNode.kind === "StringKeyword" ||
    (resultElemNode.kind === "TypeReference" && isTemplateLiteralAliasAcrossImport(firstOfKind(resultElemNode, "Identifier")?.text ?? "", ctx))
  if (!resultElemIsString) return undefined

  // `const <seenVar> = new Set<Role>();`
  const seenDecl = firstOfKind(firstOfKind(seenStmt, "VariableDeclarationList") ?? seenStmt, "VariableDeclaration")
  const seenNameNode = seenDecl === undefined ? undefined : kids(seenDecl)[0]
  if (seenNameNode?.kind !== "Identifier") return undefined
  const seenVar = seenNameNode.text ?? ""
  const seenInit = seenDecl === undefined ? undefined : lastChild(seenDecl)
  if (seenInit?.kind !== "NewExpression") return undefined
  const seenInitKids = kids(seenInit)
  if (seenInitKids[0]?.text !== "Set" || seenInitKids.length !== 2) return undefined
  const seenElem = seenInitKids[1]
  if (seenElem.kind !== "TypeReference" || firstOfKind(seenElem, "Identifier")?.text !== ifaceName) return undefined

  // `const <stackVar>: Array<Role> = [<selfParamName>];`
  const stackDecl = firstOfKind(firstOfKind(stackStmt, "VariableDeclarationList") ?? stackStmt, "VariableDeclaration")
  const stackNameNode = stackDecl === undefined ? undefined : kids(stackDecl)[0]
  if (stackNameNode?.kind !== "Identifier") return undefined
  const stackVar = stackNameNode.text ?? ""
  const stackDeclKids = stackDecl === undefined ? [] : kids(stackDecl)
  const stackTypeNode = stackDeclKids.find((k) => k.kind === "TypeReference")
  if (stackTypeNode === undefined || firstOfKind(stackTypeNode, "Identifier")?.text !== "Array") return undefined
  const stackElemType = kids(stackTypeNode).find((k) => k.kind === "TypeReference")
  if (stackElemType === undefined || firstOfKind(stackElemType, "Identifier")?.text !== ifaceName) return undefined
  const stackInit = stackDecl === undefined ? undefined : lastChild(stackDecl)
  if (stackInit?.kind !== "ArrayLiteralExpression") return undefined
  const stackInitItems = kids(stackInit)
  if (stackInitItems.length !== 1 || stackInitItems[0].kind !== "Identifier" || stackInitItems[0].text !== selfParamName) return undefined

  // `while (<stackVar>.length > 0) { … }`
  const whileKids = kids(whileStmt)
  const whileCond = whileKids[0]
  const whileBody = whileKids[1]
  if (whileCond?.kind !== "BinaryExpression" || whileBody?.kind !== "Block") return undefined
  const wc = kids(whileCond)
  if (wc.length !== 3 || wc[1]?.kind !== "GreaterThanToken" || wc[2]?.kind !== "NumericLiteral" || wc[2].text !== "0") return undefined
  if (wc[0]?.kind !== "PropertyAccessExpression") return undefined
  const wcKids = kids(wc[0])
  if (wcKids[0]?.text !== stackVar || wcKids[1]?.text !== "length") return undefined

  const bodyStmts = kids(whileBody)
  if (bodyStmts.length !== 6) return undefined
  const [popStmt, undefGuard, seenGuard, seenAdd, resultAdd, pushForOf] = bodyStmts

  // `const <curVar> = <stackVar>.pop();`
  if (popStmt.kind !== "VariableStatement") return undefined
  const popDecl = firstOfKind(firstOfKind(popStmt, "VariableDeclarationList") ?? popStmt, "VariableDeclaration")
  const curNameNode = popDecl === undefined ? undefined : kids(popDecl)[0]
  if (curNameNode?.kind !== "Identifier") return undefined
  const curVar = curNameNode.text ?? ""
  const popInit = popDecl === undefined ? undefined : lastChild(popDecl)
  if (popInit?.kind !== "CallExpression") return undefined
  const popInitKids = kids(popInit)
  if (popInitKids.length !== 1 || popInitKids[0].kind !== "PropertyAccessExpression") return undefined
  const popCallee = kids(popInitKids[0])
  if (popCallee[0]?.text !== stackVar || popCallee[1]?.text !== "pop") return undefined

  // `if (<curVar> === undefined) continue;`
  if (undefGuard.kind !== "IfStatement") return undefined
  const ugKids = kids(undefGuard)
  if (ugKids.length !== 2 || ugKids[1]?.kind !== "ContinueStatement") return undefined
  const ugCond = ugKids[0]
  if (ugCond?.kind !== "BinaryExpression") return undefined
  const ugc = kids(ugCond)
  if (ugc.length !== 3 || ugc[0]?.text !== curVar || ugc[1]?.kind !== "EqualsEqualsEqualsToken" || ugc[2]?.text !== "undefined") return undefined

  // `if (<seenVar>.has(<curVar>)) continue;`
  if (seenGuard.kind !== "IfStatement") return undefined
  const sgKids = kids(seenGuard)
  if (sgKids.length !== 2 || sgKids[1]?.kind !== "ContinueStatement") return undefined
  const sgCond = sgKids[0]
  if (sgCond?.kind !== "CallExpression") return undefined
  const sgCondKids = kids(sgCond)
  if (sgCondKids[0]?.kind !== "PropertyAccessExpression") return undefined
  const sgCallee = kids(sgCondKids[0])
  if (sgCallee[0]?.text !== seenVar || sgCallee[1]?.text !== "has") return undefined
  if (sgCondKids[1]?.kind !== "Identifier" || sgCondKids[1].text !== curVar) return undefined

  // `<seenVar>.add(<curVar>);`
  if (seenAdd.kind !== "ExpressionStatement") return undefined
  const seenAddCall = kids(seenAdd)[0]
  if (seenAddCall?.kind !== "CallExpression") return undefined
  const seenAddKids = kids(seenAddCall)
  if (seenAddKids[0]?.kind !== "PropertyAccessExpression") return undefined
  const seenAddCallee = kids(seenAddKids[0])
  if (seenAddCallee[0]?.text !== seenVar || seenAddCallee[1]?.text !== "add") return undefined
  if (seenAddKids[1]?.kind !== "Identifier" || seenAddKids[1].text !== curVar) return undefined

  // `for (const <parentVar> of <curVar>.<recField>) <stackVar>.push(<parentVar>);`
  if (pushForOf.kind !== "ForOfStatement") return undefined
  const pfKids = kids(pushForOf)
  if (pfKids.length !== 3) return undefined
  const [pfDeclList, pfIterable, pfBodyStmt] = pfKids
  if (pfDeclList.kind !== "VariableDeclarationList") return undefined
  const pfDecl = firstOfKind(pfDeclList, "VariableDeclaration")
  const parentVar = pfDecl === undefined ? undefined : firstOfKind(pfDecl, "Identifier")?.text
  if (parentVar === undefined) return undefined
  if (pfIterable?.kind !== "PropertyAccessExpression") return undefined
  const pfIterableKids = kids(pfIterable)
  if (pfIterableKids[0]?.text !== curVar || pfIterableKids[1]?.text !== recField) return undefined
  const pfStmts = pfBodyStmt.kind === "Block" ? kids(pfBodyStmt) : [pfBodyStmt]
  if (pfStmts.length !== 1 || pfStmts[0].kind !== "ExpressionStatement") return undefined
  const pushCall = kids(pfStmts[0])[0]
  if (pushCall?.kind !== "CallExpression") return undefined
  const pushCallKids = kids(pushCall)
  if (pushCallKids[0]?.kind !== "PropertyAccessExpression") return undefined
  const pushCallee = kids(pushCallKids[0])
  if (pushCallee[0]?.text !== stackVar || pushCallee[1]?.text !== "push") return undefined
  if (pushCallKids[1]?.kind !== "Identifier" || pushCallKids[1].text !== parentVar) return undefined

  // `return <resultVar>;`
  const retExpr = kids(retStmt)[0]
  if (retExpr?.kind !== "Identifier" || retExpr.text !== resultVar) return undefined

  // Two accumulate shapes: `<resultVar>.add(<curVar>.<addedField>)` — a
  // single String-typed field (`roleNames`'s own idiom) — or a FOR-OF
  // fan-out over another field, calling an INLINABLE cross-module function
  // per element (`flattenPermissions`'s own idiom, CCR-EL-083 extension —
  // see `matchForOfCrossModuleAccumulate`'s own doc comment).
  const singleField = matchSingleFieldAccumulate(resultAdd, resultVar, curVar, ifaceName, ctx)
  if (singleField !== undefined) {
    return synthRoleSetWalk(fnName, selfParamName, ifaceName, recField, singleField, statement)
  }
  const forOfAccum = matchForOfCrossModuleAccumulate(resultAdd, resultVar, curVar, ifaceName, ctx)
  if (forOfAccum !== undefined) {
    return synthRoleForOfSetWalk(fnName, selfParamName, ifaceName, recField, forOfAccum, statement)
  }
  return undefined
}

/** `<resultVar>.add(<curVar>.<field>)` where `field` is a String-typed
 * member of `ifaceName`'s own interface — `roleNames`'s own accumulate
 * shape. Returns `field`'s name, or `undefined` on any mismatch. */
function matchSingleFieldAccumulate(stmt: JNode, resultVar: string, curVar: string, ifaceName: string, ctx: Ctx): string | undefined {
  if (stmt.kind !== "ExpressionStatement") return undefined
  const call = kids(stmt)[0]
  if (call?.kind !== "CallExpression") return undefined
  const callKids = kids(call)
  if (callKids[0]?.kind !== "PropertyAccessExpression") return undefined
  const callee = kids(callKids[0])
  if (callee[0]?.text !== resultVar || callee[1]?.text !== "add") return undefined
  if (callKids[1]?.kind !== "PropertyAccessExpression") return undefined
  const fieldKids = kids(callKids[1])
  if (fieldKids[0]?.text !== curVar) return undefined
  const field = fieldKids[1]?.text ?? ""
  if (field === "") return undefined
  const iface = ctx.ifaces.find((i) => i.name === ifaceName)
  const fieldType = iface?.fields.find((f) => f.name === field)?.type
  return fieldType !== undefined && fieldType.k === "name" && fieldType.name === "String" ? field : undefined
}

/** `for (const <elemVar> of <curVar>.<listField>) <resultVar>.add(<crossModuleFn>(<elemVar>));`
 * — `flattenPermissions`'s own idiom (CCR-EL-083 extension): a FOR-OF
 * fan-out over another array-typed field, calling a CROSS-MODULE function
 * per element (`permissionKey`, `Permission.ts`). Only recognized when
 * that function is INLINABLE — see {@link permissionKeyInlineOf}'s own
 * doc comment for the exact, narrow shape verified (never assumed from the
 * call site's identifier alone). Returns everything {@link
 * synthRoleForOfSetWalk} needs to re-derive the inlined body, or
 * `undefined` on any mismatch. */
function matchForOfCrossModuleAccumulate(
  stmt: JNode,
  resultVar: string,
  curVar: string,
  ifaceName: string,
  ctx: Ctx,
): { listField: string; resourceField: string; actionField: string } | undefined {
  if (stmt.kind !== "ForOfStatement") return undefined
  const sk = kids(stmt)
  if (sk.length !== 3) return undefined
  const [declList, iterable, bodyStmt] = sk
  if (declList.kind !== "VariableDeclarationList") return undefined
  const decl = firstOfKind(declList, "VariableDeclaration")
  const elemVar = decl === undefined ? undefined : firstOfKind(decl, "Identifier")?.text
  if (elemVar === undefined) return undefined
  if (iterable?.kind !== "PropertyAccessExpression") return undefined
  const iterableKids = kids(iterable)
  if (iterableKids[0]?.text !== curVar) return undefined
  const listField = iterableKids[1]?.text ?? ""
  if (listField === "") return undefined
  const stmts = bodyStmt.kind === "Block" ? kids(bodyStmt) : [bodyStmt]
  if (stmts.length !== 1 || stmts[0].kind !== "ExpressionStatement") return undefined
  const addCall = kids(stmts[0])[0]
  if (addCall?.kind !== "CallExpression") return undefined
  const addCallKids = kids(addCall)
  if (addCallKids[0]?.kind !== "PropertyAccessExpression") return undefined
  const addCallee = kids(addCallKids[0])
  if (addCallee[0]?.text !== resultVar || addCallee[1]?.text !== "add") return undefined
  if (addCallKids[1]?.kind !== "CallExpression") return undefined
  const innerCallKids = kids(addCallKids[1])
  if (innerCallKids[0]?.kind !== "Identifier" || innerCallKids.length !== 2) return undefined
  const fnName = innerCallKids[0].text ?? ""
  if (innerCallKids[1]?.kind !== "Identifier" || innerCallKids[1].text !== elemVar) return undefined
  const inline = permissionKeyInlineOf(fnName, ctx)
  if (inline === undefined) return undefined
  // Verify `listField` (e.g. `permissions`) is an array of EXACTLY the
  // cross-module type name `permissionKeyInlineOf` already verified the
  // inlined function's own param expects (`Permission` — itself CROSS-
  // MODULE too, imported the same way `permissionKey` is, so this compares
  // type NAMES rather than looking the interface up in `ctx.ifaces`, which
  // never holds a cross-module type at all — the same "never validate a
  // referenced name's existence" posture `typeOf`'s own bare-`TypeReference`
  // fallback already takes, narrowed here to an exact name match against a
  // structurally-verified expectation, not a guess).
  const iface = ctx.ifaces.find((i) => i.name === ifaceName)
  const listFieldType = iface?.fields.find((f) => f.name === listField)?.type
  if (listFieldType === undefined || listFieldType.k !== "arr" || listFieldType.t.k !== "name") return undefined
  if (listFieldType.t.name !== inline.paramTypeName) return undefined
  return { listField, resourceField: inline.resourceField, actionField: inline.actionField }
}

/** CCR-EL-083 (SUB-R-200): whether `name` is a cross-module function whose
 * ENTIRE body is DIRECTLY (never wrapped in a `Block`) a two-span
 * `TemplateExpression` joining exactly its own single param's own two
 * fields — real qadi's own `permissionKey` idiom (`Permission.ts`:
 * `(self) => \`${self.resource}:${self.action}\``). Verified structurally
 * (never assumed from the imported name alone): this is the ONE shape
 * narrow enough to INLINE at every call site (no separate cross-module
 * Lean `def` this per-fixture, single-module dialect could reference) —
 * any function whose body is anything else (a call, a conditional, more
 * than two template spans) stays refused rather than guessed at. */
function permissionKeyInlineOf(name: string, ctx: Ctx): { paramTypeName: string; resourceField: string; actionField: string } | undefined {
  const specifier = importSourceOf(name, ctx)
  if (specifier === undefined) return undefined
  const resolved = resolvePath(dirname(ctx.filePath), specifier)
  let foreignFile = foreignFileCache.get(resolved)
  if (foreignFile === undefined) {
    try {
      foreignFile = parseFixture(resolved)
    } catch {
      return undefined
    }
    foreignFileCache.set(resolved, foreignFile)
  }
  for (const statement of kids(foreignFile.root)) {
    if (statement.kind !== "VariableStatement") continue
    const list = firstOfKind(statement, "VariableDeclarationList")
    const decl = list === undefined ? undefined : firstOfKind(list, "VariableDeclaration")
    if (decl === undefined) continue
    const nameNode = kids(decl)[0]
    if (nameNode?.kind !== "Identifier" || nameNode.text !== name) continue
    const init = lastChild(decl)
    if (init?.kind !== "ArrowFunction") return undefined
    const ak = kids(init)
    const params = ak.filter((k) => k.kind === "Parameter")
    if (params.length !== 1) return undefined
    const paramName = firstOfKind(params[0], "Identifier")?.text
    if (paramName === undefined) return undefined
    const paramTypeNode = kids(params[0]).find((k) => k.kind === "TypeReference")
    const paramTypeName = paramTypeNode === undefined ? undefined : firstOfKind(paramTypeNode, "Identifier")?.text
    if (paramTypeName === undefined) return undefined
    const gtIdx = ak.findIndex((k) => k.kind === "EqualsGreaterThanToken")
    const body = gtIdx >= 0 ? ak[gtIdx + 1] : undefined
    if (body?.kind !== "TemplateExpression") return undefined
    const bk = kids(body)
    if (bk.length !== 3 || bk[0]?.kind !== "TemplateHead" || bk[1]?.kind !== "TemplateSpan" || bk[2]?.kind !== "TemplateSpan") return undefined
    const span1 = kids(bk[1])
    const span2 = kids(bk[2])
    if (span1[0]?.kind !== "PropertyAccessExpression" || span1[1]?.kind !== "TemplateMiddle") return undefined
    if (span2[0]?.kind !== "PropertyAccessExpression" || span2[1]?.kind !== "TemplateTail") return undefined
    const f1 = kids(span1[0])
    const f2 = kids(span2[0])
    if (f1[0]?.text !== paramName || f2[0]?.text !== paramName) return undefined
    const resourceField = f1[1]?.text ?? ""
    const actionField = f2[1]?.text ?? ""
    return resourceField === "" || actionField === "" ? undefined : { paramTypeName, resourceField, actionField }
  }
  return undefined
}

/** Builds the two synthetic statements {@link iterativeRoleSetWalk}
 * resolves to — matching `fixtures/apps/role-permissions.ts`'s already-
 * proven `roleNames`/`flattenPermissions` shape node for node (CCR-EL-055):
 * `self.<recField>.map((r) => <helper>(r)).flat()`, spread-concatenated
 * with `self.<addedField>`, `detectListRecursion`'s own established
 * emission template (`src/emitLean.ts`). */
function synthRoleSetWalk(fnName: string, selfParamName: string, ifaceName: string, recField: string, addedField: string, at: JNode): { helperStmt: JNode; wrapperStmt: JNode } {
  const helperName = `${fnName}Rec`
  const id = (text: string) => synN("Identifier", at, undefined, text)
  const pae = (obj: JNode, prop: string) => synN("PropertyAccessExpression", at, [obj, id(prop)])
  const call = (callee: JNode, args: ReadonlyArray<JNode>) => synN("CallExpression", at, [callee, ...args])
  const gt = synN("EqualsGreaterThanToken", at)

  const fromParents = call(
    pae(call(pae(pae(id("self"), recField), "map"), [synN("ArrowFunction", at, [synN("Parameter", at, [id("r")]), gt, call(id(helperName), [id("r")])])]), "flat"),
    [],
  )
  const helperBody = synN("Block", at, [
    synN("VariableStatement", at, [synN("VariableDeclarationList", at, [synN("VariableDeclaration", at, [id("fromParents"), fromParents])])]),
    synN("ReturnStatement", at, [synN("ArrayLiteralExpression", at, [synN("SpreadElement", at, [id("fromParents")]), pae(id("self"), addedField)])]),
  ])
  const helperArrow = synN("ArrowFunction", at, [
    synN("Parameter", at, [id("self"), synN("TypeReference", at, [id(ifaceName)])]),
    synN("TypeReference", at, [id("ReadonlyArray"), synN("StringKeyword", at)]),
    gt,
    helperBody,
  ])
  const helperStmt = synN("VariableStatement", at, [
    synN("VariableDeclarationList", at, [synN("VariableDeclaration", at, [id(helperName), helperArrow])]),
  ])

  const wrapperArrow = synN("ArrowFunction", at, [
    synN("Parameter", at, [id(selfParamName), synN("TypeReference", at, [id(ifaceName)])]),
    synN("TypeReference", at, [id("ReadonlySet"), synN("StringKeyword", at)]),
    gt,
    synN("NewExpression", at, [id("Set"), call(id(helperName), [id(selfParamName)])]),
  ])
  const wrapperStmt = synN("VariableStatement", at, [
    synN("ExportKeyword", at),
    synN("VariableDeclarationList", at, [synN("VariableDeclaration", at, [id(fnName), wrapperArrow])]),
  ])

  return { helperStmt, wrapperStmt }
}

/** The FOR-OF/cross-module-call sibling of {@link synthRoleSetWalk}
 * (CCR-EL-083 extension) — `flattenPermissions`'s own idiom: an extra
 * `own` `let`, mapping `self.<listField>` through the INLINED cross-module
 * function's own template-literal body (`\`${p.<resourceField>}:${p.<actionField>}\``,
 * never a call to the cross-module function itself — this per-fixture,
 * single-module dialect has nowhere else to put it), then spread-
 * concatenated with the recursive `fromParents` — matching `fixtures/apps/
 * role-permissions.ts`'s own `[...self.perms, ...inherited]` order
 * exactly, the SAME already-proven `detectListRecursion` emission
 * template. */
function synthRoleForOfSetWalk(
  fnName: string,
  selfParamName: string,
  ifaceName: string,
  recField: string,
  accum: { listField: string; resourceField: string; actionField: string },
  at: JNode,
): { helperStmt: JNode; wrapperStmt: JNode } {
  const helperName = `${fnName}Rec`
  const id = (text: string) => synN("Identifier", at, undefined, text)
  const pae = (obj: JNode, prop: string) => synN("PropertyAccessExpression", at, [obj, id(prop)])
  const call = (callee: JNode, args: ReadonlyArray<JNode>) => synN("CallExpression", at, [callee, ...args])
  const gt = synN("EqualsGreaterThanToken", at)

  const template = synN("TemplateExpression", at, [
    synN("TemplateHead", at),
    synN("TemplateSpan", at, [pae(id("p"), accum.resourceField), synN("TemplateMiddle", at, undefined, ":")]),
    synN("TemplateSpan", at, [pae(id("p"), accum.actionField), synN("TemplateTail", at)]),
  ])
  const ownMap = call(
    pae(pae(id("self"), accum.listField), "map"),
    [synN("ArrowFunction", at, [synN("Parameter", at, [id("p")]), gt, template])],
  )
  const fromParents = call(
    pae(call(pae(pae(id("self"), recField), "map"), [synN("ArrowFunction", at, [synN("Parameter", at, [id("r")]), gt, call(id(helperName), [id("r")])])]), "flat"),
    [],
  )
  const helperBody = synN("Block", at, [
    synN("VariableStatement", at, [synN("VariableDeclarationList", at, [synN("VariableDeclaration", at, [id("own"), ownMap])])]),
    synN("VariableStatement", at, [synN("VariableDeclarationList", at, [synN("VariableDeclaration", at, [id("fromParents"), fromParents])])]),
    synN("ReturnStatement", at, [synN("ArrayLiteralExpression", at, [synN("SpreadElement", at, [id("own")]), synN("SpreadElement", at, [id("fromParents")])])]),
  ])
  const helperArrow = synN("ArrowFunction", at, [
    synN("Parameter", at, [id("self"), synN("TypeReference", at, [id(ifaceName)])]),
    synN("TypeReference", at, [id("ReadonlyArray"), synN("StringKeyword", at)]),
    gt,
    helperBody,
  ])
  const helperStmt = synN("VariableStatement", at, [
    synN("VariableDeclarationList", at, [synN("VariableDeclaration", at, [id(helperName), helperArrow])]),
  ])

  const wrapperArrow = synN("ArrowFunction", at, [
    synN("Parameter", at, [id(selfParamName), synN("TypeReference", at, [id(ifaceName)])]),
    synN("TypeReference", at, [id("ReadonlySet"), synN("StringKeyword", at)]),
    gt,
    synN("NewExpression", at, [id("Set"), call(id(helperName), [id(selfParamName)])]),
  ])
  const wrapperStmt = synN("VariableStatement", at, [
    synN("ExportKeyword", at),
    synN("VariableDeclarationList", at, [synN("VariableDeclaration", at, [id(fnName), wrapperArrow])]),
  ])

  return { helperStmt, wrapperStmt }
}

/** CCR-EL-085 (E033): real qadi's `flattenAll` idiom (`Role.ts`) — a PLAIN
 * nested for-of, no `while`, no explicit stack, no `seen` Set at all:
 * `for (const r of roles) for (const k of flattenPermissions(r))
 * keys.add(k)`. Unlike {@link iterativeRoleSetWalk}'s idiom (an iterative
 * DFS over a SELF-referential interface), this fans out over an ORDINARY
 * array parameter and folds each element through an ALREADY-EXTRACTED
 * same-module function's own result (verified against `fns` — never
 * assumed from the call site's identifier alone: it must take exactly one
 * param of the array's own element-interface type and return a String-
 * shaped `ReadonlySet`, i.e. `{k:"arr", t:{k:"name", name:"String"}}`).
 * Resynthesizes to `new Set(<param>.map((r) => <calledFn>(r)).flat())` —
 * the SAME `.map()/.flat()` emission template {@link synthRoleSetWalk}'s
 * own helper body already uses — needing no separate recursive helper or
 * termination proof at all, since `List.map` over a finite, non-recursive
 * parameter is total by construction; no self-recursion is introduced. */
function plainForOfSetFold(
  fnName: string,
  paramName: string,
  elemIfaceName: string,
  bodyNode: JNode,
  fns: ReadonlyArray<ElirFn>,
  statement: JNode,
  ctx: Ctx,
): JNode | undefined {
  if (bodyNode.kind !== "Block") return undefined
  const top = kids(bodyNode)
  if (top.length !== 3) return undefined
  const [resultStmt, outerForOf, retStmt] = top
  if (resultStmt.kind !== "VariableStatement" || outerForOf.kind !== "ForOfStatement" || retStmt.kind !== "ReturnStatement") return undefined

  // `const <resultVar>: Set<T> = new Set<T>();` — a bare `NewExpression`,
  // zero value args, ONE type arg resolving to String (directly, or via a
  // template-literal alias — SUB-R-197), same gate `iterativeRoleSetWalk`
  // already uses for its own `resultVar`.
  const resultDecl = firstOfKind(firstOfKind(resultStmt, "VariableDeclarationList") ?? resultStmt, "VariableDeclaration")
  const resultNameNode = resultDecl === undefined ? undefined : kids(resultDecl)[0]
  if (resultNameNode?.kind !== "Identifier") return undefined
  const resultVar = resultNameNode.text ?? ""
  const resultInit = resultDecl === undefined ? undefined : lastChild(resultDecl)
  if (resultInit?.kind !== "NewExpression") return undefined
  const resultInitKids = kids(resultInit)
  if (resultInitKids[0]?.text !== "Set" || resultInitKids.length !== 2) return undefined
  const resultElemNode = resultInitKids[1]
  const resultElemIsString =
    resultElemNode.kind === "StringKeyword" ||
    (resultElemNode.kind === "TypeReference" && isTemplateLiteralAliasAcrossImport(firstOfKind(resultElemNode, "Identifier")?.text ?? "", ctx))
  if (!resultElemIsString) return undefined

  // `for (const <outerVar> of <paramName>) <inner>` — the iterable must be
  // the function's own array parameter, bare (no property access).
  const ofk = kids(outerForOf)
  if (ofk.length !== 3) return undefined
  const [declList, iterable, bodyStmt] = ofk
  if (declList.kind !== "VariableDeclarationList") return undefined
  const outerDecl = firstOfKind(declList, "VariableDeclaration")
  const outerVar = outerDecl === undefined ? undefined : firstOfKind(outerDecl, "Identifier")?.text
  if (outerVar === undefined) return undefined
  if (iterable?.kind !== "Identifier" || iterable.text !== paramName) return undefined

  const innerStmts = bodyStmt.kind === "Block" ? kids(bodyStmt) : [bodyStmt]
  if (innerStmts.length !== 1 || innerStmts[0].kind !== "ForOfStatement") return undefined
  const innerForOf = innerStmts[0]

  // `for (const <innerVar> of <calledFn>(<outerVar>)) <resultVar>.add(<innerVar>);`
  const ifk = kids(innerForOf)
  if (ifk.length !== 3) return undefined
  const [innerDeclList, innerIterable, innerBodyStmt] = ifk
  if (innerDeclList.kind !== "VariableDeclarationList") return undefined
  const innerDecl = firstOfKind(innerDeclList, "VariableDeclaration")
  const innerVar = innerDecl === undefined ? undefined : firstOfKind(innerDecl, "Identifier")?.text
  if (innerVar === undefined) return undefined
  if (innerIterable?.kind !== "CallExpression") return undefined
  const innerIterableKids = kids(innerIterable)
  if (innerIterableKids[0]?.kind !== "Identifier" || innerIterableKids.length !== 2) return undefined
  const calledFn = innerIterableKids[0].text ?? ""
  if (innerIterableKids[1]?.kind !== "Identifier" || innerIterableKids[1].text !== outerVar) return undefined

  const innerBodyStmts = innerBodyStmt.kind === "Block" ? kids(innerBodyStmt) : [innerBodyStmt]
  if (innerBodyStmts.length !== 1 || innerBodyStmts[0].kind !== "ExpressionStatement") return undefined
  const addCall = kids(innerBodyStmts[0])[0]
  if (addCall?.kind !== "CallExpression") return undefined
  const addCallKids = kids(addCall)
  if (addCallKids[0]?.kind !== "PropertyAccessExpression") return undefined
  const addCallee = kids(addCallKids[0])
  if (addCallee[0]?.text !== resultVar || addCallee[1]?.text !== "add") return undefined
  if (addCallKids[1]?.kind !== "Identifier" || addCallKids[1].text !== innerVar) return undefined

  // `return <resultVar>;`
  const retExpr = kids(retStmt)[0]
  if (retExpr?.kind !== "Identifier" || retExpr.text !== resultVar) return undefined

  // Verify `calledFn` is an ALREADY-EXTRACTED same-module function (source
  // order: `flattenAll` follows `flattenPermissions` in real `Role.ts`,
  // so it is already in `fns` by the time this runs) taking exactly the
  // outer element interface and returning a String-shaped `ReadonlySet` —
  // structurally, never assumed from the call site's identifier alone.
  const calledFnEntry = fns.find((f) => f.name === calledFn)
  if (calledFnEntry === undefined || calledFnEntry.params.length !== 1) return undefined
  const paramType = calledFnEntry.params[0].type
  if (paramType.k !== "name" || paramType.name !== elemIfaceName) return undefined
  const retType = calledFnEntry.ret
  if (retType.k !== "arr" || retType.t.k !== "name" || retType.t.name !== "String") return undefined

  return synthPlainForOfSetFold(fnName, paramName, elemIfaceName, calledFn, statement)
}

/** Builds the single synthetic statement {@link plainForOfSetFold} resolves
 * to: `new Set(<paramName>.map((r) => <calledFn>(r)).flat())` — no
 * separate recursive helper, unlike {@link synthRoleSetWalk}/{@link
 * synthRoleForOfSetWalk}, since folding a finite array parameter through
 * another function's own result needs no termination proof of its own. */
function synthPlainForOfSetFold(fnName: string, paramName: string, elemIfaceName: string, calledFn: string, at: JNode): JNode {
  const id = (text: string) => synN("Identifier", at, undefined, text)
  const pae = (obj: JNode, prop: string) => synN("PropertyAccessExpression", at, [obj, id(prop)])
  const call = (callee: JNode, args: ReadonlyArray<JNode>) => synN("CallExpression", at, [callee, ...args])
  const gt = synN("EqualsGreaterThanToken", at)

  const mapped = call(
    pae(call(pae(id(paramName), "map"), [synN("ArrowFunction", at, [synN("Parameter", at, [id("r")]), gt, call(id(calledFn), [id("r")])])]), "flat"),
    [],
  )
  const wrapperArrow = synN("ArrowFunction", at, [
    synN("Parameter", at, [id(paramName), synN("TypeReference", at, [id("ReadonlyArray"), synN("TypeReference", at, [id(elemIfaceName)])])]),
    synN("TypeReference", at, [id("ReadonlySet"), synN("StringKeyword", at)]),
    gt,
    synN("NewExpression", at, [id("Set"), mapped]),
  ])
  return synN("VariableStatement", at, [
    synN("ExportKeyword", at),
    synN("VariableDeclarationList", at, [synN("VariableDeclaration", at, [id(fnName), wrapperArrow])]),
  ])
}

/** CCR-EL-086 (E052/E026, SUB-R-202): real qadi's `groupByHead` idiom
 * (`FieldPath.ts`, non-exported): `new Map`, filled by a for-of loop's own
 * get-or-insert-then-push accumulation, grouping each tail (a `List
 * String`) by its own head, mapping to its own remaining tail. A genuinely
 * different shape from every other recognizer in this file: no self-
 * recursion, no `Set`, and the target Lean representation is a NEW
 * primitive (`groupByFirst`, elir.ts/emitLean.ts) rather than a resynthesis
 * into an already-proven form, since no earlier curated fixture ever
 * established what a pure Map-grouping idiom lowers to.
 *
 * Returns a complete `ElirFn` directly — bypassing the synthesized-JNode-
 * plus-`extractStatement`-recursion technique every other recognizer in
 * this file uses — because no combination of ALREADY-supported node-level
 * operators (`.map()`/`.filter()`/`.reduce()` is not even in the v0
 * dialect) expresses "group by head, drop the head from each", so there is
 * no existing emission path to route through; `groupByFirst` is instead a
 * dedicated ElirExpr primitive the emitter renders directly (the same
 * "emitter-internal, never produced from ordinary syntax" posture
 * CCR-EL-059's `everyAttach`/`someAttach` already take). */
function groupByHeadWalk(
  fnName: string,
  paramName: string,
  bodyNode: JNode,
  retNode: JNode,
  ctx: Ctx,
): ElirFn | undefined {
  // Return type: `ReadonlyMap<string, ReadonlyArray<ReadonlyArray<string>>>`
  // — the ONE instantiation this recognizer (and its Lean `groupByFirst`
  // helper) ever produces. Any other value shape stays refused.
  if (retNode.kind !== "TypeReference") return undefined
  const retKids = kids(retNode)
  if (retKids[0]?.text !== "ReadonlyMap") return undefined
  const retArgs = retKids.slice(1)
  if (retArgs.length !== 2 || retArgs[0]?.kind !== "StringKeyword") return undefined
  const valueType = typeOf(retArgs[1], ctx)
  if (valueType.k !== "arr" || valueType.t.k !== "arr" || valueType.t.t.k !== "name" || valueType.t.t.name !== "String") return undefined

  if (bodyNode.kind !== "Block") return undefined
  const top = kids(bodyNode)
  if (top.length !== 3) return undefined
  const [mapStmt, forOf, retStmt] = top
  if (mapStmt.kind !== "VariableStatement" || forOf.kind !== "ForOfStatement" || retStmt.kind !== "ReturnStatement") return undefined

  // `const <mapVar> = new Map<string, Array<ReadonlyArray<string>>>();`
  const mapDecl = firstOfKind(firstOfKind(mapStmt, "VariableDeclarationList") ?? mapStmt, "VariableDeclaration")
  const mapNameNode = mapDecl === undefined ? undefined : kids(mapDecl)[0]
  if (mapNameNode?.kind !== "Identifier") return undefined
  const mapVar = mapNameNode.text ?? ""
  const mapInit = mapDecl === undefined ? undefined : lastChild(mapDecl)
  if (mapInit?.kind !== "NewExpression") return undefined
  const mapInitKids = kids(mapInit)
  // callee + 2 type args, 0 value args — the return-type check above
  // already pins the exact shape those type args must resolve to.
  if (mapInitKids[0]?.text !== "Map" || mapInitKids.length !== 3) return undefined

  // `for (const <itemVar> of <paramName>) { … }`
  const fk = kids(forOf)
  if (fk.length !== 3) return undefined
  const [declList, iterable, bodyStmt] = fk
  if (declList.kind !== "VariableDeclarationList") return undefined
  const decl = firstOfKind(declList, "VariableDeclaration")
  const itemVar = decl === undefined ? undefined : firstOfKind(decl, "Identifier")?.text
  if (itemVar === undefined) return undefined
  if (iterable?.kind !== "Identifier" || iterable.text !== paramName) return undefined

  const stmts = bodyStmt.kind === "Block" ? kids(bodyStmt) : [bodyStmt]
  if (stmts.length !== 5) return undefined
  const [headStmt, guardStmt, restStmt, existingStmt, ifStmt] = stmts

  // `const <headVar> = <itemVar>[0];`
  if (headStmt.kind !== "VariableStatement") return undefined
  const headDecl = firstOfKind(firstOfKind(headStmt, "VariableDeclarationList") ?? headStmt, "VariableDeclaration")
  const headNameNode = headDecl === undefined ? undefined : kids(headDecl)[0]
  if (headNameNode?.kind !== "Identifier") return undefined
  const headVar = headNameNode.text ?? ""
  const headInit = headDecl === undefined ? undefined : lastChild(headDecl)
  if (headInit?.kind !== "ElementAccessExpression") return undefined
  const headInitKids = kids(headInit)
  if (headInitKids[0]?.kind !== "Identifier" || headInitKids[0].text !== itemVar) return undefined
  if (headInitKids[1]?.kind !== "NumericLiteral" || headInitKids[1].text !== "0") return undefined

  // `if (<headVar> === undefined) continue;`
  if (guardStmt.kind !== "IfStatement") return undefined
  const gk = kids(guardStmt)
  if (gk.length !== 2 || gk[1]?.kind !== "ContinueStatement") return undefined
  const gc = gk[0]
  if (gc?.kind !== "BinaryExpression") return undefined
  const gck = kids(gc)
  if (gck.length !== 3 || gck[0]?.text !== headVar || gck[1]?.kind !== "EqualsEqualsEqualsToken" || gck[2]?.text !== "undefined") return undefined

  // `const <restVar> = <itemVar>.slice(1);`
  if (restStmt.kind !== "VariableStatement") return undefined
  const rDecl = firstOfKind(firstOfKind(restStmt, "VariableDeclarationList") ?? restStmt, "VariableDeclaration")
  const restNameNode = rDecl === undefined ? undefined : kids(rDecl)[0]
  if (restNameNode?.kind !== "Identifier") return undefined
  const restVar = restNameNode.text ?? ""
  const restInit = rDecl === undefined ? undefined : lastChild(rDecl)
  if (restInit?.kind !== "CallExpression") return undefined
  const restInitKids = kids(restInit)
  if (restInitKids[0]?.kind !== "PropertyAccessExpression") return undefined
  const restCallee = kids(restInitKids[0])
  if (restCallee[0]?.text !== itemVar || restCallee[1]?.text !== "slice") return undefined
  if (restInitKids.length !== 2 || restInitKids[1]?.kind !== "NumericLiteral" || restInitKids[1].text !== "1") return undefined

  // `const existing = <mapVar>.get(<headVar>);`
  if (existingStmt.kind !== "VariableStatement") return undefined
  const eDecl = firstOfKind(firstOfKind(existingStmt, "VariableDeclarationList") ?? existingStmt, "VariableDeclaration")
  const existingNameNode = eDecl === undefined ? undefined : kids(eDecl)[0]
  if (existingNameNode?.kind !== "Identifier") return undefined
  const existingVar = existingNameNode.text ?? ""
  const existingInit = eDecl === undefined ? undefined : lastChild(eDecl)
  if (existingInit?.kind !== "CallExpression") return undefined
  const existingInitKids = kids(existingInit)
  if (existingInitKids[0]?.kind !== "PropertyAccessExpression") return undefined
  const existingCallee = kids(existingInitKids[0])
  if (existingCallee[0]?.text !== mapVar || existingCallee[1]?.text !== "get") return undefined
  if (existingInitKids.length !== 2 || existingInitKids[1]?.kind !== "Identifier" || existingInitKids[1].text !== headVar) return undefined

  // `if (existing === undefined) <mapVar>.set(<headVar>, [<restVar>]); else existing.push(<restVar>);`
  if (ifStmt.kind !== "IfStatement") return undefined
  const ik = kids(ifStmt)
  if (ik.length !== 3) return undefined
  const [ifCond, thenStmt, elseStmt] = ik
  if (ifCond?.kind !== "BinaryExpression") return undefined
  const ick = kids(ifCond)
  if (ick.length !== 3 || ick[0]?.text !== existingVar || ick[1]?.kind !== "EqualsEqualsEqualsToken" || ick[2]?.text !== "undefined") return undefined

  const thenStmts = thenStmt.kind === "Block" ? kids(thenStmt) : [thenStmt]
  if (thenStmts.length !== 1 || thenStmts[0].kind !== "ExpressionStatement") return undefined
  const setCall = kids(thenStmts[0])[0]
  if (setCall?.kind !== "CallExpression") return undefined
  const setCallKids = kids(setCall)
  if (setCallKids[0]?.kind !== "PropertyAccessExpression") return undefined
  const setCallee = kids(setCallKids[0])
  if (setCallee[0]?.text !== mapVar || setCallee[1]?.text !== "set") return undefined
  if (setCallKids.length !== 3 || setCallKids[1]?.kind !== "Identifier" || setCallKids[1].text !== headVar) return undefined
  if (setCallKids[2]?.kind !== "ArrayLiteralExpression") return undefined
  const setArrItems = kids(setCallKids[2])
  if (setArrItems.length !== 1 || setArrItems[0].kind !== "Identifier" || setArrItems[0].text !== restVar) return undefined

  if (elseStmt === undefined) return undefined
  const elseStmts = elseStmt.kind === "Block" ? kids(elseStmt) : [elseStmt]
  if (elseStmts.length !== 1 || elseStmts[0].kind !== "ExpressionStatement") return undefined
  const pushCall = kids(elseStmts[0])[0]
  if (pushCall?.kind !== "CallExpression") return undefined
  const pushCallKids = kids(pushCall)
  if (pushCallKids[0]?.kind !== "PropertyAccessExpression") return undefined
  const pushCallee = kids(pushCallKids[0])
  if (pushCallee[0]?.text !== existingVar || pushCallee[1]?.text !== "push") return undefined
  if (pushCallKids.length !== 2 || pushCallKids[1]?.kind !== "Identifier" || pushCallKids[1].text !== restVar) return undefined

  // `return <mapVar>;`
  const retExpr = kids(retStmt)[0]
  if (retExpr?.kind !== "Identifier" || retExpr.text !== mapVar) return undefined

  const tailType: ElirType = { k: "arr", t: { k: "name", name: "String" } }
  return {
    name: fnName,
    params: [{ name: paramName, type: { k: "arr", t: tailType } }],
    // `valueType` (verified above) is already `List (List String)` — each
    // key's own GROUP of rests, not a single rest.
    ret: { k: "strMap", v: valueType },
    effect: false,
    body: [{ k: "return", expr: { k: "groupByFirst", list: { k: "var", name: paramName } } }],
  }
}

function extractStatement(
  statement: JNode,
  ctx: Ctx,
  ifaces: ElirIface[],
  unions: ElirUnion[],
  aliases: Array<{ name: string; target: ElirType }>,
  vals: ElirVal[],
  fns: ElirFn[],
  services: ElirService[],
): void {
  {
    if (statement.kind === "ImportDeclaration" || statement.kind === "EndOfFile" || statement.kind === "ExportDeclaration") return
    if (statement.kind === "ClassDeclaration") {
      const svcDecl = classServiceDeclOf(statement, ctx)
      if (svcDecl === undefined) {
        const taggedDecl = classTaggedDataDeclOf(statement, ctx)
        if (taggedDecl !== undefined) {
          ifaces.push({ name: taggedDecl.name, fields: taggedDecl.fields })
          return
        }
        const wrapperDecl = classDataWrapperDeclOf(statement, ctx)
        if (wrapperDecl === undefined) {
          fail(
            ctx,
            statement,
            "E044",
            "class declarations are only in the v0 dialect as class-form services (class X extends Context.Service<X, Shape>()(\"tag\") { … }, CCR-EL-057), class-form tagged data (class X extends Schema.TaggedError<X>()(\"Tag\", {…}) / Schema.TaggedClass<X>()(\"Tag\", {…}) / Data.TaggedError(\"Tag\")<{…}> / Data.TaggedClass(\"Tag\")<{…}> { … }, CCR-EL-073), or a bare data wrapper (class X extends Data.Class<Input> { … } where Input is a same-module interface, CCR-EL-075)",
          )
        }
        ifaces.push({ name: wrapperDecl.name, fields: wrapperDecl.fields })
        return
      }
      services.push(svcDecl)
      const members = kids(statement).filter((m) => m.kind === "PropertyDeclaration" || m.kind === "MethodDeclaration" || m.kind === "Constructor" || m.kind === "GetAccessor" || m.kind === "SetAccessor")
      for (const member of members) {
        const accessorFn = classAccessorFnOf(member, ctx, svcDecl.tag, svcDecl.iface)
        if (accessorFn === undefined) {
          fail(
            ctx,
            member,
            "E046",
            `class-form service member is not in the v0 dialect (only "static readonly name = (params) => ${svcDecl.tag}.use((r) => r.op(args))" accessors)`,
          )
        }
        // svc-0: same requirement regular ports-consuming functions carry
        // (E047) — the Ports record's E parameter is the accessor's own
        // error channel, so an op whose declared return isn't Effect<T, E>
        // has no E to carry it, and the emitted Lean would reference an
        // undeclared `ports` parameter otherwise.
        if (accessorFn.ret.k !== "result") {
          fail(ctx, member, "E047", `"${svcDecl.tag}.${accessorFn.name}" must return Effect<T, E> in svc-0 (the Ports parameter is typed by the op's own error channel)`)
        }
        fns.push(accessorFn)
      }
      return
    }
    if (statement.kind === "InterfaceDeclaration") {
      const nameNode = firstOfKind(statement, "Identifier")
      if (nameNode === undefined) fail(ctx, statement, "E040", "interface without a name")
      // `interface X extends Base` — Base must already be a collected
      // same-module interface (source order, same convention as svc-0's tag
      // pre-pass): its fields are prepended, never silently dropped (a
      // HeritageClause node this loop's own PropertySignature/
      // MethodSignature filter would otherwise just skip past).
      const heritage = kids(statement).find((c) => c.kind === "HeritageClause")
      const inheritedFields = (heritage === undefined ? [] : kids(heritage).filter((c) => c.kind === "TypeReference")).flatMap(
        (baseRef) => {
          const baseName = firstOfKind(baseRef, "Identifier")?.text ?? baseRef.text ?? ""
          const base = ifaces.find((i) => i.name === baseName)
          if (base === undefined) {
            fail(ctx, baseRef, "E040", `interface extends "${baseName}", which is not a same-module interface declared earlier in this file`)
          }
          return base.fields
        },
      )
      // CCR-EL-083 (SUB-R-199): an interface's OWN generic type parameter
      // constrained `extends string` (qadi's own `Role<TName extends
      // string = string>` idiom — `name: TName`) is ALWAYS a runtime
      // string, whatever it's instantiated to at any call site — the SAME
      // "erase generics that don't affect runtime shape" reasoning
      // `Readonly<T>`/brand-intersection/template-literal-alias widening
      // already use. Without this, a field typed by such a parameter
      // extracted with the UNRESOLVED parameter name itself as its type
      // (`{k:"name", name:"TName"}`) — a real, LATENT soundness gap (the
      // interface's own extraction "succeeds" but references an undefined
      // Lean type `TName`), found while building CCR-EL-083's own
      // `roleNames` resynthesis (which reads `Role.name`'s field type to
      // verify it's String-shaped, and it wasn't).
      const stringTypeParams = new Set(
        kids(statement)
          .filter((c) => c.kind === "TypeParameter")
          .filter((tp) => kids(tp)[1]?.kind === "StringKeyword")
          .map((tp) => firstOfKind(tp, "Identifier")?.text ?? ""),
      )
      ifaces.push({
        name: nameNode.text ?? "",
        fields: inheritedFields.concat(kids(statement)
          .filter((m) => m.kind === "PropertySignature" || m.kind === "MethodSignature")
          .map((m) => {
            if (m.kind === "MethodSignature") {
              // svc-0 port operation: `op(a: A): Effect.Effect<R>` lowers to an
              // `fn` type whose ret is the OK type (CCR-EL-043).
              const name = firstOfKind(m, "Identifier")?.text ?? ""
              const paramNodes = kids(m).filter((p) => p.kind === "Parameter")
              const paramTypes = paramNodes.map((p) => {
                const typeNode = kids(p).find((c) => TYPE_KINDS.includes(c.kind))
                if (typeNode === undefined) fail(ctx, p, "E042", "service-op parameters require explicit types")
                return typeOf(typeNode, ctx)
              })
              const retNode = lastChild(m)
              if (name === "" || retNode === undefined) fail(ctx, m, "E040", "service op needs a name and a return type")
              const ret = typeOf(retNode, ctx)
              // CCR-EL-057: keep the FULL (unstripped) op return type on the
              // side, keyed by this interface's own name — a class-form
              // service's static accessor derives its own (never-annotated
              // in real qadi) return type from here.
              const ifaceNameForOp = nameNode.text ?? ""
              ctx.svcOpRet[ifaceNameForOp] = { ...ctx.svcOpRet[ifaceNameForOp], [name]: ret }
              return { name, type: { k: "fn", params: paramTypes, ret: ret.k === "result" ? ret.ok : ret } }
            }
            const name = firstOfKind(m, "Identifier")?.text ?? ""
            let typeNode = kids(m).find((c) => TYPE_KINDS.includes(c.kind))
            if (typeNode === undefined && kids(m).length > 1) typeNode = lastChild(m)
            if (name === "" || typeNode === undefined) fail(ctx, m, "E040", "interface members must be typed properties")
            // svc-0 class-form (CCR-EL-057): `readonly op: (a: A) => Effect.Effect<R>`
            // — real qadi's Shape interfaces declare ops this way (an
            // arrow-typed property), not as a MethodSignature. Same
            // lowering as the MethodSignature branch above, including the
            // full-return-type side table a class-form accessor reads.
            if (typeNode.kind === "FunctionType") {
              const paramNodes = kids(typeNode).filter((p) => p.kind === "Parameter")
              const paramTypes = paramNodes.map((p) => {
                const pTypeNode = kids(p).find((c) => TYPE_KINDS.includes(c.kind))
                if (pTypeNode === undefined) fail(ctx, p, "E042", "service-op parameters require explicit types")
                return typeOf(pTypeNode, ctx)
              })
              const retNode = lastChild(typeNode)
              if (retNode === undefined) fail(ctx, typeNode, "E040", "service op needs a return type")
              const ret = typeOf(retNode, ctx)
              const ifaceNameForOp = nameNode.text ?? ""
              ctx.svcOpRet[ifaceNameForOp] = { ...ctx.svcOpRet[ifaceNameForOp], [name]: ret }
              return { name, type: { k: "fn", params: paramTypes, ret: ret.k === "result" ? ret.ok : ret } }
            }
            let memberType = typeOf(typeNode, ctx)
            if (memberType.k === "name" && stringTypeParams.has(memberType.name)) memberType = { k: "name", name: "String" }
            // SUB-R-141: a `number` field this module ever compares against
            // `Number.POSITIVE_INFINITY` (recorded by the reachFields
            // pre-pass) means what qadi's own FieldPath.ts doc comment says:
            // "only ever holds one of two values (1 or Infinity)" — `Nat` has
            // no Infinity, so the field lowers to `Option Nat` (`none` =
            // unbounded) instead of the default `number` → `Nat` rule. A
            // targeted override, not a general Nat/Infinity mechanism: it
            // fires only for a field the source itself treats this way.
            if (ctx.reachFields.has(name) && memberType.k === "name" && memberType.name === "Nat") {
              memberType = { k: "opt", t: memberType }
            }
            // `field?: T` (a QuestionToken marker) means the same thing as
            // `field: T | undefined` — wrap it the same way (SUB-R-018),
            // rather than silently lowering it as a required T (a
            // silent-wrong record shape the extractor's own charter forbids).
            const optional = kids(m).some((c) => c.kind === "QuestionToken")
            return { name, type: optional && memberType.k !== "opt" ? { k: "opt", t: memberType } : memberType }
          })),
      })
      return
    }
    if (statement.kind === "TypeAliasDeclaration") {
      const nameNode = firstOfKind(statement, "Identifier")
      const typeNode = lastChild(statement)
      if (nameNode === undefined || typeNode === undefined) fail(ctx, statement, "E041", "malformed type alias")
      if (typeNode.kind === "TypeReference" && (typeNode.text === "ReadonlyArray" || (firstOfKind(typeNode, "Identifier")?.text ?? "") === "ReadonlyArray")) {
        const elemNode = lastChild(typeNode)
        if (elemNode === undefined) fail(ctx, typeNode, "E041", "ReadonlyArray without an element type")
        aliases.push({ name: nameNode.text ?? "", target: { k: "arr", t: typeOf(elemNode, ctx) } })
        return
      }
      // Aliases register as opaque named references: string-literal unions
      // widen to String at use sites; array aliases become Lists; object-
      // literal unions (variant outcomes) lower as records in DP-1
      // (MOD-EL-001).
      if (typeNode.kind === "ArrayType") {
        aliases.push({ name: nameNode.text ?? "", target: { k: "arr", t: typeOf(kids(typeNode)[0], ctx) } })
      } else if (typeNode.kind === "UnionType") {
        const members = kids(typeNode)
        const allString = members.every((m) => m.kind === "LiteralType" && firstOfKind(m, "StringLiteral") !== undefined)
        const undefCount = members.filter((m) => m.kind === "UndefinedKeyword").length
        const inlineVariants = inlineTaggedUnionVariants(typeNode, ctx)
        const namedVariants = inlineVariants !== undefined ? undefined : namedTaggedUnionVariants(typeNode, ctx, unions)
        if (allString) {
          aliases.push({ name: nameNode.text ?? "", target: { k: "name", name: "String" } })
        } else if (members.length === 2 && undefCount === 1) {
          const other = members.find((m) => m.kind !== "UndefinedKeyword")
          aliases.push({ name: nameNode.text ?? "", target: { k: "opt", t: typeOf(other!, ctx) } })
        } else if (inlineVariants !== undefined) {
          // SUB-R-179 (CCR-EL-069, E011 hand-written-discriminated-union
          // slice): a union of inline `{_tag: "…"; …fields}` members —
          // qadi's own `Matcher`/`Policy`/`Predicate`/`TraceDiff` idiom.
          // Registers exactly like a Schema.Union-backed one (SUB-R-176) —
          // `unionTagIs`/`unionUnwrap`/`unionCons` are shape-agnostic.
          unions.push({ name: nameNode.text ?? "", variants: inlineVariants })
        } else if (namedVariants !== undefined) {
          // SUB-R-181 (CCR-EL-073, E011 named-member-union slice): a union
          // of NAMED same-module tagged interfaces/tagged-data classes
          // and/or earlier same-module union aliases — qadi's own
          // `Decision`/`SinkRecord`/`EvaluationError`/`QadiError` idiom
          // (`Allow | Deny`, `DecisionRecord | ObligationRecord`, …), the
          // named-member sibling of SUB-R-179's inline-`TypeLiteral` one.
          unions.push({ name: nameNode.text ?? "", variants: namedVariants })
        } else {
          fail(ctx, typeNode, "E011", "type aliases support string-literal unions, T | undefined, hand-written _tag-discriminated unions, and unions of named same-module tagged interfaces/tagged-data classes/earlier union aliases only")
        }
      } else if (typeNode.kind === "LiteralType" && firstOfKind(typeNode, "StringLiteral") !== undefined) {
        aliases.push({ name: nameNode.text ?? "", target: { k: "name", name: "String" } })
      } else if (typeNode.kind === "TypeLiteral") {
        ifaces.push({ name: nameNode.text ?? "", fields: [] })
      } else if (typeNode.kind === "TypeQuery") {
        // SUB-R-172 (CCR-EL-066, E012 generic-type-machinery / schema-alias
        // slice): `type Y = typeof X.Type` — qadi's own Effect Schema idiom
        // (`export const RuleEffect = Schema.Literals([...]); export type
        // RuleEffect = typeof RuleEffect.Type;`). Widens to `String` when
        // `X` is demonstrably a string-shaped schema; any other shape
        // (`Schema.Struct`, `Schema.Union`, …) still refuses — this is a
        // narrow widening, not general schema-type inference.
        const qk = kids(typeNode)
        const q = qk[0]
        const base = q?.kind === "QualifiedName" ? kids(q)[0] : undefined
        const baseName = base?.kind === "Identifier" ? base.text : undefined
        const structFields = baseName === undefined ? undefined : structSchemaFields(baseName, ctx)
        const variants = baseName === undefined ? undefined : unionVariants(baseName, ctx)
        if (baseName !== undefined && isStringSchemaConst(baseName, ctx)) {
          aliases.push({ name: nameNode.text ?? "", target: { k: "name", name: "String" } })
        } else if (structFields !== undefined) {
          // SUB-R-175 (CCR-EL-067, E012 generic-type-machinery / Struct-alias
          // slice): `type Y = typeof X.Type` where `X = Schema.Struct({…})` —
          // qadi's own `Obligation`/`Signature` idiom. Registers `Y` as a
          // real interface (every field's own schema resolved via
          // `schemaFieldType`), not another scalar widening.
          ifaces.push({ name: nameNode.text ?? "", fields: structFields })
        } else if (variants !== undefined) {
          // SUB-R-176 (CCR-EL-068, E012 generic-type-machinery / Schema.Union
          // slice): `type Y = typeof X.Type` where `X = Schema.Union([…])`
          // over `Schema.TaggedStruct` variants — qadi's own `ValueRef`
          // idiom (Matcher.ts). Registers `Y` as a genuine discriminated
          // union, not another scalar/struct widening — a real, new ELIR
          // capability (SUB-R-176/177/178), not an incremental extension of
          // the Struct work.
          unions.push({ name: nameNode.text ?? "", variants })
        } else {
          fail(ctx, typeNode, "E012", `"typeof ${baseName ?? "?"}.Type" only widens when "${baseName ?? "?"}" is a string-shaped Effect Schema (Schema.Literals/Schema.String-rooted), a Schema.Struct whose OWN fields all resolve, or a Schema.Union of Schema.TaggedStruct variants whose OWN fields all resolve — got a shape the dialect doesn't resolve (nested Schema.Struct/Array fields still refuse)`)
        }
      } else if (
        typeNode.kind === "IntersectionType" &&
        kids(typeNode).length === 2 &&
        kids(typeNode)[0]?.kind === "StringKeyword" &&
        kids(typeNode)[1]?.kind === "TypeReference" &&
        (() => {
          const tr = kids(typeNode)[1]
          const qn = kids(tr)[0]
          return qn?.kind === "QualifiedName" && kids(qn)[0]?.text === "Brand" && kids(qn)[1]?.text === "Brand"
        })()
      ) {
        // SUB-R-173 (CCR-EL-066, E012 generic-type-machinery / brand slice):
        // `type Y = string & Brand.Brand<Tag>` — qadi's own nominal-typing idiom
        // (Identity.ts's `SubjectId`/`ResourceId`). Erases the brand to its
        // runtime representation (`String`) — a brand is TypeScript-only
        // nominal typing (Brand.nominal's own decode does no runtime
        // validation; `Schema.brand`'s pattern check, where present, is a
        // DECODE-boundary constraint this dialect doesn't model for ANY
        // String field, branded or not — consistent with how every other
        // extracted String-typed field already works, not a new gap).
        aliases.push({ name: nameNode.text ?? "", target: { k: "name", name: "String" } })
      } else if (typeNode.kind === "TypeReference") {
        // CCR-EL-076 (E012): a top-level `type Y = Readonly<Record<string,
        // unknown>>` alias (qadi's own `Resource.ts` idiom) — reuses the
        // SAME `Readonly`/`Record` widening `typeOf` now applies to any
        // param/field type; any other `TypeReference` target still refuses
        // via `typeOf`'s own generic-type E012, propagated, not swallowed.
        aliases.push({ name: nameNode.text ?? "", target: typeOf(typeNode, ctx) })
      } else {
        fail(ctx, typeNode, "E012", "unsupported type alias target (only ReadonlyArray, arrays, unions, string literals, object-literal types, string-shaped typeof-Schema aliases, string brand intersections, and Readonly<Record<string, unknown>>)")
      }
      return
    }
    if (statement.kind === "VariableStatement") {
      const list = firstOfKind(statement, "VariableDeclarationList")
      if (list !== undefined && ctx.file.source.slice(list.pos, list.end).startsWith("let")) {
        fail(ctx, statement, "E030", "top-level declarations must be const (let is not in the v0 dialect)")
      }
      const svcDecl = tagDeclOf(statement, ctx)
      if (svcDecl !== undefined) {
        services.push(svcDecl)
        return
      }
      const decl = list === undefined ? undefined : firstOfKind(list, "VariableDeclaration")
      if (decl === undefined) return
      const declKids = kids(decl)
      const nameNode = declKids[0]
      const init = lastChild(decl)
      if (nameNode === undefined || init === undefined) return
      const name = nameNode.text ?? ""
      // SUB-R-174 (CCR-EL-066/067/068, E012 generic-type-machinery / schema-
      // alias slice): a top-level const that exists ONLY to build a
      // string-shaped, Struct-shaped, TaggedStruct-shaped, or Union-shaped
      // Effect `Schema` — directly (`Schema.Literals([...])`,
      // `Schema.Struct({...})`, `Schema.TaggedStruct("Tag", {...})`,
      // `Schema.Union([...])`) or as a curried builder helper (`(tag) =>
      // Schema.String.check(...).pipe(...)`, qadi's own `segmentBrand`
      // idiom) — carries no runtime behavior this dialect models (there is
      // no `Schema` value domain, and none of the accepted method-call
      // surface can invoke one); skipped silently, like a re-export barrel
      // (CCR-EL-049), rather than refused. Sound regardless of whether a
      // `typeof X.Type` alias elsewhere actually consumes it structurally:
      // any OTHER attempt to use it as a real runtime value still fails,
      // honestly, at whatever site tries — this never manufactures a value
      // where the dialect has none to give.
      const isSchemaWiring =
        isStringSchemaExpr(init, ctx) ||
        isStructSchemaExpr(init) ||
        isTaggedStructExpr(init) ||
        isSchemaUnionExpr(init) ||
        (init.kind === "ArrowFunction" &&
          (() => {
            const arrowKids = kids(init)
            const gtIdx = arrowKids.findIndex((c) => c.kind === "EqualsGreaterThanToken")
            const body = gtIdx >= 0 ? arrowKids[gtIdx + 1] : undefined
            return body !== undefined && schemaChainIsString(body)
          })())
      if (isSchemaWiring) return
      // CCR-EL-087 (SUB-R-203, E043 Layer-wiring slice): a top-level
      // `Layer.succeed(Tag, {...})` (bare or behind a builder arrow) that
      // instantiates an ALREADY-REGISTERED same-module service tag — real
      // qadi's own `SignatureHistoryNone`/`signatureHistoryFromSignatures`
      // idiom (SignatureHistory.ts), and the same shape `CurrentSubject.ts`/
      // `AttributeResolver.ts`/`DecisionHistory.ts`/`CustomPredicate.ts`/
      // `EvaluationId.ts`/`RelationshipResolver.ts` all repeat. Gated on the
      // tag being registered (not any bare `Layer.succeed(...)` call) so
      // this never silently swallows an unrelated call that merely happens
      // to share the name.
      const layerTag = layerSucceedTagOf(init, ctx) ?? layerSucceedWiringArrowOf(init, ctx)
      if (layerTag !== undefined && services.some((s) => s.tag === layerTag)) return
      if (init.kind === "ArrowFunction") {
        // TS-go arrow shape: [Parameter..., returnType, =>, body]
        const arrowKids = kids(init)
        const gtIndex = arrowKids.findIndex((c) => c.kind === "EqualsGreaterThanToken")
        if (gtIndex < 0) fail(ctx, init, "E034", "arrow function without =>")
        const rawParams = arrowKids.slice(0, gtIndex)
          .filter((p) => p.kind === "Parameter")
          .map((p) => {
            const pName = firstOfKind(p, "Identifier")?.text ?? ""
            const type = pName === "" ? undefined : resolveParamType(p, name, pName, ctx, ifaces)
            if (pName === "" || type === undefined) fail(ctx, p, "E042", "parameters require explicit types in the v0 dialect")
            return { name: pName, type }
          })
        const retNode = gtIndex >= 1 ? arrowKids[gtIndex - 1] : undefined
        if (retNode === undefined) fail(ctx, init, "E042", "missing return type annotation")
        const bodyNode = arrowKids[gtIndex + 1]
        // CCR-EL-082 (SUB-R-193): before attempting the ordinary body
        // lowering below (which would fail with a plain E033 on this
        // idiom's own `WhileStatement`), try resynthesizing real qadi's
        // iterative-stack `exceedsJsonDepth` idiom as the already-proven
        // recursive form — see `iterativeJsonDepthWalk`'s own doc comment.
        if (bodyNode !== undefined && rawParams.length === 2) {
          const walk = iterativeJsonDepthWalk(name, rawParams[0].name, rawParams[1].name, bodyNode, statement, ctx)
          if (walk !== undefined) {
            extractStatement(walk.helperStmt, ctx, ifaces, unions, aliases, vals, fns, services)
            extractStatement(walk.wrapperStmt, ctx, ifaces, unions, aliases, vals, fns, services)
            return
          }
        }
        // CCR-EL-083 (SUB-R-198): same posture as CCR-EL-082 above, for
        // real qadi's OTHER iterative-stack idiom — `roleNames` (Role.ts):
        // an identity-keyed-`seen`-Set DFS over a self-referential
        // interface. See `iterativeRoleSetWalk`'s own doc comment.
        if (bodyNode !== undefined && rawParams.length === 1) {
          const p0Type = rawParams[0].type
          const p0IfaceName = p0Type.k === "name" ? p0Type.name : undefined
          const p0Iface = p0IfaceName === undefined ? undefined : ifaces.find((i) => i.name === p0IfaceName)
          const recField = p0Iface?.fields.find((f) => f.type.k === "arr" && f.type.t.k === "name" && f.type.t.name === p0Iface.name)
          if (p0IfaceName !== undefined && recField !== undefined) {
            const walk = iterativeRoleSetWalk(name, rawParams[0].name, p0IfaceName, recField.name, bodyNode, statement, ctx)
            if (walk !== undefined) {
              extractStatement(walk.helperStmt, ctx, ifaces, unions, aliases, vals, fns, services)
              extractStatement(walk.wrapperStmt, ctx, ifaces, unions, aliases, vals, fns, services)
              return
            }
          }
        }
        // CCR-EL-085 (E033): real qadi's OTHER `Role.ts` idiom —
        // `flattenAll`: a PLAIN nested for-of over an ordinary array
        // parameter (no `while`, no stack, no `seen` Set at all), folding
        // through an already-extracted same-module function's own result.
        // See `plainForOfSetFold`'s own doc comment.
        if (bodyNode !== undefined && rawParams.length === 1) {
          const p0Type = rawParams[0].type
          const elemIfaceName = p0Type.k === "arr" && p0Type.t.k === "name" ? p0Type.t.name : undefined
          if (elemIfaceName !== undefined) {
            const synthStmt = plainForOfSetFold(name, rawParams[0].name, elemIfaceName, bodyNode, fns, statement, ctx)
            if (synthStmt !== undefined) {
              extractStatement(synthStmt, ctx, ifaces, unions, aliases, vals, fns, services)
              return
            }
          }
        }
        // CCR-EL-086 (E052/E026, SUB-R-202): real qadi's `groupByHead`
        // idiom (`FieldPath.ts`) — a `ReadonlyArray<ReadonlyArray<string>>`
        // parameter grouped by each element's own head via `new Map`. See
        // `groupByHeadWalk`'s own doc comment.
        if (bodyNode !== undefined && retNode !== undefined && rawParams.length === 1) {
          const p0Type = rawParams[0].type
          const isNestedStringArray = p0Type.k === "arr" && p0Type.t.k === "arr" && p0Type.t.t.k === "name" && p0Type.t.t.name === "String"
          if (isNestedStringArray) {
            const fn = groupByHeadWalk(name, rawParams[0].name, bodyNode, retNode, ctx)
            if (fn !== undefined) {
              fns.push(fn)
              ctx.strMapFns.add(name)
              return
            }
          }
        }
        // SUB-R-160: upgrade `Unknown`-typed params the body actually
        // narrows (typeof/Array.isArray/===null) to `Json` — see
        // detectJsonNarrowedParams's own doc comment for the rationale.
        const unknownParamNames = new Set(
          rawParams.filter((p) => (p.type.k === "opt" ? p.type.t : p.type).k === "name" && (p.type.k === "opt" ? p.type.t : p.type).name === "Unknown").map((p) => p.name),
        )
        const jsonNarrowed = unknownParamNames.size > 0 && bodyNode !== undefined ? detectJsonNarrowedParams(bodyNode, unknownParamNames, ctx) : new Set<string>()
        const stillUnknown = new Set([...unknownParamNames].filter((n) => !jsonNarrowed.has(n)))
        const jsonPassthrough = stillUnknown.size > 0 && bodyNode !== undefined ? detectJsonPassthroughParams(bodyNode, stillUnknown, fns, ctx) : new Set<string>()
        const params = rawParams.map((p) => (jsonNarrowed.has(p.name) || jsonPassthrough.has(p.name) ? { name: p.name, type: jsonRetype(p.type) } : p))
        // SUB-R-129: track this function's Option-typed-by-a-named-interface
        // params before lowering the body, so `x?.field` inside it can
        // resolve bind-vs-map. Reset (not merged) per function — no nesting.
        ctx.optionalReceivers = {}
        ctx.paramIfaces = {}
        ctx.paramTypes = {}
        ctx.setVars = {}
        // CCR-EL-065 fix: `ctx.jsonNarrowed` is a MUTABLE, save/restored
        // field (SUB-R-162) — save/restore keeps it balanced across a
        // single function's OWN nested `if`s, but an `if`'s condition can
        // throw mid-lowering (a refusal deeper inside it), unwinding past
        // its own restore and leaking a stale narrowing into whatever gets
        // processed NEXT. Reset here too — once per function, like
        // `optionalReceivers`/`setVars` above — closes that leak instead of
        // relying on every throw site to restore correctly by construction.
        ctx.jsonNarrowed = {}
        // CCR-EL-068: same leak the fix above closed for `jsonNarrowed`,
        // for the union's own narrowing map.
        ctx.unionNarrowed = {}
        for (const p of params) {
          if (p.type.k === "opt" && p.type.t.k === "name") ctx.optionalReceivers[p.name] = p.type.t.name
          // CCR-EL-083 (SUB-R-194): a superset of the loop above — ALSO
          // tracks a plain (non-Option) same-module-interface-typed param,
          // so `x.field ?? fallback` can resolve `field`'s own optionality.
          const inner = p.type.k === "opt" ? p.type.t : p.type
          if (inner.k === "name" && ctx.ifaces.some((i) => i.name === inner.name)) ctx.paramIfaces[p.name] = inner.name
          // T-M0-08 (E027): every parameter's full mapped type, for the
          // object-identity refusal.
          ctx.paramTypes[p.name] = widenAliasType(p.type, aliases)
        }
        const body = bodyOf(bodyNode, ctx)
        // SUB-R-171 (CCR-EL-065): a SELF-RECURSIVE function whose own first
        // param is Json-typed (narrowed above) and whose declared return
        // type is `Unknown`/`Option Unknown` also upgrades its return type
        // to `Json`/`Option Json` — qadi's own `getByPath` curated-
        // reformulation idiom (`getByPathAt`'s recursive calls, and its
        // `current`/lookup-result return values, are genuinely `Json`, not
        // opaque `Unknown`). Gated to self-recursion specifically so this
        // never touches a plain, non-recursive `Unknown`-returning helper —
        // a materially narrower trigger than CCR-EL-062's reverted
        // "upgrade Unknown return type to Json" heuristic, which had no
        // such gate at all.
        const rawRetType = resolveReturnType(retNode, name, ctx, ifaces)
        const rawRetInner = rawRetType.k === "opt" ? rawRetType.t : rawRetType
        const retType =
          rawRetInner.k === "name" && rawRetInner.name === "Unknown" &&
          params[0] !== undefined && (params[0].type.k === "opt" ? params[0].type.t : params[0].type).k === "name" &&
          (params[0].type.k === "opt" ? params[0].type.t : params[0].type).name === "Json" &&
          (bodyIsSelfRecursive(bodyNode, name) || bodyCallsJsonReturningFn(bodyNode, fns))
            ? jsonRetype(rawRetType)
            : rawRetType
        if (body.stmts.some(stmtUsesServices) && retType.k !== "result") {
          // svc-0: the Ports E parameter is the function's own error type
          // (CCR-EL-043) — a ports consumer without an E channel has no E to
          // carry the op results' error values.
          fail(ctx, retNode, "E047", "ports-consuming functions must return Effect<T, E> in svc-0 (the Ports parameter is typed by the function's error channel)")
        }
        fns.push({ name, params, ret: retType, effect: body.effect, body: body.stmts })
        return
      }
      if (init.kind === "ObjectLiteralExpression") {
        const typeName = declKids.length >= 2 && declKids[1].kind === "TypeReference" ? qualifiedText(declKids[1], ctx) : "Unit"
        vals.push({ name, type: { k: "name", name: typeName }, init: expr(init, ctx) })
        return
      }
      if (init.kind === "StringLiteral" || init.kind === "NumericLiteral" || init.kind === "TrueKeyword" || init.kind === "FalseKeyword") {
        const lit = expr(init, ctx)
        const tn = lit.k === "str" ? "String" : lit.k === "num" ? "Nat" : "Bool"
        vals.push({ name, type: { k: "name", name: tn }, init: lit })
        return
      }
      if (init.kind === "ArrayLiteralExpression") {
        const typeNode = declKids.length >= 2 && declKids[1].kind === "TypeReference" ? declKids[1] : undefined
        const ty = typeNode === undefined ? { k: "name", name: "Unit" } : typeOf(typeNode, ctx)
        vals.push({ name, type: ty, init: expr(init, ctx) })
        return
      }
      fail(ctx, init, "E043", "top-level values must be object literals or arrow functions")
      return
    }
    if (statement.kind === "FunctionDeclaration") {
      // CCR-EL-049: `export function f(x: T): R { … }` — the declaration form
      // of the existing arrow-const path (same body dialect, same lowering).
      const nameNode = firstOfKind(statement, "Identifier")
      if (nameNode === undefined || nameNode.text === "") {
        fail(ctx, statement, "E044", "function declaration without a name")
      }
      if (kids(statement).some((k) => k.kind === "AsteriskToken")) {
        fail(ctx, statement, "E044", "generator functions are not in the v0 dialect (suspension is v1)")
      }
      const fnName = nameNode?.text ?? ""
      const params = kids(statement)
        .filter((p) => p.kind === "Parameter")
        .map((p) => {
          const pName = firstOfKind(p, "Identifier")?.text ?? ""
          const type = pName === "" ? undefined : resolveParamType(p, fnName, pName, ctx, ifaces)
          if (pName === "" || type === undefined) fail(ctx, p, "E042", "parameters require explicit types in the v0 dialect")
          return { name: pName, type }
        })
      // T-M0-08 (E027): this declaration's own parameter types, for the
      // object-identity refusal (the arrow-const path tracks its own).
      ctx.paramTypes = {}
      for (const p of params) ctx.paramTypes[p.name] = widenAliasType(p.type, aliases)
      const declKids = kids(statement)
      const bodyNode = lastChild(statement)
      const retNode = declKids[declKids.length - 2]
      if (bodyNode === undefined || bodyNode.kind !== "Block") {
        fail(ctx, statement, "E044", "function declaration requires a block body")
      }
      if (retNode === undefined || !(TYPE_KINDS.includes(retNode.kind) || retNode.kind === "TypeLiteral")) {
        fail(ctx, statement, "E042", "missing return type annotation")
      }
      const retType = resolveReturnType(retNode, fnName, ctx, ifaces)
      ctx.setVars = {}
      ctx.paramTypes = {}
      ctx.strMapVars = {}
      // CCR-EL-065 fix: see the arrow-const path's own comment on this —
      // `ctx.jsonNarrowed` must never leak in from whatever was processed
      // before this declaration.
      ctx.jsonNarrowed = {}
      ctx.unionNarrowed = {}
      const body = bodyOf(bodyNode, ctx)
      if (body.stmts.some(stmtUsesServices) && retType.k !== "result") {
        // svc-0: the Ports E parameter is the function's own error type
        // (CCR-EL-043) — a ports consumer without an E channel has no E to
        // carry the op results' error values.
        fail(ctx, retNode!, "E047", "ports-consuming functions must return Effect<T, E> in svc-0 (the Ports parameter is typed by the function's error channel)")
      }
      fns.push({ name: nameNode.text ?? "", params, ret: retType, effect: body.effect, body: body.stmts })
      return
    }
    fail(ctx, statement, "E044", `top-level kind "${statement.kind}" is not in the v0 dialect`)
  }
}

/** DP-M03 census (CCR-EL-048): per-declaration extraction accounting for
 * non-curated source — every top-level declaration reports extracts or
 * refuses, with the diagnostic code. The census never aborts: refusals roll
 * the declaration back and the walk continues. */
export function extractCensus(fixturePath: string): {
  censusVersion: "el-census/0"
  source: string
  declarations: Array<{
    kind: string
    name: string
    verdict: "extracted" | "refused" | "re-export" | "wiring"
    code?: string
    message?: string
    snippet?: string
  }>
  summary: { declared: number; extracted: number; refused: number; reexports: number; wiring: number }
} {
  const adapter = adapterFor(installedEffectVersion())
  const file = parseFixture(fixturePath)
  const tags: Record<string, string> = {}
  const ifaces: ElirIface[] = []
  const unions: ElirUnion[] = []
  const ctx: Ctx = { file, filePath: fixturePath, adapter, tags, helpers: indexHelpers(file), reachFields: indexReachFields(file.root), ifaces, unions, optionalReceivers: {}, paramIfaces: {}, setVars: {}, strMapFns: new Set(), strMapVars: {}, svcOpRet: {}, jsonNarrowed: {}, unionNarrowed: {} }
  const census: CensusRow[] = []
  const aliases: Array<{ name: string; target: ElirType }> = []
  const vals: ElirVal[] = []
  const fns: ElirFn[] = []
  const services: ElirService[] = []
  for (const statement of kids(file.root)) {
    if (statement.kind === "ImportDeclaration" || statement.kind === "EndOfFile") continue
    if (statement.kind === "ExportDeclaration") {
      // `export { a, b }` barrels are module wiring, not declarations —
      // recorded as re-exports, never counted as refusals (CCR-EL-049).
      census.push({ kind: statement.kind, name: "re-export", verdict: "re-export" })
      continue
    }
    const mark = { i: ifaces.length, u: unions.length, a: aliases.length, v: vals.length, f: fns.length, s: services.length }
    try {
      extractStatement(statement, ctx, ifaces, unions, aliases, vals, fns, services)
      const name = firstOfKind(statement, "Identifier")?.text ?? statement.kind
      // CCR-EL-066: a statement that returns WITHOUT throwing but also
      // without adding anything to ifaces/unions/aliases/vals/fns/services
      // (SUB-R-174 — a Schema-value const that exists only to back a
      // `typeof X.Type` type alias, silently skipped since this dialect has
      // no Schema value domain to give it) produced no verification content
      // — counted separately from "extracted", the same "wiring, no
      // verdict" treatment re-export barrels already get (CCR-EL-049), so
      // the headline extraction rate keeps measuring genuine yield, not
      // successfully-skipped-and-produced-nothing.
      const producedNothing =
        ifaces.length === mark.i && unions.length === mark.u && aliases.length === mark.a && vals.length === mark.v &&
        fns.length === mark.f && services.length === mark.s
      census.push({ kind: statement.kind, name, verdict: producedNothing ? "wiring" : "extracted" })
    } catch (e) {
      if (!(e instanceof ExtractError)) throw e
      ifaces.length = mark.i
      unions.length = mark.u
      aliases.length = mark.a
      vals.length = mark.v
      fns.length = mark.f
      services.length = mark.s
      const name = firstOfKind(statement, "Identifier")?.text ?? statement.kind
      // Neither statement.pos nor a failing sub-node's own pos reliably
      // lands on the declaration's head text in this parser's pos/end
      // convention (pos commonly includes leading trivia — a preceding
      // JSDoc block, most often — so a direct slice from pos lands mid
      // comment or mid the PRECEDING statement's tail). Search forward from
      // statement.pos for the syntactic head every top-level declaration
      // here actually has (`export const/type/interface/class/function
      // NAME`) instead of trusting either position directly. Lets a
      // downstream sub-census bucket a code's refusals by what they
      // actually are (CCR-EL-048 follow-through: the E043 population
      // needed exactly this).
      const window = ctx.file.source.slice(statement.pos, statement.end + 200)
      const head = /export\s+(?:const|type|interface|class|function)\s+[A-Za-z_$][\w$]*[\s\S]{0,140}/.exec(window)
      const snippet = (head?.[0] ?? window).replace(/\s+/g, " ").trim().slice(0, 140)
      census.push({ kind: statement.kind, name, verdict: "refused", code: e.code, message: e.message, snippet })
    }
  }
  const extracted = census.filter((r) => r.verdict === "extracted").length
  const reexports = census.filter((r) => r.verdict === "re-export").length
  const wiring = census.filter((r) => r.verdict === "wiring").length
  return {
    censusVersion: "el-census/0",
    source: fixturePath.split("/").at(-1) ?? fixturePath,
    declarations: census,
    summary: {
      declared: census.length,
      extracted,
      refused: census.filter((r) => r.verdict === "refused").length,
      reexports,
      wiring,
    },
  }
}

function qualifiedText(node: JNode, ctx: Ctx): string {
  const text = (node.text ?? "").trim()
  if (text !== "") return text
  return kids(node)
    .map((c) => qualifiedText(c, ctx))
    .join(".")
}

/** Source-span map for a fixture (DP-M06): every top-level definition's
 * name → its span in the source, for proof↔source traceability. */
export function extractSpans(fixturePath: string): unknown {
  const file = parseFixture(fixturePath)
  const spans: Record<string, { startLine: number; startCol: number; endLine: number; endCol: number }> = {}
  const spanOf = (node: JNode) => {
    const s = lineColOf(file, node.pos)
    const e = lineColOf(file, Math.max(node.pos, node.end - 1))
    return { startLine: s.line, startCol: s.column, endLine: e.line, endCol: e.column }
  }
  for (const statement of kids(file.root)) {
    if (statement.kind === "InterfaceDeclaration" || statement.kind === "TypeAliasDeclaration") {
      const nameNode = firstOfKind(statement, "Identifier")
      if (nameNode !== undefined && nameNode.text) spans[nameNode.text] = spanOf(statement)
    } else if (statement.kind === "VariableStatement") {
      const list = firstOfKind(statement, "VariableDeclarationList")
      const decl = list === undefined ? undefined : firstOfKind(list, "VariableDeclaration")
      const nameNode = decl === undefined ? undefined : kids(decl)[0]
      if (nameNode !== undefined && nameNode.kind === "Identifier" && nameNode.text) {
        spans[nameNode.text] = spanOf(statement)
      }
    }
  }
  return { mapVersion: "el-map/0", fixture: fixturePath.split("/").at(-1) ?? fixturePath, spans }
}
