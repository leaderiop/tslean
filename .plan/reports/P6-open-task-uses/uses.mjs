#!/usr/bin/env node
/**
 * How often the shapes of the open P6 tasks occur in the real programs: qadi core at the pinned commit and the five vendored libraries.
 *
 *   node .plan/reports/P6-open-task-uses/uses.mjs            the table, one row a shape, one column a program
 *   node .plan/reports/P6-open-task-uses/uses.mjs --places   each place too
 *
 * `control.ts` holds every shape once. It is read first, and the run stops when a shape is not found there, so a 0 in the table is a
 * finding. A new task: a row in SHAPES and a line in `control.ts`.
 *
 * It counts what is written, not what is refused: `refusals.mjs` beside it gives the refusals. It uses the JavaScript API of TypeScript
 * 5.9, which the installation of qadi has (QADI_ROOT, or `../qadi`) and TypeScript 7 has not.
 */
import fs from "node:fs"
import { createRequire } from "node:module"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { openQadi } from "../../../scripts/lib/qadi-snapshot.mjs"

const HERE = path.dirname(fileURLToPath(import.meta.url))
const REPO = path.resolve(HERE, "../../..")
const store = path.join(process.env.QADI_ROOT ?? path.join(REPO, "..", "qadi"), "node_modules/.pnpm")
const installed = fs.readdirSync(store).find((name) => /^typescript@5\./.test(name))
if (installed === undefined) throw new Error(`no TypeScript 5 in ${store}`)
const ts = createRequire(import.meta.url)(path.join(store, installed, "node_modules/typescript"))
const { SyntaxKind: K, TypeFlags: F } = ts

const strip = (e) => {
  while (ts.isParenthesizedExpression(e) || ts.isAsExpression(e) || ts.isSatisfiesExpression(e) || ts.isNonNullExpression(e)) e = e.expression
  return e
}
const isFunction = (e) => ts.isArrowFunction(e) || ts.isFunctionExpression(e)
const each = (type, test) => (type.isUnion() ? type.types.every(test) : test(type))
const isText = (type) => each(type, (t) => (t.flags & F.StringLike) !== 0)
const isScalar = (type) => each(type, (t) => (t.flags & (F.StringLike | F.NumberLike | F.BooleanLike | F.Null | F.Undefined)) !== 0)
const isLiteral = (type) => (type.flags & (F.Literal | F.BooleanLiteral)) !== 0
const isEffect = (e) => /^Effect\.\w+$/.test(e.getText())
const methodOf = (call) => (ts.isPropertyAccessExpression(call.expression) ? call.expression.name.text : undefined)
const written = (literal) => new Map(literal.properties.filter((p) => p.name && !ts.isComputedPropertyName(p.name)).map((p) => [p.name.text, p]))
const valueOf = (p) => (ts.isPropertyAssignment(p) ? p.initializer : ts.isShorthandPropertyAssignment(p) ? p.name : undefined)
/** The keys that every side of a conditional of object literals gives; `undefined` where a side is none. */
const givenByAll = (e) => {
  e = strip(e)
  if (ts.isObjectLiteralExpression(e)) return new Set(written(e).keys())
  if (!ts.isConditionalExpression(e)) return undefined
  const [a, b] = [givenByAll(e.whenTrue), givenByAll(e.whenFalse)]
  return a && b ? new Set([...a].filter((k) => b.has(k))) : undefined
}
/** The text of a literal that is written as the value of `key`. */
const literalAt = (o, key) => {
  const value = written(o).get(key) && valueOf(written(o).get(key))
  const e = value && strip(value)
  return e && (ts.isStringLiteralLike(e) || ts.isNumericLiteral(e) || e.kind === K.TrueKeyword || e.kind === K.FalseKeyword) ? e.getText() : undefined
}
const spreadsOf = (o) => o.properties.filter(ts.isSpreadAssignment).map((p) => strip(p.expression))
const takesPart = (e) => ts.isConditionalExpression(e) || ts.isObjectLiteralExpression(e)

