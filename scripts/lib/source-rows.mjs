/**
 * Which single tests of a test file read the text, or the names, of the sources or the tests of this repository (T-P6-645).
 *
 * `sourceRows(file, text, parseAst)` follows the syntax: from each `it` or `test` through the constants and functions of the same file, to the calls that read
 * (`readFileSync`, `readdirSync`, `globSync`, `git ls-files`). The path of each is worked out as far as the text says it; `?` stands for the rest. A path that
 * begins in a folder made for the test, or with `?`, is none of the repository's.
 *
 * NOT SEEN: a read inside an imported helper, or inside a program that the test starts, and a path of which the text says nothing (`readFileSync(file)` alone).
 * A test that lists the test files is also found by its record, whoever reads them for it (`listers` in scripts/check-gate-readers.mjs).
 */
import path from "node:path"

const READERS = new Set(["readFileSync", "readFile", "readdirSync", "readdir", "globSync", "glob", "opendirSync"])
/** What makes a folder for the test, or names the place where such folders are. */
const SCRATCH = /^(?:mkdtempSync|mkdtemp|tmpdir)$/
const MADE = "\0"
const ANY = "?"
/** The names under which the helpers of the tests hand out the root of the repository. */
const ROOT = /^(?:repositoryRoot|repo|root|repo_?root)$/i
/** More values than this are not followed. */
const MOST = 40

const SOURCE = /(?:^|\/)(?:packages(?:\/[^/]+\/(?:src|test)|$|\/[^/]*$)|scripts|lean|proof|tests|features)(?:\/|$)|^src(?:\/|$)|\.(?:test|steps)\.ts$/
/** Data beside the sources, and what the translator wrote. */
const DATA = /(?:^|\/)(?:fixtures|recorded|golden|TsLeanCorpus|\.lake)(?:\/|$)|\.(?:json|jsonl|gz|md|txt|toml|service|timer|h|c)$/
export const isSource = (file) => !file.includes(MADE) && !file.startsWith(ANY) && SOURCE.test(file) && !DATA.test(file)

const isNode = (value) => value !== null && typeof value === "object" && typeof value.type === "string"
const children = (node) => Object.values(node).flat().filter(isNode)
const isFunction = (node) => /^(?:ArrowFunctionExpression|FunctionExpression|FunctionDeclaration)$/.test(node?.type)
const nameOf = (callee) => (callee?.type === "Identifier" ? callee.name : callee?.type === "MemberExpression" && !callee.computed ? callee.property.name : "")
/** The name that a chain of calls and members begins with: `it` of `it.runIf(x).each(rows)`. */
const headOf = (node) => (node.type === "Identifier" ? node.name : isNode(node.callee ?? node.tag ?? node.object) ? headOf(node.callee ?? node.tag ?? node.object) : "")

/** Every name of the file with what it can be: `bindings(identifier)` is a list of `{ value }`, `{ elementOf }` or `{ parameter, of }`, `undefined` for a name from elsewhere. */
function resolve(ast) {
  const scopeOf = new Map()
  const scopes = new Map()
  const declare = (scope, pattern, what) => {
    if (pattern?.type === "Identifier") scope.names.set(pattern.name, [...(scope.names.get(pattern.name) ?? []), what])
    else if (pattern?.type === "AssignmentPattern") declare(scope, pattern.left, what)
    else if (isNode(pattern)) for (const part of children(pattern)) declare(scope, part.type === "Property" ? part.value : part, { part: what })
  }
  const assigned = []
  const visit = (node, outer) => {
    let scope = outer
    if (isFunction(node) || /^(?:BlockStatement|ForStatement|ForOfStatement|ForInStatement|CatchClause|Program)$/.test(node.type)) scopes.set(node, (scope = { names: new Map(), outer }))
    scopeOf.set(node, scope)
    if (node.type === "FunctionDeclaration" && node.id !== null) declare(outer, node.id, { value: node })
    if (isFunction(node)) node.params.forEach((parameter, at) => declare(scope, parameter, { parameter: at, of: node }))
    if (node.type === "ForOfStatement" && node.left.type === "VariableDeclaration") declare(scope, node.left.declarations[0].id, { elementOf: node.right })
    if (node.type === "VariableDeclarator" && node.init !== null) declare(scope, node.id, { value: node.init })
    if (node.type === "VariableDeclarator" && node.init === null) declare(scope, node.id, { none: true })
    if (node.type === "AssignmentExpression" && node.left.type === "Identifier") assigned.push(node)
    for (const child of children(node)) visit(child, scope)
  }
  visit(ast, null)
  const bindings = (identifier) => {
    for (let scope = scopeOf.get(identifier); scope !== null && scope !== undefined; scope = scope.outer) if (scope.names.has(identifier.name)) return scope.names.get(identifier.name)
    return undefined
  }
  for (const node of assigned) bindings(node.left)?.push({ value: node.right })
  return { bindings, nodes: [...scopeOf.keys()] }
}

