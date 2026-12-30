import { allFields, isShareable, pushAll, walkExpr, mentionsText } from "@ts-lean/tsir"
import * as fs from "node:fs"
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import * as crypto from "node:crypto"
import { dirname, join, resolve } from "node:path"
import * as os from "node:os"
import { tmpdir } from "node:os"
import * as workerThreads from "node:worker_threads"
import { RESULT_LOCAL, idName, typeTable, withContentHash } from "@ts-lean/tsir"
import type { Assumption, DeclId, Diagnostic, SourceSpan, TsirExpr, TsirFunction, TsirModule, TsirProgram, TsirType, TsirTypeDecl, TypeTable } from "@ts-lean/tsir"
import { CheckerPanicError, InfiniteLiteralTypeError, SyntaxKind } from "./tsapi.ts"
import type { Node, SourceFile } from "./tsapi.ts"
import { commentsOf } from "./comments.ts"
import { placeBehind, placeBelow, type AnnotationPlace } from "./annotation-places.ts"
import { documentedContracts, hasContractTag, isProse, isSameCondition, isVersion, namesModule, saidBelow, type DocumentedContract } from "./documented-contracts.ts"
import { SELF_ID, lowerExpr } from "./lower/expr.ts"
import { bindLocal, bug, reserveLocalId, withLocalScope, type LowerContext } from "./lower/context.ts"
import { makeLowerContext } from "./lower/lowerers.ts"
import { MAX_SYNTAX_DEPTH } from "./nesting.ts"
import { ProjectRefusal, withProject } from "./project.ts"
import type { ProjectError } from "./project.ts"
import { checkpointTypeMap, collectTypeDecls, createTypeMapContext, rollbackTypeMap, type TypeMapContext } from "./types.ts"
import type { LibraryRegistry } from "./registry/index.ts"
import type { ExtractResult } from "./extract.ts"

/** The collected `//@` annotations of one function, as raw expression texts. */
export interface SpecAnnotations {
  readonly requires: readonly string[]
  readonly ensures: readonly string[]
}

/** Scan a source text for the `//@ requires …` / `//@ ensures …` lines that
 * directly precede the declaration of `functionName`. Blank lines and plain
 * comments between the annotation block and the declaration are tolerated. */
export function collectSpecAnnotations(
  sourceText: string,
  functionName: string,
): SpecAnnotations {
  const lines = sourceText.split("\n")
  const requires: string[] = []
  const ensures: string[] = []
  const declPattern = new RegExp(`(?:function|const|let|var)\\s+${functionName}\\b`)
  for (let i = 0; i < lines.length; i += 1) {
    if (!declPattern.test(lines[i] ?? "")) continue
    for (let j = i - 1; j >= 0; j -= 1) {
      const line = (lines[j] ?? "").trim()
      const req = /^\/\/@\s+requires\s+(.+)$/.exec(line)
      if (req !== null) {
        requires.unshift(req[1]!.trim())
        continue
      }
      const ens = /^\/\/@\s+ensures\s+(.+)$/.exec(line)
      if (ens !== null) {
        ensures.unshift(ens[1]!.trim())
        continue
      }
      if (line === "" || line.startsWith("//")) continue
      break
    }
  }
  return { requires, ensures }
}

/** Render a TSIR type as the Lean-facing type text used inside synthetic
 * spec wrappers. Provided by the caller (the type mapper's renderer). */
export type TypeRenderer = (type: TsirType) => string

/** The materialized synthetic spec file for one annotated function: every
 * annotation becomes an exported Boolean-valued wrapper function whose
 * parameters are the reserved `__result` binding plus the enclosing
 * function's parameters, so the TS compiler type-checks and resolves the
 * spec expression exactly like ordinary code before it is lowered. */
export function materializeSpecFile(
  functionName: string,
  parameterTypes: readonly { readonly name: string; readonly type: TsirType }[],
  annotations: SpecAnnotations,
  renderType: TypeRenderer,
): { readonly fileName: string; readonly content: string; readonly functions: readonly string[] } {
  const fileName = `__specs_${functionName}.ts`
  const parameterList = [
    `__result: ${renderType(parameterTypes[0]?.type ?? { k: "num" })}`,
    ...parameterTypes.map((p) => `${p.name}: ${renderType(p.type)}`),
  ].join(", ")
  const lines: string[] = []
  const functions: string[] = []
  for (const kind of ["requires", "ensures"] as const) {
    let index = 0
    for (const expression of annotations[kind]) {
      const name = `__spec_${functionName}_${kind}_${index}`
      lines.push(
        `export function ${name}(${parameterList}): boolean { return (${expression}) }`,
      )
      functions.push(name)
      index += 1
    }
  }
  return { fileName, content: lines.join("\n"), functions }
}

/** `lower`, or a refusal when the checker panics on the annotation; any other error is a defect and goes through. */
function checkerPanicRefused(types: TypeMapContext, lower: () => ReturnType<typeof lowerSpecExpression>): ReturnType<typeof lowerSpecExpression> {
  const before = checkpointTypeMap(types)
  try {
    return lower()
  } catch (error) {
    if (!(error instanceof CheckerPanicError)) throw error
    rollbackTypeMap(types, before)
    return { refusal: { code: error instanceof InfiniteLiteralTypeError ? "TSL-E218" : "TSL-E241", message: error.message } }
  }
}

/** Lower one returned spec expression (the body expression of a synthetic
 * wrapper function) through the ordinary expression lowering. The caller binds
 * the wrapper's parameters — the reserved `__result`, then the function's
 * parameters — as locals by the checker's symbol (`withLocalScope` +
 * `bindLocal`, T-P0-54), so spec identifiers resolve exactly like
 * function-body identifiers. Calls inside specs refuse: specs must be
 * side-effect free (E214). */
export function lowerSpecExpression(
  ctx: LowerContext,
  expressionNode: Node,
): { readonly expr: TsirExpr } | { readonly refusal: { readonly code: string; readonly message: string } } {
  const lowered = lowerExpr(ctx, expressionNode)
  if ("code" in lowered) {
    return { refusal: { code: lowered.code, message: lowered.message } }
  }
  const callCode = findCallRefusal(lowered)
  if (callCode !== undefined) {
    return {
      refusal: { code: callCode, message: "spec expressions must be side-effect free: calls refuse" },
    }
  }
  return { expr: lowered }
}

/** The spec side-effect-free rule (TSL-E214): a `call`, an `extCall` or a `libCall` of ANY model anywhere in
 * a spec expression refuses, whatever the spec wrapper file can import today (T-BLT-23, C03.21). The
 * traversal is the total `walkExpr` (lambda bodies, spreads, type tests, casts and every other position
 * included, derived from the flow role table), and the per-node decision is an exhaustive switch over the
 * kinds, so a new `TsirExpr` kind is a compile error here until it is classified. No class of `libCall`
 * is accepted: a library call is a call (the same rule as a same-program call). */
export function findCallRefusal(expr: TsirExpr): string | undefined {
  let code: string | undefined
  walkExpr(expr, {
    expr: (node) => {
      code ??= nodeCallRefusal(node)
    },
  })
  return code
}

function nodeCallRefusal(expr: TsirExpr): string | undefined {
  switch (expr.k) {
    case "call":
    case "extCall":
    case "libCall":
      return "TSL-E214"
    case "lit":
    case "libConst":
    case "var":
    case "field":
    case "index":
    case "num":
    case "strConcat":
    case "eq":
    case "rel":
    case "logic":
    case "not":
    case "cond":
    case "object":
    case "spreadUpdate":
    case "spreadMerge":
    case "array":
    case "lambda":
    case "typeTest":
    case "assumeCast":
    case "yieldStar":
      return undefined
    default:
      return assertNeverKind(expr)
  }
}

function assertNeverKind(value: never): never {
  throw new Error(`ts-lean internal error: spec call guard reached an unclassified TSIR node ${JSON.stringify(value)}`)
}

/** The TsirType of the annotated function's parameters and result, gathered
 * for the synthetic wrapper's signatures. */
export interface SpecParameter {
  readonly name: string
  readonly type: TsirType
}

export interface SpecSignatureInputs {
  readonly parameters: readonly SpecParameter[]
  readonly result: TsirType
}

/** Assemble the wrapper parameter list inputs: `__result` first (typed by
 * the function's result), then the function's parameters. */
export function specWrapperInputs(
  parameters: readonly SpecParameter[],
  result: TsirType,
): readonly SpecParameter[] {
  return [{ name: RESULT_NAME, type: result }, ...parameters]
}

/** Placeholder keeping the type imports meaningful for the lowered specs'
 * consumer: spec expressions are ordinary TSIR expressions. */
export type SpecExpressions = readonly TsirExpr[]

