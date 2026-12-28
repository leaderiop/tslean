/**
 * What the TypeScript and JavaScript files of a repository load when they run, read by TypeScript's own parser (T-P6-415):
 * `import` and `export … from` of values, `import()`, `require()`, `createRequire(…)()`, `import x = require()`, and
 * `importActual` / `importMock` of vitest. An import of types only loads nothing; one of `{ type X }` loads the module, as Node
 * does it. A file with a syntax error is an error, never a shorter list.
 *
 * Not read: `new URL(…)`, `new Worker(…)`, a module that another process loads, and a loader that is kept in an object or handed on.
 */
import { readFileSync, statSync } from "node:fs"
import path from "node:path"
import { SyntaxKind as K } from "typescript/unstable/ast"
import { createVirtualFileSystem } from "typescript/unstable/fs"
import { API } from "typescript/unstable/sync"

const WRAPPERS = new Set([K.ParenthesizedExpression, K.AsExpression, K.SatisfiesExpression, K.NonNullExpression, K.TypeAssertionExpression])
/** The expression without parentheses, assertions of type and what stands before a comma. */
const bare = (node) => {
  while (node !== undefined) {
    if (WRAPPERS.has(node.kind)) node = node.expression
    else if (node.kind === K.BinaryExpression && node.operatorToken.kind === K.CommaToken) node = node.right
    else break
  }
  return node
}

/** The text that an expression is, or null where only a run knows it. */
const textOf = (expression) => {
  const node = bare(expression)
  if (node?.kind === K.StringLiteral || node?.kind === K.NoSubstitutionTemplateLiteral) return node.text
  if (node?.kind !== K.BinaryExpression || node.operatorToken.kind !== K.PlusToken) return null
  const [left, right] = [textOf(node.left), textOf(node.right)]
  return left === null || right === null ? null : left + right
}

/** The last name of what is called: `f`, `a.f`, `a["f"]`. */
const nameOf = (callee) =>
  callee?.kind === K.Identifier ? callee.text : callee?.kind === K.PropertyAccessExpression ? callee.name.text : callee?.kind === K.ElementAccessExpression ? textOf(callee.argumentExpression) : null

const each = (node, visit) => {
  visit(node)
  node.forEachChild((child) => {
    each(child, visit)
  })
}

/** `{ name, at }` for each module the source file loads; `name` is null where it is computed. */
function loadsOf(source) {
  /** What the file calls `createRequire` and `require`. */
  const makers = new Set(["createRequire"])
  const loaders = new Set(["require"])
  const makes = (node) => node?.kind === K.CallExpression && makers.has(nameOf(bare(node.expression)))
  const isLoader = (node) => makes(node) || (node?.kind === K.Identifier && loaders.has(node.text))
  const names = (target, value) => {
    if (target?.kind !== K.Identifier) return
    if (makers.has(nameOf(value))) makers.add(target.text)
    else if (isLoader(value)) loaders.add(target.text)
  }
  each(source, (node) => {
    if (node.kind === K.ImportSpecifier && node.propertyName?.text === "createRequire") makers.add(node.name.text)
    if (node.kind === K.VariableDeclaration) names(node.name, bare(node.initializer))
    if (node.kind === K.BinaryExpression && node.operatorToken.kind === K.EqualsToken) names(node.left, bare(node.right))
  })
  const loads = []
  const add = (node, name) => loads.push({ name, at: node.getStart(source) })
  each(source, (node) => {
    if (node.kind === K.ImportDeclaration) {
      if (node.importClause?.phaseModifier !== K.TypeKeyword) add(node, textOf(node.moduleSpecifier))
    } else if (node.kind === K.ExportDeclaration) {
      if (node.moduleSpecifier !== undefined && !node.isTypeOnly) add(node, textOf(node.moduleSpecifier))
    } else if (node.kind === K.ImportEqualsDeclaration) {
      if (node.moduleReference.kind === K.ExternalModuleReference && !node.isTypeOnly) add(node, textOf(node.moduleReference.expression))
    } else if (node.kind === K.CallExpression) {
      const callee = bare(node.expression)
      const name = nameOf(callee)
      if (callee.kind === K.ImportKeyword || isLoader(callee) || name === "importActual" || name === "importMock" || (callee.kind === K.PropertyAccessExpression && name === "require" && nameOf(callee.expression) === "module")) add(node, textOf(node.arguments[0]))
    }
  })
  return loads
}

const NUMBERS = new Set([K.NumericLiteral, K.PrefixUnaryExpression])
const COMPARES = new Set([K.EqualsEqualsToken, K.EqualsEqualsEqualsToken, K.ExclamationEqualsToken, K.ExclamationEqualsEqualsToken, K.LessThanToken, K.GreaterThanToken, K.LessThanEqualsToken, K.GreaterThanEqualsToken])
const CODES = new Set(["status", "exit"])
const isStatus = (node) => CODES.has(nameOf(node))
/** `expect.any(…)`, `expect.anything()`: whatever there is. */
const isAnything = (node) => node?.kind === K.CallExpression && /^any(?:thing)?$/.test(nameOf(bare(node.expression)) ?? "")

/** The places in the source file where an exit code (`status`, `exit`) is only expected to be 1, or not to be a number:
 * `expect(x.status).not.toBe(0)`, `expect(x.status).toBeTruthy()`, `expect(x.status).toBe(1)`, `expect(x.status !== 0)…`, `expect(x).toMatchObject({ status: 1 })`.
 * Another code (Lean gives none) says which program ended how, and an object with the whole `output` says it too.
 * The code is known by its name: a copy (`const c = x.status`, `{ status: c }`, `xs.map((x) => x.status)`) is not seen. */
