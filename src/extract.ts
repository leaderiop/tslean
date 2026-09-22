/**
 * Extractor v0 — TypeScript AST → ELIR (elir/0).
 *
 * Parses with the pinned typescript-compiler package (TS 5.9.3): tsgo 7.0
 * ships no parse API yet (only unstable scanner/visitor internals), so the
 * extractor pins its own parser — recorded standing gap, DoD.
 *
 * Supported: the MOD-EL-001 v0 dialect and nothing else. Every unsupported
 * construct raises a located ExtractError.
 */
import * as ts from "typescript-compiler"
import { ExtractError } from "./elir.ts"
import type {
  Binop,
  ElirExpr,
  ElirFn,
  ElirIface,
  ElirModule,
  ElirStmt,
  ElirType,
  ElirVal,
} from "./elir.ts"

const PRIMITIVES: Record<string, string> = {
  string: "String",
  number: "Nat",
  boolean: "Bool",
}

interface Ctx {
  readonly sf: ts.SourceFile
}

function fail(node: ts.Node, code: string, message: string): never {
  const { line, character } = node.getSourceFile().getLineAndCharacterOfPosition(node.getStart())
  throw new ExtractError(code, line + 1, character + 1, message)
}

function typeOf(node: ts.TypeNode | undefined, sf: ts.SourceFile): ElirType {
  if (node === undefined) fail(sf, "E010", "missing type annotation (v0 requires explicit types)")
  if (ts.isUnionTypeNode(node)) {
    const allString = node.types.every((t) => ts.isLiteralTypeNode(t) && ts.isStringLiteral(t.literal))
    if (allString) return { k: "name", name: "String" }
    const parts = node.types.map((t) => typeOf(t, sf))
    const defined = parts.filter((p) => !(p.k === "name" && p.name === "Undefined"))
    if (parts.length === 2 && defined.length === 1) return { k: "opt", t: defined[0] }
    fail(node, "E011", `only "T | undefined" unions and string-literal unions are supported (got ${parts.length} members)`)
  }
  if (ts.isArrayTypeNode(node)) return { k: "arr", t: typeOf(node.elementType, sf) }
  if (ts.isTypeReferenceNode(node)) {
    const name = node.typeName.getText(sf)
    if (name === "Effect.Effect" && node.typeArguments !== undefined && node.typeArguments.length === 1) {
      return typeOf(node.typeArguments[0], sf) // effect wrapper erased (MOD-EL-001)
    }
    if ((name === "ReadonlyArray" || name === "Array") && node.typeArguments !== undefined && node.typeArguments.length === 1) {
      return { k: "arr", t: typeOf(node.typeArguments[0], sf) }
    }
    if (node.typeArguments === undefined) return { k: "name", name }
    fail(node, "E012", `generic type "${name}" is not in the v0 dialect`)
  }
  if (node.kind >= ts.SyntaxKind.FirstKeyword && node.kind <= ts.SyntaxKind.LastKeyword) {
    const name = node.getText(sf)
    if (PRIMITIVES[name] !== undefined) return { k: "name", name: PRIMITIVES[name] }
    if (name === "undefined") return { k: "name", name: "Undefined" }
  }
  if (ts.isLiteralTypeNode(node)) {
    if (ts.isStringLiteral(node.literal)) return { k: "name", name: "String" }
    fail(node, "E013", "non-string literal types are not in the v0 dialect")
  }
  fail(node, "E014", `type "${node.getText(sf)}" is not in the v0 dialect`)
}

const BINOPS: Record<string, Binop> = {
  "===": "===",
  "!==": "!==",
  "<=": "<=",
  ">=": ">=",
  "<": "<",
  ">": ">",
  "+": "+",
  "-": "-",
  "&&": "&&",
}