/** What the text says of the values of an expression: paths from the root of the repository, with `?` for what it does not say. */
function evaluator(file, bindings, nodes) {
  const calls = Map.groupBy(nodes.filter(({ type }) => type === "CallExpression"), (node) => (node.callee.type === "Identifier" ? (bindings(node.callee)?.[0]?.value ?? null) : null))
  /** The call that a function is handed to: `files.map((file) => …)`. */
  const handedTo = new Map(nodes.filter(({ type }) => type === "CallExpression").flatMap((node) => node.arguments.filter(isFunction).map((argument) => [argument, node])))
  const folder = path.posix.dirname(file)
  const open = new Set()
  const each = (parts, join) => parts.reduce((all, part) => all.flatMap((left) => part.map((right) => join(left, right))).slice(0, MOST), [""])
  const some = (values) => [...new Set(values.flat())].slice(0, MOST)

  const ofBinding = ({ value, elementOf, parameter, of, part }) => {
    if (value !== undefined) return isFunction(value) ? [ANY] : valuesOf(value)
    if (elementOf !== undefined) return valuesOf(elementOf)
    if (part !== undefined) return ofBinding(part)
    if (parameter === undefined) return []
    const sites = calls.get(of) ?? []
    if (sites.length > 0) return some(sites.map((site) => (site.arguments[parameter] === undefined ? [ANY] : valuesOf(site.arguments[parameter]))))
    const call = handedTo.get(of)
    return parameter === 0 && call?.callee.type === "MemberExpression" ? valuesOf(call.callee.object) : [ANY]
  }
  const called = (node) => {
    const name = nameOf(node.callee)
    if (SCRATCH.test(name)) return [MADE]
    if (name === "join" || name === "resolve") {
      if (node.callee.type === "MemberExpression" && !/^(?:path|posix)$/.test(headOf(node.callee))) return node.callee.object.type === "ArrayExpression" ? valuesOf(node.callee.object) : [ANY]
      return each(node.arguments.map(valuesOf), (left, right) => (name === "resolve" && right.startsWith("/") ? right : left === "" ? right : `${left}/${right}`)).map((value) => path.posix.normalize(value))
    }
    if (/^(?:fileURLToPath|pathToFileURL|decodeURIComponent|normalize|relative)$/.test(name)) return valuesOf(node.arguments.at(-1))
    if (name === "cwd") return ["."]
    if (name === "readdirSync" || name === "readdir") return [ANY]
    if (name === "globSync" || name === "glob") return valuesOf(node.arguments[0])
    if (node.callee.type === "MemberExpression" && /^(?:filter|sort|toSorted|map|flatMap|slice|concat|toString|trim|replace|replaceAll|flat|values|keys)$/.test(name)) return valuesOf(node.callee.object)
    const own = node.callee.type === "Identifier" ? bindings(node.callee)?.map(({ value }) => value).filter(isFunction) : undefined
    if (own === undefined || own.length === 0) return [own === undefined && ROOT.test(name) ? "." : ANY]
    return some(own.map((body) => (body.body.type !== "BlockStatement" ? valuesOf(body.body) : some(nodes.filter((inner) => inner.type === "ReturnStatement" && inner.argument !== null && inner.start >= body.start && inner.end <= body.end).map(({ argument }) => valuesOf(argument))))))
  }
  function valuesOf(node) {
    if (node === undefined || node === null || open.has(node)) return [ANY]
    open.add(node)
    try {
      switch (node.type) {
        case "Literal": return typeof node.value === "string" ? [node.value] : [ANY]
        case "TemplateLiteral": return each(node.quasis.flatMap((quasi, at) => [[quasi.value.cooked ?? ""], ...(at < node.expressions.length ? [valuesOf(node.expressions[at])] : [])]), (left, right) => left + right)
        case "BinaryExpression": return node.operator === "+" ? each([valuesOf(node.left), valuesOf(node.right)], (left, right) => left + right) : [ANY]
        case "ArrayExpression": return some(node.elements.filter((element) => element !== null).map((element) => valuesOf(element.type === "SpreadElement" ? element.argument : element)))
        case "ConditionalExpression": return some([valuesOf(node.consequent), valuesOf(node.alternate)])
        case "LogicalExpression": return some([valuesOf(node.left), valuesOf(node.right)])
        case "TSAsExpression": case "TSNonNullExpression": case "TSSatisfiesExpression": case "ParenthesizedExpression": case "ChainExpression": case "AwaitExpression": return valuesOf(node.expression ?? node.argument)
        case "NewExpression":
          if (nameOf(node.callee) !== "URL" || node.arguments.length !== 2) return [ANY]
          return each([valuesOf(node.arguments[1]).map((base) => (base.endsWith("/") ? base : path.posix.dirname(base))), valuesOf(node.arguments[0])], (base, value) => (value.startsWith(ANY) ? ANY : base === "" ? value : `${base}/${value}`))
        case "MemberExpression":
          if (node.object.type === "MetaProperty") return nameOf(node) === "dirname" ? [folder] : [file]
          return /^(?:href|pathname)$/.test(nameOf(node)) || node.computed ? valuesOf(node.object) : [ANY]
        case "CallExpression": return called(node)
        case "Identifier": {
          const known = bindings(node)
          return known === undefined ? [ROOT.test(node.name) ? "." : ANY] : some(known.map(ofBinding))
        }
        default: return [ANY]
      }
    } finally {
      open.delete(node)
    }
  }
  return valuesOf
}