// ---------------------------------------------------------------------------
// The extraction spec pass (T-PS-12): `//@ requires` / `//@ ensures` lines
// reach `TsirFunction.specs`.
//
// 1. Every module's source text is scanned for `//@` lines; one that carries
//    the tag of another tool (`//@ts-ignore`) is a plain comment
//    (`isSpecLine`). A malformed line
//    (unknown keyword, empty expression) is TSL-E260; a block that does not
//    stand above an extracted function or member of a class
//    (`annotation-places.ts`), or has not the form of one, is TSL-E261; an annotated
//    function with a parameter named `__result` is TSL-E263. Each is a
//    located diagnostic — an annotation is never silently ignored.
// 2. One synthetic file holds a Boolean wrapper per annotation whose
//    parameters are `__result` (typed by the function's result) and the
//    function's parameters, rendered from their TSIR types. It lives in a
//    fresh dot-directory under the repository root (TypeScript's include
//    globs skip dot-directories) with a generated tsconfig that `extends` the
//    user's and lists only the synthetic file — the user's tsconfig and
//    source tree are never written. ONE extra project pass per program
//    lowers every wrapper; the directory is removed in `finally`.
// 3. A wrapper that does not parse (TypeScript syntactic error) is TSL-E260;
//    one that does not type-check or whose expression the lowering refuses
//    (a call: side-effect-free specs) is TSL-E262, naming the cause. Any
//    failure leaves that function's `specs: null` (all or nothing: a
//    partially attached spec would drop an ensures silently).
// 4. Lowered expressions are re-located onto the annotation text (file,
//    offsets, line, column), so the TSIR never mentions the synthetic file
//    and stays byte-deterministic (TSL-S6); assumptions the lowering records
//    (`!`, `as`) move to the module under `a:spec.<fn>.<kind><i>.…` ids.
// 5. `//@ exact <param>` (T-P3-11, spec 007 §6) shares the block syntax but no
//    wrapper: `collectExactBoundaries` reads it BEFORE the ownership passes
//    (R-Exact needs it), a name that is no parameter of the function is
//    TSL-E262, and each boundary is an `a:exact.<fn>.<param>` assumption on
//    the module of a function that survives extraction. The block checks above
//    (TSL-E260/E261) cover it like any `//@` line.
// ---------------------------------------------------------------------------

/** One parsed `//@` line. Offsets are UTF-16 indexes into the source text. */
export interface SpecAnnotationLine {
  readonly kind: "requires" | "ensures"
  readonly expression: string
  readonly line: number
  readonly lineStart: number
  readonly exprStart: number
  readonly exprEnd: number
}

/** One parsed `//@ exact <param>` line (T-P3-11): a declared exact boundary,
 * spec 007 §6. `span` is the parameter name's. */
export interface ExactAnnotationLine {
  readonly param: string
  readonly span: SourceSpan
}

interface AnnotationBlock {
  readonly lines: readonly SpecAnnotationLine[]
  readonly exact: readonly ExactAnnotationLine[]
  readonly malformed: readonly Diagnostic[]
  /** The line after the block, from 1; 0 for one that is not on lines of its own. */
  readonly nextLine: number
  readonly span: SourceSpan
}

/** A block with what it stands at. */
interface PlacedBlock extends AnnotationBlock {
  readonly place: AnnotationPlace
  /** Why it is not read, when it has not the form of an annotation, and whether it can have a precondition (T-P6-681). */
  readonly stray?: { readonly why: string; readonly mayRequire: boolean }
  /** The contract, when it stands in the words of a comment and is no annotation (T-P6-697). */
  readonly documented?: DocumentedContract
  /** What the file of that contract imports from, and each name in the parameters of its functions: `count` of `{ count: c }`, too. */
  readonly words?: { readonly imported: ReadonlySet<string>; readonly parameters: ReadonlySet<string> }
}

const RESULT_NAME = idName(RESULT_LOCAL)

function specDiagnostic(code: `TSL-E${string}`, message: string, span: SourceSpan, hint: string): Diagnostic {
  return { code, category: "error", message, span, hint }
}

function lineSpan(file: string, line: number, lineStart: number, start: number, end: number): SourceSpan {
  return { file, start, end, line, column: start - lineStart + 1 }
}

/** The documented specification tags. */
const SPEC_TAGS = ["requires", "ensures", "exact"] as const

/** The number of letters to add, drop, replace or swap with the next one to make `a` of `b` (optimal string alignment). */
function editDistance(a: string, b: string): number {
  let before: number[] = []
  let above = Array.from({ length: b.length + 1 }, (_, j) => j)
  for (let i = 1; i <= a.length; i += 1) {
    const row = [i]
    for (let j = 1; j <= b.length; j += 1) {
      const swapped = i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1] ? before[j - 2]! + 1 : Infinity
      row.push(Math.min(above[j]! + 1, row[j - 1]! + 1, above[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1), swapped))
    }
    before = above
    above = row
  }
  return above[b.length]!
}

/** Whether a trimmed line is a specification comment (T-P6-326). `//@` with a space after it, or with no name, is the documented
 * form: whatever follows is read as one, so a wrong tag has its message. A name that touches the `@` is the form of the tags of other
 * tools (`//@ts-ignore`, `//@jsx h`, `//@Input() x` commented out), so there the name decides: a specification tag, one with more
 * text run into it (`//@ensures__result`), or one misspelled by up to a third of its letters is a specification; any other name is
 * a plain comment, as `// @ts-ignore` is. */
function isSpecLine(trimmed: string): boolean {
  if (!trimmed.startsWith("//@")) return false
  const name = NAME.exec(trimmed.slice(3))?.[0]
  return name === undefined || isTag(name)
}

const NAME = /^[\p{L}\p{N}_$-]+/u

/** Whether the word begins with a specification tag, or is one misspelled. */
function isTag(word: string): boolean {
  const name = word.toLowerCase()
  return SPEC_TAGS.some((tag) => name.startsWith(tag) || editDistance(name, tag) <= Math.floor(tag.length / 3))
}

/** What a contract that has not the form of an annotation says, when the comment `text` is one: `//@ requires` behind code, and `/*@ requires`. The word
 * must be there: any other text behind code is a remark. */
function strayContract(text: string): { readonly mayRequire: boolean } | undefined {
  const rest = text.slice(3).trimStart()
  const tag = NAME.exec(rest)?.[0]
  return tag === undefined || !isTag(tag) ? undefined : { mayRequire: !/^(?:ensures|exact)/i.test(tag) || rest.includes("requires") }
}

/** Scan one module's source text for annotation blocks (exported for tests). `isComment` says whether a `//` comment begins at a place: a
 * line of a text can look like one (T-P6-357). */
export function scanSpecAnnotations(file: string, text: string, isComment: (at: number) => boolean): readonly AnnotationBlock[] {
  const blocks: AnnotationBlock[] = []
  const lines: { text: string; start: number }[] = []
  // The line ends of TypeScript, which begins a comment after each of them.
  for (const line of text.matchAll(/([^\n\r\u2028\u2029]*)(?:\r\n|[\n\r\u2028\u2029]|$)/g)) lines.push({ text: line[1]!, start: line.index })
  let index = 0
  while (index < lines.length) {
    const first = lines[index]!
    if (!isSpecLine(first.text.trim()) || !isComment(first.start + first.text.indexOf("//@"))) {
      index += 1
      continue
    }
    const parsed: SpecAnnotationLine[] = []
    const exact: ExactAnnotationLine[] = []
    const malformed: Diagnostic[] = []
    const blockStart = first.start + (first.text.length - first.text.trimStart().length)
    let blockEnd = blockStart
    let cursor = index
    for (; cursor < lines.length; cursor += 1) {
      const { text: lineText, start } = lines[cursor]!
      const trimmed = lineText.trim()
      if (trimmed === "" || (trimmed.startsWith("//") && !isSpecLine(trimmed))) continue
      if (!isSpecLine(trimmed)) break
      const lineNo = cursor + 1
      const at = start + lineText.indexOf("//@")
      blockEnd = start + lineText.trimEnd().length
      const match = /^\/\/@[ \t]*(\S*)[ \t]*(.*?)\s*$/.exec(lineText.slice(lineText.indexOf("//@")))
      const keyword = match?.[1] ?? ""
      const expression = match?.[2] ?? ""
      if (keyword !== "requires" && keyword !== "ensures" && keyword !== "exact") {
        malformed.push(specDiagnostic(
          "TSL-E260",
          `Malformed spec annotation: \`${trimmed}\` — the keyword must be \`requires\`, \`ensures\` or \`exact\`${keyword === "" ? "" : `, not \`${keyword}\``}`,
          lineSpan(file, lineNo, start, at, blockEnd),
          "Write `//@ requires <boolean expression>`, `//@ ensures <boolean expression over __result and the parameters>` or `//@ exact <parameter>`.",
        ))
        continue
      }
      if (keyword === "exact") {
        // T-P3-11: `//@ exact <param>` declares an exact boundary (spec 007
        // §6): one parameter name, nothing else.
        if (!/^[\p{ID_Start}_$][\p{ID_Continue}$\u200c\u200d]*$/u.test(expression)) {
          malformed.push(specDiagnostic(
            "TSL-E260",
            `Malformed spec annotation: \`${trimmed}\` — \`//@ exact\` takes exactly one parameter name`,
            lineSpan(file, lineNo, start, at, blockEnd),
            "Write one `//@ exact <parameter>` line per parameter.",
          ))
          continue
        }
        const paramStart = start + lineText.indexOf(expression, lineText.indexOf(keyword, lineText.indexOf("//@")) + keyword.length)
        exact.push({ param: expression, span: lineSpan(file, lineNo, start, paramStart, paramStart + expression.length) })
        continue
      }
      if (expression === "") {
        malformed.push(specDiagnostic(
          "TSL-E260",
          `Malformed spec annotation: \`//@ ${keyword}\` has no expression`,
          lineSpan(file, lineNo, start, at, blockEnd),
          "Write the Boolean expression after the keyword on the same line.",
        ))
        continue
      }
      const exprStart = start + lineText.indexOf(expression, lineText.indexOf(keyword, lineText.indexOf("//@")) + keyword.length)
      parsed.push({ kind: keyword, expression, line: lineNo, lineStart: start, exprStart, exprEnd: exprStart + expression.length })
    }
    blocks.push({
      lines: parsed,
      exact,
      malformed,
      nextLine: cursor + 1,
      span: lineSpan(file, index + 1, first.start, blockStart, blockEnd),
    })
    index = cursor
  }
  return blocks
}