/** The type is made with a type parameter. */
const isOpen = (type, ch, depth = 0) => depth < 6 && ((type.flags & F.TypeParameter) !== 0 || (type.isUnionOrIntersection() && type.types.some((t) => isOpen(t, ch, depth + 1))) || [...(type.aliasTypeArguments ?? []), ...(type.objectFlags & ts.ObjectFlags.Reference ? ch.getTypeArguments(type) : [])].some((t) => isOpen(t, ch, depth + 1)))
const inGeneric = (n) => { for (let up = n.parent; up; up = up.parent) if (ts.isFunctionLike(up) && up.typeParameters?.length > 0) return true; return false }

/** Task, shape, and whether a node has it. */
const SHAPES = [
  ["T-P6-230", "`for…of` over a text", (n, ch) => ts.isForOfStatement(n) && isText(ch.getTypeAtLocation(n.expression))],
  ["T-P6-231", "`[...text]`", (n, ch) => ts.isSpreadElement(n) && isText(ch.getTypeAtLocation(n.expression))],
  ["T-P6-236", "a text of more than 1200 bytes", (n) => ts.isStringLiteralLike(n) && Buffer.byteLength(n.text) > 1200],
  ["T-P6-249", "a spread given to a call that gives an Effect", (n, ch) => ts.isCallExpression(n) && !isEffect(n.expression) && n.arguments.some(ts.isSpreadElement) && /^Effect(\.Effect)?</.test(ch.typeToString(ch.getTypeAtLocation(n)))],
  ["T-P6-261", "a callback of an array method without its parameter", (n, ch) => {
    if (!ts.isCallExpression(n) || n.arguments.length === 0 || !/^(map|filter|forEach|some|every|find|findIndex|findLast|flatMap|reduce)$/.test(methodOf(n) ?? "")) return false
    const f = strip(n.arguments[0])
    return isFunction(f) && f.parameters.length < (methodOf(n) === "reduce" ? 2 : 1) && ch.isArrayLikeType(ch.getTypeAtLocation(n.expression.expression))
  }],
  ["T-P6-288", "`Schema` told by its spelling", (n, ch) => {
    if (!ts.isVariableDeclaration(n) || !n.initializer || !ts.isSourceFile(n.parent.parent.parent)) return false
    let head = strip(n.initializer)
    while (ts.isCallExpression(head) || ts.isPropertyAccessExpression(head)) head = head.expression
    if (!ts.isIdentifier(head)) return false
    let symbol = ch.getSymbolAtLocation(head)
    if (symbol && symbol.flags & ts.SymbolFlags.Alias) symbol = ch.getAliasedSymbol(symbol)
    const ofEffect = /effect\/.*Schema\.d\.ts$/.test(symbol?.declarations?.[0]?.getSourceFile().fileName ?? "")
    return (head.text === "Schema") !== ofEffect
  }],
  ["T-P6-290", "a method called by a string key", (n) => ts.isCallExpression(n) && ts.isElementAccessExpression(n.expression) && ts.isStringLiteralLike(n.expression.argumentExpression)],
  ["T-P6-338", "a tag that is one of several literals", (n, ch) => {
    const type = ts.isObjectLiteralExpression(n) ? ch.getContextualType(n) : undefined
    const members = type?.isUnion() ? type.types.filter((t) => t.flags & F.Object) : []
    return members.length > 1 && [...written(n)].some(([key, p]) => {
      const tags = members.map((t) => ch.getPropertyOfType(t, key)).filter(Boolean).map((s) => ch.getTypeOfSymbol(s))
      if (tags.length !== members.length || !tags.some(isLiteral) || new Set(tags).size < 2 || valueOf(p) === undefined) return false
      const given = ch.getTypeAtLocation(valueOf(p))
      return given.isUnion() && given.types.every(isLiteral)
    })
  }],
  ["T-P6-339", "`JSON.stringify` of a union of scalars", (n, ch) => {
    if (!ts.isCallExpression(n) || n.expression.getText() !== "JSON.stringify" || n.arguments.length === 0) return false
    const type = ch.getTypeAtLocation(n.arguments[0])
    return type.isUnion() && !(type.flags & F.Boolean) && isScalar(type)
  }],
  ["T-P6-342", "`succeed` or `fail` given an object of another type than its place", (n, ch) => {
    if (!ts.isCallExpression(n) || !/^Effect\.(succeed|fail)$/.test(n.expression.getText()) || n.arguments.length === 0) return false
    const [place, type] = [ch.getContextualType(n.arguments[0]), ch.getTypeAtLocation(n.arguments[0])]
    return place !== undefined && (type.flags & F.Object) !== 0 && ch.typeToString(place) !== ch.typeToString(type)
  }],
  ["T-P6-343", "a callback of `Effect` by name", (n, ch) => ts.isCallExpression(n) && isEffect(n.expression) && n.arguments.map(strip).some((a) => (ts.isIdentifier(a) || ts.isPropertyAccessExpression(a)) && ch.getTypeAtLocation(a).getCallSignatures().length > 0)],
  ["T-P6-343", "a callback of `Effect` with a block, a default or a pattern", (n) => ts.isCallExpression(n) && isEffect(n.expression) && n.arguments.map(strip).some((a) => isFunction(a) && !a.asteriskToken && (ts.isBlock(a.body) || a.parameters.some((p) => p.initializer || !ts.isIdentifier(p.name))))],
  ["T-P6-346", "a conditional spread of two literals that differ in a literal", (n) => ts.isObjectLiteralExpression(n) && spreadsOf(n).some((e) => {
    if (!ts.isConditionalExpression(e)) return false
    const [a, b] = [strip(e.whenTrue), strip(e.whenFalse)]
    return ts.isObjectLiteralExpression(a) && ts.isObjectLiteralExpression(b) && [...written(a).keys()].some((k) => literalAt(a, k) !== undefined && literalAt(b, k) !== undefined && literalAt(a, k) !== literalAt(b, k))
  })],
  ["T-P6-347", "a field of both sides after a spread that does not declare it", (n, ch) => ts.isObjectLiteralExpression(n) && spreadsOf(n).some((e, i, all) => {
    const keys = ts.isConditionalExpression(e) ? givenByAll(e) : undefined
    return keys !== undefined && all.slice(0, i).some((s) => !takesPart(s) && [...keys].some((k) => !ch.getPropertyOfType(ch.getNonNullableType(ch.getTypeAtLocation(s)), k)))
  })],
  ["T-P6-347", "a required field of a later spread that an earlier one does not declare", (n, ch) => ts.isObjectLiteralExpression(n) && spreadsOf(n).some((e, i, all) => !takesPart(e) && ch.getPropertiesOfType(ch.getTypeAtLocation(e)).some((p) => !(p.flags & ts.SymbolFlags.Optional) && all.slice(0, i).some((s) => !takesPart(s) && !ch.getPropertyOfType(ch.getTypeAtLocation(s), p.name))))],
  ["T-P6-355", "`Array.from` of an object that is not written at the call", (n, ch) => {
    if (!ts.isCallExpression(n) || n.expression.getText() !== "Array.from" || n.arguments.length === 0 || ts.isObjectLiteralExpression(strip(n.arguments[0]))) return false
    const type = ch.getTypeAtLocation(n.arguments[0])
    return !isText(type) && !ch.isArrayLikeType(type) && ch.getPropertyOfType(type, "length") !== undefined && !ch.getPropertiesOfType(type).some((p) => p.name.startsWith("__@iterator"))
  }],
  ["T-P6-356", "`text.match(…)`", (n, ch) => ts.isCallExpression(n) && methodOf(n) === "match" && isText(ch.getTypeAtLocation(n.expression.expression))],
  ["none (E122)", "a generic function of the program, called in a generic function with an open type", (n, ch) => {
    if (!ts.isCallExpression(n) || !inGeneric(n)) return false
    const to = ch.getResolvedSignature(n)?.declaration
    return to?.typeParameters?.length > 0 && !to.getSourceFile().isDeclarationFile && [...n.arguments, ...(n.typeArguments ?? [])].some((a) => isOpen(ch.getTypeAtLocation(a), ch))
  }],
  ["none (E103)", "a local without a type that takes a `T` without its nils", (n, ch) => {
    if (!ts.isVariableDeclaration(n) || n.type || !n.initializer) return false
    const type = ch.getTypeAtLocation(n.name)
    return (type.isUnion() ? type.types : [type]).some((t) => t.isIntersection() && t.types.some((m) => m.flags & F.TypeParameter))
  }],
  ["none (E103)", "`t || b` or `t ?? b` where `t` is of an open type `T`, and `b` of another", (n, ch) => {
    if (!ts.isBinaryExpression(n) || (n.operatorToken.kind !== K.BarBarToken && n.operatorToken.kind !== K.QuestionQuestionToken)) return false
    const type = ch.getTypeAtLocation(n.left), parts = type.isUnion() ? type.types : [type]
    return parts.some((t) => t.flags & F.TypeParameter || (t.isIntersection() && t.types.some((m) => m.flags & F.TypeParameter))) && ch.getTypeAtLocation(n).isUnion()
  }],
  ["T-P6-695", "a write to an `any` under a key of the type `number`", (n, ch) => {
    if (!ts.isBinaryExpression(n) || n.operatorToken.kind !== K.EqualsToken || !ts.isElementAccessExpression(n.left)) return false
    return (ch.getTypeAtLocation(n.left.expression).flags & F.Any) !== 0 && (ch.getTypeAtLocation(n.left.argumentExpression).flags & F.NumberLike) !== 0
  }],
]

