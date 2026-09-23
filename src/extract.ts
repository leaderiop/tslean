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
  ElirStmt,
  ElirType,
} from "./elir.ts"
import { lineColOf, parseViaTsgo, type JNode, type ParsedFile } from "./parseTree.ts"
import { adapterFor, installedEffectVersion } from "./effect-adapter.ts"

const PRIMITIVES: Record<string, string> = {
  StringKeyword: "String",
  NumberKeyword: "Nat",
  BooleanKeyword: "Bool",
}

const TYPE_KINDS = [
  "UnionType",
  "ArrayType",
  "TypeReference",
  "LiteralType",
  "StringKeyword",
  "NumberKeyword",
  "BooleanKeyword",
  "UndefinedKeyword",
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

interface Ctx {
  readonly file: ParsedFile
  /** Effect API recognition (DP-M02) — no Effect name may be hardcoded elsewhere. */
  readonly adapter: import("./effect-adapter.ts").EffectAdapter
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

function typeOf(node: JNode, ctx: Ctx): ElirType {
  switch (node.kind) {
    case "UnionType": {
      const members = kids(node)
      const allString = members.every((m) => m.kind === "LiteralType" && firstOfKind(m, "StringLiteral") !== undefined)
      if (allString) return { k: "name", name: "String" }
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
      if (name === ctx.adapter.api.effectType && (args.length === 1 || args.length === 2)) {
        if (args.length === 1) return typeOf(args[0], ctx) // effect wrapper erased (MOD-EL-001)
        return { k: "result", ok: typeOf(args[0], ctx), err: typeOf(args[1], ctx) } // E channel kept as a value (CCR-EL-008)
      }
      if ((name === "ReadonlyArray" || name === "Array") && args.length === 1) {
        return { k: "arr", t: typeOf(args[0], ctx) }
      }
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
    case "LiteralType": {
      const inner = kids(node)[0]
      if (inner !== undefined && inner.kind === "StringLiteral") return { k: "name", name: "String" }
      fail(ctx, node, "E013", "non-string literal types are not in the v0 dialect")
    }
    default:
      fail(ctx, node, "E014", `type "${node.text ?? node.kind}" is not in the v0 dialect`)
  }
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
    case "Identifier":
      if (node.text === "undefined") return { k: "none" }
      return { k: "var", name: node.text ?? "" }
    case "PropertyAccessExpression": {
      const children = kids(node)
      const nameNode = children[children.length - 1]
      if (nameNode === undefined) fail(ctx, node, "E019", "property access without a name")
      if (nameNode.text === "length") return { k: "len", list: expr(children[0], ctx) }
      return { k: "prop", obj: expr(children[0], ctx), name: nameNode.text ?? "" }
    }
    case "CallExpression": {
      const children = kids(node)
      const callee = children[0]
      if (callee === undefined) fail(ctx, node, "E021", "call without a callee")
      if (callee.kind === "PropertyAccessExpression") {
        const nameParts = kids(callee)
        const methodNode = nameParts[nameParts.length - 1]
        const list = expr(nameParts[0], ctx)
        const arrow = children[1]
        const methodName = methodNode?.text ?? ""
        if (
          (methodName === "find" || methodName === "map" || methodName === "filter") &&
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
          return { k: "map", list, param: paramName, body: expr(bodyExpr, ctx) }
        }
        fail(ctx, node, "E020", `method ".${methodName}()" is not in the v0 dialect (only .find/.map/.filter with a single-parameter arrow)`)
      }
      if (callee.kind === "Identifier") {
        return { k: "call", fn: callee.text ?? "", args: children.slice(1).map((a) => expr(a, ctx)) }
      }
      fail(ctx, node, "E021", "call targets must be local function names in the v0 dialect")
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
          if (p.kind !== "PropertyAssignment") fail(ctx, p, "E023", "object literals support name: value and shorthand only")
          const parts = kids(p)
          return { name: parts[0]?.text ?? "", value: expr(lastChild(p), ctx) }
        }),
      }
    }
    case "SpreadElement":
      return expr(kids(node)[0], ctx)
    case "BinaryExpression": {
      const children = kids(node)
      const opToken = children.find((c) => BINOP_TOKENS[c.kind] !== undefined)
      if (opToken === undefined) fail(ctx, node, "E024", `BinaryExpression without a supported operator token: "${ctx.file.source.slice(node.pos, node.end).slice(0, 60)}"`)
      return { k: "binop", op: BINOP_TOKENS[opToken.kind], l: expr(children[0], ctx), r: expr(lastChild(node), ctx) }
    }
    case "PrefixUnaryExpression": {
      const inner = expr(lastChild(node), ctx)
      if (inner.k === "isSome") return { k: "isNone", opt: inner.opt }
      if (inner.k === "isNone") return { k: "isSome", opt: inner.opt }
      fail(ctx, node, "E025", 'unary "!" is supported only on undefined-narrowing conditions')
    }
    case "ConditionalExpression": {
      const meaningful = kids(node).filter((c) => !c.kind.endsWith("Token"))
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
    case "concatStr":
      return { k: "concatStr", parts: e.parts.map((p) => substituteUnwrap(p, name)) }
    default:
      return e
  }
}