/** The function a `//@` block annotates: the declaration below it, not merely a function of the same name (a `//@` block above a nested
 * `const g = …` inside another body attached to a top-level `g`, reviewer finding on T-PS-12). */
function annotatedFunction(module: TsirModule, { place, stray }: PlacedBlock): TsirFunction | undefined {
  return place.name === undefined || stray !== undefined ? undefined : module.functions.find((f) => f.name === place.name && isIn(f, place.range))
}

const isIn = ({ span }: TsirFunction, range: AnnotationPlace["range"]): boolean => range !== undefined && range.start <= span.start && span.start < range.end

/** The functions that the block can be meant for, also where it is attached to none: every one of the file, unless the tree shows whose it is; then those
 * and one that begins on the next line after something else (`class C {}; export function f…`). A generic one has an instance per use. */
function functionsAt(module: TsirModule, { place, nextLine }: PlacedBlock): readonly TsirFunction[] {
  return place.meant === undefined ? module.functions : module.functions.filter((f) => isIn(f, place.meant) || f.span.line === nextLine)
}

/** Why no function has the annotations of the block. */
function notAttached(module: TsirModule, block: PlacedBlock): string {
  const { name, line, what } = block.place
  const no = "Spec annotation is not attached to a function: "
  if (block.stray !== undefined) return no + block.stray.why
  if (what === undefined) return `${no}no declaration follows the \`//@\` block`
  if (name === undefined) return `${no}it stands above ${what} on line ${String(line)}`
  if (module.functions.some((f) => f.name.startsWith(`${name}__`) && isIn(f, block.place.range))) return `${no}\`${name}\` on line ${String(line)} has type parameters, and no annotation of such a function is read`
  return `Spec annotation is not attached to an extracted function: \`${name}\` on line ${String(line)} is not a function the front-end extracted (refused, nested in another body, or not a function)`
}

/** Whether the block has a line that is more than a promise of the function: a precondition, or one of which nobody knows whether it is one. */
const mayRequire = (block: PlacedBlock): boolean => block.documented?.tag === "requires" || block.stray?.mayRequire === true || block.malformed.length > 0 || block.lines.some(({ kind }) => kind !== "ensures")

type DeclOf = (id: string) => TsirTypeDecl | undefined

/** The type declarations of the program, put in a table when the first is asked for. */
function declarationsOf(modules: readonly TsirModule[]): DeclOf {
  let table: ReadonlyMap<string, TsirTypeDecl> | undefined
  return (id) => (table ??= new Map(modules.flatMap(({ types }) => types.map((decl) => [decl.id as string, decl] as const)))).get(id)
}

/** What a text about the functions can name: `words`, those of the parameters, and the fields that a value of a parameter has, however deep. */
function namesIn(functions: readonly TsirFunction[], words: ReadonlySet<string>, declOf: DeclOf): ReadonlySet<string> {
  const names = new Set(words)
  const seen = new Set<string>()
  const open: unknown[] = functions.flatMap(({ params }) => params.map((param) => param.type))
  for (const { params } of functions) for (const { name } of params) names.add(name)
  while (open.length > 0) {
    const part = open.pop()
    if (typeof part !== "object" || part === null) continue
    const { k, tagField, decl, record } = part as { readonly [key in "k" | "tagField" | "decl" | "record"]?: unknown }
    if (k === "record") for (const { name } of allFields(part as Extract<TsirTypeDecl, { k: "record" }>)) names.add(name)
    if (typeof tagField === "string") names.add(tagField)
    for (const id of [decl, record]) if (typeof id === "string" && !seen.has(id)) { seen.add(id); open.push(declOf(id)) }
    open.push(...Object.values(part))
  }
  return names
}

/** The functions that a contract in the words of a comment (T-P6-697) counts for: each that it can be meant for, unless an annotation settles it, one that says
 * the same, or any with that tag when the comment has only prose. None when the text is known to be no condition: the name of a module, or a version in a comment
 * about the file. `undefined`: nothing is said of it. */
function documentedAt(module: TsirModule | undefined, block: PlacedBlock, documented: DocumentedContract, blocks: readonly PlacedBlock[], declOf: DeclOf = () => undefined): readonly TsirFunction[] | undefined {
  const functions = module === undefined ? [] : functionsAt(module, block)
  const { tag, text } = documented
  const { imported, parameters } = block.words!
  const names = namesIn(functions, parameters, declOf)
  if (namesModule(text, imported, names) || (documented.isOfFile && isVersion(text, imported, names))) return undefined
  if (module === undefined || functions.length === 0) return functions
  const settles = blocks.filter((other) => other.lines.some(({ kind, expression }) => kind === tag && (isProse(text, names) || isSameCondition(expression, text))))
  const settled = new Set(settles.map((other) => annotatedFunction(module, other)))
  const left = functions.filter((fn) => !settled.has(fn))
  return left.length === 0 ? undefined : left
}

const shortened = (text: string): string => (text.length <= 80 ? text : `${text.slice(0, 79)}…`)

/** A contract in the words of a comment as it is quoted. */
const quoted = ({ tag, text }: DocumentedContract): string => `@${tag}${text === "" ? "" : ` ${shortened(text)}`}`

const documentedDiagnostic = (span: SourceSpan, documented: DocumentedContract): Diagnostic => ({
  code: "TSL-E264",
  category: "advisory",
  message: `A comment says \`${quoted(documented)}\`, and ts-lean reads no contract from it: a contract stands in lines that begin with \`//@\``,
  span,
  hint: `Write \`//@ ${documented.tag} …\` on a line of its own directly above the function, if it is meant as a contract.`,
})

/** The contracts in the declaration files of the project (T-P6-697). Nothing is extracted from such a file, so nothing reads them. Those of a package are not
 * looked for: its author wrote them, not the user. */
export function contractsOfDeclarationFiles(files: ReadonlyMap<string, SourceFile>): readonly Diagnostic[] {
  return [...files].filter(([, file]) => file.isDeclarationFile).sort(([a], [b]) => (a < b ? -1 : 1)).flatMap(([path, file]) =>
    annotationBlocks(path, file).flatMap((block): readonly Diagnostic[] => {
      if (block.documented !== undefined) {
        return documentedAt(undefined, block, block.documented, []) === undefined ? [] : [documentedDiagnostic(block.span, block.documented)]
      }
      return [specDiagnostic(
        "TSL-E261",
        "Spec annotation is not attached to a function: it stands in a declaration file, of which nothing is extracted",
        block.span,
        "Write the contract above the function where its body is, in a file that ts-lean extracts.",
      )]
    }))
}

/** The parameters that the function has in the source: a method and an accessor have their object besides. */
const ownParams = (fn: TsirFunction, { ofObject }: AnnotationPlace): TsirFunction["params"] => (ofObject ? fn.params.slice(1) : fn.params)

/** The declared exact boundaries of a program (T-P3-11, spec 007 §6). */
export interface ExactBoundaries {
  /** Parameter names per annotated function, for `analyzeExactness`. */
  readonly paramNames: ReadonlyMap<DeclId, readonly string[]>
  /** One ASSUMED boundary per (function, parameter), located at the
   * annotation: a caller obligation the verifier does not check. Attached to
   * the module only if the function survives extraction. */
  readonly assumptions: ReadonlyMap<DeclId, readonly Assumption[]>
  /** `TSL-E262`: an `//@ exact` that names no parameter of its function (the name does not resolve, like a spec that does not type-check). */
  readonly diagnostics: readonly Diagnostic[]
}

/** The annotation blocks of the modules that have one, by the path of the module. They are no part of the result of an extraction: each
 * recording of the translator's tests would hold them, and nothing reads them there. */
export type Annotations = ReadonlyMap<string, readonly PlacedBlock[]>