/** The places of each shape in the files of a project. */
function placesIn(tsconfig) {
  const parsed = ts.getParsedCommandLineOfConfigFile(tsconfig, { noEmit: true }, { ...ts.sys, onUnRecoverableConfigFileDiagnostic: (d) => { throw new Error(ts.flattenDiagnosticMessageText(d.messageText, "\n")) } })
  const program = ts.createProgram(parsed.fileNames, parsed.options)
  const checker = program.getTypeChecker()
  const places = SHAPES.map(() => [])
  const visit = (node, file) => {
    SHAPES.forEach(([, , has], i) => {
      if (has(node, checker)) places[i].push(`${path.relative(path.dirname(tsconfig), file.fileName)}:${file.getLineAndCharacterOfPosition(node.getStart()).line + 1} ${node.getText().replace(/\s+/g, " ").slice(0, 140)}`)
    })
    ts.forEachChild(node, (child) => visit(child, file))
  }
  const own = new Set(parsed.fileNames.map((f) => path.resolve(f)))
  for (const file of program.getSourceFiles()) if (own.has(path.resolve(file.fileName)) && !file.isDeclarationFile) visit(file, file)
  return places
}

const missing = placesIn(path.join(HERE, "tsconfig.json")).flatMap((found, i) => (found.length === 0 ? [`${SHAPES[i][0]}: ${SHAPES[i][1]}`] : []))
if (missing.length > 0) throw new Error(`the scan does not find in control.ts:\n${missing.join("\n")}`)

const qadi = openQadi({ repoRoot: REPO })
try {
  const generality = path.join(REPO, "fixtures/generality")
  const projects = [["qadi", path.join(qadi.root, "packages/core/tsconfig.src.json")], ...fs.readdirSync(generality).sort().map((name) => [name.split("@")[0], path.join(generality, name, "tsconfig.ts-lean.json")])]
  const found = projects.map(([, tsconfig]) => placesIn(tsconfig))
  console.log(`| Task | Shape | ${projects.map(([name]) => name).join(" | ")} |\n|---|---|${projects.map(() => "---:|").join("")}`)
  SHAPES.forEach(([task, shape], i) => console.log(`| ${task} | ${shape} | ${found.map((places) => places[i].length).join(" | ")} |`))
  if (process.argv.includes("--places")) SHAPES.forEach(([task], i) => found.forEach((places, p) => places[i].forEach((place) => console.log(`${task} ${projects[p][0]} ${place}`))))
} finally {
  qadi.dispose()
}