function expr(node: ts.Expression, ctx: Ctx): ElirExpr {
  const { sf } = ctx
  if (ts.isStringLiteral(node)) return { k: "str", v: node.text }
  if (ts.isNumericLiteral(node)) return { k: "num", v: Number(node.text) }
  if (ts.isIdentifier(node)) {
    if (node.getText(sf) === "undefined") return { k: "none" }
    return { k: "var", name: node.getText(sf) }
  }
  if (ts.isPropertyAccessExpression(node)) {
    if (node.name.getText(sf) === "length") return { k: "len", list: expr(node.expression, ctx) }
    return { k: "prop", obj: expr(node.expression, ctx), name: node.name.getText(sf) }
  }
  if (ts.isCallExpression(node)) {
    const callee = node.expression
    if (ts.isPropertyAccessExpression(callee)) {
      const method = callee.name.getText(sf)
      const list = expr(callee.expression, ctx)
      const arrow = node.arguments[0]
      if (method === "find" && arrow !== undefined && ts.isArrowFunction(arrow) && arrow.parameters.length === 1) {
        return { k: "find", list, param: arrow.parameters[0].name.getText(sf), pred: expr(arrow.body, ctx) }
      }
      if (method === "map" && arrow !== undefined && ts.isArrowFunction(arrow) && arrow.parameters.length === 1) {
        return { k: "map", list, param: arrow.parameters[0].name.getText(sf), body: expr(arrow.body, ctx) }
      }
      fail(node, "E020", `method ".${method}()" is not in the v0 dialect (only .find/.map with a single-parameter arrow)`)
    }
    if (ts.isIdentifier(callee)) {
      return { k: "call", fn: callee.getText(sf), args: node.arguments.map((a) => expr(a, ctx)) }
    }
    fail(node, "E021", "call targets must be local function names in the v0 dialect")
  }
  if (ts.isArrayLiteralExpression(node)) {
    const first = node.elements[0]
    if (first !== undefined && ts.isSpreadElement(first)) {
      return {
        k: "spreadConcat",
        head: expr(first.expression, ctx),
        tail: node.elements.slice(1).map((e) => (ts.isSpreadElement(e) ? fail(e, "E022", "multiple spreads in one literal") : expr(e, ctx))),
      }
    }
    return { k: "arr", items: node.elements.map((e) => expr(e, ctx)) }
  }
  if (ts.isObjectLiteralExpression(node)) {
    const first = node.properties[0]
    if (first !== undefined && ts.isSpreadAssignment(first)) {
      return {
        k: "objupd",
        base: expr(first.expression, ctx),
        fields: node.properties.slice(1).map((p) => {
          if (!ts.isPropertyAssignment(p)) fail(p, "E023", "spread must be the first element of the literal")
          return { name: p.name.getText(ctx.sf), value: expr(p.initializer, ctx) }
        }),
      }
    }
    return {
      k: "obj",
      fields: node.properties.map((p) => {
        if (ts.isShorthandPropertyAssignment(p)) {
          const name = p.name.getText(ctx.sf)
          return { name, value: { k: "var", name } }
        }
        if (!ts.isPropertyAssignment(p)) fail(p, "E023", "object literals support name: value and shorthand only")
        return { name: p.name.getText(ctx.sf), value: expr(p.initializer, ctx) }
      }),
    }
  }
  if (ts.isSpreadElement(node)) return expr(node.expression, ctx)
  if (ts.isBinaryExpression(node)) {
    const op = node.operatorToken.getText(sf)
    const binop = BINOPS[op]
    if (binop === undefined) fail(node, "E024", `operator "${op}" is not in the v0 dialect`)
    return { k: "binop", op: binop, l: expr(node.left, ctx), r: expr(node.right, ctx) }
  }
  if (ts.isPrefixUnaryExpression(node) && node.operator === ts.SyntaxKind.ExclamationToken) {
    const inner = expr(node.operand, ctx)
    if (inner.k === "isSome") return { k: "isNone", opt: inner.opt }
    if (inner.k === "isNone") return { k: "isSome", opt: inner.opt }
    fail(node, "E025", 'unary "!" is supported only on undefined-narrowing conditions')
  }
  if (ts.isConditionalExpression(node)) {
    return { k: "ternary", cond: expr(node.condition, ctx), then: expr(node.whenTrue, ctx), else: expr(node.whenFalse, ctx) }
  }
  if (ts.isTemplateExpression(node)) {
    const parts: ElirExpr[] = [{ k: "str", v: node.head.text }]
    for (const span of node.templateSpans) {
      // Interpolants are wrapped in toString so the Lean emission is
      // type-honest regardless of the interpolant's type (v0 corpus
      // interpolates Nat only).
      parts.push({ k: "call", fn: "toString", args: [expr(span.expression, ctx)] })
      parts.push({ k: "str", v: span.literal.text })
    }
    return { k: "concatStr", parts: parts.filter((p) => !(p.k === "str" && p.v === "")) }
  }
  if (ts.isParenthesizedExpression(node)) return expr(node.expression, ctx)
  fail(node, "E026", `expression kind "${ts.SyntaxKind[node.kind]}" is not in the v0 dialect: "${node.getText(sf).slice(0, 60)}"`)
}