/** The end of the line on which `at` is, without the characters that end it. */
const lineEnd = (text: string, at: number): number => at + text.slice(at).search(/[\n\r\u2028\u2029]|$/)

/** The annotation blocks of a program. They are read from the text that the checker has, while the project is open: another reading of the file
 * can give another text (bytes that are no UTF-8, two byte order marks, UTF-16), in which a comment stands at another place. `file`: the
 * source of a module. */
export function annotationsOf(program: TsirProgram, file: (path: string) => SourceFile | undefined): Annotations {
  const annotations = new Map<string, readonly PlacedBlock[]>()
  for (const { path } of program.modules) {
    const source = file(path) ?? bug(`no source of ${path}`)
    const blocks = annotationBlocks(path, source)
    if (blocks.length > 0) annotations.set(path, blocks)
  }
  return annotations
}

/** What the statements of the file import from. */
const importsOf = (source: SourceFile): ReadonlySet<string> => new Set(source.statements.flatMap((statement) => {
  const { moduleSpecifier } = statement as unknown as { readonly moduleSpecifier?: { readonly text: string } }
  return moduleSpecifier === undefined ? [] : [moduleSpecifier.text]
}))

/** Each name in the parameters of the functions of the file. */
function parameterNames(source: SourceFile): ReadonlySet<string> {
  const names = new Set<string>()
  const open: (readonly [Node, boolean])[] = [[source, false]]
  for (let next = open.pop(); next !== undefined; next = open.pop()) {
    const [node, isWithin] = next
    if (isWithin && node.kind === SyntaxKind.Identifier) names.add((node as unknown as { readonly text: string }).text)
    node.forEachChild((child) => void open.push([child, isWithin || node.kind === SyntaxKind.Parameter]))
  }
  return names
}

/** The `//` comments on lines of their own directly below the line that ends at `end`, up to an annotation. */
function* linesBelow(text: string, end: number, lines: ReadonlySet<number>): Iterable<string> {
  for (let at = end; at < text.length;) {
    const next = at + (text.startsWith("\r\n", at) ? 2 : 1)
    const stop = lineEnd(text, next)
    const line = text.slice(next, stop)
    const own = line.trimStart()
    if (!lines.has(next + line.length - own.length) || own.startsWith("//@")) return
    yield own
    at = stop
  }
}

/** The annotation blocks of one file, each with what it stands at (exported for tests). */
export function annotationBlocks(path: string, source: SourceFile): readonly PlacedBlock[] {
  const { text } = source
  if (!text.includes("//@") && !text.includes("/*@") && !hasContractTag(text)) return []
  const { lines, blocks: ends } = commentsOf(source)
  const blocks: PlacedBlock[] = scanSpecAnnotations(path, text, (at) => lines.has(at)).map((block) => ({ ...block, place: placeBelow(source, block.span.end) }))
  let words: PlacedBlock["words"]
  for (const at of [...lines, ...ends.keys()]) {
    const position = source.getLineAndCharacterOfPosition(at)
    const lineStart = at - position.character
    const end = ends.get(at) ?? lineEnd(text, at)
    const isBehind = text.slice(lineStart, at).trim() !== ""
    const isBlock = ends.has(at)
    const contract = text[at + 2] === "@" && (isBehind || isBlock) ? strayContract(text.slice(at, end)) : undefined
    const place = (): AnnotationPlace => (isBehind ? placeBehind(source, at) : placeBelow(source, end))
    // In the line of an annotation too, behind its own `@`.
    for (const documented of documentedContracts(text.slice(at, end), text[at + 2] === "@" ? 3 : 0, () => (isBlock ? "" : saidBelow(linesBelow(text, end, lines))))) {
      const start = source.getLineAndCharacterOfPosition(at + documented.start)
      const span = { file: path, start: at + documented.start, end: at + documented.end, line: start.line + 1, column: start.character + 1 }
      blocks.push({ lines: [], exact: [], malformed: [], nextLine: 0, span, place: place(), documented, words: (words ??= { imported: importsOf(source), parameters: parameterNames(source) }) })
    }
    if (contract === undefined) continue
    const why = isBlock ? "a contract stands in lines that begin with `//@`, and a comment that begins with `/*@` is not read" : "a contract stands on lines of its own, and this one is behind code"
    blocks.push({ lines: [], exact: [], malformed: [], nextLine: 0, span: lineSpan(path, position.line + 1, lineStart, at, end), place: place(), stray: { why, ...contract } })
  }
  return blocks.sort((a, b) => a.span.start - b.span.start)
}

/** Scan every module for `//@ exact <param>` lines (before the ownership
 * passes, which need them). A block that is malformed or not above an
 * extracted function is reported once, by `attachSpecAnnotations`
 * (`TSL-E260`/`TSL-E261`); a malformed block declares no boundary. */
export function collectExactBoundaries(program: TsirProgram, annotations: Annotations): ExactBoundaries {
  const paramNames = new Map<DeclId, string[]>()
  const assumptions = new Map<DeclId, Assumption[]>()
  const diagnostics: Diagnostic[] = []
  for (const module of program.modules) {
    for (const block of annotations.get(module.path) ?? []) {
      if (block.exact.length === 0 || block.malformed.length > 0) continue
      const fn = annotatedFunction(module, block)
      if (fn === undefined) continue
      for (const line of block.exact) {
        const params = ownParams(fn, block.place)
        if (!params.some((p) => p.name === line.param)) {
          diagnostics.push(specDiagnostic(
            "TSL-E262",
            `\`//@ exact ${line.param}\` on \`${fn.name}\` names no parameter of the function`,
            line.span,
            `Name one of ${params.length === 0 ? "its parameters (it has none)" : params.map((p) => `\`${p.name}\``).join(", ")}.`,
          ))
          continue
        }
        const names = paramNames.get(fn.id) ?? []
        if (names.includes(line.param)) continue
        names.push(line.param)
        paramNames.set(fn.id, names)
        assumptions.set(fn.id, [...(assumptions.get(fn.id) ?? []), {
          id: `a:exact.${fn.name}.${line.param}`,
          // Its own kind since `tsir/0.4` (spec 005 §7, T-P3-13): a `tsir/0.3`
          // producer recorded it as a `cast`.
          k: "exact",
          span: line.span,
          note: `\`//@ exact ${line.param}\` on \`${fn.name}\`: the argument's runtime own-key set is ASSUMED to be exactly its declared type's, an optional key there only with a value of its type, in it and in every value it holds, and no value in it has a \`toJSON\`, own or inherited (a caller obligation the verifier does not check; spec 007 §6)`,
        }])
      }
    }
  }
  return { paramNames, assumptions, diagnostics }
}

/** How deep a wrapper type may nest structurally (array, tuple and option levels) before it is rendered
 * `unknown`. Aliases cost nothing: the declaration lens follows a chain of any length, so only the
 * structure of the rendered type is bounded. A recursive alias (`type L = L[]`) never bottoms out
 * structurally, so this bound is what ends it. 64 is the structural bound `@ts-lean/drt` uses. */
export const WRAPPER_TYPE_MAX_NESTING = 64

/** How much work one `renderWrapperType` call may do before it gives up and renders `unknown`: one unit per
 * type visited (a reference is charged instead by the declarations the lens looks up to resolve it, so a
 * chain of N aliases costs N, not 1). The nesting bound limits depth, not work: a branching alias
 * (`type T = [T, T]`), a shared doubling DAG (`D1 = [D0, D0]`, `D2 = [D1, D1]`, ...) or a tuple of thousands
 * of references to a long alias chain is small to write and expensive to expand. Rendering `unknown` is
 * always sound (the wrapper only loses precision), and 10 000 units admit a ten-level doubling tuple (4 094
 * units) with room to spare. Precedent: `@ts-lean/drt`'s `MAX_NODES`. */
export const WRAPPER_TYPE_MAX_NODES = 10_000

/** How many characters one `renderWrapperType` call may produce, summed over every piece of text it builds,
 * before it gives up and renders `unknown`. The work budget counts types, not their size: a doubling DAG
 * over a one-megabyte literal is a few visits and a string that does not fit in memory. This bound makes the
 * rendered text, and the copying that builds it, a constant (1 MiB); the largest wrapper type any golden
 * needs is under a hundred characters. */
export const WRAPPER_TYPE_MAX_CHARS = 1_048_576

interface WrapperBudget {
  /** Types visited plus alias-chain declarations looked up. */
  visited: number
  /** Characters of text produced so far. */
  chars: number
}

/** The declarations of a module by id, for `renderWrapperType` (built once per module by the caller). */
export function wrapperDeclarations(module: TsirModule): ReadonlyMap<string, TsirTypeDecl> {
  return new Map(module.types.map((decl) => [decl.id, decl]))
}