function narrowedExpr(e: ElirExpr, narrowed: ReadonlyArray<string>): ElirExpr {
  return narrowed.reduce((acc, name) => substituteUnwrap(acc, name), e)
}

function stmts(nodes: ReadonlyArray<JNode>, narrowed: ReadonlyArray<string> = [], ctx: Ctx): ElirStmt[] {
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
      out.push({ k: "let", name: nameNode.text ?? "", init: narrowedExpr(expr(init, ctx), narrowed) })
      continue
    }
    if (node.kind === "IfStatement") {
      const ifKids = kids(node)
      const condNode = ifKids[0]
      const thenNode = ifKids[1]
      if (condNode === undefined || thenNode === undefined || thenNode.kind !== "Block") {
        fail(ctx, node, "E031", "if branches must be blocks")
      }
      const cRaw = condOf(condNode, ctx)
      const c = { condExpr: narrowedExpr(cRaw.condExpr, narrowed), narrowed: cRaw.narrowed }
      const negatedNarrow = condNode.kind === "PrefixUnaryExpression" && c.narrowed !== undefined
      const branchNarrowed = c.narrowed !== undefined && (opOf(condNode, ctx) === "!==" || negatedNarrow) ? c.narrowed : undefined
      const thenStmts = stmts(kids(thenNode), branchNarrowed === undefined ? narrowed : [...narrowed, branchNarrowed], ctx)
      const branches: Array<{ cond: ElirExpr; stmts: ElirStmt[] }> = [{ cond: c.condExpr, stmts: thenStmts }]
      const elseNode = ifKids[2]
      let elseStmts: ElirStmt[] = []
      let trailing: JNode[] = []
      if (elseNode === undefined) {
        trailing = nodes.slice(nodes.indexOf(node) + 1)
      } else if (elseNode.kind === "IfStatement") {
        elseStmts = stmts([elseNode], narrowed, ctx)
      } else if (elseNode.kind === "Block") {
        elseStmts = stmts(kids(elseNode), narrowed, ctx)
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
          out.push(...stmts(trailing, [...narrowed, v], ctx))
          return out
        }
      }
      if (trailing.length > 0) {
        out.push(...stmts(trailing, narrowed, ctx))
      }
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
        if (call === undefined || calleeName !== ctx.adapter.api.fail) {
          fail(ctx, ret, "E035", 'only `return yield* Effect.fail(expr)` is supported in the v0 dialect')
        }
        const arg = kids(call!).slice(1)[0]
        if (arg === undefined) fail(ctx, call!, "E035", "Effect.fail without an error value")
        out.push({ k: "return", expr: { k: "fail", err: expr(arg, ctx) } })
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

function bodyOf(body: JNode, ctx: Ctx): { stmts: ElirStmt[]; effect: boolean } {
  if (body.kind === "Block") {
    return { stmts: stmts(kids(body), undefined, ctx), effect: false }
  }
  if (body.kind === "ParenthesizedExpression") {
    const inner = kids(body)[0]
    if (inner !== undefined && inner.kind === "ObjectLiteralExpression") {
      return { stmts: [{ k: "return", expr: expr(inner, ctx) }], effect: false }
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
          const out = { stmts: stmts(kids(block), undefined, ctx), effect: true }
          return out
        }
      }
    }
  }
  // Expression-bodied arrows: the body IS the returned expression — expr()
  // validates it against the dialect (E02x codes for anything unsupported).
  return { stmts: [{ k: "return", expr: expr(body, ctx) }], effect: false }
}