/** Every test of a file with the sources and tests that it reads: `[{ name, reads }]`, the name as it is written, with `${…}` for what is not text. */
export function rowsOf(file, text, parseAst) {
  const ast = parseAst(text, { lang: file.endsWith("x") ? "tsx" : "ts", sourceType: "module" })
  const { bindings, nodes } = resolve(ast)
  const valuesOf = evaluator(file, bindings, nodes)
  const read = new Map()
  const readsOf = (call) => {
    if (!read.has(call)) {
      const listed = call.arguments.find((argument) => argument.type === "ArrayExpression" && argument.elements.some((element) => element?.value === "ls-files"))
      const paths = listed !== undefined ? listed.elements.slice(1).flatMap((element) => valuesOf(element?.type === "SpreadElement" ? element.argument : element)) : READERS.has(nameOf(call.callee)) ? valuesOf(call.arguments[0]) : []
      read.set(call, paths.map((found) => path.posix.normalize(found)).filter(isSource))
    }
    return read.get(call)
  }
  const rows = nodes.filter((node) => node.type === "CallExpression" && /^(?:it|test)$/.test(headOf(node.callee)) && node.arguments.some(isFunction))
  return rows.map((row) => {
    const seen = new Set()
    const reads = new Set()
    const follow = (node) => {
      if (seen.has(node)) return
      seen.add(node)
      if (node.type === "CallExpression") for (const found of readsOf(node)) reads.add(found)
      if (node.type === "Identifier") for (const { value, elementOf, part } of bindings(node) ?? []) for (const next of [value, elementOf, part?.value, part?.elementOf]) if (next !== undefined) follow(next)
      for (const child of children(node)) follow(child)
    }
    follow(row)
    const [title] = row.arguments
    const name = title.type === "Literal" ? title.value : title.type === "TemplateLiteral" ? title.quasis.map((quasi) => quasi.value.cooked).join("${…}") : text.slice(title.start, title.end)
    return { name, reads: [...reads].sort() }
  })
}

/** Those that read one. */
export const sourceRows = (file, text, parseAst) =>
  [...READERS, "ls-files"].some((word) => text.includes(word)) ? rowsOf(file, text, parseAst).filter(({ reads }) => reads.length > 0) : []