/** The TypeScript text of a TSIR type for a spec wrapper's parameter, or `undefined` when the wrapper
 * falls back to `unknown`: a record, union or enum declaration, an unknown id, an alias cycle, an
 * unsupported kind, nesting beyond `WRAPPER_TYPE_MAX_NESTING`, more than `WRAPPER_TYPE_MAX_NODES` units
 * of work, or more than `WRAPPER_TYPE_MAX_CHARS` characters of text. Aliases resolve through the declaration
 * lens over `decls` (a module's declarations by id, built once per module by the caller; defaults to
 * the module's own), and the lens's every declaration lookup is charged to the work budget. Exported for
 * `alias-chains.test.ts` only, not from the package index. */
export function renderWrapperType(type: TsirType, module: TsirModule, decls: ReadonlyMap<string, TsirTypeDecl> = wrapperDeclarations(module)): string | undefined {
  const budget: WrapperBudget = { visited: 0, chars: 0 }
  // The lens asks this table for one declaration per alias hop: charging here bounds the lens's work by the
  // budget (over budget, the lookup finds nothing and the lens stops, an unresolved reference).
  const types = typeTable({ resolve: (id) => (++budget.visited > WRAPPER_TYPE_MAX_NODES ? undefined : decls.get(id)) })
  return renderNested(type, types, 0, budget)
}

/** Count the characters of a piece of text against the budget: the text, or `undefined` over `WRAPPER_TYPE_MAX_CHARS`. */
function emit(budget: WrapperBudget, text: string): string | undefined {
  budget.chars += text.length
  return budget.chars > WRAPPER_TYPE_MAX_CHARS ? undefined : text
}

function renderNested(type: TsirType, types: TypeTable, depth: number, budget: WrapperBudget): string | undefined {
  if (depth > WRAPPER_TYPE_MAX_NESTING) return undefined
  if (type.k === "ref") {
    // An alias chain costs no depth, and its cost in work is the declarations the lens looks up (charged
    // by the table): only the structure it ends at is rendered.
    const resolved = types.resolve(type)
    return resolved.k === "type" ? renderNested(resolved.ty, types, depth, budget) : undefined
  }
  budget.visited++
  if (budget.visited > WRAPPER_TYPE_MAX_NODES) return undefined
  switch (type.k) {
    case "num": return emit(budget, "number")
    case "bigint": return emit(budget, "bigint")
    case "str": return emit(budget, "string")
    case "bool": return emit(budget, "boolean")
    case "undef": return emit(budget, "undefined")
    case "null": return emit(budget, "null")
    case "void": return emit(budget, "void")
    case "lit": return emit(budget, JSON.stringify(type.value))
    case "array": {
      const elem = renderNested(type.elem, types, depth + 1, budget)
      return elem === undefined ? undefined : emit(budget, `${type.readonly ? "readonly " : ""}(${elem})[]`)
    }
    case "tuple": {
      const elems: string[] = []
      for (const elem of type.elems) {
        const text = renderNested(elem, types, depth + 1, budget)
        if (text === undefined) return undefined
        elems.push(text)
      }
      return emit(budget, `${type.readonly ? "readonly " : ""}[${elems.join(", ")}]`)
    }
    case "option": {
      const some = renderNested(type.some, types, depth + 1, budget)
      if (some === undefined) return undefined
      const none = type.none === "undef" ? "undefined" : type.none === "null" ? "null" : "undefined | null"
      return emit(budget, `(${some}) | ${none}`)
    }
    default:
      return undefined
  }
}

interface Wrapper {
  readonly module: TsirModule
  readonly fn: TsirFunction
  /** Those of the source, and whether the function has an object besides (`l:self`). */
  readonly params: TsirFunction["params"]
  readonly ofObject: boolean
  readonly annotation: SpecAnnotationLine
  readonly name: string
  /** Offsets of the wrapper and of its expression in the synthetic file. */
  readonly start: number
  readonly end: number
  readonly exprStart: number
}

/** `value` with the spans of the synthetic file at their places in the annotation. A type holds none, so it stays the one object it is (T-P6-649). */
function relocate(value: unknown, synthetic: string, wrapper: Wrapper): unknown {
  if (Array.isArray(value)) return value.map((item) => relocate(item, synthetic, wrapper))
  if (value === null || typeof value !== "object" || isShareable(value as Record<string, unknown>)) return value
  const out: Record<string, unknown> = {}
  for (const [key, field] of Object.entries(value as Record<string, unknown>)) {
    if (key === "span" && field !== null && typeof field === "object" && (field as SourceSpan).file === synthetic) {
      const span = field as SourceSpan
      const a = wrapper.annotation
      const clamp = (n: number): number => Math.min(a.exprEnd, Math.max(a.exprStart, a.exprStart + (n - wrapper.exprStart)))
      const start = clamp(span.start)
      out[key] = { file: wrapper.module.path, start, end: Math.max(start, clamp(span.end)), line: a.line, column: start - a.lineStart + 1 }
    } else {
      out[key] = relocate(field, synthetic, wrapper)
    }
  }
  return out
}

/** What the wrapper `w` declares: the expression it returns and the names of its parameters (`__result`, then the annotated
 * function's, in order). `absent`: no statement starts where it does. `open`: the one that does is not the wrapper as it was
 * written, for the text of the annotation closes it, or reaches out of it. Located by position, not by name (front hygiene: no
 * identifier-text comparison). */
function wrapperOf(sf: SourceFile, w: Wrapper): { readonly expression: Node; readonly parameterNames: readonly Node[] } | "absent" | "open" {
  const statement = (sf as unknown as { readonly statements: readonly Node[] }).statements.find((each) => each.getStart(sf) === w.start)
  if (statement === undefined) return "absent"
  const { body, parameters = [] } = statement as unknown as { readonly body?: { readonly statements: readonly Node[] }; readonly parameters?: readonly { readonly name: Node }[] }
  // The wrapper's text ends with "}" and a line end.
  const only = body?.statements.length === 1 && statement.end === w.end - 1 ? body.statements[0]! : undefined
  let expression = only?.kind === SyntaxKind.ReturnStatement ? (only as unknown as { readonly expression?: Node }).expression : undefined
  // The parentheses of the wrapper hold all that it returns, else the text closed them: `true) || (false`.
  if (expression?.kind !== SyntaxKind.ParenthesizedExpression) return "open"
  while (expression?.kind === SyntaxKind.ParenthesizedExpression) expression = (expression as unknown as { readonly expression: Node }).expression
  return expression === undefined ? "open" : { expression, parameterNames: parameters.map((p) => p.name) }
}

/** Attach the `//@` specs of every annotated function of an extracted
 * program (one extra project pass when any annotation exists). Returns the
 * input unchanged when the program carries no annotation. The pass itself is
 * synchronous; the promise settles once the pass's signal listener is
 * released (T-PS-18: see the lifetime notes below), so a host that awaits it
 * has its own signal dispositions back when it resumes. `types` is that option of the
 * project as TypeScript reads it; without it, what the project's own tsconfig says holds. */