/** Narrowing conditions: `v !== undefined` -> isSome, `v === undefined` -> isNone.
 * Inside the matching branch, reads of `v` become unwraps; mutation between
 * check and read is impossible in the v0 dialect (no reassignment). */
function condOf(node: ts.Expression, ctx: Ctx): { condExpr: ElirExpr; narrowed?: string } {
  const { sf } = ctx
  if (ts.isBinaryExpression(node) && (node.operatorToken.getText(sf) === "!==" || node.operatorToken.getText(sf) === "===")) {
    const op = node.operatorToken.getText(sf)
    const undefSide = node.left.getText(sf) === "undefined" ? node.left : node.right.getText(sf) === "undefined" ? node.right : undefined
    const varSide = undefSide === node.left ? node.right : undefSide === node.right ? node.left : undefined
    if (undefSide !== undefined && varSide !== undefined && ts.isIdentifier(varSide)) {
      const v: ElirExpr = { k: "var", name: varSide.getText(sf) }
      return { condExpr: op === "!==" ? { k: "isSome", opt: v } : { k: "isNone", opt: v }, narrowed: varSide.getText(sf) }
    }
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

function stmts(nodes: ReadonlyArray<ts.Statement>, narrowed: string | undefined, ctx: Ctx): ElirStmt[] {
  const out: ElirStmt[] = []
  for (const node of nodes) {
    if (ts.isVariableStatement(node)) {
      const decl = node.declarationList.declarations[0]
      if (decl === undefined || !ts.isIdentifier(decl.name) || decl.initializer === undefined) {
        fail(node, "E030", "declarations must be `const name = initializer`")
      }
      out.push({ k: "let", name: decl.name.getText(ctx.sf), init: expr(decl.initializer, ctx) })
      continue
    }
    if (ts.isIfStatement(node)) {
      const branches: Array<{ cond: ElirExpr; stmts: ElirStmt[] }> = []
      let elseStmts: ElirStmt[] = []
      let current: ts.IfStatement | undefined = node
      for (;;) {
        if (current === undefined) break
        if (!ts.isBlock(current.thenStatement)) fail(current.thenStatement, "E031", "if branches must be blocks")
        const c = condOf(current.expression, ctx)
        const branchNarrowed = c.narrowed !== undefined && current.expression.getText(ctx.sf).includes("!==") ? c.narrowed : undefined
        branches.push({ cond: c.condExpr, stmts: stmts(current.thenStatement.statements, branchNarrowed ?? narrowed, ctx) })
        const elseNode = current.elseStatement
        if (elseNode === undefined) break
        if (ts.isIfStatement(elseNode)) {
          current = elseNode
          continue
        }
        if (!ts.isBlock(elseNode)) fail(elseNode, "E031", "else branches must be blocks")
        elseStmts = stmts(elseNode.statements, narrowed, ctx)
        break
      }
      out.push({ k: "if", branches, elseStmts })
      const isNoneGuard =
        branches.length === 1 &&
        elseStmts.length === 0 &&
        branches[0].cond.k === "isNone" &&
        branches[0].cond.opt.k === "var" &&
        branches[0].stmts.length > 0 &&
        branches[0].stmts[branches[0].stmts.length - 1].k === "return"
      if (isNoneGuard) {
        // `if (v === undefined) return undefined` — everything after reads v
        // as Some-narrowed (the emitter renders the whole idiom as a match).
        narrowed = branches[0].cond.opt.name
      }
    }
    if (ts.isReturnStatement(node)) {
      if (node.expression === undefined) fail(node, "E032", "bare return is not in the v0 dialect")
      const e = expr(node.expression, ctx)
      out.push({ k: "return", expr: narrowed === undefined ? e : substituteUnwrap(e, narrowed) })
      continue
    }
  }
  return out
}

function bodyOf(fn: ts.ArrowFunction, ctx: Ctx): { stmts: ElirStmt[]; effect: boolean } {
  if (ts.isBlock(fn.body)) {
    return { stmts: stmts(fn.body.statements, undefined, ctx), effect: false }
  }
  if (ts.isParenthesizedExpression(fn.body) && ts.isObjectLiteralExpression(fn.body.expression)) {
    return { stmts: [{ k: "return", expr: expr(fn.body.expression, ctx) }], effect: false }
  }
  if (ts.isCallExpression(fn.body)) {
    const callee = fn.body.expression
    const calleeName = ts.isPropertyAccessExpression(callee) ? callee.name.getText(ctx.sf) : ts.isIdentifier(callee) ? callee.getText(ctx.sf) : ""
    if (calleeName === "gen" && fn.body.arguments.length === 1) {
      const inner = fn.body.arguments[0]
      const innerFn = ts.isFunctionExpression(inner) || ts.isArrowFunction(inner) ? inner : undefined
      if (innerFn !== undefined && ts.isBlock(innerFn.body)) {
        return { stmts: stmts(innerFn.body.statements, undefined, ctx), effect: true }
      }
    }
  }
  fail(fn.body, "E034", "function bodies must be blocks, parenthesized object literals, or Effect.gen blocks")
}

export function extractModule(sourceText: string, sourceName: string): ElirModule {
  const sf = ts.createSourceFile(sourceName, sourceText, ts.ScriptTarget.ES2022, true)
  const ctx: Ctx = { sf }
  const ifaces: ElirIface[] = []
  const aliases: Array<{ name: string; target: ElirType }> = []
  const vals: ElirVal[] = []
  const fns: ElirFn[] = []
  for (const statement of sf.statements) {
    if (ts.isInterfaceDeclaration(statement)) {
      ifaces.push({
        name: statement.name.getText(sf),
        fields: statement.members.map((m) => {
          if (!ts.isPropertySignature(m) || !ts.isIdentifier(m.name) || m.type === undefined) {
            fail(m, "E040", "interface members must be typed properties")
          }
          return { name: m.name.getText(sf), type: typeOf(m.type, sf) }
        }),
      })
      continue
    }
    if (ts.isTypeAliasDeclaration(statement)) {
      const t = statement.type
      const arrElem = ts.isArrayTypeNode(t)
        ? t.elementType
        : ts.isTypeReferenceNode(t) && (t.typeName.getText(sf) === "ReadonlyArray" || t.typeName.getText(sf) === "Array") && t.typeArguments !== undefined && t.typeArguments.length === 1
          ? t.typeArguments[0]
          : undefined
      if (arrElem !== undefined) {
        aliases.push({ name: statement.name.getText(sf), target: { k: "arr", t: typeOf(arrElem, sf) } })
        continue
      }
      if (ts.isUnionTypeNode(t) && t.types.every((m) => ts.isLiteralTypeNode(m) && ts.isStringLiteral(m.literal))) {
        aliases.push({ name: statement.name.getText(sf), target: { k: "name", name: "String" } })
        continue
      }
      // Object-literal unions (variant outcomes) register as opaque named
      // references — their Lean lowering is DP-1 (MOD-EL-001).
      ifaces.push({ name: statement.name.getText(sf), fields: [] })
      continue
    }
    if (ts.isVariableStatement(statement)) {
      const decl = statement.declarationList.declarations[0]
      if (decl === undefined || !ts.isIdentifier(decl.name) || decl.initializer === undefined) continue
      const init = decl.initializer
      if (ts.isArrowFunction(init)) {
        const params = init.parameters.map((p) => {
          if (p.type === undefined) fail(p, "E042", "parameters require explicit types in the v0 dialect")
          return { name: p.name.getText(sf), type: typeOf(p.type, sf) }
        })
        const body = bodyOf(init, ctx)
        fns.push({
          name: decl.name.getText(sf),
          params,
          ret: typeOf(init.type, sf),
          effect: body.effect,
          body: body.stmts,
        })
        continue
      }
      if (ts.isObjectLiteralExpression(init)) {
        const typeName = decl.type !== undefined && ts.isTypeReferenceNode(decl.type) ? decl.type.typeName.getText(sf) : "Unit"
        vals.push({ name: decl.name.getText(sf), type: { k: "name", name: typeName }, init: expr(init, ctx) })
        continue
      }
      fail(init, "E043", "top-level values must be object literals or arrow functions")
      continue
    }
    if (ts.isImportDeclaration(statement) || ts.isExportDeclaration(statement)) continue
    if (statement.kind === ts.SyntaxKind.EndOfFileToken) continue
    fail(statement, "E044", `top-level kind "${ts.SyntaxKind[statement.kind]}" is not in the v0 dialect`)
  }
  return { irVersion: "elir/0", source: sourceName, ifaces, aliases, vals, fns }
}