export function extractModule(fixturePath: string): ElirModule {
  const adapter = adapterFor(installedEffectVersion())
  const file = parseViaTsgo(fixturePath)
  const ctx: Ctx = { file, adapter }
  const ifaces: ElirIface[] = []
  const aliases: Array<{ name: string; target: ElirType }> = []
  const vals: ElirVal[] = []
  const fns: ElirFn[] = []
  for (const statement of kids(file.root)) {
    if (statement.kind === "ImportDeclaration" || statement.kind === "EndOfFile") continue
    if (statement.kind === "InterfaceDeclaration") {
      const nameNode = firstOfKind(statement, "Identifier")
      if (nameNode === undefined) fail(ctx, statement, "E040", "interface without a name")
      ifaces.push({
        name: nameNode.text ?? "",
        fields: kids(statement)
          .filter((m) => m.kind === "PropertySignature")
          .map((m) => {
            const name = firstOfKind(m, "Identifier")?.text ?? ""
            let typeNode = kids(m).find((c) => TYPE_KINDS.includes(c.kind))
            if (typeNode === undefined && kids(m).length > 1) typeNode = lastChild(m)
            if (name === "" || typeNode === undefined) fail(ctx, m, "E040", "interface members must be typed properties")
            return { name, type: typeOf(typeNode, ctx) }
          }),
      })
      continue
    }
    if (statement.kind === "TypeAliasDeclaration") {
      const nameNode = firstOfKind(statement, "Identifier")
      const typeNode = lastChild(statement)
      if (nameNode === undefined || typeNode === undefined) fail(ctx, statement, "E041", "malformed type alias")
      if (typeNode.kind === "TypeReference" && (typeNode.text === "ReadonlyArray" || (firstOfKind(typeNode, "Identifier")?.text ?? "") === "ReadonlyArray")) {
        const elemNode = lastChild(typeNode)
        if (elemNode === undefined) fail(ctx, typeNode, "E041", "ReadonlyArray without an element type")
        aliases.push({ name: nameNode.text ?? "", target: { k: "arr", t: typeOf(elemNode, ctx) } })
        continue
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
        if (allString) {
          aliases.push({ name: nameNode.text ?? "", target: { k: "name", name: "String" } })
        } else if (members.length === 2 && undefCount === 1) {
          const other = members.find((m) => m.kind !== "UndefinedKeyword")
          aliases.push({ name: nameNode.text ?? "", target: { k: "opt", t: typeOf(other!, ctx) } })
        } else {
          fail(ctx, typeNode, "E011", "type aliases support string-literal unions and T | undefined only")
        }
      } else if (typeNode.kind === "LiteralType" && firstOfKind(typeNode, "StringLiteral") !== undefined) {
        aliases.push({ name: nameNode.text ?? "", target: { k: "name", name: "String" } })
      } else if (typeNode.kind === "TypeLiteral") {
        ifaces.push({ name: nameNode.text ?? "", fields: [] })
      } else {
        fail(ctx, typeNode, "E012", "unsupported type alias target (only ReadonlyArray, arrays, unions, string literals, and object-literal types)")
      }
      continue
    }
    if (statement.kind === "VariableStatement") {
      const list = firstOfKind(statement, "VariableDeclarationList")
      if (list !== undefined && ctx.file.source.slice(list.pos, list.end).startsWith("let")) {
        fail(ctx, statement, "E030", "top-level declarations must be const (let is not in the v0 dialect)")
      }
      const decl = list === undefined ? undefined : firstOfKind(list, "VariableDeclaration")
      if (decl === undefined) continue
      const declKids = kids(decl)
      const nameNode = declKids[0]
      const init = lastChild(decl)
      if (nameNode === undefined || init === undefined) continue
      const name = nameNode.text ?? ""
      if (init.kind === "ArrowFunction") {
        // TS-go arrow shape: [Parameter..., returnType, =>, body]
        const arrowKids = kids(init)
        const gtIndex = arrowKids.findIndex((c) => c.kind === "EqualsGreaterThanToken")
        if (gtIndex < 0) fail(ctx, init, "E034", "arrow function without =>")
        const params = arrowKids.slice(0, gtIndex)
          .filter((p) => p.kind === "Parameter")
          .map((p) => {
            const pName = firstOfKind(p, "Identifier")?.text ?? ""
            const typeNode = kids(p).find((c) => TYPE_KINDS.includes(c.kind))
            if (pName === "" || typeNode === undefined) fail(ctx, p, "E042", "parameters require explicit types in the v0 dialect")
            return { name: pName, type: typeOf(typeNode, ctx) }
          })
        const retNode = gtIndex >= 1 ? arrowKids[gtIndex - 1] : undefined
        if (retNode === undefined) fail(ctx, init, "E042", "missing return type annotation")
        const bodyNode = arrowKids[gtIndex + 1]
        const body = bodyOf(bodyNode, ctx)
        fns.push({ name, params, ret: typeOf(retNode, ctx), effect: body.effect, body: body.stmts })
        continue
      }
      if (init.kind === "ObjectLiteralExpression") {
        const typeName = declKids.length >= 2 && declKids[1].kind === "TypeReference" ? qualifiedText(declKids[1], ctx) : "Unit"
        vals.push({ name, type: { k: "name", name: typeName }, init: expr(init, ctx) })
        continue
      }
      if (init.kind === "StringLiteral" || init.kind === "NumericLiteral" || init.kind === "TrueKeyword" || init.kind === "FalseKeyword") {
        const lit = expr(init, ctx)
        const tn = lit.k === "str" ? "String" : lit.k === "num" ? "Nat" : "Bool"
        vals.push({ name, type: { k: "name", name: tn }, init: lit })
        continue
      }
      if (init.kind === "ArrayLiteralExpression") {
        const typeNode = declKids.length >= 2 && declKids[1].kind === "TypeReference" ? declKids[1] : undefined
        const ty = typeNode === undefined ? { k: "name", name: "Unit" } : typeOf(typeNode, ctx)
        vals.push({ name, type: ty, init: expr(init, ctx) })
        continue
      }
      fail(ctx, init, "E043", "top-level values must be object literals or arrow functions")
      continue
    }
    fail(ctx, statement, "E044", `top-level kind "${statement.kind}" is not in the v0 dialect`)
  }
  return { irVersion: "elir/0", source: fixturePath.split("/").at(-1) ?? fixturePath, ifaces, aliases, vals, fns }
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
  const file = parseViaTsgo(fixturePath)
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