export async function attachSpecAnnotations(
  result: ExtractResult,
  annotations: Annotations,
  tsconfigPath: string,
  repoRoot: string,
  registry: LibraryRegistry,
  types?: readonly string[],
  /** Gets the functions with a `requires` in the source that the TSIR does not have (T-P6-678), and what it is called. */
  unreadRequires: Map<DeclId, string> = new Map(),
): Promise<ExtractResult> {
  const root = resolve(repoRoot)
  const diagnostics: Diagnostic[] = []
  const annotated: { module: TsirModule; fn: TsirFunction; params: TsirFunction["params"]; ofObject: boolean; lines: readonly SpecAnnotationLine[]; span: SourceSpan }[] = []
  const declOf = declarationsOf(result.program.modules)
  for (const module of result.program.modules) {
    const blocks = annotations.get(module.path) ?? []
    for (const block of blocks) {
      if (block.documented !== undefined) {
        if (documentedAt(module, block, block.documented, blocks, declOf) !== undefined) diagnostics.push(documentedDiagnostic(block.span, block.documented))
        continue
      }
      pushAll(diagnostics, block.malformed)
      const fn = annotatedFunction(module, block)
      if (fn === undefined) {
        diagnostics.push(specDiagnostic(
          "TSL-E261",
          notAttached(module, block),
          block.span,
          "Put the `//@` lines directly above the function they specify, and make sure that function extracts.",
        ))
        continue
      }
      if (block.malformed.length > 0 || block.lines.length === 0) continue
      if (fn.params.some((p) => p.name === RESULT_NAME)) {
        diagnostics.push(specDiagnostic(
          "TSL-E263",
          `Spec annotation on \`${fn.name}\`, whose parameter is named \`__result\`: the name is reserved for the function's result in specs`,
          block.span,
          "Rename the parameter.",
        ))
        continue
      }
      // The front end gives such a parameter an id of its own (`l:by'`, T-P6-19, T-P6-45); the body binds the names of the source from it.
      const params = ownParams(fn, block.place)
      const rebound = params.findIndex((p) => p.id.includes("'"))
      if (rebound !== -1) {
        diagnostics.push(specDiagnostic(
          "TSL-E262",
          `Spec annotation on \`${fn.name}\`: parameter ${String(rebound + 1)} has a default value or is a pattern, and a function with such a parameter takes no \`requires\` or \`ensures\``,
          block.span,
          "Take the parameter under one name without a default value, and give the default or take it apart in the body.",
        ))
        continue
      }
      annotated.push({ module, fn, params, ofObject: block.place.ofObject, lines: block.lines, span: block.span })
    }
  }
  if (annotated.length === 0 && diagnostics.length === 0) {
    noteUnread(result.program.modules, annotations, unreadRequires)
    return result
  }

  const specs = new Map<TsirFunction, { requires: TsirExpr[]; ensures: TsirExpr[]; failed: boolean }>()
  const assumptionsByFn = new Map<TsirFunction, Assumption[]>()
  if (annotated.length > 0) {
    const wrappers: Wrapper[] = []
    let content = ""
    const tables = new Map<TsirModule, ReadonlyMap<string, TsirTypeDecl>>()
    for (const entry of annotated) {
      specs.set(entry.fn, { requires: [], ensures: [], failed: false })
      // The declarations of a module by id, built once for all of its annotated functions.
      let types = tables.get(entry.module)
      if (types === undefined) tables.set(entry.module, (types = wrapperDeclarations(entry.module)))
      const resultType = renderWrapperType(entry.fn.result, entry.module, types) ?? "unknown"
      const params = [`${RESULT_NAME}: ${resultType}`, ...entry.params.map((p) => `${p.name}: ${renderWrapperType(p.type, entry.module, types) ?? "unknown"}`)]
      for (const annotation of entry.lines) {
        const name = `__tsl_spec_${wrappers.length}`
        const start = content.length
        const head = `export function ${name}(${params.join(", ")}): boolean {\n  return (\n`
        const exprStart = start + head.length
        content += `${head}${annotation.expression}\n  )\n}\n`
        wrappers.push({ module: entry.module, fn: entry.fn, params: entry.params, ofObject: entry.ofObject, annotation, name, start, end: content.length, exprStart })
      }
    }
    const userConfig = resolve(root, tsconfigPath)
    await withSpecDir(root, (dir) => {
      // The spec project's root is the filesystem root, the one directory that
      // holds both the scratch directory and the user's declaration files.
      const projectRoot = resolve(dir, "/")
      let synthetic = ""
      const fail = (fn: TsirFunction): void => {
        const entry = specs.get(fn)
        if (entry !== undefined) entry.failed = true
      }
      const annotationSpan = (w: Wrapper): SourceSpan =>
        lineSpan(w.module.path, w.annotation.line, w.annotation.lineStart, w.annotation.exprStart, w.annotation.exprEnd)
      const broken = new Set<Wrapper>()
      const notRead = (w: Wrapper, why: string): void => {
        broken.add(w)
        fail(w.fn)
        diagnostics.push(specDiagnostic("TSL-E262", `Spec annotation of \`${w.fn.name}\` could not be checked: ${why}`, annotationSpan(w), "Repair the other annotation, then re-run."))
      }
      const reported = (errors: readonly ProjectError[]): void => {
        for (const error of errors) {
          const owner = error.span.file === synthetic ? wrappers.find((w) => error.span.start >= w.start && error.span.start < w.end) : undefined
          const tsCode = (error as { typescriptCode?: number }).typescriptCode
          const detail = error.message.replace(/^Ill-typed file: /, "")
          if (owner === undefined) {
            for (const w of wrappers) {
              if (broken.has(w)) continue
              broken.add(w)
              fail(w.fn)
              diagnostics.push(specDiagnostic("TSL-E262", `Spec annotation of \`${w.fn.name}\` could not be checked: the spec project reported ${detail}`, annotationSpan(w), "Fix the project configuration error, then re-run."))
            }
            continue
          }
          if (broken.has(owner)) continue
          broken.add(owner)
          fail(owner.fn)
          if (error.code === "TSL-E006") {
            diagnostics.push(specDiagnostic("TSL-E262", `Spec annotation on \`${owner.fn.name}\` could not be checked: it nests deeper than ${MAX_SYNTAX_DEPTH} levels`, annotationSpan(owner), "Split the annotation: several `//@` lines of one function hold together."))
            continue
          }
          const syntactic = tsCode !== undefined && tsCode < 2000
          diagnostics.push(specDiagnostic(
            syntactic ? "TSL-E260" : "TSL-E262",
            syntactic
              ? `Malformed spec annotation on \`${owner.fn.name}\`: \`${owner.annotation.expression}\` does not parse as an expression (${detail})`
              : `Spec annotation on \`${owner.fn.name}\` does not type-check: \`${owner.annotation.expression}\` (${detail})`,
            annotationSpan(owner),
            "A spec is a Boolean TypeScript expression over `__result` and the function's parameters.",
          ))
        }
      }
      // Whatever is thrown in here is no fault of an annotation, and goes through (T-P6-578): what an annotation can be at fault
      // for is told apart below, each with its diagnostic.
      const projectDir = linkNodeModules(dir, dirname(userConfig))
      const syntheticPath = join(projectDir, "specs.ts")
      synthetic = syntheticPath.slice(projectRoot.length).replaceAll("\\", "/")
      writeFileSync(syntheticPath, content)
      // Nothing is emitted, so what only says how to emit is switched off: some of it is an error beside `declaration: false`.
      const quiet = { noEmit: true, noUnusedLocals: false, noUnusedParameters: false, composite: false, incremental: false, tsBuildInfoFile: null, declaration: false, declarationMap: false, declarationDir: null, emitDeclarationOnly: false, isolatedDeclarations: false, mapRoot: null }
      // An entry of `types` that is a path starts at the folder of the tsconfig, and that is another one here (T-P6-578).
      const typeEntries = types?.map((entry) => (/^\.\.?(?:[\\/]|$)/.test(entry) ? resolve(dirname(userConfig), entry) : entry))
      // An ES module whatever the user's package says: the wrappers are
      // `export`ed, and a CommonJS file may not do that under a node module
      // kind with `verbatimModuleSyntax`.
      writeFileSync(join(projectDir, "package.json"), `${JSON.stringify({ type: "module" })}\n`)
      writeFileSync(join(projectDir, "tsconfig.json"), `${JSON.stringify({
        extends: userConfig,
        compilerOptions: { ...quiet, ...(typeEntries === undefined ? {} : { types: typeEntries }), rootDir: "." },
        files: ["specs.ts"],
        include: [],
      }, null, 2)}\n`)
      try {
        withProject({ repoRoot: projectRoot, tsconfig: join(projectDir, "tsconfig.json") }, (project) => {
          const sf = project.sourceFiles.find((file) => file.fileName.replaceAll("\\", "/").endsWith(`${synthetic}`))
          if (sf === undefined) bug("the synthetic spec file was not loaded")
          reported(project.errors)
          const types = createTypeMapContext({ adapter: project.adapter, sourceFile: sf, sourceFiles: project.sourceFiles, repoRoot: projectRoot })
          collectTypeDecls(types, [sf])
          for (const w of wrappers) {
            if (broken.has(w)) continue
            const own = wrapperOf(sf, w)
            if (own === "absent") {
              notRead(w, "the text of another annotation reaches over it")
              continue
            }
            if (own === "open") {
              fail(w.fn)
              diagnostics.push(specDiagnostic("TSL-E260", `Malformed spec annotation on \`${w.fn.name}\`: \`${w.annotation.expression}\` is not one expression`, annotationSpan(w), "A spec is a Boolean TypeScript expression over `__result` and the function's parameters."))
              continue
            }
            const { expression: node, parameterNames } = own
            const assumptions: Assumption[] = []
            const ctx = makeLowerContext({
              adapter: project.adapter,
              program: project.program,
              sf,
              sourceFiles: project.sourceFiles,
              repoRoot: projectRoot,
              declIds: new Set(),
              diagnostics: [],
              assumptions,
              registry,
              types,
            })
            const { params } = w
            // The wrapper's parameters are the spec's bindings, bound by the
            // checker's symbol like any local (T-P0-54): `__result`, then the
            // function's parameters, under the ids the function body uses.
            if (parameterNames.length !== params.length + 1) bug(`spec wrapper ${w.name} has ${parameterNames.length} parameters, expected ${params.length + 1}`)
            const lowered = checkerPanicRefused(types, () => withLocalScope(ctx, () => {
              if (w.ofObject) reserveLocalId(ctx, SELF_ID)
              parameterNames.forEach((nameNode, i) => {
                const param = i === 0 ? undefined : params[i - 1]!
                const expected = param === undefined ? RESULT_LOCAL : param.id
                const id = bindLocal(ctx, nameNode, param === undefined ? RESULT_NAME : param.name)
                if (id !== expected) bug(`spec wrapper ${w.name} binds ${id}, the function's parameter is ${expected}`)
              })
              return lowerSpecExpression(ctx, node)
            }))
            if ("refusal" in lowered) {
              fail(w.fn)
              diagnostics.push(specDiagnostic(
                "TSL-E262",
                `Spec annotation on \`${w.fn.name}\` is refused: \`${w.annotation.expression}\` — ${lowered.refusal.code}: ${lowered.refusal.message}`,
                annotationSpan(w),
                "Specs are side-effect-free expressions in the verified subset: no calls.",
              ))
              continue
            }
            const index = wrappers.filter((x) => x.fn === w.fn && x.annotation.kind === w.annotation.kind).indexOf(w)
            const prefix = `a:spec.${w.fn.name}.${w.annotation.kind}${index}.`
            const renamed = new Map(assumptions.map((a) => [a.id, `${prefix}${a.id.slice(2)}`]))
            let expr = relocate(lowered.expr, synthetic, w) as TsirExpr
            expr = renameAssumptions(expr, renamed) as TsirExpr
            if (mentionsText(expr, synthetic)) {
              fail(w.fn)
              diagnostics.push(specDiagnostic("TSL-E262", `Spec annotation on \`${w.fn.name}\` refers to a type only the spec wrapper declares: \`${w.annotation.expression}\``, annotationSpan(w), "Restrict specs to numbers, strings, booleans, literals and arrays of them."))
              continue
            }
            const fnAssumptions = assumptionsByFn.get(w.fn) ?? []
            for (const a of assumptions) fnAssumptions.push(relocate({ ...a, id: renamed.get(a.id)! }, synthetic, w) as Assumption)
            assumptionsByFn.set(w.fn, fnAssumptions)
            specs.get(w.fn)![w.annotation.kind].push(expr)
          }
        })
      } catch (error) {
        // The project is refused as a whole: for its configuration, or for one annotation; then none of the others was looked at.
        if (!(error instanceof ProjectRefusal)) throw error
        reported([error.refusal])
        for (const w of wrappers) if (!broken.has(w)) notRead(w, "another annotation of the program stopped the reading of all")
      }
    })
  }

  const modules = result.program.modules.map((module) => {
    const attached = (fn: TsirFunction): boolean => specs.get(fn)?.failed === false
    const touched = module.functions.some((fn) => specs.has(fn))
    if (!touched) return module
    return {
      ...module,
      functions: module.functions.map((fn) => {
        const entry = specs.get(fn)
        if (entry === undefined || !attached(fn)) return fn
        return { ...fn, specs: { requires: entry.requires, ensures: entry.ensures } }
      }),
      // The assumptions a spec's lowering recorded belong to the module only
      // when that function's specs are attached.
      assumptions: [...module.assumptions, ...module.functions.filter(attached).flatMap((fn) => assumptionsByFn.get(fn) ?? [])],
    }
  })
  const { contentHash: _previous, ...rest } = result.program
  noteUnread(modules, annotations, unreadRequires)
  return {
    ...result,
    program: withContentHash({ ...rest, modules, diagnostics: [...result.program.diagnostics, ...diagnostics] }),
  }
}