export function bareFailures(source) {
  const places = []
  /** The argument of the `expect(…)` that a matcher is called on, and whether `.not` stands between. */
  const expected = (callee) => {
    let negated = false
    for (let node = callee.expression; node !== undefined; node = node.expression) {
      if (node.kind === K.PropertyAccessExpression && node.name.text === "not") negated = true
      if (node.kind === K.CallExpression) return /^expect(?:\.(?:soft|poll))?$/.test(bare(node.expression).getText(source)) ? { value: bare(node.arguments[0]), negated } : null
    }
    return null
  }
  each(source, (node) => {
    if (node.kind !== K.CallExpression || node.expression.kind !== K.PropertyAccessExpression) return
    const found = expected(node.expression)
    if (found === null || found.value === undefined) return
    const to = bare(node.arguments[0])
    const matcher = node.expression.name.text
    const bareCode = (code) => NUMBERS.has(code?.kind) && (found.negated || code.text === "1")
    let wrong = isStatus(found.value) && bareCode(to)
    if (isStatus(found.value) && /^toBe(?:Greater|Less)Than/.test(matcher)) wrong ||= NUMBERS.has(to?.kind)
    if (isStatus(found.value)) wrong ||= matcher === (found.negated ? "toBeFalsy" : "toBeTruthy")
    if (matcher === "toHaveProperty" && CODES.has(textOf(to))) wrong ||= bareCode(bare(node.arguments[1]))
    if (found.value.kind === K.BinaryExpression && COMPARES.has(found.value.operatorToken.kind)) wrong ||= [found.value.left, found.value.right].some((side) => isStatus(bare(side))) && [found.value.left, found.value.right].some((side) => NUMBERS.has(bare(side).kind))
    if (to?.kind === K.ObjectLiteralExpression && !to.properties.some((one) => one.name?.text === "output" && !isAnything(bare(one.initializer)))) wrong ||= to.properties.some((one) => one.kind === K.PropertyAssignment && CODES.has(one.name.text) && bareCode(bare(one.initializer)))
    if (wrong) places.push(node.getStart(source))
  })
  return places
}

/** The loads of each of `texts`, a map from file to text, in one run of the parser; `look` sees each source file too. */
export function moduleLoads(texts, look = () => {}) {
  const names = [...texts.keys()]
  if (names.length === 0) return new Map()
  const at = (file) => `/repository/${file}`
  const config = at("tsconfig.json")
  const settings = { files: names, compilerOptions: { noLib: true, noResolve: true, types: [], allowJs: true, allowImportingTsExtensions: true, noEmit: true, module: "esnext", target: "esnext" } }
  const api = new API({ cwd: "/repository", fs: createVirtualFileSystem({ [config]: JSON.stringify(settings), ...Object.fromEntries(names.map((file) => [at(file), texts.get(file)])) }) })
  try {
    const { program } = api.updateSnapshot({ openProjects: [config] }).getProject(config)
    const [broken] = program.getSyntacticDiagnostics()
    if (broken !== undefined) throw new Error(`${broken.fileName?.slice(at("").length)} cannot be read at line ${texts.get(broken.fileName?.slice(at("").length))?.slice(0, broken.pos).split("\n").length}: ${broken.text}`)
    return new Map(names.map((file) => {
      const source = program.getSourceFile(at(file))
      if (source === undefined) throw new Error(`${file} was not read`)
      look(file, source)
      return [file, loadsOf(source)]
    }))
  } finally {
    api.close()
  }
}

const isFile = (file) => {
  try {
    return statSync(file).isFile()
  } catch {
    return false
  }
}

/** The file of the repository `root` that `name` means in `from`, or null: a package of others, or nothing there. */
export function loadedFile(root, from, name) {
  if (name.startsWith(".")) {
    const base = path.posix.join(path.posix.dirname(from), name)
    return [base, `${base}.ts`, `${base}.mjs`, base.replace(/\.m?js$/, ".ts"), path.posix.join(base, "index.ts")].find((file) => !file.startsWith("..") && isFile(path.join(root, file))) ?? null
  }
  const [, own, rest] = /^@ts-lean\/([^/]+)(\/.*)?$/.exec(name) ?? []
  const manifest = own === undefined ? "" : path.join(root, "packages", own, "package.json")
  const target = isFile(manifest) ? JSON.parse(readFileSync(manifest, "utf8")).exports?.[`.${rest ?? ""}`] : undefined
  return typeof target === "string" ? path.posix.join("packages", own, target) : null
}

/** For each of `roots` what it loads, itself included, at any distance: `files`, and `computed`, the places `file:line` whose
 * module name only a run knows. The parser runs once for each distance, over the files that are new there, and `look` sees each. */
export function loadedBy(root, roots, look) {
  const known = new Map()
  for (let next = new Set(roots); next.size > 0;) {
    const texts = new Map()
    for (const file of next) {
      known.set(file, { files: [], computed: [] })
      if (/\.[cm]?[jt]sx?$/.test(file) && isFile(path.join(root, file))) texts.set(file, readFileSync(path.join(root, file), "utf8"))
    }
    next = new Set()
    for (const [file, loads] of moduleLoads(texts, look)) {
      for (const { name, at } of loads) {
        if (name === null) known.get(file).computed.push(`${file}:${texts.get(file).slice(0, at).split("\n").length}`)
        const to = name === null ? null : loadedFile(root, file, name)
        if (to === null) continue
        known.get(file).files.push(to)
        if (!known.has(to)) next.add(to)
      }
    }
  }
  return new Map([...roots].map((start) => {
    const files = new Set([start])
    for (const file of files) for (const to of known.get(file).files) files.add(to)
    return [start, { files, computed: [...files].flatMap((file) => known.get(file).computed) }]
  }))
}