const UNREAD_ANNOTATION = "`//@ requires`"

/** Notes each function of which nobody knows which inputs its author allows, with what says so: an annotation before a comment. */
function noteUnread(modules: readonly TsirModule[], annotations: Annotations, unreadRequires: Map<DeclId, string>): void {
  const declOf = declarationsOf(modules)
  for (const module of modules) {
    const blocks = annotations.get(module.path) ?? []
    for (const block of blocks) {
      if (!mayRequire(block)) continue
      if (block.documented !== undefined) {
        const said = `comment \`${quoted(block.documented)}\` on line ${String(block.span.line)}`
        for (const fn of documentedAt(module, block, block.documented, blocks, declOf) ?? []) if (!unreadRequires.has(fn.id)) unreadRequires.set(fn.id, said)
        continue
      }
      const reader = annotatedFunction(module, block)
      // Another block of the function can be read where this one is not.
      for (const fn of reader === undefined ? functionsAt(module, block) : [reader]) if (reader === undefined || fn.specs === null) unreadRequires.set(fn.id, UNREAD_ANNOTATION)
    }
  }
}

// --- the synthetic spec directory's lifetime (T-PS-13, T-PS-18, T-PS-22) -----
//
// The directory lives under os.tmpdir(), never in the user's root (T-TRK-15):
// a walker of the root (a test, a watcher, a concurrent extraction) must not
// see it come and go. TypeScript resolves `compilerOptions.types`, and the
// automatic `@types` inclusion, from the directory of the project it opens
// and that directory's ancestors, so from a bare temp directory a user
// tsconfig with `"types": ["node"]` fails with TS2688 and every spec is
// refused. `linkNodeModules` therefore gives the spec project the user's
// lookup chain as symlinks to `node_modules`: one nested directory per
// ancestor of the user's tsconfig, the nearest innermost, beside specs.ts.
// (Not `typeRoots`: it would replace the user's own, and it does not reach a
// package outside `@types`, such as `vitest/globals`.)
//
// The directory's removal does not depend on `finally` alone, which never
// runs when Node dies of a signal's default action:
//
// - Signals (SIGINT, SIGTERM, SIGHUP; main thread only). While a pass runs,
//   one listener per signal is installed. Installing it makes Node defer the
//   signal to the event loop, so the synchronous pass finishes (or fails, if
//   the terminal's signal also stopped the checker process) and removes its
//   directory; the listener then removes any directory still live and, when
//   it is the process's only listener for that signal, uninstalls itself and
//   re-raises the signal, so the process ends exactly as the default action
//   would (killed by that signal). When the host has its own listener, the
//   host decides and nothing is re-raised.
//   The listener is released when the pass is over (T-PS-18), also when the
//   pass throws, but not at the instant it returns: the pass is synchronous,
//   so a signal that arrived during it is still undelivered then, and
//   removing the last listener would drop it (Node discards a caught signal
//   whose listener is gone). Node delivers a caught signal when a poll phase
//   of its event loop reads it; a poll phase starts and completes between an
//   immediate queued now and one queued from that immediate (immediates
//   queued while immediates run wait for the next loop iteration, whose poll
//   phase precedes its check phase). So the release happens in that second
//   immediate: every signal caught during the pass has reached the listener
//   by then. `attachSpecAnnotations` settles only after the release, so a
//   host that awaits it resumes with its own signal dispositions — without a
//   listener of its own, a signal kills it at once, even in synchronous code.
//   Passes are counted (concurrent extractions in one process): the listener
//   goes when the last pass's release is done. The only signal Node can still
//   drop is one that lands between the release's poll phase and the removal
//   itself, in the same loop turn — inherent to removing a Node signal
//   listener, and the reason the release waits for no more than that.
// - SIGKILL and crashes cannot be caught. A directory's name records its
//   owner — `.ts-lean-specs-<host>-<pid>-<thread>-XXXXXX` (<host>: the full
//   SHA-256, 64 hex digits, of the hostname and, where the OS exposes it
//   (`/proc/self/ns/pid`), the pid namespace: a truncated tag would let two
//   hosts sharing a filesystem collide and judge each other's live pids dead,
//   and two containers with one hostname but separate pid namespaces see
//   each other's live pids as dead — reviewer amendment,
//   claude-reviewer-ps18) — so the owner is known
//   from the syscall that creates the directory on: there is no instant at
//   which a SIGKILL leaves a directory whose owner is unknown (T-PS-22: the
//   owner used to be written to `owner.json` right after `mkdtemp`, and a
//   SIGKILL between the two left an ownerless directory that the sweep keeps
//   for a minute). Every pass first removes the spec directories of the temp
//   directory, and those an earlier version left in the root, whose owner is
//   provably gone, touching nothing else: only directories (not symlinks)
//   named like a spec directory that hold nothing but what the pass writes.
//   An owner is gone when it is this very thread (the pass is synchronous, so
//   a directory of this thread that is not live was left by an earlier pass or
//   by an earlier process with a reused pid) or a process of this host that no
//   longer exists. Another thread of this
//   process (worker_threads, e.g. a test runner's pool) and another host (a
//   shared filesystem) cannot be judged, so their directories are kept.
// - Directories of the earlier layout (`.ts-lean-specs-XXXXXX` with an
//   `owner.json` holding host, pid and thread) are judged by the same rule
//   from their owner file; without an owner file only an EMPTY one older than
//   a minute is removed (a pass killed between mkdtemp and its owner write;
//   a non-empty ownerless directory is not one a pass left — reviewer
//   amendment, omp-reviewer-2).

const SPEC_DIR_PREFIX = ".ts-lean-specs-"
const SPEC_DIR_NAME = /^\.ts-lean-specs-([0-9a-f]{64})-([1-9][0-9]{0,9})-(0|[1-9][0-9]{0,9})-[A-Za-z0-9]{6}$/
const SPEC_DIR_FILES: ReadonlySet<string> = new Set(["specs.ts", "tsconfig.json", "package.json"])
/** The nested directory of one more link in the `node_modules` chain. */
const SPEC_NESTED_DIR = "nested"
const LEGACY_SPEC_DIR_NAME = /^\.ts-lean-specs-[A-Za-z0-9]{6}$/
const LEGACY_OWNER_FILE = "owner.json"
const LEGACY_SPEC_DIR_FILES: ReadonlySet<string> = new Set([...SPEC_DIR_FILES, LEGACY_OWNER_FILE])
const OWNERLESS_STALE_MS = 60_000
const CLEANUP_SIGNALS = ["SIGINT", "SIGTERM", "SIGHUP"] as const

// The workspace typechecks against tiny Node stubs (no @types/node); the
// members this lifetime code needs are typed here, at their only use.
type CleanupSignal = (typeof CLEANUP_SIGNALS)[number]
interface NodeProcess {
  readonly pid: number
  on(signal: CleanupSignal, listener: (signal: CleanupSignal) => void): unknown
  removeListener(signal: CleanupSignal, listener: (signal: CleanupSignal) => void): unknown
  listenerCount(signal: CleanupSignal): number
  kill(pid: number, signal?: CleanupSignal | 0): boolean
}
const nodeProcess = (globalThis as unknown as { readonly process: NodeProcess }).process
const setImmediate = (globalThis as unknown as { setImmediate(callback: () => void): unknown }).setImmediate
interface NodeStat {
  isDirectory(): boolean
  isSymbolicLink(): boolean
  readonly mtimeMs: number
}
const nodeFs = fs as unknown as {
  lstatSync(path: string): NodeStat
  readlinkSync(path: string): string
  symlinkSync(target: string, path: string, type: "junction"): void
}
const { isMainThread, threadId } = workerThreads as unknown as { readonly isMainThread: boolean; readonly threadId: number }
const host = (os as unknown as { hostname(): string }).hostname()
/** The pid namespace (Linux), empty where the OS does not expose it. */
const pidNamespace = ((): string => {
  try {
    return nodeFs.readlinkSync("/proc/self/ns/pid")
  } catch {
    return ""
  }
})()
const hostTag = (crypto as unknown as { createHash(algorithm: "sha256"): { update(data: string): { digest(encoding: "hex"): string } } })
  .createHash("sha256").update(`${host}\0${pidNamespace}`).digest("hex")

const liveSpecDirs = new Set<string>()
/** Passes of this thread whose listener release is not done yet. */
let signalHolds = 0
let signalCleanupInstalled = false

function onCleanupSignal(signal: CleanupSignal): void {
  for (const dir of liveSpecDirs) rmSync(dir, { recursive: true, force: true })
  liveSpecDirs.clear()
  if (nodeProcess.listenerCount(signal) === 1) {
    uninstallSignalCleanup()
    nodeProcess.kill(nodeProcess.pid, signal)
  }
}

function uninstallSignalCleanup(): void {
  for (const signal of CLEANUP_SIGNALS) nodeProcess.removeListener(signal, onCleanupSignal)
  signalCleanupInstalled = false
}

function holdSignalCleanup(): void {
  // Signals are delivered to the main thread only.
  if (!isMainThread) return
  signalHolds += 1
  if (signalCleanupInstalled) return
  signalCleanupInstalled = true
  for (const signal of CLEANUP_SIGNALS) nodeProcess.on(signal, onCleanupSignal)
}

/** Release one hold once every signal caught so far has been delivered (two
 * immediates: a poll phase lies between them; see the lifetime notes). */
function releaseSignalCleanup(): Promise<void> {
  if (!isMainThread) return Promise.resolve()
  return new Promise((resolve) => {
    setImmediate(() => {
      setImmediate(() => {
        signalHolds -= 1
        if (signalHolds === 0 && signalCleanupInstalled) uninstallSignalCleanup()
        resolve()
      })
    })
  })
}

/** Run `body` with a fresh spec directory under os.tmpdir(): stale directories
 * there, and those an earlier version left in `root`, are swept first, the directory is removed when `body` ends (normally or
 * not), and the promise settles — rejecting with the error, if any — once
 * the signal listener is released. */
async function withSpecDir(root: string, body: (dir: string) => void): Promise<void> {
  holdSignalCleanup()
  let failure: { readonly error: unknown } | undefined
  try {
    for (const parent of new Set([tmpdir(), root])) sweepStaleSpecDirs(parent)
    const dir = createSpecDir()
    try {
      body(dir)
    } finally {
      removeSpecDir(dir)
    }
  } catch (error) {
    failure = { error }
  }
  await releaseSignalCleanup()
  if (failure !== undefined) throw failure.error
}

function createSpecDir(): string {
  // One syscall creates the directory under a name that records its owner.
  const dir = mkdtempSync(join(tmpdir(), `${SPEC_DIR_PREFIX}${hostTag}-${String(nodeProcess.pid)}-${String(threadId)}-`))
  liveSpecDirs.add(dir)
  return dir
}

/** Link the `node_modules` directory of `from` and of each of its ancestors
 * into `dir`, one per nesting level, nearest innermost, and return the
 * innermost directory: a project there resolves packages as one in `from`.
 * A link whose target does not exist resolves to nothing, like the target. */
function linkNodeModules(dir: string, from: string): string {
  const chain = [from]
  while (dirname(chain[0]!) !== chain[0]) chain.unshift(dirname(chain[0]!))
  let inner = dir
  chain.forEach((ancestor, i) => {
    if (i > 0) {
      inner = join(inner, SPEC_NESTED_DIR)
      mkdirSync(inner)
    }
    nodeFs.symlinkSync(join(ancestor, "node_modules"), join(inner, "node_modules"), "junction")
  })
  return inner
}

function removeSpecDir(dir: string): void {
  rmSync(dir, { recursive: true, force: true })
  liveSpecDirs.delete(dir)
}

function processAlive(pid: number): boolean {
  if (pid === nodeProcess.pid) return true
  try {
    nodeProcess.kill(pid, 0)
    return true
  } catch (error) {
    // EPERM: the process exists but belongs to someone else.
    return (error as { readonly code?: string }).code === "EPERM"
  }
}

/** Is the owner (this host's `pid`, thread `thread`) of a spec directory that
 * is not live in this thread gone? */
function ownerGone(pid: number, thread: number): boolean {
  return pid === nodeProcess.pid ? thread === threadId : !processAlive(pid)
}

/** Does `dir` hold nothing but `files` and the `node_modules` chain of
 * `linkNodeModules`? A real `node_modules` directory is not the pass's. */
function holdsOnlySpecFiles(dir: string, files: ReadonlySet<string>): boolean {
  return readdirSync(dir).every((name) => {
    if (files.has(name)) return true
    const path = join(dir, name)
    if (name === "node_modules") return nodeFs.lstatSync(path).isSymbolicLink()
    return name === SPEC_NESTED_DIR && nodeFs.lstatSync(path).isDirectory() && holdsOnlySpecFiles(path, files)
  })
}

/** Remove the spec directories an interrupted pass left directly under `parent`. */
export function sweepStaleSpecDirs(parent: string, now: number = Date.now()): readonly string[] {
  const removed: string[] = []
  let names: readonly string[]
  try {
    names = readdirSync(parent)
  } catch {
    return removed
  }
  for (const name of names) {
    const named = SPEC_DIR_NAME.exec(name)
    if (named === null && !LEGACY_SPEC_DIR_NAME.test(name)) continue
    const dir = join(parent, name)
    if (liveSpecDirs.has(dir)) continue
    try {
      // lstat: a symlink named like a spec directory is never followed.
      const stat = nodeFs.lstatSync(dir)
      if (!stat.isDirectory()) continue
      const files = readdirSync(dir)
      if (!holdsOnlySpecFiles(dir, named === null ? LEGACY_SPEC_DIR_FILES : SPEC_DIR_FILES)) continue
      let stale: boolean
      if (named !== null) {
        if (named[1] !== hostTag) continue
        stale = ownerGone(Number(named[2]), Number(named[3]))
      } else if (files.includes(LEGACY_OWNER_FILE)) {
        const owner = JSON.parse(readFileSync(join(dir, LEGACY_OWNER_FILE), "utf8")) as { host?: unknown; pid?: unknown; thread?: unknown }
        const { pid, thread } = owner
        if (owner.host !== host || typeof pid !== "number" || !Number.isInteger(pid) || pid <= 0 || typeof thread !== "number") continue
        stale = ownerGone(pid, thread)
      } else {
        stale = files.length === 0 && now - stat.mtimeMs > OWNERLESS_STALE_MS
      }
      if (!stale) continue
      rmSync(dir, { recursive: true, force: true })
      removed.push(name)
    } catch {
      // Unreadable or vanished meanwhile: not ours to judge.
    }
  }
  return removed
}

/** `value` with the new names of its assumptions. A type names none (see `relocate`). */
function renameAssumptions(value: unknown, renamed: ReadonlyMap<string, string>): unknown {
  if (Array.isArray(value)) return value.map((item) => renameAssumptions(item, renamed))
  if (value === null || typeof value !== "object" || isShareable(value as Record<string, unknown>)) return value
  const out: Record<string, unknown> = {}
  for (const [key, field] of Object.entries(value as Record<string, unknown>)) {
    out[key] = key === "assumption" && typeof field === "string" ? (renamed.get(field) ?? field) : renameAssumptions(field, renamed)
  }
  return out
}
