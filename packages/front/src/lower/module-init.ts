import { addReaching, idModule, idName, pushAll, settle, stronglyConnected } from "@ts-lean/tsir"
import type { DeclId, SourceSpan, TsirProgram } from "@ts-lean/tsir"
import { CheckerPanicError, certain, SyntaxKind, bindingKind } from "../tsapi.ts"
import type { CheckerAdapter, Node, Program, SourceFile, SymbolRef, TypeFact, TypeRef, VariableStatement } from "../tsapi.ts"
import { builtinAt } from "../builtin-at.ts"
import { movedToAConstructor } from "../compiler-options.ts"
import { declarationPackage, isEsDeclaration, isEsLibraryPath, resolveOrigin } from "../origin.ts"
import { spanOf } from "../span.ts"
import { builtinRefOfOrigin, builtinRow, catalogueRows } from "@ts-lean/tsir/builtins"
import type { BuiltinFacts, BuiltinRow } from "@ts-lean/tsir/builtins"
import type { DiagnosticCode } from "../diagnostics.ts"
import { regexSourceAt } from "./expr.ts"
import { handsOutLoader, HARMLESS_OF_COMMONJS, LOADING_MEMBERS, LOADING_MEMBERS_NOT_OF_PROGRAM, LOADING_MEMBERS_OF_TEST, ENGINE_OPTIONS, WRITABLE, isDebugger, isOfNode, mayNameDebugger, namesDebugger, OPENS_DEBUGGER, mayNameEngine, memberOfNode, moduleInside, type Taken } from "./node-modules.ts"
import { exportsUse, filesAskedFor, type ExportsPlace, type ExportsUse } from "./exports-object.ts"
import { earlyReads, filesThatNeverLoad, type EarlyRead, type LoadedProgram } from "./load-order.ts"
import type { WrongRequire } from "./required-modules.ts"
import { ShownValues } from "./shown-value.ts"
import { children, handedOn, hasModifier, isAssignmentTarget, isCalled, isDeclaredName, isFunctionLike, isModule, isWrapper, modifiersOf, outermost, placeOf, same, storedInto, strip, textOf, within } from "./syntax-shape.ts"
import { inertEvalCall } from "./written-names.ts"
import { isNominalBrand } from "../adapters/effect-brand.ts"
import { isMatcherFunction } from "../adapters/effect-match-place.ts"
import { readFunctionAt, type ReadFunction } from "../adapters/effect.ts"
import { KeyReads } from "./function-through-a-key.ts"
import { PackageTypes, comesFromPackage } from "./package-types.ts"
import { projectCode } from "./project-code.ts"
import { TextMakers } from "./text-makers.ts"
import type { TextPlaces } from "./text-makers.ts"
import { VisibleCalls } from "./visible-calls.ts"
import { DEFAULT_EXPORT } from "../types/names.ts"
import type { UnverifiedWriter, UnverifiedWriters, BelievedPlaces, GivenExports } from "../foreign-writes.ts"

/**
 * Module state that code the model does not run can change (T-P2-56, EL-COMP-005 §2.1).
 *
 * The model of a module is its extracted declarations: a constant is the value
 * its initializer computes, a function reads constants as those values. That
 * holds only if no OTHER code of the program writes the objects those
 * constants hold. Every piece of program code the model does not carry is such
 * code: a top-level statement that is not a declaration (`W.A = 5`,
 * `Object.defineProperty(G, …)`, `init()`, a loop), the initializer of a
 * declaration that is not extracted (`const z = bump(P)` with `bump` refused,
 * a `let`, a Layer), a class's static parts, a namespace body, `export default
 * <expr>`, the body of every refused function or class (anyone may call it), and
 * the field initializers of a class that has no `Class.constructor` (T-P6-150:
 * a derived class, or one with a field nothing gives a value; a client may
 * still construct it).
 *
 * The rule. For each such UNIT of unmodelled code, its reach is the set of
 * module-level declarations its code names, followed transitively through the
 * code of every declaration it names (a function it calls, a constant whose
 * value it uses, a class it constructs, a module it imports as a namespace or
 * dynamically). If the code of the reach writes anything (a property or element
 * assignment, `++`/`--`, `delete`, a built-in member that writes an operand (the catalogue's `writes`
 * fact), also through a computed key, a write to a
 * module-level binding) other than one level into an object it just allocated
 * in a local `const` (or `this` in a constructor whose base allocates) — never
 * a `new` that can return an existing object (`Proxy`, `Object`, a
 * constructor with `return`), nor an element of a container built from values
 * it did not allocate — every module-level declaration in the reach that holds state
 * (a non-primitive variable, a class, a non-`const` enum, a namespace, a
 * default-exported value) is TAINTED: refused `TSL-E244`, located at the
 * declaration, and every declaration of the program whose source names a
 * tainted one (a reader — through its code, or at compile time, as a
 * computed key does) is refused `TSL-E217`, transitively. `eval`, `with`,
 * the Function constructor by any route (`Function`, a `constructor` member,
 * the global object under a computed key) and a dynamic `import()`/`require`
 * of a computed specifier reach everything.
 *
 * What is trusted, as in extracted code: a package function does not itself
 * write a user value handed to it (the external-contract model, spec 007 §9,
 * `TSL-E309`), and the realm's built-ins are unmodified (spec 007 §10). It may
 * keep the value, give it back, and run a function of the program on it, so
 * code that hands it an object hands it to code nobody knows (T-P6-467).
 * Code outside the program (a client of its exports) is not program code.
 */

export interface ModuleInitRefusal {
  readonly decl: DeclId
  readonly code: DiagnosticCode
  readonly message: string
  readonly span?: SourceSpan
}

interface OutcomeView {
  readonly decl: string
  readonly status: "extracted" | "refused" | "reexport" | "typeOnly"
  readonly span?: SourceSpan
}

/** A module-level declaration: one variable declaration of a variable
 * statement, or any other top-level statement. */
interface Unit {
  readonly key: string
  readonly file: SourceFile
  readonly rel: string
  /** The top-level statement. */
  readonly statement: Node
  /** The node whose code the unit is: the variable declaration, or the statement. */
  readonly node: Node
  readonly name: string
}

/** What `importsLoader` reads of an import or an export. */
interface ImportOrExport {
  readonly isTypeOnly?: boolean
  readonly moduleSpecifier?: Node
  readonly moduleReference?: Node & { readonly expression?: Node }
  readonly importClause?: Node & { readonly isTypeOnly?: boolean; readonly phaseModifier?: SyntaxKind; readonly name?: Node; readonly namedBindings?: Node & { readonly elements?: readonly Node[] } }
  readonly exportClause?: Node & { readonly elements?: readonly Node[] }
}

/** What a write can change (T-P6-321): `any` object; a value of one built-in container (`Array`, `RegExp`, …: a member the ES
 * library declares writes only its receiver's own contents); `instance`, the object a method of a class runs on (`this.n = 1`);
 * or one module-level binding, by the key of its unit (`current = next` changes what the name holds, no object). */
type WriteKind = "any" | "instance" | `member:${string}` | `container:${string}` | `binding:${string}`

/** Which declarations code built at run time can name: `global` code (the Function constructor, an indirect `eval`, a module
 * imported by a computed name) sees what the modules export; a direct `eval` also sees the `scope` it stands in. What `node-modules.ts`
 * names sees `everywhere`: a session of the inspector reads the scopes of each function, exported or not. */
type Universal = false | "global" | "scope" | "everywhere"
/** The weakest first. */
const SEES: readonly Universal[] = ["global", "scope", "everywhere"]

/** What a unit of code reaches, and what that code can do. */
interface Reach {
  readonly units: ReadonlySet<string>
  readonly escapes: ReadonlySet<string>
  readonly writes: ReadonlySet<WriteKind>
  /** The first node of the reach that may build code at run time. */
  readonly universalAt: Node | undefined
  /** The modules in whose scope such code runs. */
  readonly scopes: ReadonlySet<string>
  /** The construction of a class, which is no unit of the reach, calls a function it does not show (`callsStranger`). */
  readonly stranger: boolean
  readonly prototypes: boolean
  readonly givesThis: boolean
}

interface Summary {
  readonly writes: Set<WriteKind>
  universal: Universal
  /** The first node that may build code at run time. */
  universalAt: Node | undefined
  /** The scan of the unit met a contained checker panic: what it names is unknown, so it is a reader of every tainted unit (T-CHK-13). */
  unreadable: boolean
  /** The code asks an object for its prototype, which leads from an instance to its class. */
  prototypes: boolean
  /** The code chooses the object a function runs on (`choosesThis`). */
  givesThis: boolean
  /** The code gets the exports of every CommonJS file by a name that the source shows: `module`, `require`, a loader, or an `eval` in its scope.
   * Code out of a text in the global scope has no such name, and the claims say that it writes none (`givenExports`). A `require` of a file
   * of the program finds only that file: `exports-object.ts` follows it. */
  findsExports: boolean
  /** Where the code may build code out of a text that runs in the global scope. */
  textAt: Node | undefined
  readonly refs: Set<string>
  /** Modules whose every declaration the code can reach (a namespace object
   * used as a value, a dynamic import, `export *`). */
  readonly modules: Set<string>
  /** The refs the code may hand to a write as an object: every use but a read
   * of a primitive out of it (T-P0-69, `inertUse`). */
  readonly escapes: Set<string>
}

/** The member NAMES of the catalogue's rows (`@ts-lean/tsir/builtins`): this analysis runs on the
 * syntax, before a call has an origin, so a member is judged by name alone, for every owner. */
const CATALOGUE_ROWS = catalogueRows()

/** Members that write an operand (the `writes` fact). Iterator and generator members advance or close
 * their receiver; their protocol names are listed (every other member of those owners returns a new
 * iterator, which is not a write the program can observe by name). */
export const MUTATING_NAMES: ReadonlySet<string> = new Set([
  ...CATALOGUE_ROWS.filter((row) => row.facts.writes !== null && row.ref.family !== "Iterator").map((row) => row.ref.member),
  "next",
  "return",
  "throw",
])

/** Built-in members whose result is a container nothing else references
 * (the catalogue's `result: fresh`, by name). */
export const FRESH_NAMES: ReadonlySet<string> = new Set(CATALOGUE_ROWS.filter((row) => row.facts.result.k === "fresh" && row.ref.placement !== "constructor").map((row) => row.ref.member))

/** Built-in members that read an element of their receiver (`result: part` of the receiver) and write nothing. */
export const ELEMENT_READS: ReadonlySet<string> = new Set(
  CATALOGUE_ROWS.filter((row) => row.facts.writes === null && row.facts.result.k === "part" && row.facts.result.operand === "receiver").map((row) => row.ref.member),
)

/** The built-in containers: the owners with a member that returns a live iterator over the receiver (`result: view`). */
const CONTAINER_OWNERS: ReadonlySet<string> = new Set(CATALOGUE_ROWS.filter((row) => row.facts.result.k === "view").map((row) => row.ref.owner))

/** Members of a built-in container that only read their receiver (a fresh container stays fresh under them; a callback they
 * call sees elements, whose own writes are counted where they are, and so does an element's `toString`). `writes: null` is
 * not enough: a member that returns the receiver itself (`valueOf`) gives the container a second name. An iterator over it
 * (`values`) or a new container (`flat`, `union`) gives out elements, and no write through one of those is taken as fresh
 * (`freshOwned`). A program class inherits some of these members (`toString`; the `Set` operations when it extends `Set`):
 * its objects are no fresh containers in the first place (`freshContainer`). */
export const CONTAINER_READS: ReadonlySet<string> = new Set(
  CATALOGUE_ROWS.filter((row) => CONTAINER_OWNERS.has(row.ref.owner) && row.ref.placement === "instance" && row.facts.writes === null && row.facts.result.k !== "operand").map((row) => row.ref.member),
)

/** The receivers whose static members write their first argument. */
export const STATIC_OWNERS: ReadonlySet<string> = new Set(CATALOGUE_ROWS.filter((row) => row.ref.placement === "static" && row.facts.writes?.operand === "arg0").map((row) => row.ref.owner))

/** What a write of an element, `xs[i] = v`, is called as a {@link WriteKind}. */
const AN_ELEMENT = "an element"

/** The members that the language reads of an object, whatever the source names (T-P6-468), and that no row of the catalogue is called:
 * to await or iterate it, as a match, a template or a property descriptor. `__proto__` changes every inherited member. */
export const READ_BY_THE_LANGUAGE: ReadonlySet<string> = new Set([
  "__proto__", "__lookupGetter__", "__lookupSetter__", "then", "next", "return", "throw", "done", "value", "index", "groups", "raw", "enumerable", "configurable", "writable",
])

/** The members that a class or an instance is read under although it declares none of that name: those of the language, and every member
 * of an instance that the catalogue has a row of. A class inherits those of `Function.prototype` and `Object.prototype`, and one put on it,
 * or on its prototype, hides the built-in that the model calls (`hasOwnProperty`). */
export const READ_UNDECLARED: ReadonlySet<string> = new Set([...READ_BY_THE_LANGUAGE, ...CATALOGUE_ROWS.filter((row) => row.ref.placement === "instance").map((row) => row.ref.member)])

/** The members that give the prototype of an object. (`constructor` builds code: `buildsCode`.) */
const PROTOTYPE_READS: ReadonlySet<string> = new Set(["__proto__", "getPrototypeOf"])

/** The members of `Symbol` that are symbols, and that nobody can replace. */
const WELL_KNOWN_SYMBOLS: ReadonlySet<string> = new Set(["asyncIterator", "hasInstance", "isConcatSpreadable", "iterator", "match", "matchAll", "replace", "search", "species", "split", "toPrimitive", "toStringTag", "unscopables"])


/** The owners whose writing members change what the receiver itself holds, and nothing else. Not the members of every object
 * (`Object.prototype`), and not those of a function, which run it. */
const CONTAINERS: ReadonlySet<string> = new Set(
  CATALOGUE_ROWS.filter(({ ref, facts }) => facts.writes?.operand === "receiver" && ref.owner !== "Object" && ref.owner !== "Function").map((row) => row.ref.owner),
)

/** What a member of each writer's name writes when the receiver is an object of the library: a function (`call`, `apply`,
 * `bind`) or a member of every object can write anything. An iterator changes nothing but its own place. */
const WRITERS_NAMED: ReadonlyMap<string, readonly WriteKind[]> = (() => {
  const out = new Map<string, WriteKind[]>()
  for (const { ref, facts } of CATALOGUE_ROWS) {
    if (facts.writes === null || ref.family === "Iterator") continue
    // `Object.assign` and its like write what they are given. `Atomics` writes numbers into a buffer, which is no constant.
    if (ref.placement !== "instance" && ref.owner !== "Object" && ref.owner !== "Reflect") continue
    out.set(ref.member, [...(out.get(ref.member) ?? []), ref.placement === "instance" && CONTAINERS.has(ref.owner) ? `container:${ref.owner}` : "any"])
  }
  return out
})()


/** The names of the members that give a function its `this`. */
const CHOOSERS_NAMED: ReadonlySet<string> = new Set(CATALOGUE_ROWS.filter((row) => row.facts.choosesThisAt !== null && row.ref.placement !== "constructor").map((row) => row.ref.member))

/** A member with one of these names gives back what it is read out of. */
const GIVES_ITSELF: ReadonlySet<string> = new Set(CATALOGUE_ROWS.filter(({ ref, facts }) => ref.placement === "instance" && facts.result.k === "operand" && facts.result.operand === "receiver").map((row) => row.ref.member))

const DESCRIBES_ALL: ReadonlySet<string> = new Set(["getOwnPropertyDescriptors"])
const DESCRIBES_ONE: ReadonlySet<string> = new Set(["getOwnPropertyDescriptor"])
const GETS: ReadonlySet<string> = new Set(["get"])
/** The members that the language or the library runs by their name: a conversion, a promise, an iterator, a descriptor, a handler of a proxy. */
const PROTOCOL: ReadonlySet<string> = new Set(["toJSON", "toString", "toLocaleString", "valueOf", "then", "next", "return", "throw", "get", "set", "exec", "constructor", "join", "toISOString", "has", "keys", ...Object.getOwnPropertyNames(Reflect)])
const NOTHING: readonly TypeFact[] = ["undefined", "null", "never"]

const PRIMITIVE: readonly TypeFact[] = ["stringLike", "numberLike", "bigintLike", "booleanLike", "enumLike", "esSymbolLike", "undefined", "null", "void", "never"]

/** A top-level statement under `declare` (or `declare module "x"` / `declare
 * global`): it has no run-time code and no value in the program. */
export function isAmbientStatement(statement: Node): boolean {
  if (hasModifier(statement, SyntaxKind.DeclareKeyword)) return true
  if (statement.kind === SyntaxKind.ModuleDeclaration) {
    const name = (statement as unknown as { readonly name?: Node }).name
    if (name !== undefined && (name.kind === SyntaxKind.StringLiteral || name.kind === SyntaxKind.GlobalKeyword)) return true
  }
  return false
}

/** Whether a namespace body holds run-time code (TypeScript emits nothing for
 * a namespace of types only). */
export function isInstantiatedNamespace(statement: Node): boolean {
  const body = (statement as unknown as { readonly body?: Node }).body
  if (body === undefined) return false
  if (body.kind === SyntaxKind.ModuleDeclaration) return isInstantiatedNamespace(body)
  for (const inner of children(body)) {
    switch (inner.kind) {
      case SyntaxKind.InterfaceDeclaration:
      case SyntaxKind.TypeAliasDeclaration:
      case SyntaxKind.EmptyStatement:
        continue
      case SyntaxKind.ModuleDeclaration:
        if (isAmbientStatement(inner) || !isInstantiatedNamespace(inner)) continue
        return true
      case SyntaxKind.EnumDeclaration:
        if (hasModifier(inner, SyntaxKind.ConstKeyword) || hasModifier(inner, SyntaxKind.DeclareKeyword)) continue
        return true
      default:
        if (hasModifier(inner, SyntaxKind.DeclareKeyword)) continue
        return true
    }
  }
  return false
}

/** Whether a node is or holds a function or a class: code that can run after the statement has. */
function holdsFunction(node: Node): boolean {
  return isFunctionLike(node) || node.kind === SyntaxKind.ClassDeclaration || node.kind === SyntaxKind.ClassExpression || children(node).some(holdsFunction)
}

function relPath(repoRoot: string, fileName: string): string {
  const root = repoRoot.endsWith("/") ? repoRoot : `${repoRoot}/`
  return fileName.startsWith(root) ? fileName.slice(root.length) : fileName
}

/** Reads under a key nobody knows whose value goes on, in a program that visibly calls nothing out of data (T-P6-498). */
export interface KeyedReads {
  /** Every one of them. */
  readonly places: readonly SourceSpan[]
  /** The places that call a value the source does not show. */
  readonly calls: readonly SourceSpan[]
  /** The places of which the source does not show that they cannot give such a read the key "constructor", where there are such calls. */
  readonly keys: readonly SourceSpan[]
  /** The declarations that only these reads would refuse: a claim about one holds where none of them gives Function to a call. */
  readonly decls: ReadonlySet<string>
}
export interface ModuleInitVerdict {
  readonly refusals: readonly ModuleInitRefusal[]
  readonly reads: KeyedReads | undefined
}
interface KeyedRead {
  readonly unit: Unit
  readonly at: Node
}
/** Code that builds code: of `eval` or Function, or a read under a key and the place that calls a value out of data. */
interface Builder extends KeyedRead {
  readonly visible?: { readonly calls: readonly Node[]; readonly reads: number; readonly makers: readonly Node[] }
}

/** The constants that only carry a schema, and the calls in them that only keep what they are given. */
export interface Wiring {
  readonly decls: ReadonlySet<string>
  readonly keeps: (call: Node) => boolean
}
const NO_WIRING: Wiring = { decls: new Set(), keeps: () => false }

export interface ModuleInitInputs {
  readonly adapter: CheckerAdapter
  readonly program: Program
  readonly sourceFiles: readonly SourceFile[]
  readonly repoRoot: string
  /** The modules the extraction lowered (all of them, or the census's one). */
  readonly lowered: ReadonlySet<string>
  /** The outcomes when the unmodelled code was fixed (after lowering, the
   * thrown-type and ownership refusals). */
  readonly outcomes: readonly OutcomeView[]
  /** The constants that only carry a schema (`typeOnly`). The program does not hold them, and one of them can still end the loading (T-P6-802). */
  readonly wiring?: Wiring
  /** The names that a record type of the program can leave out. */
  readonly absent: ReadonlySet<string>
  /** Where the project puts code on a built-in object, if it does. */
  readonly foreign?: CodeOnBuiltIn | undefined
  /** Where the project writes to an object that Node loads modules with (T-P6-533). */
  readonly loading?: readonly Node[]
  /** What code that is not of the program loads of it, and which files can load what nobody sees, if that is taken as loaded (`load-order.ts`, T-P6-847). */
  readonly loadsBack?: LoadedProgram<Unit>["loadsBack"]
  readonly required?: LoadedProgram<Unit>["required"]
  readonly unseen?: ReadonlySet<string> | undefined
}

/** Code that the project puts on a built-in object (T-P6-490): it can get the built-in Function. */
export interface CodeOnBuiltIn {
  readonly at: readonly Node[]
  /** Does this node run such code, on what the node is used with? */
  readonly isRunBy: (node: Node) => boolean
}

/** The refusals the rule above makes: the tainted declarations (`TSL-E244`)
 * and their readers (`TSL-E217`), for every declaration the program holds or
 * the outcomes list as extracted. Deterministic (sorted by declaration id). */
export function moduleInitRefusals(inputs: ModuleInitInputs, present: ReadonlySet<string>): ModuleInitVerdict {
  return moduleInitJudgement(inputs, present)
}


interface UnmodelledCode {
  readonly unit: Unit
  /** `undefined`: nothing that it reaches holds state. */
  readonly reach: () => Reach | undefined
}

/** What the code that a unit reaches can do, without the list of its units: the lists of a chain of functions are as long as its square. */
interface Closure {
  /** The units that reach each other here. */
  readonly keys: readonly string[]
  readonly next: readonly Closure[]
  readonly writes: ReadonlySet<WriteKind>
  readonly prototypes: boolean
  readonly givesThis: boolean
  /** Some of the code builds code or uses a module as an object: what is reached then depends on the way there. */
  readonly isOpen: boolean
  /** Whether one of its units, or of those it leads to, holds state; `undefined`: not asked yet. */
  holds: boolean | undefined
}

/** The refusals, and the declarations that are kept only because the type of a value is believed (T-P6-560): by declaration, the places where a
 * function under a made-up type would hand the declaration to code that writes it, or build such code. */
export interface ModuleInitJudgement extends ModuleInitVerdict {
  readonly believed: ReadonlyMap<string, BelievedPlaces>
  /** The declarations that rest on a CommonJS file's exports which nothing is seen to write, though code that the source does not show could
   * (T-P6-609). */
  readonly given: ReadonlyMap<string, GivenExports>
  /** The places that run a text as code, or load a file by a name that the source does not show (T-P6-521). */
  readonly builds: readonly Node[]
}
export function moduleInitJudgement(inputs: ModuleInitInputs, present: ReadonlySet<string>): ModuleInitJudgement {
  const judgement = judgeState(inputs, present)
  const never = neverLoaded(inputs, present)
  return { ...judgement, refusals: [...judgement.refusals, ...never].sort((a, b) => a.decl.localeCompare(b.decl) || a.code.localeCompare(b.code)) }
}

/** The first place where code of the program makes code out of a text or hands out a module that is loaded, or what does either: it gets at every
 * function of a CommonJS file whose name it does not write (T-P6-640). */
export const loaderAt = (inputs: ModuleInitInputs): Node | undefined => new ModuleInitAnalysis(inputs).loaderAt()

/** The declarations of the files whose loading surely ends with an error (T-P6-640, T-P6-847): none of them has a value in Node, or can be called when it is over. */
function neverLoaded({ adapter, program, sourceFiles, repoRoot, loadsBack, required, wiring = NO_WIRING }: ModuleInitInputs, present: ReadonlySet<string>): readonly ModuleInitRefusal[] {
  const files = new Map(projectCode(sourceFiles).map((file) => [file.fileName.toLowerCase(), file] as const))
  const never = new Map([...filesThatNeverLoad({ adapter, options: program.getCompilerOptions(), files, unitsOf: () => [], unitOf: () => undefined, loadsBack, required })].map(([key, end]) => [relPath(repoRoot, files.get(key)!.fileName), end] as const))
  if (never.size === 0) return []
  return [...present, ...wiring.decls].flatMap((decl): readonly ModuleInitRefusal[] => {
    const end = never.get(idModule(decl) ?? "")
    if (end === undefined) return []
    const placeAt = (node: Node): string => {
      const { file, line, column } = spanOf(node, node.getSourceFile() as SourceFile, repoRoot)
      return `(${file}:${line}:${column})`
    }
    const where = placeAt(end.at)
    if (end.by !== undefined) return [{ decl: decl as DeclId, code: "TSL-E242", message: saidOf(end, where, end.other === undefined ? "" : typeof end.other === "string" ? `(${end.other})` : placeAt(end.other), `so ${idName(decl)} of ${idModule(decl)} is not what its text says`) }]
    const { name, isUnknown } = end
    if (isUnknown) return [{ decl: decl as DeclId, code: "TSL-E242", message: `the checker has no answer about the code at module level ${where}, so nobody can say whether ${idModule(decl)} ever loads and ${idName(decl)} is there` }]
    const what = name === undefined ? `the \`throw\` ${where}, which runs whenever the module is loaded,` : `\`${name}\` is read before it has its value ${where}, whichever module is loaded first. This`
    return [{ decl: decl as DeclId, code: "TSL-E242", message: `${what} always ends the loading of ${idModule(decl)}, so ${idName(decl)} is never there for anybody` }]
  })
}

/** Why what a `require` of an ES module gives is not what its text says, and what can be done. */
function saidOf({ by, name, isDeep }: WrongRequire, where: string, other: string, so: string): string {
  const asked = `\`require\` of the ES module ${JSON.stringify(name)} ${where}`
  if (isDeep === true) {
    const why = by === "waits" ? `an \`await\` runs while that module loads ${other}, and Node waits in no \`require\`` : `that module loads the ${other === "" ? "importing file" : `file that asks for it ${other}`}, and Node refuses such a cycle`
    return `the import of ${JSON.stringify(name)} ${where} can fail, for the code behind it asks by \`require\` for an ES module, and ${why}: where that line runs and nothing catches its error, the file never loads, ${so}. Load that package by an \`import()\` in a function, or take another release of it`
  }
  switch (by) {
    case "waits":
      return `${asked} always fails, for an \`await\` runs while that module loads ${other}, and Node waits in no \`require\`: the file never loads, ${so}. Ask for it with an \`import\` in an ES module`
    case "cycle":
      return `${asked} fails, for that module loads the importing file, and Node refuses such a cycle: the file never loads, ${so}. Make both files ES modules`
    case "module.exports":
      return `${asked} gives the value that it exports as "module.exports" ${other}, and none of its other exports, ${so}. Ask for it with an \`import\` in an ES module`
    case "perhaps module.exports":
      return `${asked} can give another value than its exports: it hands on all names of code that can be a CommonJS file ${other}, and in Node 23 and later "module.exports" is one of them, ${so}. Name what it hands on`
    case "__esModule":
      return `${asked} has no mark of an ES module, for it exports \`__esModule\` itself ${other}, so a default import and \`import * as\` get another value, ${so}. Export no such name`
  }
}

function judgeState(inputs: ModuleInitInputs, present: ReadonlySet<string>): ModuleInitJudgement {
  const analysis = new ModuleInitAnalysis(inputs)
  const { refusals, reads, underReads } = analysis.verdict(present)
  const refused = new Set(refusals.map(({ decl }) => decl))
  const conditional = new Set(underReads.map(({ decl }) => decl))
  // The same question without one belief: what it refuses more is what rests on it, and what it lets stand only under the condition of the reads.
  const restingOn = (without: Without): readonly DeclId[] => {
    const strict = new ModuleInitAnalysis(inputs, without, analysis).verdict(present)
    const more = [...strict.refusals, ...strict.underReads.filter(({ decl }) => !conditional.has(decl))].filter(({ decl }) => !refused.has(decl))
    // What has no place for an entry of its own, a class or the tag of a service, says it where it is named.
    const isNamed = more.some(({ decl, code }) => code === "TSL-E244" && !present.has(decl))
    return more.filter(({ decl, code }) => present.has(decl) && (isNamed || code === "TSL-E244")).map(({ decl }) => decl)
  }
  const members = analysis.believed()
  return {
    refusals,
    reads,
    believed: members === undefined ? new Map() : new Map(restingOn("types").map((decl) => [decl, members])),
    builds: analysis.builders(),
    given: analysis.restsOnExports() ? analysis.givenExports(new Set(restingOn("gifts")), present) : new Map(),
  }
}
/** What a second run does not believe: the type of a value, or that nothing writes the exports of a file whose object is given away. */
type Without = "types" | "gifts"

/** Every piece of code of the program that the model does not carry, that writes something (the `writes` of the rule above), and that
 * can run after the load: it holds a function or a class. One that names the module state it writes has tainted it, so what is
 * left is what somebody hands it: a parameter, by whatever name, closure or member it is written through. By file and line. `whole`:
 * every module was extracted; one that was not (the census extracts one alone) is not read, and says so. */
export function unverifiedWriters(inputs: ModuleInitInputs): UnverifiedWriters {
  return new ModuleInitAnalysis(inputs).writers()
}

/** One question of `freshOwned`: the names whose answer is not final yet, in the order they were met, each with its number, and the lowest number that
 * the answer under way rests on. */
interface FreshQuestion {
  readonly names: string[]
  readonly at: Map<string, number>
  lowest: number
}
const newQuestion = (): FreshQuestion => ({ names: [], at: new Map(), lowest: Infinity })

class ModuleInitAnalysis {
  private readonly adapter: CheckerAdapter
  private readonly program: Program
  private readonly repoRoot: string
  private readonly files = new Map<string, SourceFile>()
  private readonly unitsByFile = new Map<string, Unit[]>()
  private readonly unitByKey = new Map<string, Unit>()
  /** What `judgedOnce` found, and what `namesIn` listed. */
  private readonly fresh = new Map<string, boolean>()
  private readonly namesByScope = new Map<string, ReadonlyMap<string, readonly Node[]>>()
  private readonly summaries = new Map<string, Summary>()
  private readonly outcomesAt = new Map<string, OutcomeView[]>()
  private readonly lowered: ReadonlySet<string>
  private readonly absent: ReadonlySet<string>
  /** What the program opens but the standard library and imported packages: declaration files of the project too. */
  private readonly opened: readonly SourceFile[]
  private readonly givenByPackage = new Map<number, boolean>()
  private ownFiles: ReadonlySet<string> | undefined
  private readonly foreign: CodeOnBuiltIn | undefined
  private readonly loading: readonly Node[]
  private readonly outside: Pick<ModuleInitInputs, "loadsBack" | "unseen">

  private readonly believesNothing: boolean
  private readonly refusesGiven: boolean

  /** What the source shows about a value. Every rule that keeps a constant because of what a value is asks this, or {@link believe}. */
  readonly values: ShownValues

  private readonly wiring: Wiring

  constructor(inputs: ModuleInitInputs, without?: Without, first?: ModuleInitAnalysis) {
    this.wiring = inputs.wiring ?? NO_WIRING
    this.opened = inputs.sourceFiles
    this.values = first?.values ?? new ShownValues(inputs.adapter, inputs.program, inputs.sourceFiles)
    this.exports = first?.exports
    this.believesNothing = without === "types"
    this.refusesGiven = without === "gifts"
    this.adapter = inputs.adapter
    this.program = inputs.program
    this.repoRoot = inputs.repoRoot
    this.lowered = inputs.lowered
    this.absent = inputs.absent
    this.foreign = inputs.foreign
    this.loading = inputs.loading ?? []
    this.outside = { loadsBack: inputs.loadsBack, unseen: inputs.unseen }
    for (const file of projectCode(inputs.sourceFiles)) {
      this.files.set(file.fileName.toLowerCase(), file)
      const rel = relPath(this.repoRoot, file.fileName)
      const units: Unit[] = []
      for (const statement of children(file)) {
        if (statement.kind === 1 /* EndOfFileToken */) continue
        if (statement.kind === SyntaxKind.VariableStatement) {
          const list = (statement as VariableStatement).declarationList
          for (const declaration of list.declarations) {
            units.push(this.unit(file, rel, statement, declaration, textOf((declaration as unknown as { name: Node }).name) ?? "<binding>"))
          }
          continue
        }
        const name = textOf((statement as unknown as { readonly name?: Node }).name) ?? (statement.kind === SyntaxKind.ExportAssignment || hasModifier(statement, SyntaxKind.DefaultKeyword) ? DEFAULT_EXPORT : `top-level@${spanOf(statement, file, this.repoRoot).line}`)
        units.push(this.unit(file, rel, statement, statement, name))
      }
      this.unitsByFile.set(rel, units)
    }
    for (const outcome of inputs.outcomes) {
      if (outcome.span === undefined) continue
      const key = `${outcome.span.file}:${outcome.span.start}`
      const list = this.outcomesAt.get(key) ?? []
      list.push(outcome)
      this.outcomesAt.set(key, list)
    }
  }

  private unit(file: SourceFile, rel: string, statement: Node, node: Node, name: string): Unit {
    const unit: Unit = { key: `${rel}:${node.pos}:${node.end}`, file, rel, statement, node, name }
    this.unitByKey.set(unit.key, unit)
    return unit
  }

  /** Where a type was believed; `undefined`: nowhere. */
  believed(): BelievedPlaces | undefined {
    if (this.believes.size === 0 && !this.believesReach) return undefined
    return [...this.believes].map((at) => spanOf(at, at.getSourceFile() as SourceFile, this.repoRoot)).sort((a, b) => a.file.localeCompare(b.file) || a.start - b.start)
  }
  /** Where the program may build code out of a text that runs in the global scope; `verdict` finds it. */
  private builtAt: readonly Node[] = []
  private askingPackages: readonly Node[] | undefined
  private readonly buildersFound = new Set<Node>()
  /** Every place that builds code, or loads it by a name that nobody knows; `verdict` finds them. */
  builders(): readonly Node[] {
    return [...this.buildersFound]
  }
  /** Whether code that the source does not show could write the exports of a CommonJS file. */
  restsOnExports(): boolean {
    const { given, exported } = this.exportsUse()
    return given.size > 0 || (exported.size > 0 && this.builtAt.length > 0)
  }
  /** What each of `decls` rests on. */
  givenExports(decls: ReadonlySet<string>, present: ReadonlySet<string>): ReadonlyMap<string, GivenExports> {
    const { given, exported } = this.exportsUse()
    const inOrder = (places: Iterable<Node>): BelievedPlaces => [...new Set(places)].map((at) => this.placeOf(at)).sort((a, b) => a.file.localeCompare(b.file) || a.start - b.start)
    const builds = inOrder(this.builtAt)
    const found = new Map<string, GivenExports>()
    for (const unit of this.unitByKey.values()) {
      const own = this.declsOf(unit, present).filter((decl) => decls.has(decl))
      if (own.length === 0) continue
      const members = [...this.namedFrom(unit)].filter((key) => exported.has(key) && (builds.length > 0 || given.has(key))).sort()
      const places = inOrder(members.flatMap((key) => given.get(key)?.at ?? []))
      for (const decl of own) found.set(decl, { members: members.map((key) => `${this.unitByKey.get(key)!.name} (${this.unitByKey.get(key)!.rel})`), places, builds })
    }
    return found
  }
  /** The unit and all that it names, itself or through others. */
  private namedFrom(unit: Unit): ReadonlySet<string> {
    const seen = new Set([unit.key])
    for (const key of seen) {
      const summary = this.unitByKey.has(key) ? this.summary(this.unitByKey.get(key)!) : undefined
      for (const ref of summary?.refs ?? []) seen.add(ref)
    }
    return seen
  }
  private readonly believes = new Set<Node>()

  /** Whether the type of `node` says `says`, and that is believed. Every rule that lets a constant be, because of a type at a use, asks here
   * and nowhere else (T-P6-560). TypeScript checks no type at run time: a cast, a type predicate, an `any`, a declaration of the program or
   * of a package can make one up. So the second run, {@link believesNothing}, answers `false`, and what it refuses is kept with an entry
   * that names `node`. Two types are true without that:
   * - of a value that is no object by the way it is made ({@link ShownValues.isPrimitive});
   * - in a constant that the model carries, outside any function: what is carried has nothing that makes up a type. In a function the type of
   *   a parameter can be made up by whoever calls it, and code of the program that is refused can. */
  private believe(node: Node, says: (type: TypeRef) => boolean): boolean {
    const type = certain(() => this.adapter.typesAt([strip(node)]))[0]
    if (type === undefined || !says(type)) return false
    if (this.values.isPrimitive(node) || this.inModelledConstant(node)) return true
    if (this.believesNothing) return false
    this.believes.add(node)
    return true
  }

  private inModelledConstant(node: Node): boolean {
    for (let at: Node | undefined = node; at !== undefined; at = at.parent) if (isFunctionLike(at)) return false
    const unit = this.unitOf(node.getSourceFile() as SourceFile, node)
    return unit !== undefined && unit.node.kind === SyntaxKind.VariableDeclaration && this.unmodelledCode(unit) === undefined
  }

  /** A member that is the library's own function: by what the source shows, or by the type of what it is read from, and that is believed. */
  private runsLibrary(access: Node): boolean {
    if (!this.isBuiltin(access)) return false
    return this.values.libraryFunction(access) !== undefined || this.believe((access as unknown as { readonly expression: Node }).expression, () => true)
  }

  /** The call gives an object that the library makes for it. `split` gives whatever a `[Symbol.split]` of its argument gives, so that is a text
   * or an expression. */
  private givesNew(call: Node): boolean {
    const { expression, arguments: args } = call as unknown as { readonly expression: Node; readonly arguments: readonly Node[] }
    const callee = strip(expression)
    const member = callee.kind === SyntaxKind.PropertyAccessExpression ? textOf((callee as unknown as { readonly name: Node }).name) ?? "" : ""
    if (!FRESH_NAMES.has(member) || !this.runsLibrary(callee)) return false
    const [by] = args
    return member !== "split" || by === undefined || this.values.isPattern(by) || this.believe(by, (type) => this.isPrimitive(type))
  }

  writers(): UnverifiedWriters {
    const found: UnverifiedWriter[] = []
    for (const units of this.unitsByFile.values()) for (const unit of units) {
      if (!this.lowered.has(unit.rel)) continue
      if (this.unmodelledCode(unit) === undefined || !holdsFunction(unit.node)) continue
      // Code that builds code taints every constant, so none is left to have an entry.
      // The assignment of a name changes no object that the code is handed.
      if (![...this.summary(unit).writes].some((kind) => !kind.startsWith("binding:"))) continue
      const isNamed = unit.node.kind === SyntaxKind.FunctionDeclaration || unit.node.kind === SyntaxKind.VariableDeclaration || unit.node.kind === SyntaxKind.ClassDeclaration
      const refused = this.outcomesOf(unit).filter((o) => o.status === "refused").map((o) => idName(o.decl))
      found.push({
        names: !isNamed || unit.name === "<binding>" ? [] : unit.node.kind === SyntaxKind.ClassDeclaration && refused.length > 0 ? refused : [unit.name],
        file: unit.rel,
        line: spanOf(unit.node, unit.file, this.repoRoot).line,
      })
    }
    return { writers: found, whole: [...this.unitsByFile.keys()].every((rel) => this.lowered.has(rel)), handedTo: this.handedTo() }
  }

  // --- which code is unmodelled -------------------------------------------

  /** Which code of `unit` the model does not carry: all of it, only what `new`
   * runs of a class (T-P6-150), or `undefined` when the model carries all of
   * it (or the unit has none). */
  private unmodelledCode(unit: Unit): "all" | "construction" | undefined {
    const statement = unit.statement
    switch (statement.kind) {
      case SyntaxKind.ImportDeclaration:
      case SyntaxKind.ImportEqualsDeclaration:
      case SyntaxKind.ExportDeclaration:
      case SyntaxKind.InterfaceDeclaration:
      case SyntaxKind.TypeAliasDeclaration:
      case SyntaxKind.EmptyStatement:
      case SyntaxKind.NamespaceExportDeclaration:
        return undefined
      default:
        break
    }
    if (isAmbientStatement(statement)) return undefined
    if (statement.kind === SyntaxKind.ExpressionStatement && strip((statement as unknown as { expression: Node }).expression).kind === SyntaxKind.StringLiteral) return undefined
    if (statement.kind === SyntaxKind.ModuleDeclaration && !isInstantiatedNamespace(statement)) return undefined
    if (statement.kind === SyntaxKind.EnumDeclaration && hasModifier(statement, SyntaxKind.ConstKeyword)) return undefined
    if (this.fallen.has(unit.key)) return "all"
    if (this.lowered.has(unit.rel)) {
      if (statement.kind === SyntaxKind.VariableStatement) {
        // Its own outcome: the declaration's id, at the statement's span.
        const outcomes = this.outcomesOf(unit).filter((o) => o.decl === `v:${unit.rel}#${unit.name}` || o.decl.startsWith(`v:${unit.rel}#${unit.name}__`))
        if (outcomes.length > 0 && outcomes.every((o) => o.status === "extracted")) return undefined
        return "all"
      }
      const outcomes = this.outcomesOf(unit)
      if (outcomes.length === 0 || !outcomes.every((o) => o.status === "extracted" || o.status === "reexport")) return "all"
      // A class whose rows are all extracted and that has no row `Class.constructor`: its members are modelled, and no row
      // carries what `new` runs.
      return statement.kind === SyntaxKind.ClassDeclaration && !outcomes.some((o) => o.decl.endsWith(".constructor")) ? "construction" : undefined
    }
    // A module the extraction did not lower (the census lowers one): all its
    // code is scanned as unmodelled. A full extraction scans a function only
    // when it refuses it, and it refuses every function whose code writes
    // what this pass counts (TSL-E215, TSL-E313/E314): scanning them all
    // finds the same writers, where taking them as modelled missed one that
    // nothing calls (a client may).
    return "all"
  }

  /** The units that this analysis itself refuses. They were modelled in the belief that the state they read holds what its type says, so
   * their code counts from then on (T-P6-560). */
  private readonly fallen = new Set<string>()

  private outcomesOf(unit: Unit): OutcomeView[] {
    const start = unit.statement.getStart(unit.file)
    return this.outcomesAt.get(`${unit.rel}:${start}`) ?? []
  }

  // --- per-unit summaries -------------------------------------------------

  private summary(unit: Unit): Summary {
    return this.summarise(unit, unit.key, (out) => this.scan(unit.node, out, false))
  }

  /** The summary of the code the model carries, of a class without `Class.constructor` (T-P6-150): the class without the
   * code `new` runs. A member is no reader of state that only an initializer names. */
  private memberSummary(unit: Unit): Summary {
    const construction = constructionCode(unit.node)
    return this.summarise(unit, `${unit.key} members`, (out) => {
      for (const child of children(unit.node)) if (!construction.some((code) => same(code, child) || same(code.parent, child))) this.scan(child, out, false)
    })
  }

  private summarise(unit: Unit, key: string, read: (out: Summary) => void): Summary {
    const known = this.summaries.get(key)
    if (known !== undefined) return known
    const summary: Summary = { writes: new Set(), universal: false, universalAt: undefined, findsExports: false, textAt: undefined, unreadable: false, prototypes: false, givesThis: false, refs: new Set(), modules: new Set(), escapes: new Set() }
    this.summaries.set(key, summary)
    try {
      read(summary)
    } catch (error) {
      // A contained checker panic while reading the unit's code (a symbol it names, a type it uses): what the code reaches and
      // writes is unknown, so the sound reading is the widest one, `writes` and `universal` (the rule above for `eval`), never
      // "nothing there". The analysis goes on: before, the throw ended the extraction of every module (T-CHK-13, C09.37).
      if (!(error instanceof CheckerPanicError)) throw error
      summary.writes.add("any")
      summary.universal = "scope"
      summary.findsExports = true
      summary.unreadable = true
    }
    summary.refs.delete(unit.key)
    return summary
  }

  private scan(node: Node, out: Summary, inConstructor: boolean): void {
    const kind = node.kind
    if (kind >= SyntaxKind.FirstTypeNode && kind <= SyntaxKind.LastTypeNode) return
    if (kind === SyntaxKind.InterfaceDeclaration || kind === SyntaxKind.TypeAliasDeclaration) return
    if (kind === SyntaxKind.HeritageClause && (node as unknown as { token: SyntaxKind }).token === SyntaxKind.ImplementsKeyword) return
    // `this` of a constructor is the object it is allocating.
    const constructorBody = kind === SyntaxKind.Constructor ? this.thisIsFresh(node) : isFunctionLike(node) && kind !== SyntaxKind.ArrowFunction ? false : inConstructor
    switch (kind) {
      case SyntaxKind.Identifier:
        this.reference(node, out)
        break
      case SyntaxKind.ThisKeyword: {
        // `this` in a static member is the class.
        const owner = staticThis(node)
        const unit = owner === undefined || this.inertOrPanic(node) ? undefined : this.unitOf(node.getSourceFile() as SourceFile, owner)
        if (unit !== undefined) out.escapes.add(unit.key)
        break
      }
      case SyntaxKind.ShorthandPropertyAssignment: {
        const symbol = certain(() => this.adapter.shorthandValueSymbol(node))
        if (symbol !== undefined) this.symbolReference(symbol, out)
        break
      }
      case SyntaxKind.PropertyAccessExpression: {
        const view = node as unknown as { readonly expression: Node; readonly name: Node }
        const base = strip(view.expression)
        this.memberNamed(textOf(view.name) ?? "", node, base, out)
        if (MUTATING_NAMES.has(textOf(view.name) ?? "") && !this.freshCall(node, inConstructor) && !this.lastIndexFreeCall(node)) this.memberWrite(node, view.name, out)
        if (base.kind === SyntaxKind.Identifier && this.isNamespace(base)) {
          // `ns.name`: the one export it names.
          const symbol = certain(() => this.adapter.symbolAt(view.name))
          if (symbol !== undefined) this.symbolReference(symbol, out)
          else this.reference(base, out)
          return
        }
        this.scan(view.expression, out, constructorBody)
        return
      }
      case SyntaxKind.ElementAccessExpression: {
        const argument = (node as unknown as { readonly argumentExpression?: Node }).argumentExpression
        if (argument !== undefined && !storedInto(node)) this.keyedRead(node, strip(argument), out)
        const base = strip((node as unknown as { readonly expression: Node }).expression)
        if (base.kind === SyntaxKind.Identifier && this.isNamespace(base)) this.moduleReference(base, out)
        break
      }
      case SyntaxKind.BindingElement: {
        // `const { assign } = Object`: a mutating member taken as a value.
        const view = node as unknown as { readonly propertyName?: Node; readonly name?: Node }
        this.memberTaken(view.propertyName ?? view.name, node, out)
        break
      }
      case SyntaxKind.ObjectLiteralExpression: {
        // `({ assign: p } = Object)`, also inside another pattern and at the head of a `for`: the same, by an assignment (T-P6-449).
        if (isAssignmentTarget(node)) for (const property of children(node)) this.memberTaken((property as unknown as { readonly name?: Node }).name, property, out)
        break
      }
      case SyntaxKind.BinaryExpression: {
        const view = node as unknown as { readonly left: Node; readonly operatorToken: Node }
        const op = view.operatorToken.kind
        if (op >= SyntaxKind.FirstAssignment && op <= SyntaxKind.LastAssignment) this.writesTarget(view.left, inConstructor, out)
        break
      }
      case SyntaxKind.PrefixUnaryExpression:
      case SyntaxKind.PostfixUnaryExpression: {
        const view = node as unknown as { readonly operator: SyntaxKind; readonly operand: Node }
        if ((view.operator === SyntaxKind.PlusPlusToken || view.operator === SyntaxKind.MinusMinusToken)) this.writesTarget(view.operand, inConstructor, out)
        break
      }
      case SyntaxKind.DeleteExpression:
        out.writes.add(this.writeOfMember(strip((node as unknown as { readonly expression: Node }).expression)))
        break
      case SyntaxKind.ClassDeclaration:
      case SyntaxKind.ClassExpression:
        if (this.definesOnAnother(node)) out.writes.add("any")
        break
      case SyntaxKind.ForInStatement:
      case SyntaxKind.ForOfStatement: {
        const initializer = (node as unknown as { readonly initializer: Node }).initializer
        if (initializer.kind !== SyntaxKind.VariableDeclarationList) this.writesTarget(initializer, inConstructor, out)
        break
      }
      case SyntaxKind.WithStatement:
        this.buildsAnything(out, node, "scope")
        break
      case SyntaxKind.CallExpression: {
        const callee = strip((node as unknown as { readonly expression: Node }).expression)
        const args = (node as unknown as { readonly arguments: readonly Node[] }).arguments
        out.givesThis ||= this.choosesThis(callee, args, inConstructor)
        if (callee.kind === SyntaxKind.ImportKeyword || (callee.kind === SyntaxKind.Identifier && textOf(callee) === "require" && this.isGlobal(callee))) {
          this.dynamicImport(args[0], node, out)
        }
        break
      }
      case SyntaxKind.NewExpression: {
        const view = node as unknown as { readonly expression: Node; readonly arguments?: readonly Node[] }
        out.givesThis ||= this.choosesThis(strip(view.expression), view.arguments ?? [], inConstructor)
        break
      }
      case SyntaxKind.TaggedTemplateExpression: {
        // The tag is given each value, after the texts, which are neither a function nor state.
        const view = node as unknown as { readonly tag: Node; readonly template: Node }
        out.givesThis ||= this.choosesThis(strip(view.tag), valuesOf(view.template), inConstructor)
        break
      }
      default:
        break
    }
    for (const child of children(node)) this.scan(child, out, constructorBody)
  }

  /** Records what an assignment to `target` can change of the state that outlives the code: nothing for a local binding or
   * one level into a fresh local object. */
  private writesTarget(target: Node, inConstructor: boolean, out: Summary): void {
    const bare = strip(target)
    switch (bare.kind) {
      case SyntaxKind.Identifier:
        if (!this.isLocal(bare)) out.writes.add(this.bindingWrite(bare))
        return
      case SyntaxKind.PropertyAccessExpression:
      case SyntaxKind.ElementAccessExpression: {
        const base = strip((bare as unknown as { readonly expression: Node }).expression)
        if (!this.isFreshBase(base, inConstructor)) out.writes.add(base.kind === SyntaxKind.ThisKeyword && this.thisIsMadeHere(base) ? "instance" : this.writeOfMember(bare))
        return
      }
      case SyntaxKind.ObjectLiteralExpression:
        for (const property of children(bare)) {
          const value = property.kind === SyntaxKind.ShorthandPropertyAssignment ? (property as unknown as { name: Node }).name : ((property as unknown as { readonly initializer?: Node }).initializer ?? (property as unknown as { readonly expression?: Node }).expression)
          if (value === undefined) out.writes.add("any")
          else this.writesTarget(value, inConstructor, out)
        }
        return
      case SyntaxKind.ArrayLiteralExpression:
        for (const element of children(bare)) this.writesTarget(element, inConstructor, out)
        return
      case SyntaxKind.SpreadElement:
      case SyntaxKind.SpreadAssignment:
        this.writesTarget((bare as unknown as { expression: Node }).expression, inConstructor, out)
        return
      case SyntaxKind.BinaryExpression:
        // A destructuring default: `[a = 1] = xs` writes `a`.
        this.writesTarget((bare as unknown as { left: Node }).left, inConstructor, out)
        return
      case SyntaxKind.OmittedExpression:
        return
      default:
        out.writes.add("any")
    }
  }

  /** The write of a member of an object that can be any: `d[k]!.n = 0` changes a member called `n`, whatever the key leads to (T-P6-468). A
   * number, or a boolean, names an element, which no class has whose members {@link readMembersOf} knows. */
  private writeOfMember(target: Node): WriteKind {
    const { name, argumentExpression } = target as unknown as { readonly name?: Node; readonly argumentExpression?: Node }
    if (name !== undefined) return `member:${textOf(name) ?? ""}`
    const key = argumentExpression === undefined ? undefined : strip(argumentExpression)
    if (key === undefined) return "any"
    if (key.kind === SyntaxKind.StringLiteral || key.kind === SyntaxKind.NoSubstitutionTemplateLiteral) return `member:${textOf(key) ?? ""}`
    return this.values.isNumber(key) ? `member:${AN_ELEMENT}` : "any"
  }

  /** `this` is an object of a class that `new` allocated, or the class itself: no base constructor gives `this` another object. */
  private thisIsMadeHere(use: Node): boolean {
    const member = memberOfThis(use)
    return member !== undefined && (hasModifier(member, SyntaxKind.StaticKeyword) || this.baseAllocates(member.parent as Node, new Set()))
  }

  /** A class whose `this` can be another object defines its fields on that object. A base of a package can give back every object that a
   * package ever got, from its arguments or from an earlier call (`constructor() { return kept }`; T-P6-467). */
  private definesOnAnother(declaration: Node): boolean {
    return definesFields(declaration) && !this.baseAllocates(declaration, new Set())
  }

  /** A call can run a function on an object the code gives it (`xs.forEach(f, K)`). It cannot where it gives fewer
   * than two arguments, the function and the object (a member that holds one of them already was made by `bind`, whose read is a write
   * of any object), where it gives no object, where the code of the callee is the program's and is read where it stands, or where the
   * callee is known to be a built-in whose row says so. Every other callee can be such a built-in under another name (`const { from } = Array`, `xs[k](f, K)`). */
  private choosesThis(called: Node, args: readonly Node[], constructing: boolean): boolean {
    const callee = this.constructorOf(called)
    if (callee.kind === SyntaxKind.ImportKeyword || this.programCode(callee, constructing)) return false
    const spread = args.some((arg) => arg.kind === SyntaxKind.SpreadElement)
    if (!spread && args.length < 2) return false
    // The callee first: of a known one that chooses none, no argument has to be read (`Math.max(1e999, 1)`).
    const at = this.choosesThisAt(callee)
    if (at === null) return false
    if (typeof at !== "number") return !args.every((arg) => this.values.isPrimitive(arg))
    return spread || (at < args.length && !this.values.isPrimitive(args[at] as Node))
  }

  /** What gets the arguments: of `super(…)` the base, and of a class of the program that has no constructor its base too. A base
   * nobody knows is a callee nobody knows. */
  private constructorOf(callee: Node): Node {
    const seen = new Set<Node>()
    for (let at = callee; ; ) {
      if (seen.has(at)) return at
      seen.add(at)
      const declaration = at.kind === SyntaxKind.SuperKeyword ? enclosingClass(at) : at.kind === SyntaxKind.ClassExpression ? at : at.kind === SyntaxKind.Identifier ? this.classDeclarationOf(at) : undefined
      if (declaration === undefined) {
        // `const C = class extends B {}`, `const C = D`.
        const init = at.kind === SyntaxKind.Identifier && this.isClass(at) ? (this.declarationsAt(at)[0] as unknown as { readonly initializer?: Node }).initializer : undefined
        if (init === undefined) return at
        at = strip(init)
        continue
      }
      const own = at.kind !== SyntaxKind.SuperKeyword && (declaration as unknown as { readonly members: readonly Node[] }).members.some((member) => member.kind === SyntaxKind.Constructor)
      const base = heritageOf(declaration)[0]
      if (own || base === undefined) return at
      at = strip((children(base)[0] as unknown as { readonly expression: Node }).expression)
    }
  }

  /** A member that gives a function its `this`, read as a value: who gets it can call it with a function and an object, and so can the
   * library (`m.forEach(Array.from)` calls `from(value, key, m)`). Judged by its name, whoever declares it and whatever its type
   * claims (`computedKey` has the key that the code computes). The callee of a call is judged with its call. */
  private handsOnChooser(access: Node, name: string | undefined): boolean {
    if (isCalled(access) || storedInto(access) || onlyTested(access) || !CHOOSERS_NAMED.has(name ?? "")) return false
    return !this.deniesFunction(access)
  }

  /** What the catalogue says of the built-in the callee is known to be; of any other callee nobody has said it. */
  private choosesThisAt(callee: Node): BuiltinFacts["choosesThisAt"] {
    const key = callee.kind === SyntaxKind.ElementAccessExpression ? (callee as unknown as { readonly argumentExpression: Node }).argumentExpression : undefined
    const [name, ...others] = (key === undefined ? undefined : this.stringKeys(key, true)) ?? []
    const at = this.choosesThisByName(callee, name)
    // One of two names (`xs[c ? "at" : "indexOf"]`): what both do, or nobody has said it.
    return others.every((other) => this.choosesThisByName(callee, other) === at) ? at : "unlisted"
  }

  private choosesThisByName(callee: Node, name: string | undefined): BuiltinFacts["choosesThisAt"] {
    const ref = builtinAt(this.adapter, this.program, callee, name)
    const row = ref === undefined ? (this.rootMember(callee) ?? this.takenBuiltin(callee)) : builtinRow(ref)
    return row === undefined ? "unlisted" : row.facts.choosesThisAt
  }

  /** The row of a member of `Object` or `Reflect`, in every way to write it that `rootOf` knows. */
  private rootMember(value: Node): BuiltinRow | undefined {
    const member = writtenMember(value)
    const owner = member === undefined ? undefined : this.rootOf(strip((value as unknown as { readonly expression: Node }).expression))
    return owner === undefined ? undefined : catalogued(owner, "static", member as string)
  }

  /** The built-in that a local name can only be, because its one value is a member of `Object` or `Reflect`:
   * `const f = Object.keys`, `const { keys } = Object`, `let p; ({ keys: p } = Object)`. The member exists, so a default is never used. */
  private takenBuiltin(name: Node): BuiltinRow | undefined {
    const declaration = name.kind === SyntaxKind.Identifier ? this.localDeclaration(name) : undefined
    const value = name.kind === SyntaxKind.Identifier ? (this.constLocal(name) as unknown as { readonly initializer?: Node } | undefined)?.initializer : undefined
    if (value !== undefined) return this.rootMember(strip(value))
    const element = declaration?.kind === SyntaxKind.BindingElement ? declaration : declaration === undefined ? undefined : onlyWrite(declaration, textOf(name) ?? "")
    if (element === undefined) return undefined
    const pattern = element.parent as Node
    const source = pattern.kind === SyntaxKind.ObjectBindingPattern ? constInitializer(pattern) : pattern.kind === SyntaxKind.ObjectLiteralExpression ? assignedTo(pattern) : undefined
    const root = source === undefined ? undefined : this.rootOf(strip(source))
    return root === undefined ? undefined : catalogued(root, "static", patternName(element) ?? "")
  }

  /** Whether the type of a call is what the library itself declares for the function that runs. Not under a cast, of the function or of what it
   * is read out of: `(Object.seal as unknown as typeof isNaN)(w)`, `(Object as unknown as typeof Reflect).defineProperty(w, "x", {})`. Not by
   * an overload that the program or a package adds to the library's own (`seal(o: Odd): null`). */
  private isDeclaredResult(call: Node): boolean {
    for (let at = (call as unknown as { readonly expression: Node }).expression; ; at = (at as unknown as { readonly expression: Node }).expression) {
      while (at.kind === SyntaxKind.ParenthesizedExpression) at = (at as unknown as { readonly expression: Node }).expression
      if (isWrapper(at)) return false
      if (at.kind !== SyntaxKind.PropertyAccessExpression) break
    }
    const signature = certain(() => this.adapter.resolvedSignature(call))
    const path = signature === undefined ? undefined : this.adapter.signaturePath(signature)
    return path !== undefined && isEsLibraryPath(path)
  }

  /** The assignment of a module-level name: it changes what that name holds, and no object. */
  private bindingWrite(identifier: Node): WriteKind {
    const shorthand = identifier.parent?.kind === SyntaxKind.ShorthandPropertyAssignment ? identifier.parent : undefined
    const symbol = certain(() => (shorthand === undefined ? this.adapter.symbolAt(identifier) : this.adapter.shorthandValueSymbol(shorthand)))
    const found: Pick<Summary, "refs" | "modules" | "escapes"> = { refs: new Set(), modules: new Set(), escapes: new Set() }
    if (symbol !== undefined) this.symbolReference(symbol, found)
    const [key] = found.refs
    return key === undefined ? "any" : `binding:${key}`
  }

  /** Records the write of a member whose name is one of the library's writers, by its declaration (ADR-EL-005). One the
   * library declares on a container writes its receiver. One the program declares is no writer by its name: its code is the
   * program's and is read where it stands (`callsStranger` for a caller that hands it state). Where it is a function the
   * receiver can still be a container of the library with a member of that name (`const s: { push(n: number): number } = XS`).
   * Any other can write anything. */
  private memberWrite(access: Node, name: Node, out: Summary): void {
    const symbol = certain(() => this.adapter.symbolAt(name))
    const declared = symbol === undefined ? [] : certain(() => this.adapter.declarationsOf(symbol))
    const member = textOf(name) ?? ""
    if (declared.length > 0 && declared.every((d) => this.programFile(d))) {
      // `N.set()` with a function that the namespace `N` declares.
      const base = strip((access as unknown as { readonly expression: Node }).expression)
      if (declared.every(({ kind }) => kind === SyntaxKind.FunctionDeclaration) && this.declarationsAt(base).some(({ kind }) => kind === SyntaxKind.ModuleDeclaration)) return
      if (this.deniesFunction(access)) return
      for (const kind of WRITERS_NAMED.get(member) ?? []) out.writes.add(kind)
      return
    }
    const origin = isCalled(access) ? resolveOrigin(this.adapter, this.program, access) : undefined
    const ref = origin?.k === "lib" ? builtinRefOfOrigin(origin) : undefined
    out.writes.add(ref !== undefined && CONTAINERS.has(ref.owner) && this.runsLibrary(access) ? `container:${ref.owner}` : "any")
  }

  private buildsAnything(out: Summary, at: Node, sees: Exclude<Universal, false>, findsExports = sees !== "global"): void {
    out.findsExports ||= findsExports
    if (sees === "global") out.textAt ??= at
    if (out.universal === false || SEES.indexOf(sees) > SEES.indexOf(out.universal)) out.universal = sees
    out.universalAt ??= at
  }

  private programFile(node: Node): boolean {
    const file = certain(() => this.adapter.sourceFileOf(node))
    return file !== undefined && this.files.has(file.fileName.toLowerCase()) && !isAmbient(node)
  }

  /** A `RegExp#test` / `RegExp#exec` call whose receiver's `lastIndex` is neither observably written nor read (T-P6-44):
   * a literal at the call, or a `const` bound to a literal without `g` (no write at all: `y` is refused at the literal).
   * The one reading of the source is the lowering's (`regexSourceAt`, `CallShapeFacts.regexReceiver`): the call the
   * lowering selects as `RegExp.test`/`RegExp.exec` (`LASTINDEX_FREE_FORMS`, writing nothing) is the call this scan counts
   * as writing nothing. Any other receiver (a parameter, a field, a `let`, a `g` constant) keeps the catalogue's write. */
  private lastIndexFreeCall(access: Node): boolean {
    const member = textOf((access as unknown as { readonly name: Node }).name)
    if (member !== "test" && member !== "exec") return false
    const call = access.parent
    if (call === undefined || call.kind !== SyntaxKind.CallExpression || !same(strip((call as unknown as { expression: Node }).expression), access)) return false
    const source = regexSourceAt(this.adapter, (access as unknown as { readonly expression: Node }).expression)
    return source === "fresh" || source === "stateless"
  }

  /** A call of a mutating member whose operand is a fresh local object. */
  private freshCall(access: Node, inConstructor: boolean): boolean {
    const call = access.parent
    if (call === undefined || call.kind !== SyntaxKind.CallExpression || !same(strip((call as unknown as { expression: Node }).expression), access)) {
      // Not called here: the member is taken as a value (`xs.push.call`, `const p = xs.push`).
      return false
    }
    if (CALLING_NAMES.has(textOf((access as unknown as { readonly name: Node }).name) ?? "")) return false
    const receiver = strip((access as unknown as { readonly expression: Node }).expression)
    if (receiver.kind === SyntaxKind.Identifier && STATIC_OWNERS.has(textOf(receiver) ?? "") && this.isGlobal(receiver)) {
      const args = (call as unknown as { readonly arguments: readonly Node[] }).arguments
      const first = args[0]
      // `Reflect.set(o, k, v, receiver)` writes the receiver when `o` has no setter for `k`.
      const receiverArg = textOf(receiver) === "Reflect" && textOf((access as unknown as { readonly name: Node }).name) === "set" ? args[3] : undefined
      if (receiverArg !== undefined && !this.isFreshBase(strip(receiverArg), inConstructor)) return false
      return first !== undefined && this.isFreshBase(strip(first), inConstructor)
    }
    return this.isFreshBase(receiver, inConstructor)
  }

  /** The object `base` is was allocated by this code (so one level of writes
   * into it changes no module state), or is `this` in a constructor. */
  private isFreshBase(base: Node, inConstructor: boolean): boolean {
    if (base.kind === SyntaxKind.ThisKeyword) return inConstructor
    return this.freshOwned(base, newQuestion())
  }

  /** An expression whose value is an object this code allocates: a literal, a
   * `new`, a built-in member that returns a new container (`[...xs].sort()`,
   * `xs.map(f).sort()`), a local `const` bound to one, or an element read
   * (`c.get(k)`, `c[i]`, `c.find(p)`) of a local container that holds only
   * such objects and never escapes (`freshContents`). Anything a write could
   * have PUBLISHED into module state before writing it is published by another
   * write, which is counted where it is. */
  private freshOwned(expression: Node, open: FreshQuestion): boolean {
    const bare = strip(expression)
    switch (bare.kind) {
      case SyntaxKind.ObjectLiteralExpression:
      case SyntaxKind.ArrayLiteralExpression:
        return true
      case SyntaxKind.NewExpression:
        return this.newAllocates(bare)
      case SyntaxKind.ConditionalExpression: {
        const view = bare as unknown as { readonly whenTrue: Node; readonly whenFalse: Node }
        return this.freshOwned(view.whenTrue, open) && this.freshOwned(view.whenFalse, open)
      }
      case SyntaxKind.BinaryExpression: {
        const view = bare as unknown as { readonly left: Node; readonly right: Node; readonly operatorToken: Node }
        const op = view.operatorToken.kind
        if (op !== SyntaxKind.QuestionQuestionToken && op !== SyntaxKind.BarBarToken) return false
        return this.freshOwned(view.left, open) && this.freshOwned(view.right, open)
      }
      case SyntaxKind.CallExpression: {
        const callee = strip((bare as unknown as { readonly expression: Node }).expression)
        if (callee.kind !== SyntaxKind.PropertyAccessExpression) return false
        const member = textOf((callee as unknown as { readonly name: Node }).name) ?? ""
        if (this.givesNew(bare)) return true
        if (ELEMENT_READS.has(member) && this.runsLibrary(callee)) return this.freshContents(strip((callee as unknown as { readonly expression: Node }).expression), open)
        return false
      }
      case SyntaxKind.ElementAccessExpression:
        return this.freshContents(strip((bare as unknown as { readonly expression: Node }).expression), open)
      case SyntaxKind.Identifier: {
        const declaration = this.constLocal(bare)
        if (declaration === undefined) return false
        const init = (declaration as unknown as { readonly initializer?: Node }).initializer
        return init !== undefined && this.judgedOnce(placeOf(declaration), open, () => this.freshOwned(init, open))
      }
      default:
        return false
    }
  }

  /** A local `const` container this code allocates, that never escapes (it is
   * only read, iterated, spread, or stored into), and into which only objects
   * this code allocates are stored: its elements are this code's too. */
  private freshContents(container: Node, open: FreshQuestion): boolean {
    if (container.kind !== SyntaxKind.Identifier) return false
    const declaration = this.constLocal(container)
    if (declaration === undefined) return false
    return this.judgedOnce(`contents:${placeOf(declaration)}`, open, () => {
      const { initializer, name } = declaration as unknown as { readonly initializer?: Node; readonly name: Node }
      if (initializer === undefined || !this.freshContainer(initializer, open)) return false
      // The binding's scope: the function (or block) that declares it.
      let scope: Node | undefined = declaration.parent
      while (scope !== undefined && !isFunctionLike(scope) && scope.kind !== SyntaxKind.SourceFile) scope = scope.parent
      if (scope === undefined) return false
      const symbol = certain(() => this.adapter.symbolAt(container))
      return (this.namesIn(scope).get(textOf(container) ?? "") ?? []).every((node) => {
        if (same(node, name)) return true
        const at = certain(() => this.adapter.symbolAt(node))
        return at === undefined || symbol === undefined || this.adapter.symbolId(at) !== this.adapter.symbolId(symbol) || this.containerUse(node, open)
      })
    })
  }

  /** The identifiers in `scope` by their text, in the order of the source: each container that it declares asks for those of its name. */
  private namesIn(scope: Node): ReadonlyMap<string, readonly Node[]> {
    const key = placeOf(scope)
    const known = this.namesByScope.get(key)
    if (known !== undefined) return known
    const names = new Map<string, Node[]>()
    const visit = (node: Node): void => {
      if (node.kind !== SyntaxKind.Identifier) return children(node).forEach(visit)
      const text = textOf(node) ?? ""
      const named = names.get(text)
      if (named === undefined) names.set(text, [node])
      else named.push(node)
    }
    visit(scope)
    this.namesByScope.set(key, names)
    return names
  }

  /** The answer about one name (`key`), found once. Every rule of `freshOwned`, `freshContents` and `containerUse` asks that ALL its parts are fresh, so
   * - a "no" is final, and ends the whole question;
   * - a name met again while its own answer is sought is taken as fresh: what it holds was put there before, by a store that is asked about as well;
   * - a "yes" that rests on such a name is final with the "yes" of that name, and only then. */
  private judgedOnce(key: string, open: FreshQuestion, judge: () => boolean): boolean {
    const known = this.fresh.get(key)
    if (known !== undefined) return known
    const met = open.at.get(key)
    if (met !== undefined) {
      open.lowest = Math.min(open.lowest, met)
      return true
    }
    const own = open.names.length
    const before = open.lowest
    open.names.push(key)
    open.at.set(key, own)
    open.lowest = Infinity
    if (!judge()) {
      this.fresh.set(key, false)
      return false
    }
    if (open.lowest >= own) {
      for (const name of open.names.splice(own)) {
        this.fresh.set(name, true)
        open.at.delete(name)
      }
      open.lowest = before
    } else open.lowest = Math.min(open.lowest, before)
    return true
  }

  /** A use of a fresh container that keeps it fresh: a read, an iteration, a
   * spread, or a store of an object this code allocates (`c[k] = v`, `c.set`,
   * `c.push`; what any other form stores is not looked at). */
  private containerUse(reference: Node, open: FreshQuestion): boolean {
    const parent = reference.parent
    if (parent === undefined) return false
    switch (parent.kind) {
      case SyntaxKind.SpreadElement:
      case SyntaxKind.SpreadAssignment:
        return true
      case SyntaxKind.ForOfStatement:
        return same((parent as unknown as { readonly expression: Node }).expression, reference)
      case SyntaxKind.ElementAccessExpression: {
        const access = parent
        const outer = access.parent
        // `c[i] = v`: v must be this code's; `c[i]` read: fine. As a destructuring element, `c[i] = v` stores another value.
        if (outer !== undefined && outer.kind === SyntaxKind.BinaryExpression && same((outer as unknown as { readonly left: Node }).left, access)) {
          const op = (outer as unknown as { readonly operatorToken: Node }).operatorToken.kind
          return op === SyntaxKind.EqualsToken && !isAssignmentTarget(outer) && this.freshOwned((outer as unknown as { readonly right: Node }).right, open)
        }
        return same((access as unknown as { readonly expression: Node }).expression, reference) && !isAssignmentTarget(access)
      }
      case SyntaxKind.PropertyAccessExpression: {
        if (!same((parent as unknown as { readonly expression: Node }).expression, reference)) return false
        const member = textOf((parent as unknown as { readonly name: Node }).name) ?? ""
        if (member === "length" || member === "size") {
          const outer = parent.parent
          // An object literal may have a property of that name, which holds an element like any other.
          return !(outer !== undefined && outer.kind === SyntaxKind.BinaryExpression && same((outer as unknown as { readonly left: Node }).left, parent)) && !isAssignmentTarget(parent)
        }
        const call = parent.parent
        if (call === undefined || call.kind !== SyntaxKind.CallExpression || !same(strip((call as unknown as { readonly expression: Node }).expression), parent)) return false
        const args = (call as unknown as { readonly arguments: readonly Node[] }).arguments
        // A program class's own `get()` or `union()` is none of the catalogue's members, whatever its name.
        if (CONTAINER_READS.has(member) && this.isBuiltin(parent)) return true
        if (member === "set") return args[1] !== undefined && this.freshOwned(args[1], open)
        if (member === "push" || member === "unshift") return args.every((a) => this.freshOwned(a, open))
        return false
      }
      default:
        return false
    }
  }

  /** A container this code allocates whose initial elements are objects this
   * code allocates too: a literal of such objects, or an empty built-in
   * collection (`new Map()`). A built-in member's new container (`concat`,
   * `slice`, `Array.from`) or a collection built from arguments holds the
   * elements it was given, which may be module state. */
  private freshContainer(expression: Node, open: FreshQuestion): boolean {
    const bare = strip(expression)
    switch (bare.kind) {
      case SyntaxKind.ArrayLiteralExpression:
        return children(bare).every((element) => element.kind === SyntaxKind.OmittedExpression || (element.kind !== SyntaxKind.SpreadElement && this.freshOwned(element, open)))
      case SyntaxKind.ObjectLiteralExpression:
        return children(bare).every((property) => {
          if (property.kind === SyntaxKind.PropertyAssignment) return this.freshOwned((property as unknown as { readonly initializer: Node }).initializer, open)
          // A method is a function this code allocates; an accessor computes its
          // element, a spread copies another object's, a shorthand names a binding.
          return property.kind === SyntaxKind.MethodDeclaration
        })
      case SyntaxKind.NewExpression: {
        const args = (bare as unknown as { readonly arguments?: readonly Node[] }).arguments ?? []
        const callee = strip((bare as unknown as { readonly expression: Node }).expression)
        // A program class fills its objects itself (a field initializer, its constructor), here perhaps with module state (T-P6-170).
        return args.length === 0 && callee.kind === SyntaxKind.Identifier && this.builtinAllocator(callee)
      }
      case SyntaxKind.ConditionalExpression: {
        const view = bare as unknown as { readonly whenTrue: Node; readonly whenFalse: Node }
        return this.freshContainer(view.whenTrue, open) && this.freshContainer(view.whenFalse, open)
      }
      default:
        return false
    }
  }

  /** `new C(…)` evaluates to the object it allocates: `C` is a built-in
   * constructor other than `Proxy` and `Object` (which return the object they
   * are given), or a program class no constructor of whose chain returns a
   * value. Anything else (a package class, a computed constructor) may return
   * an object that already exists. */
  private newAllocates(expression: Node): boolean {
    const callee = strip((expression as unknown as { readonly expression: Node }).expression)
    if (callee.kind === SyntaxKind.ClassExpression) return this.classAllocates(callee, new Set())
    if (callee.kind !== SyntaxKind.Identifier) return false
    const declaration = this.classDeclarationOf(callee)
    if (declaration !== undefined) return this.classAllocates(declaration, new Set())
    return this.builtinAllocator(callee)
  }

  /** A built-in constructor whose `new` (or `super()`) allocates. A lib declaration of the name is not enough: in a script a
   * program's class or variable merges with a lib interface of its name (`WeakKeyTypes`, `ArrayLike`), and `new` runs the
   * program's value. A program interface that merges (an augmented `Map`) adds no value. */
  private builtinAllocator(callee: Node): boolean {
    const symbol = certain(() => this.adapter.symbolAt(callee))
    if (symbol === undefined) return false
    const target = certain(() => this.adapter.canonicalSymbol(symbol))
    // By the symbol: `globalThis.Object` and `import O = globalThis.Object` are `Object`.
    const name = this.adapter.symbolName(target)
    if (name === "Proxy" || name === "Object" || name === "Function") return false
    return this.programDeclarations(target).every((declaration) => declaration.kind === SyntaxKind.InterfaceDeclaration) && isEsDeclaration(this.adapter, target)
  }

  /** The declarations of a symbol in the program's own files (no lib, no declaration file). */
  private programDeclarations(target: SymbolRef): readonly Node[] {
    return certain(() => this.adapter.declarationsOf(target, (path) => this.files.has(path.toLowerCase())))
  }

  /** The program class declaration an identifier names, if any. */
  private classDeclarationOf(identifier: Node): Node | undefined {
    const symbol = certain(() => this.adapter.symbolAt(identifier))
    if (symbol === undefined) return undefined
    const target = certain(() => this.adapter.canonicalSymbol(symbol))
    for (const declaration of this.programDeclarations(target)) {
      if ((declaration.kind === SyntaxKind.ClassDeclaration || declaration.kind === SyntaxKind.ClassExpression) && !isAmbient(declaration)) return declaration
    }
    return undefined
  }

  /** `new` of this class evaluates to the object it allocates: its
   * constructor returns no value and its base (if any) allocates too. */
  private classAllocates(declaration: Node, seen: Set<Node>): boolean {
    if (seen.has(declaration)) return false
    seen.add(declaration)
    const members = (declaration as unknown as { readonly members?: readonly Node[] }).members ?? []
    for (const member of members) if (member.kind === SyntaxKind.Constructor && returnsValue(member)) return false
    return this.baseAllocates(declaration, seen)
  }

  /** `this` in a constructor of this class is the object `new` allocated: the
   * class has no base, or its base allocates (a base constructor that returns
   * an object makes that object the derived constructor's `this`). */
  private baseAllocates(declaration: Node, seen: Set<Node>): boolean {
    const clauses = (declaration as unknown as { readonly heritageClauses?: readonly Node[] }).heritageClauses ?? []
    const extendsClause = clauses.find((c) => (c as unknown as { readonly token: SyntaxKind }).token === SyntaxKind.ExtendsKeyword)
    if (extendsClause === undefined) return true
    const base = (extendsClause as unknown as { readonly types: readonly Node[] }).types[0]
    const expression = base === undefined ? undefined : strip((base as unknown as { readonly expression: Node }).expression)
    if (expression === undefined) return false
    if (expression.kind === SyntaxKind.ClassExpression) return this.classAllocates(expression, seen)
    if (expression.kind !== SyntaxKind.Identifier) return false
    const parent = this.classDeclarationOf(expression)
    if (parent !== undefined) return this.classAllocates(parent, seen)
    return this.builtinAllocator(expression)
  }

  /** Whether `this` is the fresh object in a constructor. */
  private thisIsFresh(constructor: Node): boolean {
    const declaration = constructor.parent
    return declaration !== undefined && this.baseAllocates(declaration, new Set())
  }

  /** The member `member` of `base` is named at `access`, in whatever way: `o.m`, `o["m"]`, `o[k]` with a key of known names. The one
   * place that says what a name hands on, so that no way to write it is forgotten (T-P6-457). What a call of it writes is the
   * caller's to say: only `o.m` can be read as a call on an object the code made. */
  private memberNamed(member: string, access: Node, base: Node, out: Summary): void {
    out.prototypes ||= givesPrototype(member, access)
    out.givesThis ||= this.handsOnChooser(access, member)
    if (buildsCode(member, access)) this.buildsAnything(out, access, "global")
    if (this.loadsCode(member, access)) this.buildsAnything(out, access, "everywhere")
    this.memberByName(access, member, base, out)
    this.rootNamed(access, out)
  }

  /** A root in a form that is not recognised can write anything, change a prototype and read the Function constructor. */
  private rootNamed(node: Node, out: Summary): void {
    if (this.isRecognised(node)) return
    this.buildsAnything(out, node, "global")
    out.writes.add("any")
    out.prototypes = true
  }

  /** `Object`, `Reflect` or the global object: the three from which code reaches every writer and every reader without a name that this
   * scan knows. By itself, or as a member of the global object with a written name; every other way to one starts with an appearance
   * that {@link isRecognised} does not recognise, or at `constructor`. (`Function` is any code wherever it is a value: {@link reference}.) */
  private rootOf(node: Node): Root | undefined {
    if (node.kind === SyntaxKind.Identifier) return this.isGlobal(node) ? rootCalled(textOf(node)) : undefined
    const name = writtenMember(node)
    return name !== undefined && this.rootOf(strip((node as unknown as { readonly expression: Node }).expression)) === "globalThis" ? rootCalled(name) : undefined
  }

  /** `node` is no root, or a root in a form that is known in full (T-P6-457): only tested, which hands on nothing; called or extended,
   * for `Object`; what a reader takes such a member out of, by a written name (`memberByName`); or with a member of a written name that
   * the catalogue knows ({@link isKnownMember}), read there or taken by a pattern. Every other appearance (another name, a computed
   * member, an argument, a spread) can write anything. The list is of what is harmless, so a way to write it that nobody thought of is
   * refused. */
  private isRecognised(node: Node): boolean {
    const root = this.rootOf(node)
    if (root === undefined) return true
    const at = outermost(node)
    const parent = at.parent
    if (parent === undefined) return false
    if (onlyTested(at)) return true
    const view = parent as unknown as { readonly expression?: Node; readonly name?: Node; readonly initializer?: Node; readonly left?: Node; readonly right?: Node; readonly operatorToken?: Node }
    const member = view.expression !== undefined && same(view.expression, at) ? writtenMember(parent) : undefined
    // A member of the global object is what its name alone is, and is judged as that.
    if (member !== undefined) return root === "globalThis" || isKnownMember(root, member, parent)
    const read = this.readByName(parent)
    if (read !== undefined && same(read.from, at)) return isKnownValue(root, read.member)
    if (parent.kind === SyntaxKind.CallExpression || parent.kind === SyntaxKind.NewExpression || parent.kind === SyntaxKind.ExpressionWithTypeArguments) return root === "Object" && same(view.expression!, at)
    if (parent.kind === SyntaxKind.VariableDeclaration) return isKnownPattern(root, view.name!)
    // The value of an assignment is the root again, so it must go nowhere.
    return parent.kind === SyntaxKind.BinaryExpression && view.operatorToken!.kind === SyntaxKind.EqualsToken
      && outermost(parent).parent?.kind === SyntaxKind.ExpressionStatement && isKnownPattern(root, strip(view.left!))
  }

  /** The members that read another one by its name, "assign" out of `Object`: `get` of `Reflect`, `getOwnPropertyDescriptor` and
   * `getOwnPropertyDescriptors` of `Object`, and `__lookupGetter__` of every object,
   * whose getter gives the prototype. Where one is not called at once, it can read any member of anything. */
  private memberByName(access: Node, member: string, base: Node, out: Summary): void {
    const every = member === "getOwnPropertyDescriptors" || member === "__lookupGetter__"
    if (!every && !this.readsByName(member, base)) return
    let at = access
    while (at.parent !== undefined && isWrapper(at.parent)) at = at.parent
    const call = at.parent as unknown as { readonly expression: Node; readonly arguments: readonly Node[] } | undefined
    const args = at.parent?.kind === SyntaxKind.CallExpression && same(call!.expression, at) ? call!.arguments : []
    if (args.length < (every ? 1 : 2) || args.slice(0, 2).some((arg) => arg.kind === SyntaxKind.SpreadElement)) {
      this.takes(undefined, access, out)
      return
    }
    const key = every ? undefined : strip(args[1]!)
    const members = key === undefined ? undefined : this.stringKeys(key)
    // Any member: of a function, the Function constructor too; of another object (`Array.prototype`), one that writes.
    if (members === undefined && !this.showsAFunction(args[0]!)) {
      out.writes.add("any")
      out.prototypes = true
    } else this.takes(members, at.parent!, out)
  }

  /** A member that reads the one member it is told the name of. */
  private readsByName(member: string, base: Node): boolean {
    // A member that is called `Reflect`, of whatever object, counts as that one too.
    return member === "getOwnPropertyDescriptor" || (member === "get" && (this.rootOf(base) === "Reflect" || textOf((base as unknown as { readonly name?: Node }).name) === "Reflect"))
  }

  /** What `call` reads out of its first argument under a key nobody knows. One that is not called at once is judged where it is named
   * ({@link memberByName}). */
  private readByCall(call: Node): "member" | "description" | undefined {
    const view = call as unknown as { readonly expression: Node; readonly arguments: readonly Node[] }
    const callee = strip(view.expression) as Node & { readonly expression: Node }
    if (callee.kind !== SyntaxKind.PropertyAccessExpression && callee.kind !== SyntaxKind.ElementAccessExpression) return undefined
    if (this.isNamedIn(callee, DESCRIBES_ALL)) return "description"
    const key = view.arguments[1]
    if (key === undefined || this.stringKeys(strip(key)) !== undefined) return undefined
    if (this.isNamedIn(callee, DESCRIBES_ONE)) return "description"
    return this.isNamedIn(callee, GETS) && this.readsByName("get", strip(callee.expression)) ? "member" : undefined
  }

  /** `call` reads the member `member` out of `from`: `get` of `Reflect` with the arguments `Object` and "assign". */
  private readByName(call: Node): { readonly from: Node; readonly member: string } | undefined {
    if (call.kind !== SyntaxKind.CallExpression) return undefined
    const view = call as unknown as { readonly expression: Node; readonly arguments: readonly Node[] }
    const callee = strip(view.expression)
    const reader = writtenMember(callee)
    const [from, key] = view.arguments
    if (reader === undefined || from === undefined || key === undefined || !isStringLiteral(strip(key))) return undefined
    // Of `Object` or `Reflect` itself: a function of the program with that name can hand `from` on.
    const owner = strip((callee as unknown as { readonly expression: Node }).expression)
    if (this.rootOf(owner) === undefined || !this.readsByName(reader, owner)) return undefined
    return { from, member: textOf(strip(key)) ?? "" }
  }

  /** A pattern takes the member `name` out of a value, and code can call it on anything later: `const { assign } = Object`.
   *
   * This scan judges a member by its name, on whatever object, and does not ask `builtinAt` (`builtin-at.ts`, T-P6-321) which built-in
   * it is. A name that is not in the lists is taken for a member of the program, whose own code is scanned, so nothing is given up;
   * in `builtinAt` a callee that is not known can do anything, and the state is given up. Joined, one of the two would be wrong on
   * each member that is not known. */
  private memberTaken(name: Node | undefined, element: Node, out: Summary): void {
    // A hole of a list pattern has no name.
    if (name === undefined) return
    const key = name.kind === SyntaxKind.ComputedPropertyName ? strip((name as unknown as { readonly expression: Node }).expression) : name
    const members = key === name ? [textOf(key) ?? ""] : this.stringKeys(key)
    this.takes(members, element, out)
  }

  /** A member with one of these names is held as a value. `undefined`: any member, one that writes or the Function constructor; and so
   * is one that reads another by its name. */
  private takes(members: readonly string[] | undefined, taken: Node, out: Summary): void {
    if (members === undefined || members.some((member) => member.startsWith("getOwnPropertyDescriptor") || member === "__lookupGetter__" || buildsCode(member, taken))) this.buildsAnything(out, taken, "global")
    if (members === undefined) return
    if (members.some((member) => this.loadsCode(member, taken))) this.buildsAnything(out, taken, "everywhere")
    if (members.some((member) => MUTATING_NAMES.has(member))) out.writes.add("any")
    out.givesThis ||= members.some((member) => CHOOSERS_NAMED.has(member))
    out.prototypes ||= members.some((member) => PROTOTYPE_READS.has(member))
  }

  /** `o[k]` read: the member that the key names, or any member where nobody knows the key (T-P6-455): one that writes, one that gives a
   * function its `this`, `constructor` of a function (the Function constructor), and the prototype or the class of an object. It need not be
   * called there: `const p = a[k]; [4].forEach(p, XS)`. */
  private keyedRead(access: Node, key: Node, out: Summary): void {
    const base = strip((access as unknown as { readonly expression: Node }).expression)
    const names = this.stringKeys(key)
    if (names !== undefined) {
      for (const name of names) {
        if (MUTATING_NAMES.has(name)) out.writes.add("any")
        this.memberNamed(name, access, base, out)
      }
      return
    }
    out.prototypes = true
    // `o[k].use = v` calls nothing: it changes a prototype at most.
    if (!onlyWrittenTo(access) && this.showsAFunction(base)) this.buildsAnything(out, access, "global")
    // One that writes any object says more than one that chooses a `this`.
    else if (handedOn(access, (outer) => this.isNamedIn(outer, GIVES_ITSELF))) out.writes.add("any")
  }

  /** The member that `access` reads has one of these names. A key nobody knows has none here: that read is judged by itself ({@link keyedRead}). */
  private isNamedIn(access: Node, members: ReadonlySet<string>): boolean {
    const view = access as unknown as { readonly name?: Node; readonly argumentExpression?: Node }
    const names = view.argumentExpression === undefined ? [textOf(view.name) ?? ""] : this.stringKeys(view.argumentExpression)
    return names?.some((name) => members.has(name)) === true
  }

  /** The names a key can be, by what the source writes and never by its type, which a cast or a caller can claim: a literal, a `const` that
   * holds one or runs over a list of them, a conditional of such. A number that the program computes and a symbol of `Symbol` name no member that this analysis asks for, and are
   * left out; `every`: they are not, a key that can be one has no known names. `undefined`: any name. */
  private stringKeys(key: Node, every = false): readonly string[] | undefined {
    const names: string[] = []
    // Each expression once: constants of constants would take a time exponential in their number.
    const seen = new Set<Node>()
    const queue = [strip(key)]
    for (let at = queue.pop(); at !== undefined; at = queue.pop()) {
      if (seen.has(at)) continue
      seen.add(at)
      if (at.kind === SyntaxKind.StringLiteral || at.kind === SyntaxKind.NoSubstitutionTemplateLiteral) {
        names.push(textOf(at) ?? "")
      } else if (at.kind === SyntaxKind.ConditionalExpression) {
        const view = at as unknown as { readonly whenTrue: Node; readonly whenFalse: Node }
        queue.push(strip(view.whenTrue), strip(view.whenFalse))
      } else {
        const values = this.constValues(at)
        if (values !== undefined) for (const value of values) queue.push(strip(value))
        else if (every || (!this.values.isNumber(at) && !this.isSymbolOfTheLibrary(at))) return undefined
      }
    }
    return names
  }

  /** What a `const` holds that `expression` names: its initializer, or an element of the list that its loop writes out
   * (`for (const k of ["a", "b"])`). */
  private constValues(expression: Node): readonly Node[] | undefined {
    const declaration = this.variableOf(expression)
    const list = declaration?.parent
    if (list === undefined || bindingKind(list) !== "const") return undefined
    const { initializer } = declaration as unknown as { readonly initializer?: Node }
    if (initializer !== undefined) return [initializer]
    if (list.parent?.kind !== SyntaxKind.ForOfStatement) return undefined
    const over = strip((list.parent as unknown as { readonly expression: Node }).expression)
    return over.kind === SyntaxKind.ArrayLiteralExpression ? (over as unknown as { readonly elements: readonly Node[] }).elements : undefined
  }

  /** The variable that a name names, where its declaration names it alone. Not one of a `namespace`: an exported one is a member of the
   * namespace's object, which other code writes without its name (`N.i = c`, `Object.assign(N, { i: c })`). */
  private variableOf(expression: Node): Node | undefined {
    if (expression.kind !== SyntaxKind.Identifier) return undefined
    const declared = this.declarationsAt(expression)
    const declaration = declared[0]
    if (declared.length !== 1 || declaration?.kind !== SyntaxKind.VariableDeclaration || declaration.parent?.kind !== SyntaxKind.VariableDeclarationList) return undefined
    return declaration.parent.parent?.parent?.kind === SyntaxKind.ModuleBlock ? undefined : declaration
  }

  /** `Symbol.iterator`, `Symbol("x")`, `Symbol.for("x")` of the global `Symbol`. Not any member of it: `Symbol.keyFor` gives a text. */
  private isSymbolOfTheLibrary(expression: Node): boolean {
    const called = expression.kind === SyntaxKind.CallExpression
    let at = called ? strip((expression as unknown as { readonly expression: Node }).expression) : expression
    if (at.kind === SyntaxKind.PropertyAccessExpression) {
      const member = textOf((at as unknown as { readonly name: Node }).name) ?? ""
      if (called ? member !== "for" : !WELL_KNOWN_SYMBOLS.has(member)) return false
      at = strip((at as unknown as { readonly expression: Node }).expression)
    }
    return at.kind === SyntaxKind.Identifier && textOf(at) === "Symbol" && this.isGlobal(at)
  }

  /** The type of `node` shows a function. One that shows none proves nothing, and nothing is let be for it: what a read under a key that nobody
   * knows gives, whatever it is read out of, is judged by where it goes ({@link KeyReads}). */
  private showsAFunction(node: Node): boolean {
    const type = certain(() => this.adapter.typesAt([node]))[0]
    const parts = type === undefined ? [] : this.hasFact(type, "union") ? certain(() => this.adapter.unionParts(type)) : [type]
    return parts.length === 0 || parts.some((part) => this.callable(part) || certain(() => this.adapter.constructSignatures(part)).length > 0)
  }

  /** The type says that the member is no function, and that is believed, but not of the library's own object under a cast:
   * `(Object as { assign: null }).assign`. */
  private deniesFunction(node: Node): boolean {
    const { expression } = node as unknown as { readonly expression?: Node }
    const base = expression === undefined ? undefined : strip(expression)
    if (base?.kind === SyntaxKind.Identifier && this.libGlobal(base)) return false
    return this.believe(node, (type) => !this.runs(type) && this.fitsNoFunction(type))
  }

  /** No function has the type unless something made the type up. Any other type of an object can be one of a function without a lie:
   * `const g: { length: number } = f`. */
  private fitsNoFunction(type: TypeRef, withDictionary = true): boolean {
    if (this.isPrimitive(type)) return true
    return certain(() => this.adapter.unionParts(type)).every((part) => this.isPrimitive(part) || this.hasFact(part, "array") || this.hasFact(part, "tuple") || this.hasFact(part, "never")
      || (withDictionary && certain(() => this.adapter.indexInfos(part)).some(({ value }) => !this.hasFact(value, "any"))))
  }

  /** A local `const` (not `let`, `var`, `using`) declaration a reference names. */
  private constLocal(identifier: Node): Node | undefined {
    const declaration = this.localDeclaration(identifier)
    if (declaration === undefined || declaration.kind !== SyntaxKind.VariableDeclaration) return undefined
    const list = declaration.parent
    if (list === undefined || list.kind !== SyntaxKind.VariableDeclarationList) return undefined
    return bindingKind(list) === "const" ? declaration : undefined
  }

  private hasFact(type: TypeRef, fact: TypeFact): boolean {
    return this.adapter.typeFacts(type).has(fact)
  }

  /** Whether a type (every member of a union) is a primitive the model copies by value. */
  private isPrimitive(type: TypeRef): boolean {
    if (this.hasFact(type, "union")) return certain(() => this.adapter.unionParts(type)).every((part) => this.isPrimitive(part))
    const facts = this.adapter.typeFacts(type)
    return PRIMITIVE.some((fact) => facts.has(fact))
  }

  /** A member of a built-in (declared by the TypeScript lib, not the program or a package). */
  private isBuiltin(access: Node): boolean {
    return resolveOrigin(this.adapter, this.program, access)?.k === "lib"
  }

  private isLocal(identifier: Node): boolean {
    return this.localDeclaration(identifier) !== undefined
  }

  /** The declaration of a binding declared inside a function or a block
   * (never a module-level one), or `undefined`. */
  private localDeclaration(identifier: Node): Node | undefined {
    const symbol = certain(() => this.adapter.symbolAt(identifier))
    if (symbol === undefined || this.adapter.symbolFacts(symbol).has("alias")) return undefined
    const declaration = certain(() => this.adapter.primaryDeclaration(symbol))
    if (declaration === undefined) return undefined
    return inBlock(declaration) ? declaration : undefined
  }

  private isGlobal(identifier: Node): boolean {
    // `{ eval }`: the name is a property and a value, and the value counts.
    const parent = identifier.parent
    const symbol = certain(() => parent?.kind === SyntaxKind.ShorthandPropertyAssignment ? this.adapter.shorthandValueSymbol(parent) : this.adapter.symbolAt(identifier))
    if (symbol === undefined) return true
    const target = certain(() => this.adapter.canonicalSymbol(symbol))
    if (this.adapter.declarationPaths(target).every((path) => path.endsWith(".d.ts"))) return true
    // `declare const require: …` in a file of the program makes no value: the name is the one of Node.
    return certain(() => this.adapter.declarationsOf(target)).every((declaration) => isAmbient(declaration) && !same((declaration as unknown as { readonly name?: Node }).name, identifier))
  }

  private isNamespace(identifier: Node): boolean {
    const symbol = certain(() => this.adapter.symbolAt(identifier))
    if (symbol === undefined || !this.adapter.symbolFacts(symbol).has("alias")) return false
    const target = certain(() => this.adapter.canonicalSymbol(symbol))
    return this.adapter.symbolFacts(target).has("valueModule") && certain(() => this.adapter.declarationsOf(target)).some((d) => d.kind === SyntaxKind.SourceFile)
  }

  private reference(identifier: Node, out: Summary): void {
    const parent = identifier.parent
    // A member name, a declared name: not a reference to a declaration.
    if (parent !== undefined && parent.kind === SyntaxKind.PropertyAccessExpression && same((parent as unknown as { name: Node }).name, identifier)) return
    if (parent !== undefined && parent.kind === SyntaxKind.QualifiedName) return
    if (parent !== undefined && parent.kind === SyntaxKind.PropertyAssignment && same((parent as unknown as { name: Node }).name, identifier)) return
    const name = textOf(identifier)
    if (this.rootOf(identifier) !== undefined) {
      this.rootNamed(identifier, out)
      return
    }
    // `Atomics` as a value: whoever gets it can call the members that write their argument.
    if (name !== undefined && STATIC_OWNERS.has(name) && this.isGlobal(identifier) && !namesNoValue(identifier)) {
      out.writes.add("any")
      out.prototypes = true
    }
    if ((name === "eval" || (name === "Function" && !instanceOfOperand(identifier))) && this.isGlobal(identifier)) {
      // Code built at run time can name, import and write anything — unless it
      // is a direct `eval` of a string literal that names nothing and calls nothing.
      if (!(name === "eval" && inertEvalCall(identifier))) this.buildsAnything(out, identifier, name === "eval" ? "scope" : "global")
      return
    }
    // `const r = require`, its `cache`, `children` of `module`: a loaded module comes out of each. A call of `require` is an import.
    const harmless = name === undefined ? undefined : HARMLESS_OF_COMMONJS.get(name)
    if (harmless !== undefined && !typeofOperand(identifier) && this.isGlobal(identifier)) {
      const user = identifier.parent
      const called = name === "require" && user?.kind === SyntaxKind.CallExpression && same((user as unknown as { readonly expression: Node }).expression, identifier)
      // `main` of `require`, compared with `module`: it asks whether the file was started, and hands out neither.
      const compared = comparedOnly(name === "require" ? user : identifier)
      if (!called && !compared && !harmless.has(user === undefined ? "" : writtenMember(user) ?? "")) this.buildsAnything(out, identifier, "everywhere")
    }
    // The handler of a `Proxy` can give out an inherited member as one that the object has itself, Function too (T-P6-497), but for one whose
    // traps are in the source and cannot change (T-P6-631).
    if (name === "Proxy" && !typeofOperand(identifier) && !showsWhatItsTargetHas(identifier) && this.isGlobal(identifier)) {
      this.buildsAnything(out, identifier, "global")
      return
    }
    const symbol = certain(() => this.adapter.symbolAt(identifier))
    if (this.nodeCounts(identifier)) this.buildsAnything(out, identifier, "everywhere")
    if (symbol !== undefined) this.symbolReference(symbol, out, !this.inertOrPanic(identifier))
  }

  /** `inertUse`, where a contained checker panic while judging the use makes it an escape: the reading
   * before T-P0-69 for that one name, never a reason to widen the whole unit to `universal` (T-CHK-13). */
  private inertOrPanic(identifier: Node): boolean {
    try {
      return this.inertUse(identifier)
    } catch (error) {
      if (!(error instanceof CheckerPanicError)) throw error
      return false
    }
  }

  /** A use of a name that never hands the object it holds to other code (T-P0-69): its
   * declared name, `typeof`, the right of `in`, the base of a read whose value is a primitive
   * (no write target), or an argument of a lib or package function value (`inertCall`) that
   * returns a primitive or an array of primitives, is no mutator, and whose other arguments are
   * primitives; or a match with it (T-P6-87): the receiver of a called `test` / `exec`
   * (`lastIndexFreeCall`) or the pattern of a string member (`patternOf`). Anything else is an
   * escape: the code can hand the object to a write. */
  private inertUse(identifier: Node): boolean {
    const parent = identifier.parent
    if (parent === undefined) return false
    // (`export { C }` gives the value out.)
    if (parent.kind !== SyntaxKind.ExportSpecifier && isDeclaredName(identifier)) return true
    let use: Node = identifier
    let at: Node | undefined = parent
    while (at !== undefined && isWrapper(at)) {
      use = at
      at = at.parent
    }
    if (at === undefined) return false
    switch (at.kind) {
      case SyntaxKind.TypeOfExpression:
        return true
      case SyntaxKind.BinaryExpression: {
        const view = at as unknown as { readonly right: Node; readonly operatorToken: Node }
        return (view.operatorToken.kind === SyntaxKind.InKeyword || view.operatorToken.kind === SyntaxKind.InstanceOfKeyword) && same(view.right, use)
      }
      // `new C()`, `class D extends C`: the code gets an instance, which leads to its class by its prototype only.
      case SyntaxKind.NewExpression:
      case SyntaxKind.ExpressionWithTypeArguments:
        return same((at as unknown as { readonly expression: Node }).expression, use)
      case SyntaxKind.PropertyAccessExpression:
        if (this.ownStatic(at)) return true
      // falls through
      case SyntaxKind.ElementAccessExpression:
        return same((at as unknown as { readonly expression: Node }).expression, use) && (this.primitiveRead(at) || this.functionRead(at) || this.lastIndexFreeCall(at) || this.readingCall(at))
      case SyntaxKind.CallExpression:
        return (at as unknown as { readonly arguments: readonly Node[] }).arguments.some((arg) => same(arg, use)) && (this.inertCall(at, use) || this.patternOf(at, use))
      case SyntaxKind.SpreadElement:
        return this.holdsPrimitives(use)
      case SyntaxKind.SpreadAssignment:
        return this.flat(use)
      case SyntaxKind.ForOfStatement:
        return same((at as unknown as { readonly expression: Node }).expression, use) && (this.holdsPrimitives(use) || this.takesPrimitives((at as unknown as { readonly initializer: Node }).initializer, use))
      case SyntaxKind.VariableDeclaration:
        return this.takesPrimitives(at, use)
      default:
        return false
    }
  }

  /** A list (or tuple) of primitives, by its type: what an iteration gives out is no object. */
  private holdsPrimitives(expression: Node): boolean {
    const isFlat = (type: TypeRef): boolean => {
      if (!(this.hasFact(type, "array") || this.hasFact(type, "tuple"))) return false
      const elements = certain(() => this.adapter.typeArguments(type))
      return elements !== undefined && elements.every((element) => this.isPrimitive(element))
    }
    const bare = strip(expression)
    if (bare.kind !== SyntaxKind.Identifier) return this.believe(bare, isFlat)
    const type = this.declaredType(bare)
    return type !== undefined && isFlat(type)
  }

  /** The type of a value that is a constant, as its declaration says it, and not what a cast or a narrowing claims where it is used
   * (T-P6-560). The declaration can be believed: a constant is only of interest where it is extracted, and extracted code makes up no type. */
  private declaredType(expression: Node): TypeRef | undefined {
    const bare = strip(expression)
    if (bare.kind !== SyntaxKind.Identifier) return this.believe(bare, () => true) ? certain(() => this.adapter.typesAt([bare]))[0] : undefined
    const symbol = certain(() => this.adapter.symbolAt(bare))
    return symbol === undefined ? undefined : certain(() => this.adapter.typeOfSymbol(this.adapter.canonicalSymbol(symbol)))
  }

  /** Nothing between the declaration of a constant and this use of it claims another type: what the checker derives from it is true. */
  private isPlain(use: Node): boolean {
    let at = use
    while (at.kind === SyntaxKind.ParenthesizedExpression || at.kind === SyntaxKind.NonNullExpression || at.kind === SyntaxKind.SatisfiesExpression) at = (at as unknown as { readonly expression: Node }).expression
    if (at.kind !== SyntaxKind.Identifier) return false
    const declared = this.declaredType(at)
    const seen = certain(() => this.adapter.typesAt([at]))[0]
    return declared !== undefined && seen !== undefined && this.adapter.typeId(declared) === this.adapter.typeId(seen)
  }

  /** The declared types of what a member of a constant can hold; `undefined`: nobody knows. */
  private memberTypes(access: Node): readonly TypeRef[] | undefined {
    const view = access as unknown as { readonly expression: Node; readonly name?: Node; readonly argumentExpression?: Node }
    const object = this.declaredType(view.expression)
    if (object === undefined) return undefined
    const names = view.argumentExpression === undefined ? [textOf(view.name) ?? ""] : this.stringKeys(view.argumentExpression, true)
    const found: TypeRef[] = []
    for (const part of certain(() => this.adapter.unionParts(object))) {
      if (NOTHING.some((fact) => this.hasFact(part, fact))) continue
      const others = certain(() => this.adapter.indexInfos(part)).map(({ value }) => value)
      if (names === undefined) {
        // A list has its members by a number.
        const isList = this.hasFact(part, "array") || this.hasFact(part, "tuple")
        const own = isList ? certain(() => this.adapter.typeArguments(part)) : certain(() => this.adapter.properties(part)).map((property) => certain(() => this.adapter.typeOfSymbol(property)))
        if (own === undefined || own.some((type) => type === undefined) || own.length + others.length === 0) return undefined
        pushAll(found, [...(own as readonly TypeRef[]), ...others])
        continue
      }
      for (const name of names) {
        const property = certain(() => this.adapter.propertyNamed(part, name))
        const type = property === undefined ? undefined : certain(() => this.adapter.typeOfSymbol(property))
        if (type !== undefined) found.push(type)
        else if (others.length > 0) pushAll(found, others)
        else return undefined
      }
    }
    return found
  }

  /** A declaration, or the declaration of a `for…of`, whose pattern gives names to primitives only, at any depth
   * (`for (const [unit, size] of UNITS)`): no name holds an object of what it takes apart. */
  private takesPrimitives(declaration: Node, use: Node | undefined): boolean {
    if (use !== undefined && !this.isPlain(use)) return false
    if (declaration.kind === SyntaxKind.VariableDeclarationList) return children(declaration).every((d) => this.takesPrimitives(d, undefined))
    if ((declaration as unknown as { readonly type?: Node }).type !== undefined) return false
    const name = (declaration as unknown as { readonly name?: Node }).name
    if (name === undefined || (name.kind !== SyntaxKind.ArrayBindingPattern && name.kind !== SyntaxKind.ObjectBindingPattern)) return false
    return children(name).every((element) => {
      // A hole: `[, size]`.
      const named = (element as unknown as { readonly name?: Node }).name
      if (named === undefined) return true
      if (named.kind !== SyntaxKind.Identifier) return this.takesPrimitives(element, undefined)
      const type = certain(() => this.adapter.typesAt([named]))[0]
      return type !== undefined && this.isPrimitive(type)
    })
  }

  /** `XS.includes(v)`, `XS.map((x) => …)` (T-P6-321): a call of a library member that writes nothing and gives out neither its
   * receiver nor a live view of it nor an object it holds: a primitive, or a new container of a list of primitives. The member
   * hands its receiver to a callback as the last argument, so a callback is an arrow function that has no parameter for it
   * (every such member gives it third or later). */
  private readingCall(access: Node): boolean {
    if (access.kind !== SyntaxKind.PropertyAccessExpression || !isCalled(access)) return false
    if (MUTATING_NAMES.has(textOf((access as unknown as { readonly name: Node }).name) ?? "")) return false
    const origin = resolveOrigin(this.adapter, this.program, access)
    const ref = origin?.k === "lib" ? builtinRefOfOrigin(origin) : undefined
    if (ref === undefined) return false
    let at = access
    while (isWrapper(at.parent as Node)) at = at.parent as Node
    const call = at.parent as unknown as Node & { readonly arguments: readonly Node[]; readonly typeArguments?: unknown }
    if (call.typeArguments !== undefined || !this.isDeclaredResult(call) || !this.isPlain((access as unknown as { readonly expression: Node }).expression)) return false
    const result = certain(() => this.adapter.typesAt([call]))[0]
    const flat = this.holdsPrimitives((access as unknown as { readonly expression: Node }).expression)
    if (result === undefined || !(this.isPrimitive(result) || (flat && builtinRow(ref).facts.result.k === "fresh"))) return false
    return callsNoArgument(builtinRow(ref)) || call.arguments.every((arg) => this.values.isPrimitive(arg) || (flat && takesNoReceiver(strip(arg))))
  }

  /** A read whose value is a primitive and which is no write target (an assignment,
   * `++`/`--`, `delete`, a `for…in/of` target, or an element of a literal, which may be a
   * destructuring target). */
  private primitiveRead(access: Node): boolean {
    return this.memberRead(access, (type) => this.isPrimitive(type))
  }

  /** `T[0]` where a function is read out of a table and not called on it: whoever gets the function does not get the table
   * (called on the table, the function has it as `this`). */
  private functionRead(access: Node): boolean {
    const plain = (type: TypeRef): boolean => {
      if (this.hasFact(type, "union")) return certain(() => this.adapter.unionParts(type)).every(plain)
      return this.isPrimitive(type) || (certain(() => this.adapter.callSignatures(type)).length > 0 && certain(() => this.adapter.properties(type)).length === 0)
    }
    return this.memberRead(access, plain)
  }

  /** A member that is only read, of a type the reader can hand on. */
  private memberRead(access: Node, harmless: (type: TypeRef) => boolean): boolean {
    // Called there, it has the constant as its `this`, and a key can name a method, whatever its type says.
    if (invokedThrough(access)) return false
    let use: Node = access
    let at = access.parent
    while (at !== undefined && isWrapper(at)) {
      use = at
      at = at.parent
    }
    if (at === undefined) return false
    switch (at.kind) {
      case SyntaxKind.BinaryExpression: {
        const view = at as unknown as { readonly left: Node; readonly operatorToken: Node }
        if (view.operatorToken.kind >= SyntaxKind.FirstAssignment && view.operatorToken.kind <= SyntaxKind.LastAssignment && same(view.left, use)) return false
        break
      }
      case SyntaxKind.PrefixUnaryExpression:
      case SyntaxKind.PostfixUnaryExpression: {
        const op = (at as unknown as { readonly operator: SyntaxKind }).operator
        if (op === SyntaxKind.PlusPlusToken || op === SyntaxKind.MinusMinusToken) return false
        break
      }
      case SyntaxKind.DeleteExpression:
      case SyntaxKind.ArrayLiteralExpression:
      case SyntaxKind.ObjectLiteralExpression:
      case SyntaxKind.PropertyAssignment:
      case SyntaxKind.ShorthandPropertyAssignment:
      case SyntaxKind.SpreadElement:
      case SyntaxKind.SpreadAssignment:
        return false
      case SyntaxKind.ForInStatement:
      case SyntaxKind.ForOfStatement:
        if (same((at as unknown as { readonly initializer: Node }).initializer, use)) return false
        break
      default:
        break
    }
    return this.memberTypes(access)?.every(harmless) === true
  }

  /** A call of a function VALUE that user code cannot substitute, built in or of a package whose
   * code was read (`onlyReads`): a bare name that resolves to a lib global or a package export,
   * or a member of a lib global or of a module namespace object, such as `Object.hasOwn`,
   * `Object.keys`, `Record.keys`; never a method looked up on another receiver, a package
   * export object included, whose members user code may assign, implement or override. It is no
   * mutator, whose argument `use` is no function and whose other arguments are primitives
   * (a function, or an object holding a method at any depth, could be called with `use`, as an
   * argument or as `this`, and write it) and that returns a primitive or an array of primitives
   * (so it returns no argument object). */
  private inertCall(call: Node, use: Node): boolean {
    const view = call as unknown as { readonly expression: Node; readonly arguments: readonly Node[]; readonly typeArguments?: unknown }
    if (view.typeArguments !== undefined || !this.isPlain(use)) return false
    const callee = strip(view.expression)
    let member: string | undefined
    let row: BuiltinRow | undefined
    // What a read function gives is known from its code, and no type is asked: a number, or a new list of texts.
    let isRead = false
    if (callee.kind === SyntaxKind.Identifier) {
      isRead = !this.libGlobal(callee)
      if (isRead && !this.onlyReads(callee, use)) return false
      member = textOf(callee)
    } else if (callee.kind === SyntaxKind.PropertyAccessExpression) {
      const access = callee as unknown as { readonly expression: Node; readonly name: Node }
      const receiver = strip(access.expression)
      if (receiver.kind !== SyntaxKind.Identifier || !(this.libGlobal(receiver) || this.isNamespace(receiver))) return false
      const origin = resolveOrigin(this.adapter, this.program, callee) // its reads are contained in origin.ts, as in `isBuiltin`
      isRead = origin?.k !== "lib"
      if (isRead && !this.onlyReads(callee, use)) return false
      member = textOf(access.name)
      const ref = origin?.k === "lib" ? builtinRefOfOrigin(origin) : undefined
      row = ref === undefined ? undefined : builtinRow(ref)
    }
    if (member === undefined || MUTATING_NAMES.has(member) || !(isRead || this.isDeclaredResult(call))) return false
    const [type, result] = certain(() => this.adapter.typesAt([use, call]))
    if (type === undefined || result === undefined || this.callable(type)) return false
    if (!(row !== undefined && callsNoArgument(row)) && view.arguments.some((arg) => !same(arg, use) && !this.values.isPrimitive(arg))) return false
    if (isRead || this.isPrimitive(result)) return true
    if (!this.hasFact(result, "array")) return false
    const elements = certain(() => this.adapter.typeArguments(result))
    return elements !== undefined && elements.length === 1 && this.isPrimitive(elements[0] as TypeRef)
  }

  /** A value that is no object, or one the expression makes and that holds nothing but such values: it leads to no state. */
  private ownValue(value: Node): boolean {
    const bare = strip(value)
    if (this.believe(bare, (type) => this.isPrimitive(type))) return true
    const view = bare as unknown as { readonly expression: Node; readonly arguments?: readonly Node[]; readonly initializer: Node; readonly whenTrue: Node; readonly whenFalse: Node }
    switch (bare.kind) {
      case SyntaxKind.OmittedExpression:
        return true
      case SyntaxKind.ArrayLiteralExpression:
      case SyntaxKind.ObjectLiteralExpression:
        return children(bare).every((part) => this.ownValue(part))
      case SyntaxKind.PropertyAssignment:
        return this.ownValue(view.initializer)
      case SyntaxKind.SpreadAssignment:
        return this.flat(view.expression)
      case SyntaxKind.ConditionalExpression:
        return this.ownValue(view.whenTrue) && this.ownValue(view.whenFalse)
      case SyntaxKind.NewExpression:
        return this.libGlobal(strip(view.expression)) && (view.arguments ?? []).every((arg) => this.ownValue(arg))
      case SyntaxKind.CallExpression:
        return this.holdsPrimitives(bare) && this.givesNew(bare)
      default:
        return false
    }
  }

  /** A module constant that is an object literal of values that are no objects: a copy of it (`{ ...T }`) holds nothing of it. */
  private flat(expression: Node): boolean {
    const bare = strip(expression)
    if (bare.kind === SyntaxKind.ObjectLiteralExpression) {
      return children(bare).every((property) => {
        const view = property as unknown as { readonly name: Node; readonly initializer?: Node; readonly expression: Node }
        if (property.kind === SyntaxKind.SpreadAssignment) return this.flat(view.expression)
        if (property.kind !== SyntaxKind.PropertyAssignment && property.kind !== SyntaxKind.ShorthandPropertyAssignment) return false
        return this.believe(view.initializer ?? view.name, (type) => this.isPrimitive(type))
      })
    }
    if (bare.kind !== SyntaxKind.Identifier) return false
    const found: Pick<Summary, "refs" | "modules" | "escapes"> = { refs: new Set(), modules: new Set(), escapes: new Set() }
    const symbol = certain(() => this.adapter.symbolAt(bare))
    if (symbol !== undefined) this.symbolReference(symbol, found)
    const [key, ...more] = found.refs
    const unit = key === undefined || more.length > 0 ? undefined : this.unitByKey.get(key)
    const init = unit === undefined ? undefined : this.constInitializer(unit)
    return init !== undefined && strip(init).kind === SyntaxKind.ObjectLiteralExpression && this.flat(init)
  }

  /** A client can get the function this code is of: its statement is exported, its file is a script, or a declaration that a
   * client can get names it as a value (`export const get2 = get`, `export const api = { get }`, `export const box = new Box()`). */
  private exported(node: Node): boolean {
    let at = node
    while (at.parent !== undefined && at.parent.kind !== SyntaxKind.SourceFile) at = at.parent
    const units = this.unitsByFile.get(relPath(this.repoRoot, (at.parent as SourceFile).fileName)) ?? []
    return units.some((unit) => same(unit.statement, at) && this.clientUnits().has(unit.key))
  }

  private gettable: ReadonlySet<string> | undefined

  /** The declarations a client of the program can get. */
  private clientUnits(): ReadonlySet<string> {
    if (this.gettable !== undefined) return this.gettable
    const found = new Set<string>()
    const queue = [...this.unitByKey.values()].filter((unit) => hasModifier(unit.statement, SyntaxKind.ExportKeyword) || unit.statement.kind === SyntaxKind.ExportDeclaration || unit.statement.kind === SyntaxKind.ExportAssignment || !isModule(unit.file))
    for (let unit = queue.pop(); unit !== undefined; unit = queue.pop()) {
      if (found.has(unit.key)) continue
      found.add(unit.key)
      const named: Pick<Summary, "refs" | "modules" | "escapes"> = { refs: new Set(), modules: new Set(), escapes: new Set() }
      this.namedAsValue(unit.node, named)
      for (const key of named.refs) queue.push(this.unitByKey.get(key) as Unit)
    }
    this.gettable = found
    return found
  }

  /** What the code names, but for the functions it only calls. */
  private namedAsValue(node: Node, out: Pick<Summary, "refs" | "modules" | "escapes">): void {
    if (node.kind >= SyntaxKind.FirstTypeNode && node.kind <= SyntaxKind.LastTypeNode) return
    if (node.kind === SyntaxKind.PropertyAccessExpression) {
      // The name of a member is declared where its type is, which gives nobody that code; what `ns.name` names is exported. The
      // object a member is called on is given to nobody, nor is `new Box()` in `new Box().n`: a call's result is judged where it is given on.
      const base = strip((node as unknown as { readonly expression: Node }).expression)
      if (base.kind === SyntaxKind.NewExpression) for (const arg of (base as unknown as { readonly arguments?: readonly Node[] }).arguments ?? []) this.namedAsValue(arg, out)
      else if (base.kind !== SyntaxKind.Identifier || !isCalled(node)) this.namedAsValue(base, out)
      return
    }
    if (node.kind === SyntaxKind.Identifier && !isCalled(node)) {
      const symbol = certain(() => (node.parent?.kind === SyntaxKind.ShorthandPropertyAssignment ? this.adapter.shorthandValueSymbol(node.parent) : this.adapter.symbolAt(node)))
      if (symbol !== undefined) this.symbolReference(symbol, out)
    }
    for (const child of children(node)) this.namedAsValue(child, out)
  }

  /** The target of an assignment, a pattern included, that is no local and no member of a fresh object. */
  private storesInto(left: Node, constructing: boolean): boolean {
    const target = strip(left)
    switch (target.kind) {
      case SyntaxKind.OmittedExpression:
        return false
      case SyntaxKind.Identifier:
        return !this.isLocal(target)
      case SyntaxKind.PropertyAccessExpression:
      case SyntaxKind.ElementAccessExpression:
        return !this.isFreshBase(strip((target as unknown as { readonly expression: Node }).expression), constructing)
      case SyntaxKind.ArrayLiteralExpression:
      case SyntaxKind.ObjectLiteralExpression:
        return children(target).some((part) => this.storesInto(part, constructing))
      case SyntaxKind.ShorthandPropertyAssignment: {
        const symbol = certain(() => this.adapter.shorthandValueSymbol(target))
        const declaration = symbol === undefined ? undefined : certain(() => this.adapter.primaryDeclaration(symbol))
        return declaration === undefined || !inBlock(declaration)
      }
      case SyntaxKind.PropertyAssignment:
        return this.storesInto((target as unknown as { readonly initializer: Node }).initializer, constructing)
      case SyntaxKind.SpreadElement:
      case SyntaxKind.SpreadAssignment:
        return this.storesInto((target as unknown as { readonly expression: Node }).expression, constructing)
      case SyntaxKind.BinaryExpression:
        return this.storesInto((target as unknown as { readonly left: Node }).left, constructing)
      default:
        return true
    }
  }

  /** Code that keeps an object where other code finds it, or gives it to a client: in a module binding, in an object or a
   * container it did not make, in a field of an instance a client can make, as the result of a function a client can call. A
   * local of its own is no such place, and code of the program that calls the function is judged with it. */
  private storesObject(node: Node, constructing: boolean): boolean {
    const object = (value: Node | undefined): boolean => value !== undefined && !this.ownValue(value)
    // The code that makes an instance reaches what its fields hold, and is judged with it; only a client makes one elsewhere.
    if (node.kind === SyntaxKind.PropertyDeclaration) return this.exported(node) && object((node as unknown as { readonly initializer?: Node }).initializer)
    if (givesOut(node)) {
      const view = node as unknown as { readonly expression?: Node; readonly body?: Node }
      return object(node.kind === SyntaxKind.ArrowFunction ? view.body : view.expression) && this.exported(node)
    }
    if (node.kind === SyntaxKind.BinaryExpression) {
      const view = node as unknown as { readonly left: Node; readonly right: Node; readonly operatorToken: Node }
      const op = view.operatorToken.kind
      if (op < SyntaxKind.FirstAssignment || op > SyntaxKind.LastAssignment || !object(view.right)) return false
      return this.storesInto(view.left, constructing)
    }
    if (node.kind === SyntaxKind.ForOfStatement) {
      const target = (node as unknown as { readonly initializer: Node }).initializer
      return target.kind !== SyntaxKind.VariableDeclarationList && this.storesInto(target, constructing)
    }
    if (this.handsToPackage(node, object)) return true
    if (node.kind !== SyntaxKind.CallExpression) return false
    const view = node as unknown as { readonly expression: Node; readonly arguments: readonly Node[] }
    const callee = strip(view.expression)
    return callee.kind === SyntaxKind.PropertyAccessExpression && MUTATING_NAMES.has(textOf((callee as unknown as { readonly name: Node }).name) ?? "") && !this.freshCall(callee, constructing) && view.arguments.some(object)
  }

  /** Code of a package gets an object: an argument of a function or a class the package declares, or anything at all where such a one is
   * named and not called (`[K].forEach(emit)`, the base of a class). The package can hold a function of the program from before and
   * run it on the object, or give the object back to code that asks for it, and does nothing wrong (T-P6-467). */
  private handsToPackage(node: Node, object: (value: Node) => boolean): boolean {
    if ((node.kind !== SyntaxKind.Identifier && node.kind !== SyntaxKind.PropertyAccessExpression) || isDeclaredName(node) || !this.ofPackage(node)) return false
    const given = argumentsGiven(node)
    if (given !== undefined) return given.some(object)
    return !onlyTested(node) && !this.believe(node, (type) => !this.runs(type))
  }

  /** A function of a package whose code was read ({@link readFunctionAt}), and is the one installed: it reads the object `use` and does
   * nothing else with it. It says so of an object that runs no code when it is read, which is for `staysPut` to know. */
  private onlyReads(callee: Node, use: Node): boolean {
    const read = this.readFunction(callee)
    if (read?.differs !== undefined) for (const key of this.named(use)) this.differs.set(key, read)
    return read !== undefined && read.differs === undefined
  }

  /** By the import that `callee` begins with, in the module itself: `R.keys`, `keys`, `Record.keys`. Any other way to such a function (a
   * module between, a name of the program's own) is not followed. */
  private readFunction(callee: Node): ReadFunction | undefined {
    const members: string[] = []
    let root = callee
    while (root.kind === SyntaxKind.PropertyAccessExpression) {
      members.unshift(textOf((root as unknown as { readonly name: Node }).name) ?? "")
      root = (root as unknown as { readonly expression: Node }).expression
    }
    if (root.kind !== SyntaxKind.Identifier) return undefined
    const symbol = certain(() => this.adapter.symbolAt(root))
    const [bound] = symbol === undefined ? [] : certain(() => this.adapter.declarationsOf(symbol, (path) => this.files.has(path.toLowerCase())))
    if (bound === undefined) return undefined
    const imported = bound.kind === SyntaxKind.NamespaceImport ? [] : bound.kind === SyntaxKind.ImportSpecifier ? [textOf((bound as unknown as { readonly propertyName?: Node }).propertyName ?? (bound as unknown as { readonly name: Node }).name) ?? ""] : undefined
    let statement: Node | undefined = bound
    while (statement !== undefined && statement.kind !== SyntaxKind.ImportDeclaration) statement = statement.parent
    if (imported === undefined || statement === undefined) return undefined
    return readFunctionAt((root.getSourceFile() as SourceFile).fileName, (statement as unknown as { readonly moduleSpecifier: { readonly text: string } }).moduleSpecifier.text, [...imported, ...members])
  }

  /** The functions handed a constant that are on the list of read ones, and are not the code that was read, by the constant. */
  private readonly differs = new Map<string, ReadFunction>()

  /** The declarations an expression names. */
  private named(node: Node): ReadonlySet<string> {
    const out: Pick<Summary, "refs" | "modules" | "escapes"> = { refs: new Set(), modules: new Set(), escapes: new Set() }
    this.namedAsValue(node, out)
    return out.refs
  }

  /** The functions of packages that each declaration is handed to where code the model does not run names it, by its place (`file:name`).
   * A row of a library that extracted code calls is modelled, and has an entry of its own. */
  private handedTo(): ReadonlyMap<string, readonly string[]> {
    const found = new Map<string, Set<string>>()
    const visit = (node: Node): void => {
      const given = (node.kind === SyntaxKind.Identifier || node.kind === SyntaxKind.PropertyAccessExpression) && !isDeclaredName(node) ? argumentsGiven(node) : undefined
      if (given !== undefined && this.ofPackage(node)) {
        const read = this.readFunction(node)
        const origin = resolveOrigin(this.adapter, this.program, node)
        const says = read !== undefined && read.differs === undefined ? `${read.what}, whose code was read and only reads it` : `\`${origin?.k === "package" ? origin.export : ""}\` of the package ${origin?.k === "package" ? origin.pkg : ""}, which is assumed not to write it`
        for (const value of given) for (const key of this.named(value)) found.set(key, (found.get(key) ?? new Set()).add(says))
      }
      for (const child of children(node)) visit(child)
    }
    for (const unit of this.unitByKey.values()) {
      if (this.unmodelledCode(unit) === undefined) continue
      try {
        visit(unit.node)
      } catch (error) {
        // The code could not be read. The entry speaks of all code outside the program, and leaves out a name.
        if (!(error instanceof CheckerPanicError)) throw error
      }
    }
    return new Map([...found].map(([key, says]) => { const unit = this.unitByKey.get(key) as Unit; return [`${unit.rel}:${unit.name}`, [...says].sort()] }))
  }

  /** `use` is the FIRST argument of a built-in member of a primitive string (`s.match(R)`, `search`, `replace`, `split`,
   * …, T-P6-87). For a constant regular expression (`regexConstant`) the member calls the realm's own method of it
   * (`RegExp.prototype[match]`, ECMA-262 §22.2.6), which keeps no reference to it, hands it to no code (a replacement
   * function gets strings) and returns strings; what it can write is `lastIndex`, which `regexConstant` rules out. A
   * lookup table (`inertTable`), which holds no function, is converted to a string. No other unit's escapes are asked.
   * A later argument is not covered: the first one can be an object whose `[Symbol.replace]` user code wrote, and it gets them. */
  private patternOf(call: Node, use: Node): boolean {
    const view = call as unknown as { readonly expression: Node; readonly arguments: readonly Node[] }
    const callee = strip(view.expression)
    if (callee.kind !== SyntaxKind.PropertyAccessExpression || !same(view.arguments[0], use)) return false
    if (!this.isBuiltin(callee)) return false
    const { expression } = callee as unknown as { readonly expression: Node }
    // Under a type that is made up any object can stand there, with a member of that name.
    return this.believe(expression, (type) => this.isPrimitive(type))
  }

  /** A lib global such as `Object`: every declaration of its symbol is in the TypeScript lib
   * (its members are the realm's, unmodified by assumption, EL-COMP-007 §10). */
  private libGlobal(identifier: Node): boolean {
    const symbol = certain(() => this.adapter.symbolAt(identifier))
    if (symbol === undefined) return false
    const paths = this.adapter.declarationPaths(certain(() => this.adapter.canonicalSymbol(symbol)))
    return paths.length > 0 && paths.every(isEsLibraryPath)
  }

  /** A type with a call signature, or one that may hold a function (`any`, `unknown`, an object type of a union part). */
  private callable(type: TypeRef): boolean {
    if (this.hasFact(type, "any") || this.hasFact(type, "unknown") || this.hasFact(type, "error")) return true
    if (this.hasFact(type, "union")) return certain(() => this.adapter.unionParts(type)).some((part) => this.callable(part))
    return certain(() => this.adapter.callSignatures(type)).length > 0
  }

  private moduleReference(identifier: Node, out: Summary): void {
    const symbol = certain(() => this.adapter.symbolAt(identifier))
    if (symbol !== undefined) this.symbolReference(symbol, out)
  }

  private symbolReference(initial: SymbolRef, out: Pick<Summary, "refs" | "modules" | "escapes">, escaping = true): void {
    const symbol = certain(() => this.adapter.canonicalSymbol(initial))
    for (const declaration of certain(() => this.adapter.declarationsOf(symbol, (path) => this.files.has(path.toLowerCase())))) {
      const declarationFile = certain(() => this.adapter.sourceFileOf(declaration))
      const file = declarationFile === undefined ? undefined : this.files.get(declarationFile.fileName.toLowerCase())
      if (file === undefined) continue
      if (declaration.kind === SyntaxKind.SourceFile) {
        out.modules.add(relPath(this.repoRoot, file.fileName))
        continue
      }
      const unit = this.unitOf(file, declaration)
      if (unit === undefined) continue
      out.refs.add(unit.key)
      // A local or a parameter of a member holds nothing of the class but what the code of the member gives it by the name of the class.
      if (escaping && !(unit.node.kind === SyntaxKind.ClassDeclaration && inMember(declaration, unit.node))) out.escapes.add(unit.key)
    }
  }

  private dynamicImport(argument: Node | undefined, call: Node, out: Summary): void {
    const specifier = argument === undefined ? undefined : strip(argument)
    if (specifier === undefined || (specifier.kind !== SyntaxKind.StringLiteral && specifier.kind !== SyntaxKind.NoSubstitutionTemplateLiteral)) {
      this.buildsAnything(out, call, "global")
      return
    }
    const symbol = certain(() => this.adapter.symbolAt(specifier))
    const name = textOf(specifier) ?? ""
    // The checker resolves no name in a `require`: it can be a file of the program (T-P6-539).
    const isUnknown = symbol === undefined && !isOfNode(name)
    if (this.handsOutLoader(specifier, "namespace") || this.wholeCounts(name, call)) this.buildsAnything(out, call, "everywhere")
    if (isUnknown) this.buildsAnything(out, call, "everywhere", filesAskedFor(this.files, call.getSourceFile() as SourceFile, specifier).length === 0)
    if (symbol !== undefined) this.symbolReference(symbol, out)
  }

  /** `taken` out of the module that `specifier` names runs a text or loads a file (`node-modules.ts`). A name of Node loads the module of
   * Node, also where the project maps it to a file of its own. */
  private handsOutLoader(specifier: Node, taken: Taken, onward = false): boolean {
    const name = textOf(specifier) ?? ""
    if (handsOutLoader(name, taken, onward)) return true
    if (!name.startsWith("#")) return false
    // `#vm`, declared by hand: the package file says what it loads, and nobody reads that here.
    const symbol = certain(() => this.adapter.symbolAt(specifier))
    return symbol !== undefined && certain(() => this.adapter.declarationsOf(symbol)).some(({ kind }) => kind === SyntaxKind.ModuleDeclaration)
  }

  /** The unit is an import or an export of a value that runs a text or loads a file. It counts by itself: another file can call what it
   * hands on, and that code names nothing of Node. */
  private importsLoader(unit: Unit): boolean {
    try {
      return this.importsLoaderByName(unit)
    } catch (error) {
      // The checker failed on a name or on the module: it may be one.
      if (!(error instanceof CheckerPanicError)) throw error
      return true
    }
  }

  private importsLoaderByName(unit: Unit): boolean {
    const view = unit.statement as unknown as ImportOrExport
    if (view.isTypeOnly === true) return false
    if (unit.statement.kind === SyntaxKind.ImportEqualsDeclaration && view.moduleReference?.kind !== SyntaxKind.ExternalModuleReference) {
      // `import q = p`: another name of the value.
      let root = view.moduleReference as (Node & { readonly left?: Node }) | undefined
      while (root?.kind === SyntaxKind.QualifiedName) root = root.left
      return root !== undefined && this.nodeValue(root) !== undefined
    }
    if (unit.statement.kind === SyntaxKind.ImportEqualsDeclaration) return this.handsOutLoader(view.moduleReference!.expression!, "namespace", true)
    if (unit.statement.kind === SyntaxKind.ExportDeclaration && view.moduleSpecifier === undefined) {
      // `export { p }` of a name that this file imports or declares.
      return (view.exportClause?.elements ?? []).some((element) => {
        const { isTypeOnly, propertyName, name } = element as unknown as { readonly isTypeOnly?: boolean; readonly propertyName?: Node; readonly name: Node }
        const held = isTypeOnly === true ? undefined : this.nodeValue(propertyName ?? name)
        return held !== undefined && (held.member === undefined || memberOfNode(held.module, held.member) === "options")
      })
    }
    if (view.moduleSpecifier === undefined) return false
    if (unit.statement.kind === SyntaxKind.ExportDeclaration) {
      const clause = view.exportClause
      return this.handsOutLoader(view.moduleSpecifier, clause === undefined ? "all" : clause.elements === undefined ? "namespace" : this.loadersNamed(view.moduleSpecifier, clause.elements, true), true)
    }
    if (unit.statement.kind !== SyntaxKind.ImportDeclaration) return false
    const clause = view.importClause
    // `import "m"` takes nothing out of it, but runs what `m` is.
    if (clause === undefined) return this.handsOutLoader(view.moduleSpecifier, [])
    if (clause.isTypeOnly === true || clause.phaseModifier === SyntaxKind.TypeKeyword) return false
    const bindings = clause.namedBindings
    if (bindings !== undefined && bindings.elements === undefined && this.handsOutLoader(view.moduleSpecifier, "namespace")) return true
    const names = [...(clause.name === undefined ? [] : ["default"]), ...this.loadersNamed(view.moduleSpecifier, bindings?.elements ?? [])]
    return names.length > 0 && this.handsOutLoader(view.moduleSpecifier, names)
  }

  /** Where the unit takes a debugger: it imports one, or it asks `import()`, `require` or `getBuiltinModule` for it by its name. A name that
   * nobody knows here is not one: the text of built code is not known either. */
  private takesDebugger(unit: Unit): Node | undefined {
    try {
      return this.takesDebuggerByName(unit)
    } catch (error) {
      // The name that `import()` or `require` is given could not be read: it may be one (T-P6-618).
      if (!(error instanceof CheckerPanicError)) throw error
      return unit.node
    }
  }

  private takesDebuggerByName(unit: Unit): Node | undefined {
    if (this.importsLoader(unit)) {
      const { moduleSpecifier, moduleReference } = unit.statement as unknown as ImportOrExport
      return isDebugger(textOf((moduleSpecifier ?? moduleReference?.expression)!) ?? "") ? unit.statement : undefined
    }
    const queue: Node[] = [unit.node]
    for (let node = queue.pop(); node !== undefined; node = queue.pop()) {
      pushAll(queue, children(node))
      if (node.kind === SyntaxKind.NewExpression && this.runsDebugger(node, strip((node as unknown as { readonly expression: Node }).expression))) return node
      if (node.kind !== SyntaxKind.CallExpression) continue
      const view = node as unknown as { readonly expression: Node; readonly arguments: readonly Node[] }
      const callee = strip(view.expression)
      const asks = callee.kind === SyntaxKind.ImportKeyword || textOf(callee) === "require" || writtenMember(callee) === "getBuiltinModule" || textOf(callee) === "getBuiltinModule"
      const names = asks && view.arguments[0] !== undefined ? this.stringKeys(strip(view.arguments[0])) : undefined
      if (names?.some(isDebugger) === true || this.runsDebugger(node, callee)) return node
      // `process.kill(pid, "SIGUSR1")`: written out, or in a `const`.
      if (writtenMember(callee) === "kill" && !this.declaredByProgram("kill", callee) && this.signalsOf(view.arguments)?.some((signal) => OPENS_DEBUGGER.has(signal)) === true) return node
    }
    return undefined
  }

  /** `call` runs a text that names a debugger: `eval`, Function, `node:vm`, a `Worker`, another process. The text stands there, in a list or an object, or
   * in a `const`. */
  private runsDebugger(call: Node, callee: Node): boolean {
    let from = callee
    // `(0, eval)(text)`.
    while (from.kind === SyntaxKind.BinaryExpression) from = strip((from as unknown as { readonly right: Node }).right)
    const named = writtenMember(from) ?? textOf(from) ?? ""
    while (from.kind === SyntaxKind.PropertyAccessExpression) from = ownerOf(from)
    const module = from.kind === SyntaxKind.Identifier ? this.nodeValue(from)?.module.replace(/^node:/, "") : undefined
    if (named !== "eval" && named !== "Function" && !["vm", "worker_threads", "child_process"].includes(module ?? "")) return false
    const queue = [...((call as unknown as { readonly arguments?: readonly Node[] }).arguments ?? [])]
    for (let at = queue.pop(); at !== undefined; at = queue.pop()) {
      if (this.stringKeys(at)?.some(namesDebugger) === true) return true
      const value = strip(at)
      if (value.kind === SyntaxKind.ArrayLiteralExpression) pushAll(queue, children(value))
      if (value.kind === SyntaxKind.TemplateExpression && namesDebugger(value.getText())) return true
    }
    return false
  }

  /** The signals that a call of `kill` can send; `undefined`: one that the source does not show. Without a signal it is SIGTERM. */
  private signalsOf(args: readonly Node[], follows = true): readonly string[] | undefined {
    if (args.some(({ kind }) => kind === SyntaxKind.SpreadElement)) return undefined
    return args[1] === undefined ? [] : this.signalsIn(args[1], follows)
  }

  private signalsIn(given: Node, follows: boolean): readonly string[] | undefined {
    const at = strip(given)
    if (at.kind === SyntaxKind.NumericLiteral) return [String(Number(textOf(at)))]
    if (at.kind === SyntaxKind.Identifier && textOf(at) === "undefined" && this.isGlobal(at)) return []
    if (at.kind === SyntaxKind.ConditionalExpression) {
      const view = at as unknown as { readonly whenTrue: Node; readonly whenFalse: Node }
      const [one, other] = [this.signalsIn(view.whenTrue, follows), this.signalsIn(view.whenFalse, follows)]
      return one === undefined || other === undefined ? undefined : [...one, ...other]
    }
    const names = this.stringKeys(at, true)
    if (names !== undefined) return names
    const values = at.kind === SyntaxKind.Identifier ? this.constValues(at) : undefined
    if (values !== undefined && values.length > 0 && values.every((value) => strip(value).kind === SyntaxKind.NumericLiteral)) return values.map((value) => String(Number(textOf(strip(value)))))
    const [parameter, ...more] = at.kind === SyntaxKind.Identifier && follows ? this.declarationsAt(at) : []
    return parameter?.kind === SyntaxKind.Parameter && more.length === 0 ? this.signalsGiven(parameter) : undefined
  }

  /** What the parameter of a function can be, where every use of the function is a call that shows it: the function is one of this file and no other
   * file has it, it is never a value, and its body does not give the parameter another one. One step only: what a call gives is no parameter again. */
  private signalsGiven(parameter: Node): readonly string[] | undefined {
    const own = parameter.parent!
    const view = parameter as unknown as { readonly name: Node; readonly initializer?: Node; readonly dotDotDotToken?: Node }
    const held = own.kind === SyntaxKind.FunctionDeclaration ? own : own.parent
    const isHeld = own.kind === SyntaxKind.FunctionDeclaration || ((own.kind === SyntaxKind.ArrowFunction || own.kind === SyntaxKind.FunctionExpression) && held?.kind === SyntaxKind.VariableDeclaration && bindingKind(held.parent!) === "const")
    const file = own.getSourceFile() as SourceFile
    const name = (held as unknown as { readonly name?: Node } | undefined)?.name
    if (!isHeld || name?.kind !== SyntaxKind.Identifier || view.dotDotDotToken !== undefined || !isModule(file) || view.name.kind !== SyntaxKind.Identifier) return undefined
    const statement = own.kind === SyntaxKind.FunctionDeclaration ? own : held!.parent!.parent!
    if (hasModifier(statement, SyntaxKind.ExportKeyword)) return undefined
    const index = (own as unknown as { readonly parameters: readonly Node[] }).parameters.findIndex((each) => same(each, parameter))
    const found: string[] = []
    const queue: Node[] = [file]
    for (let node = queue.pop(); node !== undefined; node = queue.pop()) {
      pushAll(queue, children(node))
      if (node.kind !== SyntaxKind.Identifier) continue
      const text = textOf(node)
      if (within(node, own) && (text === "arguments" || text === "eval" || (text === textOf(view.name) && isGivenAValue(node)))) return undefined
      if (text !== textOf(name) || same(node, name)) continue
      // Another thing with the same name, a member too, is not asked for: then the parameter is not known.
      const call = outerOf(node).parent as (Node & { readonly expression?: Node; readonly arguments?: readonly Node[] }) | undefined
      if (call?.kind !== SyntaxKind.CallExpression || !same(call.expression, outerOf(node)) || call.arguments!.slice(0, index + 1).some(({ kind }) => kind === SyntaxKind.SpreadElement)) return undefined
      const given = call.arguments![index] ?? view.initializer
      const signals = given === undefined ? [] : this.signalsIn(given, false)
      if (signals === undefined) return undefined
      pushAll(found, signals)
      if (view.initializer !== undefined) {
        const missing = this.signalsIn(view.initializer, false)
        if (missing === undefined) return undefined
        pushAll(found, missing)
      }
    }
    return found
  }

  /** The call of `kill` at `access` opens no debugger: the source shows its signals, or it is of a child process that the source shows. */
  private killsOnly(access: Node): boolean {
    const callee = outerOf(access)
    const call = callee.parent as (Node & { readonly expression?: Node; readonly arguments?: readonly Node[] }) | undefined
    if (call?.kind !== SyntaxKind.CallExpression || !same(call.expression, callee)) return false
    const owner = access.kind === SyntaxKind.PropertyAccessExpression ? strip(ownerOf(access)) : undefined
    if (owner !== undefined && this.isChild(owner)) return true
    const signals = this.signalsOf(call.arguments!)
    return signals !== undefined && !signals.some((signal) => OPENS_DEBUGGER.has(signal))
  }

  /** A call of a function that starts a process, or a `const` that holds what it gives. */
  private isChild(value: Node): boolean {
    if (value.kind === SyntaxKind.CallExpression) {
      const callee = strip((value as unknown as { readonly expression: Node }).expression)
      const held = callee.kind === SyntaxKind.PropertyAccessExpression ? this.nodeValue(strip(ownerOf(callee))) : callee.kind === SyntaxKind.Identifier ? this.nodeValue(callee) : undefined
      const member = held?.member ?? (callee.kind === SyntaxKind.PropertyAccessExpression ? writtenMember(callee) : undefined)
      return held?.module.replace(/^node:/, "") === "child_process" && ["spawn", "fork", "exec", "execFile"].includes(member ?? "")
    }
    const values = value.kind === SyntaxKind.Identifier ? this.constValues(value) : undefined
    return values !== undefined && values.length > 0 && values.every((each) => strip(each).kind === SyntaxKind.CallExpression && this.isChild(strip(each)))
  }

  /** The names among these that hand out a loader. One that is only a type does not; the checker is asked for a name that would count. */
  private loadersNamed(specifier: Node, elements: readonly Node[], onward = false): readonly string[] {
    return elements.flatMap((element) => {
      const { isTypeOnly, propertyName, name } = element as unknown as { readonly isTypeOnly?: boolean; readonly propertyName?: Node; readonly name: Node }
      const taken = textOf(propertyName ?? name) ?? ""
      if (isTypeOnly === true || !this.handsOutLoader(specifier, [taken], onward)) return []
      const declarations = this.declarationsAt(name)
      const isType = declarations.length > 0 && declarations.every(({ kind }) => kind === SyntaxKind.InterfaceDeclaration || kind === SyntaxKind.TypeAliasDeclaration)
      return isType ? [] : [taken]
    })
  }

  /** What of Node the name holds: a module whole (`member` undefined), or one export. The specifier of the import says what Node loads, and
   * no type does: a `declare module "*"` and the `paths` of the project speak to the checker only. An import from a file of the program is
   * none, for that file counts where it hands such a value on. The global `process`, and one that nobody declared, are `node:process`. */
  private nodeValue(identifier: Node): { readonly module: string; readonly member?: string } | undefined {
    const symbol = certain(() => (identifier.parent?.kind === SyntaxKind.ShorthandPropertyAssignment ? this.adapter.shorthandValueSymbol(identifier.parent) : this.adapter.symbolAt(identifier)))
    if (symbol === undefined) return textOf(identifier) === "process" ? { module: "node:process" } : undefined
    // The name in `export { p }` stands for the import of the same file, and the checker gives the export.
    const own = identifier.parent?.kind === SyntaxKind.ExportSpecifier ? importNamed(identifier.getSourceFile(), textOf(identifier)) : certain(() => this.adapter.declarationsOf(symbol))
    for (const declaration of own) {
      const taken = importedBy(declaration)
      if (taken !== undefined && isOfNode(taken.specifier)) {
        if (taken.name === undefined || taken.name === "default" || isNodeTest(taken.specifier)) return { module: taken.specifier }
        const inside = moduleInside(taken.specifier, taken.name)
        return inside === undefined ? { module: taken.specifier, member: taken.name } : { module: inside }
      }
    }
    const isProcess = (declaration: Node): boolean => textOf((declaration as unknown as { readonly name?: Node }).name) === "process" && !this.programFile(declaration)
    return certain(() => this.adapter.declarationsOf(this.adapter.canonicalSymbol(symbol))).some(isProcess) ? { module: "node:process" } : undefined
  }

  private nodeCounts(identifier: Node): boolean {
    const held = this.nodeValue(identifier)
    if (held === undefined) return false
    if (held.member === undefined) return this.wholeCounts(held.module, identifier)
    return memberOfNode(held.module, held.member) === "options" && this.optionsCount(identifier)
  }

  /** What the code does with the whole object of a module of Node counts (T-P6-522). The uses that do NOT are
   * listed: a member of the list, written out at the object itself; a question about the object; and no other. So what hands the object on
   * counts, however it does so. */
  private wholeCounts(module: string, value: Node): boolean {
    if (!isOfNode(module)) return false
    const members = this.membersShown(value)
    if (members === undefined) return true
    const read = outerOf(value).parent!
    const isRead = read.kind === SyntaxKind.PropertyAccessExpression || read.kind === SyntaxKind.ElementAccessExpression
    return members.some((member) => {
      if (isRead && (storedInto(read) || outerOf(read).parent?.kind === SyntaxKind.DeleteExpression) && !WRITABLE.has(member)) return true
      const inside = moduleInside(module, member)
      if (inside !== undefined) return !isRead || this.wholeCounts(inside, read)
      switch (memberOfNode(module, member)) {
        case "free":
          return false
        case "whole":
          return !isRead || this.wholeCounts(module, read)
        case "options":
          return !isRead || this.optionsCount(read)
        case "returns": {
          // `process.on(…)` is `process` again, and the listener has it as `this`.
          const callee = outerOf(read)
          const call = callee.parent as (Node & { readonly expression?: Node; readonly arguments?: readonly Node[] }) | undefined
          return !isRead || call?.kind !== SyntaxKind.CallExpression || !same(call.expression, callee) || this.wholeCounts(module, call) || (call.arguments ?? []).some((argument) => this.mayReadThis(argument))
        }
        case "counts":
          return member !== "kill" || !isRead || !this.killsOnly(read)
      }
    })
  }

  /** The function takes options that can name native code: it counts, but where it is called with options that are written out. */
  private optionsCount(value: Node): boolean {
    const at = outerOf(value)
    const parent = at.parent as (Node & { readonly expression?: Node; readonly arguments?: readonly Node[] }) | undefined
    if (parent === undefined || parent.kind === SyntaxKind.TypeOfExpression || comparedOnly(at)) return false
    if ((parent.kind !== SyntaxKind.CallExpression && parent.kind !== SyntaxKind.NewExpression) || !same(parent.expression, at)) return true
    return !(parent.arguments ?? []).every((argument) => this.namesNoEngine(strip(argument)))
  }

  /** The argument is no object with an option of native code. A type does not show it: the project can call an object a text. */
  private namesNoEngine(argument: Node): boolean {
    switch (argument.kind) {
      case SyntaxKind.ObjectLiteralExpression:
        return children(argument).every((property) => {
          const name = (property as unknown as { readonly name?: Node }).name
          return name !== undefined && name.kind !== SyntaxKind.ComputedPropertyName && textOf(name) !== "__proto__"
        })
      case SyntaxKind.ArrowFunction:
      case SyntaxKind.FunctionExpression:
      case SyntaxKind.NumericLiteral:
      case SyntaxKind.TemplateExpression:
        return true
      default:
        return this.stringKeys(argument, true) !== undefined
    }
  }

  /** The unit writes the name of an option that loads native code: the options can go anywhere (`agent.options`). */
  private namesEngine(unit: Unit): Node | undefined {
    const queue: Node[] = [unit.node]
    for (let node = queue.pop(); node !== undefined; node = queue.pop()) {
      if (ENGINE_OPTIONS.has(textOf(node) ?? "")) return node
      if (node.kind === SyntaxKind.InterfaceDeclaration || node.kind === SyntaxKind.TypeAliasDeclaration || (node.kind >= SyntaxKind.FirstTypeNode && node.kind <= SyntaxKind.LastTypeNode)) continue
      pushAll(queue, children(node))
    }
    return undefined
  }

  /** The function that is handed over reads its `this`, or nobody sees that it does not. */
  private mayReadThis(argument: Node): boolean {
    const value = strip(argument)
    if (value.kind === SyntaxKind.ArrowFunction || value.kind === SyntaxKind.StringLiteral || value.kind === SyntaxKind.NumericLiteral || value.kind === SyntaxKind.NoSubstitutionTemplateLiteral) return false
    if (value.kind === SyntaxKind.FunctionExpression) return readsThis(value)
    const symbol = value.kind === SyntaxKind.Identifier ? certain(() => this.adapter.symbolAt(value)) : undefined
    const declarations = symbol === undefined ? [] : certain(() => this.adapter.declarationsOf(this.adapter.canonicalSymbol(symbol)))
    return declarations.length !== 1 || !declarations.every((declaration) => {
      if (declaration.kind === SyntaxKind.FunctionDeclaration) return !readsThis(declaration)
      const { initializer } = declaration as unknown as { readonly initializer?: Node }
      const held = declaration.kind === SyntaxKind.VariableDeclaration && initializer !== undefined && bindingKind(declaration.parent!) === "const" ? strip(initializer) : undefined
      return held?.kind === SyntaxKind.ArrowFunction || (held?.kind === SyntaxKind.FunctionExpression && !readsThis(held))
    })
  }

  /** The members that the source reads off the value, where it goes nowhere else: `v.m`, `v["m"]`, a pattern that names each member, a call of
   * the value, a question about it. `undefined`: any member. */
  private membersShown(value: Node): readonly string[] | undefined {
    const at = outerOf(value)
    const parent = at.parent
    if (parent === undefined || parent.kind === SyntaxKind.ExpressionStatement || parent.kind === SyntaxKind.TypeOfExpression || parent.kind === SyntaxKind.VoidExpression || comparedOnly(at)) return []
    const view = parent as unknown as { readonly expression?: Node; readonly argumentExpression?: Node; readonly name?: Node }
    if (same(view.expression, at)) {
      if (parent.kind === SyntaxKind.CallExpression) return []
      if (parent.kind === SyntaxKind.PropertyAccessExpression) return [textOf(view.name) ?? ""]
      if (parent.kind === SyntaxKind.ElementAccessExpression) return this.stringKeys(strip(view.argumentExpression!), true)
    }
    if (parent.kind !== SyntaxKind.VariableDeclaration || view.name?.kind !== SyntaxKind.ObjectBindingPattern) return undefined
    const members = children(view.name).map((element) => {
      const { dotDotDotToken, propertyName, name } = element as unknown as { readonly dotDotDotToken?: Node; readonly propertyName?: Node; readonly name: Node }
      if (dotDotDotToken !== undefined) return undefined
      return propertyName?.kind === SyntaxKind.ComputedPropertyName ? this.stringKeys(strip((propertyName as unknown as { readonly expression: Node }).expression), true) : [textOf(propertyName ?? name) ?? ""]
    })
    return members.includes(undefined) ? undefined : members.flatMap((names) => names ?? [])
  }

  /** A file of the program imports `node:test`: there a value nobody knows can be the context of a test, which has `mock`. */
  private usesNodeTest(): boolean {
    return (this.nodeTest ??= [...this.files.values()].some((file) => /node:test|\\/.test((file as unknown as { readonly text?: string }).text ?? "")))
  }
  private nodeTest: boolean | undefined

  /** The member `member` read at `access`, or taken by it, loads a file or runs a text: `process.getBuiltinModule`, `test.run`. */
  private loadsCode(member: string, access: Node): boolean {
    if (LOADING_MEMBERS.has(member)) return true
    // `globalThis.process`, `const { process } = globalThis`.
    if (member === "process") return !this.declaredByProgram(member, access) && this.wholeCounts("node:process", access)
    // `mock.module` of a context whose type says nothing or is one of the program: `(t: any) => t.mock.module(…)`.
    // So for `assert`, which has `snapshot`: `Object.entries(t.assert)`.
    if ((member === "mock" || member === "assert") && this.usesNodeTest() && this.membersShown(access) === undefined && !this.declaredByProgram(member, access)) return true
    // `t.assert.snapshot(…)` runs the file of snapshots.
    if (member === "snapshot" && this.usesNodeTest() && !this.declaredByProgram(member, access)) return true
    if (member === "module" && this.usesNodeTest() && writtenMember(ownerOf(access)) === "mock" && !this.declaredByProgram(member, access)) return true
    const ofTest = LOADING_MEMBERS_OF_TEST.has(member)
    if (!ofTest && !LOADING_MEMBERS_NOT_OF_PROGRAM.has(member)) return false
    if (member === "kill" && this.killsOnly(access)) return false
    const declarations = this.declarationsOfMember(member, access)
    return ofTest ? declarations.some((declaration) => isNodeTest(textOf(moduleOfNode(declaration)))) : !this.declaredByProgram(member, access)
  }

  /** The program has the member as a value. A type of the program that names it says nothing about the object. */
  private declaredByProgram(member: string, access: Node): boolean {
    const declarations = this.declarationsOfMember(member, access)
    return declarations.length > 0 && declarations.every((declaration) => declaration.kind !== SyntaxKind.PropertySignature && declaration.kind !== SyntaxKind.MethodSignature && this.programFile(declaration))
  }

  /** The declarations of the member `member` that `access` reads or takes; none where the type does not show it. */
  private declarationsOfMember(member: string, access: Node): readonly Node[] {
    const from = access.kind === SyntaxKind.PropertyAccessExpression || access.kind === SyntaxKind.ElementAccessExpression ? (access as unknown as { readonly expression: Node }).expression : access.parent
    const type = from === undefined ? undefined : certain(() => this.adapter.typeAt(from))
    if (type === undefined) return []
    return certain(() => this.adapter.unionParts(type)).flatMap((part) => {
      const property = certain(() => this.adapter.propertyNamed(part, member))
      return property === undefined ? [] : certain(() => this.adapter.declarationsOf(property))
    })
  }

  /** The module-level unit a declaration node belongs to. */
  private unitOf(file: SourceFile, declaration: Node): Unit | undefined {
    const rel = relPath(this.repoRoot, file.fileName)
    let statement: Node | undefined = declaration
    let variable: Node | undefined
    while (statement !== undefined && statement.parent !== undefined && statement.parent.kind !== SyntaxKind.SourceFile) {
      if (statement.kind === SyntaxKind.VariableDeclaration && statement.parent.parent?.parent?.kind === SyntaxKind.SourceFile) variable = statement
      statement = statement.parent
    }
    if (statement === undefined) return undefined
    const node = variable ?? statement
    return this.unitByKey.get(`${rel}:${node.pos}:${node.end}`)
  }

  // --- the rule -------------------------------------------------------------

  private moduleUnits(rel: string, seenModules: Set<string>, out: Set<string>): void {
    if (seenModules.has(rel)) return
    seenModules.add(rel)
    for (const unit of this.unitsByFile.get(rel) ?? []) {
      out.add(unit.key)
      if (unit.statement.kind === SyntaxKind.ExportDeclaration) {
        // `export * from "./m"` / `export { x } from "./m"`: the module it re-exports.
        const specifier = (unit.statement as unknown as { readonly moduleSpecifier?: Node }).moduleSpecifier
        const symbol = specifier === undefined ? undefined : certain(() => this.adapter.symbolAt(specifier))
        const target = symbol === undefined ? undefined : this.adapter.declarationPaths(symbol)[0]
        const file = target === undefined ? undefined : this.files.get(target.toLowerCase())
        if (file !== undefined) this.moduleUnits(relPath(this.repoRoot, file.fileName), seenModules, out)
      }
    }
  }

  private readonly closures = new Map<string, Closure>()
  /** Those whose units are not asked yet, each behind what it leads to. */
  private readonly unasked: Closure[] = []

  /** The {@link Closure} of `root`. Each unit is read once, whoever leads to it. */
  private closureOf(root: Unit): Closure {
    const nextOf = (key: string): readonly string[] => [...this.summary(this.unitByKey.get(key)!).refs].filter((ref) => this.unitByKey.has(ref))
    const found = new Set(this.closures.has(root.key) ? [] : [root.key])
    // A set is walked with what is added to it on the way.
    for (const key of found) for (const ref of nextOf(key)) if (!this.closures.has(ref)) found.add(ref)
    for (const keys of stronglyConnected(found, nextOf)) {
      const next = new Set<Closure>()
      for (const key of keys) for (const ref of nextOf(key)) {
        const of = this.closures.get(ref)
        if (of !== undefined) next.add(of)
      }
      const summaries = keys.map((key) => this.summary(this.unitByKey.get(key)!))
      // One that writes nothing more than what it leads to has the same set.
      const parts = [...[...next].map(({ writes }) => writes), ...summaries.map(({ writes }) => writes)].sort((a, b) => b.size - a.size)
      let writes: ReadonlySet<WriteKind> = parts[0]!
      for (const part of parts) if (part !== writes && !part.isSubsetOf(writes)) writes = writes.union(part)
      const closure: Closure = {
        keys, next: [...next], writes,
        prototypes: summaries.some(({ prototypes }) => prototypes) || [...next].some(({ prototypes }) => prototypes),
        givesThis: summaries.some(({ givesThis }) => givesThis) || [...next].some(({ givesThis }) => givesThis),
        isOpen: summaries.some(({ universal, modules }) => universal !== false || modules.size > 0) || [...next].some(({ isOpen }) => isOpen),
        holds: undefined,
      }
      for (const key of keys) this.closures.set(key, closure)
      this.unasked.push(closure)
    }
    return this.closures.get(root.key)!
  }

  /** Whether a unit that `closure` reaches holds state. One that is `tainted` already is not asked, and counts as one: the answer is kept, and
   * the next judgement begins with none. */
  private reachesState(closure: Closure, tainted: ReadonlyMap<string, Unit>): boolean {
    // Each stands behind what it leads to, so no walk needs a stack as deep as the program is long.
    for (const of of this.unasked.splice(0)) {
      let holds = of.next.some((next) => next.holds)
      // All are asked: what the answer believes is part of the verdict.
      for (const key of of.keys) if (tainted.has(key) || this.holdsState(this.unitByKey.get(key)!)) holds = true
      of.holds = holds
    }
    return closure.holds!
  }

  /** The reach of a unit and what its code writes. */
  private reach(root: Unit, code?: Summary): Reach {
    const units = new Set<string>(code === undefined ? [root.key] : [])
    // The units some code of the reach can hand to a write as an object: an escaping use, or every unit of a module whose namespace object it uses.
    const escapes = new Set<string>()
    const writes = new Set<WriteKind>()
    const scopes = new Set<string>()
    const seenModules = new Set<string>()
    const queue = [root.key]
    let prototypes = false
    let givesThis = false
    let universalAt: Node | undefined
    let first = code
    while (queue.length > 0) {
      const key = queue.pop() as string
      const unit = this.unitByKey.get(key)
      if (unit === undefined) continue
      const summary = first ?? this.summary(unit)
      first = undefined
      for (const kind of summary.writes) writes.add(kind)
      if (summary.universal !== false) universalAt ??= summary.universalAt ?? unit.node
      if (summary.universal === "scope") scopes.add(unit.rel)
      if (summary.universal === "everywhere") for (const file of this.unitsByFile.keys()) scopes.add(file)
      prototypes ||= summary.prototypes
      givesThis ||= summary.givesThis
      for (const escaped of summary.escapes) escapes.add(escaped)
      const next = new Set(summary.refs)
      for (const rel of summary.modules) {
        try {
          const before = new Set(next)
          this.moduleUnits(rel, seenModules, next)
          for (const added of next) if (!before.has(added)) escapes.add(added)
        } catch (error) {
          // The re-export chain of a namespace the code uses as a value could not be read: it can reach anything (T-CHK-13).
          if (!(error instanceof CheckerPanicError)) throw error
          universalAt ??= unit.node
          for (const file of this.unitsByFile.keys()) scopes.add(file)
        }
      }
      for (const ref of next) {
        if (units.has(ref)) continue
        units.add(ref)
        queue.push(ref)
      }
    }
    return { units, escapes, writes, universalAt, scopes, stranger: false, prototypes, givesThis }
  }

  /** What the construction of a class without `Class.constructor` reaches (T-P6-150). Every member the
   * class declares is extracted, so none of them writes; but one can hand module state to the code that does
   * (`this.shared().push(1)`): a construction that writes and uses a member reaches what the whole class names. A static
   * method the class inherits has no row in this class and may write (`C.put(K)`): a construction that names its own class
   * reaches the base class. */
  private constructionReach(unit: Unit): ReturnType<ModuleInitAnalysis["reach"]> {
    let members = false
    let stranger = false
    const code = this.summarise(unit, `${unit.key} construction`, (out) => {
      const own = this.instanceUse(unit.node)
      const bases = this.basesOf(unit.node)
      // The code of the bases is judged at their own statements. It is read here with this class's when the two meet: an
      // initializer uses the instance (`this.f(K)`, `f` given its value by the base), or the base calls a member this class
      // may override.
      const chain = own !== "none" || bases.some((base) => this.instanceUse(base) === "members") ? [unit.node, ...bases] : [unit.node]
      for (const declaration of chain) {
        for (const node of constructionCode(declaration)) {
          this.scan(node, out, false)
          stranger ||= this.namesStranger(node, true)
        }
        if (this.definesOnAnother(declaration)) out.writes.add("any")
        if (this.instanceUse(declaration) === "members") members = true
        // `super.m(K)`: the base's own member, which this class may override.
        if (constructionCode(declaration).some(usesSuper)) for (const clause of heritageOf(declaration)) this.scan(clause, out, false)
      }
      if (out.refs.has(unit.key)) {
        members = true
        for (const clause of heritageOf(unit.node)) this.scan(clause, out, false)
      }
    })
    const reach = { ...this.reach(unit, code), stranger }
    return members && (reach.writes.size > 0 || this.callsStranger(reach)) ? { ...this.reach(unit), stranger } : reach
  }

  /** How the construction code of a class uses the instance: not at all, only its fields (`this.a`), or in another way
   * (a method, a get accessor, `super`, `this` as a value). */
  private instanceUse(declaration: Node): "none" | "fields" | "members" {
    let use: "none" | "fields" | "members" = "none"
    const visit = (node: Node): void => {
      if (node.kind === SyntaxKind.SuperKeyword) use = "members"
      if (node.kind === SyntaxKind.ThisKeyword && use !== "members") {
        const access = node.parent as unknown as (Node & { readonly expression?: Node; readonly name?: Node }) | undefined
        const symbol = access?.kind === SyntaxKind.PropertyAccessExpression && access.name !== undefined ? certain(() => this.adapter.symbolAt(access.name as Node)) : undefined
        const declared = symbol === undefined ? [] : certain(() => this.adapter.declarationsOf(symbol))
        use = declared.length > 0 && declared.every((d) => d.kind === SyntaxKind.PropertyDeclaration) ? "fields" : "members"
      }
      for (const child of children(node)) visit(child)
    }
    for (const node of constructionCode(declaration)) visit(node)
    return use
  }

  /** The program classes a class extends, nearest first. */
  private basesOf(declaration: Node): Node[] {
    const out: Node[] = []
    for (let at: Node | undefined = declaration; at !== undefined; ) {
      const base: Node | undefined = children(heritageOf(at)[0] ?? at)[0]
      const target: Node | undefined = heritageOf(at).length === 0 || base === undefined ? undefined : strip((base as unknown as { readonly expression: Node }).expression)
      at = target?.kind === SyntaxKind.Identifier ? this.classDeclarationOf(target) : undefined
      if (at !== undefined) out.push(at)
    }
    return out
  }

  /** A `const` whose initializer is an object literal of data properties, none of whose
   * values can be a function: the object is new (no other code holds it) and no read of
   * it runs code with it as `this` (T-P0-69). */
  private inertTable(unit: Unit): boolean {
    try {
      if (unit.statement.kind !== SyntaxKind.VariableStatement || bindingKind((unit.statement as VariableStatement).declarationList) !== "const") return false
      const init = (unit.node as unknown as { readonly initializer?: Node }).initializer
      const literal = init === undefined ? undefined : strip(init)
      if (literal === undefined || literal.kind !== SyntaxKind.ObjectLiteralExpression) return false
      return children(literal).every((property) => {
        if (property.kind !== SyntaxKind.PropertyAssignment && property.kind !== SyntaxKind.ShorthandPropertyAssignment) return false
        const value = property.kind === SyntaxKind.PropertyAssignment ? (property as unknown as { readonly initializer: Node }).initializer : (property as unknown as { readonly name: Node }).name
        return this.believe(value, (type) => !this.callable(type))
      })
    } catch (error) {
      // The literal could not be read: the sound answer is "not a table" (T-CHK-13).
      if (!(error instanceof CheckerPanicError)) throw error
      return false
    }
  }

  /** A `const` whose initializer is a regular-expression literal without `g` and `y` (T-P6-87): the object is new, and
   * matching with it writes nothing (RegExpBuiltinExec, ECMA-262 §22.2.7.2, sets `lastIndex` only under those flags).
   * What changes a later match or read of it is a write TO it, which needs the object: an own `exec`, `flags` or
   * `[Symbol.match]`, `compile` (§B.2.4.1), or a `lastIndex` that is no number (its conversion runs even without the
   * flags, and can throw). Code that can do any of these has an escaping use (`inertUse`). */
  private regexConstant(unit: Unit): boolean {
    if (unit.statement.kind !== SyntaxKind.VariableStatement || bindingKind((unit.statement as VariableStatement).declarationList) !== "const") return false
    const init = (unit.node as unknown as { readonly initializer?: Node }).initializer
    const literal = init === undefined ? undefined : strip(init)
    if (literal === undefined || literal.kind !== SyntaxKind.RegularExpressionLiteral) return false
    const text = textOf(literal) ?? "/g"
    return !/[gy]/.test(text.slice(text.lastIndexOf("/") + 1))
  }

  /** A `const` bound to a new list of primitives (T-P6-321): a literal, or the new container a library member returns
   * (`Object.keys(T)`). A list has no member of its own, so a use that does not hand it on (`inertUse`) cannot change it. */
  private primitiveList(unit: Unit): boolean {
    const init = this.constInitializer(unit)
    if (init === undefined || (init.kind !== SyntaxKind.ArrayLiteralExpression && init.kind !== SyntaxKind.CallExpression)) return false
    try {
      return this.freshOwned(init, newQuestion()) && this.holdsPrimitives(init)
    } catch (error) {
      if (!(error instanceof CheckerPanicError)) throw error
      return false
    }
  }

  /** The initializer of a module-level `const`, without its wrappers. */
  private constInitializer(unit: Unit): Node | undefined {
    if (unit.statement.kind !== SyntaxKind.VariableStatement || bindingKind((unit.statement as VariableStatement).declarationList) !== "const") return undefined
    const init = (unit.node as unknown as { readonly initializer?: Node }).initializer
    return init === undefined ? undefined : strip(init)
  }

  /** No code of a set whose escaping uses are `escapes` can hand the value of `unit` to a write. */
  private staysPut(unit: Unit, escapes: ReadonlySet<string>): boolean {
    if (escapes.has(unit.key)) return false
    if (this.inertTable(unit) || this.regexConstant(unit) || this.primitiveList(unit)) return true
    // Under `g` or `y` a match writes to the expression it is given, which is no escape (`patternOf`).
    const held = this.held(unit)
    return held !== undefined && (held === "frozen" || !held.has("RegExp"))
  }

  /** The containers of the library a value holds, itself included, at any depth, or `undefined` when they are not known (T-P6-321).
   * Read from the literal that makes it, never from its type: an object typed `{ n: number }` can be an instance of a class
   * whose getter reads a `Map`. A frozen literal takes no write itself, so `Object.freeze({ a: 1 })` holds none. */
  private contents(expression: Node, visiting: Set<string>): ReadonlySet<string> | "frozen" | undefined {
    const bare = strip(expression)
    if (this.believe(bare, (type) => this.isPrimitive(type))) return "frozen"
    const parts: Node[] = []
    const held = new Set<string>()
    let frozen = false
    let literal = bare
    if (bare.kind === SyntaxKind.CallExpression) {
      const callee = strip((bare as unknown as { readonly expression: Node }).expression)
      const origin = callee.kind === SyntaxKind.PropertyAccessExpression ? resolveOrigin(this.adapter, this.program, callee) : undefined
      const ref = origin?.k === "lib" ? builtinRefOfOrigin(origin) : undefined
      const argument = (bare as unknown as { readonly arguments: readonly Node[] }).arguments[0]
      if (ref?.owner !== "Object" || ref.placement !== "static" || ref.member !== "freeze" || argument === undefined) return undefined
      frozen = true
      literal = strip(argument)
    }
    if (literal.kind === SyntaxKind.RegularExpressionLiteral) return new Set(["RegExp"])
    if (literal.kind === SyntaxKind.Identifier) {
      const found: Pick<Summary, "refs" | "modules" | "escapes"> = { refs: new Set(), modules: new Set(), escapes: new Set() }
      const symbol = certain(() => this.adapter.symbolAt(literal))
      if (symbol !== undefined) this.symbolReference(symbol, found)
      const [key] = found.refs
      const init = found.refs.size !== 1 || key === undefined || visiting.has(key) ? undefined : this.constInitializer(this.unitByKey.get(key) as Unit)
      return init === undefined ? undefined : this.contents(init, new Set([...visiting, key as string]))
    }
    if (literal.kind === SyntaxKind.ArrayLiteralExpression) {
      if (!frozen) held.add("Array")
      for (const element of children(literal)) if (element.kind !== SyntaxKind.OmittedExpression) parts.push(element.kind === SyntaxKind.SpreadElement ? (element as unknown as { readonly expression: Node }).expression : element)
    } else if (literal.kind === SyntaxKind.ObjectLiteralExpression) {
      for (const property of children(literal)) {
        const view = property as unknown as { readonly initializer?: Node; readonly expression?: Node }
        // A method or an accessor is code of the object.
        const value = property.kind === SyntaxKind.PropertyAssignment ? view.initializer : property.kind === SyntaxKind.SpreadAssignment ? view.expression : undefined
        // `{ A }` names a constant, which is judged itself: a write that changes it refuses its readers, and this is one.
        if (property.kind === SyntaxKind.ShorthandPropertyAssignment) continue
        if (value === undefined) return undefined
        parts.push(value)
      }
    } else return undefined
    let writable = !frozen
    for (const part of parts) {
      const inner = this.contents(part, visiting)
      if (inner === undefined) return undefined
      if (inner === "frozen") continue
      writable = true
      for (const owner of inner) held.add(owner)
    }
    return writable ? held : "frozen"
  }

  private readonly heldBy = new Map<string, ReadonlySet<string> | "frozen" | undefined>()

  /** {@link contents} of a `const`; `undefined` for any other declaration. */
  private held(unit: Unit): ReadonlySet<string> | "frozen" | undefined {
    if (this.heldBy.has(unit.key)) return this.heldBy.get(unit.key)
    let held: ReadonlySet<string> | "frozen" | undefined
    try {
      const init = this.constInitializer(unit)
      held = init === undefined ? undefined : this.contents(init, new Set([unit.key]))
    } catch (error) {
      if (!(error instanceof CheckerPanicError)) throw error
    }
    this.heldBy.set(unit.key, held)
    return held
  }

  /** Whether a member called `name` decides something of `unit`, on it, on its prototype or on an instance. Of anything but a class of the
   * top level, any does. The model calls the members that a class and those it extends declare, so another name changes nothing of it,
   * but one that is read of any object (`READ_UNDECLARED`), and one that an instance is read under
   * at a type that can leave it out (`absent`). */
  private readsMember(unit: Unit, name: string): boolean {
    if (unit.statement.kind !== SyntaxKind.ClassDeclaration || READ_UNDECLARED.has(name) || this.absent.has(name)) return true
    const declared = this.membersOf(unit)
    return declared === undefined || declared.has(name)
  }

  private readonly memberNames = new Map<string, ReadonlySet<string> | undefined>()

  /** The names that a class and its bases declare; `undefined`: also others. A member put on the class hides the one that it inherits,
   * and leaves the base as it is: nothing but the names of the class itself says that it is read under that name. */
  private membersOf(unit: Unit): ReadonlySet<string> | undefined {
    if (this.memberNames.has(unit.key)) return this.memberNames.get(unit.key)
    let names: ReadonlySet<string> | undefined
    try {
      names = this.readMembersOf(unit.statement)
    } catch (error) {
      // Which class it extends could not be read: that one may declare any name (T-P6-618).
      if (!(error instanceof CheckerPanicError)) throw error
    }
    this.memberNames.set(unit.key, names)
    return names
  }

  private readMembersOf(declaration: Node): ReadonlySet<string> | undefined {
    const base = heritageOf(declaration)[0]
    const parent = base === undefined ? undefined : this.classDeclarationOf(strip((children(base)[0] as unknown as { readonly expression: Node }).expression))
    const inherited = parent === undefined ? undefined : this.readMembersOf(parent)
    if (base !== undefined && inherited === undefined) return undefined
    const names = new Set<string>(inherited)
    for (const member of (declaration as unknown as { readonly members: readonly Node[] }).members) {
      if (member.kind === SyntaxKind.Constructor || member.kind === SyntaxKind.SemicolonClassElement) continue
      const name = textOf((member as unknown as { readonly name?: Node }).name)
      // A computed name, a static block or an index signature: the class is refused whole today (`TSL-E121`).
      // `static 0() {}`, `static true() {}`: a key that is a number or a boolean can be this name.
      if (name === undefined || String(Number(name)) === name || name === "true" || name === "false") return undefined
      names.add(name)
    }
    return names
  }

  /** Whether one of the writes can change what `unit` holds. */
  private changes(writes: ReadonlySet<WriteKind>, unit: Unit): boolean {
    const held = this.held(unit)
    for (const write of writes) {
      if (write === "any" || write === `binding:${unit.key}`) return true
      if (write.startsWith("member:")) {
        if (this.readsMember(unit, write.slice("member:".length))) return true
        continue
      }
      // No instance of a class, and no container that is not written in it, is in a literal of data.
      if (!write.startsWith("binding:") && (held === undefined || (held !== "frozen" && held.has(write.slice("container:".length))))) return true
    }
    return false
  }

  /** Whether the code of a reach calls, or hands on, a function it does not show: a parameter, a field, the result of a call. It
   * can be any function of the program, and then writes what that one writes, to what it is handed (T-P6-321): a refused
   * `go = (f) => f(K)` writes `K` once a client calls `go(w)`. */
  private callsStranger(reach: Reach): boolean {
    if (this.believesNothing || this.showsStranger(reach)) return true
    this.believesReach = true
    return false
  }
  /** That a reach runs no function that it does not show was believed. */
  private believesReach = false

  private showsStranger(reach: Reach): boolean {
    return reach.stranger || [...reach.units].some((key) => {
      const known = this.strangers.get(key)
      if (known !== undefined) return known
      const unit = this.unitByKey.get(key) as Unit
      let found: boolean
      try {
        found = this.namesStranger(unit.node)
      } catch (error) {
        if (!(error instanceof CheckerPanicError)) throw error
        found = true
      }
      this.strangers.set(key, found)
      return found
    })
  }

  private readonly strangers = new Map<string, boolean>()

  /** The reads in the code of the project whose value can be the built-in Function and goes on, see T-P6-461. */
  private readsThatGoOn(): readonly KeyedRead[] {
    const reads = new KeyReads({ stringKeys: (key) => this.stringKeys(key), variableOf: (name) => this.variableOf(name), readByCall: (call) => this.readByCall(call), handsOnItsReceiver: (access) => this.isNamedIn(access, GIVES_ITSELF) || this.isNamedIn(access, CALLING_NAMES) })
    return this.allUnits().flatMap((unit) => {
      try {
        return reads.find(unit.node).map((at) => ({ unit, at }))
      } catch (error) {
        // What this code reads could not be asked: it counts as such a read (T-CHK-13).
        if (!(error instanceof CheckerPanicError)) throw error
        return [{ unit, at: unit.node }]
      }
    })
  }

  private earlyUnits: ReturnType<typeof earlyReads<Unit>> | undefined
  /** What the code that runs at load reads of a file that has not run yet. No other rule changes it, so it is asked once. */
  private early(): ReturnType<typeof earlyReads<Unit>> {
    this.earlyUnits ??= earlyReads<Unit>({ adapter: this.adapter, options: this.program.getCompilerOptions(), ...this.ofFiles(), ...this.outside, keepsIn: (unit) => (this.wiring.decls.has(`v:${unit.rel}#${unit.name}`) ? this.wiring.keeps : undefined) })
    return this.earlyUnits
  }

  private exports: ExportsUse | undefined
  /** What code does with the objects that hold the exports of CommonJS files (T-P6-609). It too depends on the source alone. */
  private exportsUse(): ExportsUse {
    this.exports ??= exportsUse<Unit>({ adapter: this.adapter, program: this.program, ...this.ofFiles() })
    return this.exports
  }

  private ofFiles(): { readonly files: ReadonlyMap<string, SourceFile>; readonly unitsOf: (file: SourceFile) => readonly Unit[]; readonly unitOf: (file: SourceFile, declaration: Node) => Unit | undefined } {
    return { files: this.files, unitsOf: (file) => this.unitsByFile.get(relPath(this.repoRoot, file.fileName)) ?? [], unitOf: (file, declaration) => this.unitOf(file, declaration) }
  }

  /** Every unit of the code of the project (`project-code.ts`). */
  private allUnits(): readonly Unit[] {
    return [...this.unitsByFile.values()].flat()
  }

  /** The places that visibly call a value out of data. One refuses, and that there is none proves nothing (`visible-calls.ts`). */
  private visibleCalls(): { readonly find: () => readonly Node[]; readonly askingForFunction: () => readonly Node[] } {
    const types = new PackageTypes(this.adapter, this.program, this.repoRoot, this.opened, (name) => {
      const packages = this.packagesOf(name)
      const symbol = packages.length === 0 || packages.includes(undefined) ? undefined : certain(() => this.adapter.symbolAt(name))
      return symbol === undefined ? undefined : certain(() => this.adapter.canonicalSymbol(symbol))
    })
    const calls = (): VisibleCalls => new VisibleCalls([...this.files.values()], {
      // `{ v }` names the member and the variable; the variable counts.
      declarationsAt: (name) => {
        const symbol = name.parent?.kind === SyntaxKind.ShorthandPropertyAssignment ? certain(() => this.adapter.shorthandValueSymbol(name.parent!)) : undefined
        return symbol === undefined ? this.declarationsAt(name) : certain(() => this.adapter.declarationsOf(this.adapter.canonicalSymbol(symbol)))
      },
      stringKeys: (key) => this.stringKeys(key),
      isSymbolOfTheLibrary: (key) => this.isSymbolOfTheLibrary(key),
      isGlobal: (name) => this.isGlobal(name),
      packageOf: (name) => {
        const packages = this.packagesOf(name)
        // The project declares it, in part too: `declare module`.
        return packages.includes(undefined) ? undefined : packages[0]
      },
      isMemberOfProject: (owner, name) => this.declaresMember(owner, name, (declaration) => this.programFile(declaration)),
      isMemberOfLibrary: (owner, name) => this.declaresMember(owner, name, (declaration) => isEsLibraryPath(certain(() => this.adapter.sourceFileOf(declaration))?.fileName ?? "")),
      memberOfPackage: (owner, name) => types.member(owner, name),
      isAny: (at) => {
        const facts = this.factsOf(certain(() => this.adapter.typeAt(at)))
        return facts === undefined || facts.has("any") || facts.has("error")
      },
    })
    return { find: () => types.asking(() => calls().find()), askingForFunction: () => calls().askingForFunction() }
  }

  /** The places where the program makes the name under which a read gives Function, and those of which the source does not show that they do not. */
  private textPlaces(): TextPlaces {
    return TextMakers.find([...this.files.values()], {
      constantAt: (name) => this.constValues(name),
      stringKeys: (key) => this.stringKeys(key),
      isGlobal: (name) => {
        const symbol = certain(() => (name.parent?.kind === SyntaxKind.ShorthandPropertyAssignment ? this.adapter.shorthandValueSymbol(name.parent) : this.adapter.symbolAt(name)))
        const declared = symbol === undefined ? [] : certain(() => this.adapter.declarationsOf(symbol))
        // `undefined`, `arguments` and `globalThis` have no declaration.
        return declared.length === 0 || declared.some(isAmbient)
      },
      isOfLibrary: (name) => {
        const symbol = certain(() => this.adapter.symbolAt(name))
        return symbol !== undefined && this.adapter.declarationPaths(symbol).some(isEsLibraryPath)
      },
      isFunction: (node) => {
        const type = certain(() => this.adapter.typeAt(node))
        return type !== undefined && certain(() => this.adapter.unionParts(type)).some((part) => certain(() => this.adapter.callSignatures(part).length + this.adapter.constructSignatures(part).length > 0))
      },
      isOfCode: (name) => {
        const symbol = certain(() => this.adapter.symbolAt(name))
        const declared = symbol === undefined ? [] : certain(() => this.adapter.declarationsOf(symbol))
        const files = declared.map((declaration) => certain(() => this.adapter.sourceFileOf(declaration))?.fileName ?? "")
        return files.length > 0 && files.every((file) => (this.files.has(file.toLowerCase()) && !/\.json$/i.test(file)) || declarationPackage(this.adapter, file) !== undefined)
      },
      movedToAConstructor: movedToAConstructor(this.program),
    })
  }

  /** Every declaration of the member `name` of the value `owner` is one that `counts`, and there is one. */
  private declaresMember(owner: Node, name: string, counts: (declaration: Node) => boolean): boolean {
    const type = certain(() => this.adapter.typeAt(owner))
    const members = type === undefined ? [] : certain(() => this.adapter.unionParts(type)).flatMap((part) => certain(() => this.adapter.propertyNamed(part, name)) ?? [])
    const declarations = members.map((member) => certain(() => this.adapter.declarationsOf(member)))
    return declarations.length > 0 && declarations.every((of) => of.length > 0 && of.every(counts))
  }

  private factsOf(type: TypeRef | undefined): ReadonlySet<TypeFact> | undefined {
    return type === undefined ? undefined : this.adapter.typeFacts(type)
  }

  /** One answer for each import (`comesFromPackage`). */
  private isGivenByPackage(symbol: SymbolRef): boolean {
    const id = this.adapter.symbolId(symbol)
    let given = this.givenByPackage.get(id)
    if (given === undefined) {
      this.ownFiles ??= new Set(this.opened.map(({ fileName }) => fileName.toLowerCase()))
      given = comesFromPackage(this.adapter, symbol, (path) => !this.ownFiles!.has(path.toLowerCase()) && declarationPackage(this.adapter, path) !== undefined)
      this.givenByPackage.set(id, given)
    }
    return given
  }

  /** For each declaration of what `name` is an import of, the installed package it stands in; `undefined`: another place. A type is no value. */
  private packagesOf(name: Node): readonly (string | undefined)[] {
    const symbol = certain(() => this.adapter.symbolAt(name))
    if (symbol === undefined || !this.adapter.symbolFacts(symbol).has("alias")) return []
    const target = certain(() => this.adapter.canonicalSymbol(symbol))
    const facts = this.adapter.symbolFacts(target)
    if (!(["function", "variable", "class", "enum", "valueModule"] as const).some((fact) => facts.has(fact))) return []
    if (!this.isGivenByPackage(symbol)) return [undefined]
    return this.adapter.declarationPaths(target).map((path) => {
      const from = declarationPackage(this.adapter, path)
      return from?.manifest?.name ?? from?.installedAs
    })
  }

  /** `constructing`: the code is that of a construction, where a method of the class itself is known: the construction of a class
   * that overrides it is read with the code of its base (`constructionReach`). */
  private namesStranger(node: Node, constructing = false): boolean {
    const kind = node.kind
    if (kind >= SyntaxKind.FirstTypeNode && kind <= SyntaxKind.LastTypeNode) return false
    if (kind === SyntaxKind.InterfaceDeclaration || kind === SyntaxKind.TypeAliasDeclaration) return false
    if (this.storesObject(node, constructing)) return true
    // `K instanceof c` runs the `Symbol.hasInstance` of `c`.
    if (kind === SyntaxKind.BinaryExpression && (node as unknown as { readonly operatorToken: Node }).operatorToken.kind === SyntaxKind.InstanceOfKeyword && !this.knownFunction(strip((node as unknown as { readonly right: Node }).right), constructing)) return true
    if (kind === SyntaxKind.CallExpression || kind === SyntaxKind.NewExpression || kind === SyntaxKind.TaggedTemplateExpression) {
      const view = node as unknown as { readonly expression: Node; readonly tag: Node }
      const callee = strip(kind === SyntaxKind.TaggedTemplateExpression ? view.tag : view.expression)
      if (callee.kind !== SyntaxKind.ImportKeyword && callee.kind !== SyntaxKind.SuperKeyword && !this.knownFunction(callee, constructing)) return true
    } else if ((kind === SyntaxKind.Identifier && !isDeclaredName(node)) || kind === SyntaxKind.PropertyAccessExpression || kind === SyntaxKind.ElementAccessExpression || kind === SyntaxKind.AsExpression || kind === SyntaxKind.TypeAssertionExpression) {
      const type = certain(() => this.adapter.typesAt([node]))[0]
      if (type !== undefined && this.runs(type) && !onlyTested(node) && !this.knownFunction(strip(node), constructing)) return true
    }
    if (this.givesProtocol(node)) return true
    return children(node).some((child) => this.namesStranger(child, constructing))
  }

  /** `{ toJSON: v }`, `o.valueOf = v`: the library runs such a member, and `v` can be a function under a type that does not show it. */
  private givesProtocol(node: Node): boolean {
    const view = node as unknown as { readonly name?: Node; readonly initializer?: Node; readonly left: Node; readonly right: Node; readonly operatorToken?: Node }
    // `({ keys } = Object)` takes a member and gives none.
    if (node.kind !== SyntaxKind.BinaryExpression && node.parent !== undefined && isAssignmentTarget(node.parent)) return false
    let name: Node | undefined
    let value: Node
    if (node.kind === SyntaxKind.PropertyAssignment) [name, value] = [view.name, view.initializer!]
    else if (node.kind === SyntaxKind.ShorthandPropertyAssignment) [name, value] = [view.name, view.name!]
    else if (node.kind === SyntaxKind.BinaryExpression && view.operatorToken?.kind === SyntaxKind.EqualsToken) {
      const target = strip(view.left) as unknown as { readonly kind: SyntaxKind; readonly name?: Node; readonly argumentExpression?: Node }
      if (target.kind !== SyntaxKind.PropertyAccessExpression && target.kind !== SyntaxKind.ElementAccessExpression) return false
      ;[name, value] = [target.name ?? target.argumentExpression, view.right]
    } else return false
    const key = name?.kind === SyntaxKind.ComputedPropertyName ? strip((name as unknown as { readonly expression: Node }).expression) : name!
    const isWritten = name?.kind !== SyntaxKind.ComputedPropertyName && node.kind !== SyntaxKind.BinaryExpression
    const names = isWritten || key.kind === SyntaxKind.Identifier && strip(view.left ?? key).kind === SyntaxKind.PropertyAccessExpression ? [textOf(key) ?? ""] : this.stringKeys(key, true)
    if (names !== undefined && !names.some((known) => PROTOCOL.has(known))) return false
    if (this.values.isNoFunction(value)) return false
    const type = node.kind === SyntaxKind.ShorthandPropertyAssignment ? undefined : certain(() => this.adapter.typesAt([strip(value)]))[0]
    // `const l: { length: number } = f; const d: Record<string, number> = l` has no cast.
    return type === undefined || !this.fitsNoFunction(type, false)
  }

  /** A value of the type can be a function or a class. */
  private runs(type: TypeRef): boolean {
    if (this.hasFact(type, "union")) return certain(() => this.adapter.unionParts(type)).some((part) => this.runs(part))
    return this.callable(type) || certain(() => this.adapter.constructSignatures(type)).length > 0
  }

  /** `C.make`: a static method on the class that declares it, by the name of the class or of a `const` that is the class.
   * Its code is read with the class. */
  private ownStatic(access: Node): boolean {
    if (access.kind !== SyntaxKind.PropertyAccessExpression) return false
    const symbol = certain(() => this.adapter.symbolAt((access as unknown as { readonly name: Node }).name))
    const declared = symbol === undefined ? [] : certain(() => this.adapter.declarationsOf(symbol))
    if (declared.length === 0 || !declared.every((d) => d.kind === SyntaxKind.MethodDeclaration)) return false
    return this.isClass(strip((access as unknown as { readonly expression: Node }).expression))
  }

  private isClass(expression: Node, seen = 0): boolean {
    if (expression.kind === SyntaxKind.ThisKeyword) return staticThis(expression) !== undefined
    if (expression.kind !== SyntaxKind.Identifier || seen > 8) return false
    const symbol = certain(() => this.adapter.symbolAt(expression))
    const declared = symbol === undefined ? [] : certain(() => this.adapter.declarationsOf(this.adapter.canonicalSymbol(symbol))).filter((d) => d.kind !== SyntaxKind.InterfaceDeclaration)
    return declared.length > 0 && declared.every((d) => {
      if (d.kind === SyntaxKind.ClassDeclaration) return !isAmbient(d)
      if (d.kind !== SyntaxKind.VariableDeclaration || d.parent?.kind !== SyntaxKind.VariableDeclarationList || bindingKind(d.parent) !== "const") return false
      const view = d as unknown as { readonly name: Node; readonly initializer?: Node }
      return view.name.kind === SyntaxKind.Identifier && view.initializer !== undefined && this.isClass(strip(view.initializer), seen + 1)
    })
  }

  /** A function whose code is in the reach (`programCode`), one of a package, which is trusted, or a built-in that runs no code it
   * does not show: known to be one, and by its row (`Proxy` runs its handler, a member of `Reflect` a method or an accessor on the
   * object it is given). A member whose name a class or an object literal of the program has too is not known: an object that comes
   * from elsewhere can be one of those, whatever its type says (`class Tap extends Array` with an `includes` of its own,
   * `const fake: Pick<Set<T>, "has"> = { has(o) { … } }`). */
  private knownFunction(callee: Node, constructing: boolean): boolean {
    if (this.programCode(callee, constructing)) return true
    const at = this.choosesThisAt(callee)
    if (at === "always" || (at === "unlisted" && !this.ofPackage(callee))) return false
    const access = callee.kind === SyntaxKind.Identifier ? undefined : strip((callee as unknown as { readonly expression: Node }).expression)
    return access === undefined || this.madeInPlace(access) || !this.isOwnMember(callee)
  }

  /** The code of a function that is the program's: one written in place, or a function, a class or a function-valued `const` by
   * its name, or a static method called on the name of its class. A static method taken off its class can run on any object. */
  private programCode(callee: Node, constructing: boolean): boolean {
    if (isFunctionLike(callee) || callee.kind === SyntaxKind.ClassExpression) return true
    if (callee.kind !== SyntaxKind.Identifier && callee.kind !== SyntaxKind.PropertyAccessExpression) return false
    if ((this.ownStatic(callee) && isCalled(callee)) || this.isClass(callee)) return true
    const declared = this.declarationsAt(callee)
    return declared.length > 0 && declared.every((d) => {
      if (!this.programFile(d)) return false
      if (d.kind === SyntaxKind.FunctionDeclaration || d.kind === SyntaxKind.ClassDeclaration || (constructing && d.kind === SyntaxKind.MethodDeclaration)) return true
      if (d.kind !== SyntaxKind.VariableDeclaration || d.parent === undefined || d.parent.kind !== SyntaxKind.VariableDeclarationList || bindingKind(d.parent) !== "const") return false
      const init = (d as unknown as { readonly initializer?: Node }).initializer
      return init !== undefined && isFunctionLike(strip(init))
    })
  }

  /** What a package declares (EL-COMP-007 §9). A property of a type it declares holds a function someone else gave it. */
  private ofPackage(callee: Node): boolean {
    if (callee.kind !== SyntaxKind.Identifier && callee.kind !== SyntaxKind.PropertyAccessExpression) return false
    const values = this.declarationsAt(callee).filter((d) => d.kind !== SyntaxKind.InterfaceDeclaration)
    return values.length > 0 && values.every((d) => !this.programFile(d) && d.kind !== SyntaxKind.PropertySignature) && resolveOrigin(this.adapter, this.program, callee)?.k === "package"
  }

  private declarationsAt(callee: Node): readonly Node[] {
    const symbol = certain(() => this.adapter.symbolAt(callee.kind === SyntaxKind.Identifier ? callee : (callee as unknown as { readonly name: Node }).name))
    return symbol === undefined ? [] : certain(() => this.adapter.declarationsOf(this.adapter.canonicalSymbol(symbol)))
  }

  /** `a.b` or `a["b"]` (what `builtinAt` knows), where a class or an object literal of the program has a member `b`. */
  private isOwnMember(access: Node): boolean {
    this.ownMembers ??= new Set([...this.unitByKey.values()].flatMap((unit) => memberNames(unit.node)))
    const view = access as unknown as { readonly name?: Node; readonly argumentExpression?: Node }
    return this.ownMembers.has(textOf(view.name ?? strip(view.argumentExpression as Node)) ?? "")
  }

  private ownMembers: ReadonlySet<string> | undefined

  /** The code itself makes the value: a list literal, a `new`, or a local `const` of one. The class of a `new` is the library's, or
   * one whose code is read where it stands, or not known, which is asked there. */
  private madeInPlace(expression: Node): boolean {
    const local = expression.kind === SyntaxKind.Identifier ? (this.constLocal(expression) as unknown as { readonly initializer?: Node } | undefined) : undefined
    const value = strip(local?.initializer ?? expression)
    return value.kind === SyntaxKind.ArrayLiteralExpression || value.kind === SyntaxKind.NewExpression
  }

  /** Whether a unit holds state an unmodelled write can change. */
  private holdsState(unit: Unit): boolean {
    const known = this.stateful.get(unit.key)
    if (known !== undefined) return known
    let holds = true
    try {
      holds = this.held(unit) !== "frozen" && this.readsState(unit)
    } catch (error) {
      // The type of the binding could not be read, so it may hold an object: the sound answer is "holds state" (T-CHK-13).
      if (!(error instanceof CheckerPanicError)) throw error
    }
    this.stateful.set(unit.key, holds)
    return holds
  }
  /** Each unit is asked for by every one that reaches it. */
  private readonly stateful = new Map<string, boolean>()

  private readsState(unit: Unit): boolean {
    const statement = unit.statement
    if (isAmbientStatement(statement)) return false
    switch (statement.kind) {
      case SyntaxKind.VariableStatement: {
        const init = (unit.node as unknown as { readonly initializer?: Node }).initializer
        if (bindingKind((statement as VariableStatement).declarationList) !== "const") return true // a `let`/`var`/`using` binding can be rebound
        const name = (unit.node as unknown as { readonly name: Node }).name
        if (init !== undefined) {
          const bare = strip(init)
          // A function that effect makes. A module can put a property on it, but every read of a property of a function is refused, and a call asks for none.
          if (isMatcherFunction(this.adapter, bare) || isNominalBrand(this.adapter, bare)) return false
          if (bare.kind === SyntaxKind.ArrowFunction || bare.kind === SyntaxKind.FunctionExpression) return this.hasExpandoProperties(name)
        }
        return !this.believe(name, (type) => this.isPrimitive(type))
      }
      case SyntaxKind.FunctionDeclaration: {
        const name = (statement as unknown as { readonly name?: Node }).name
        return name !== undefined && this.hasExpandoProperties(name)
      }
      case SyntaxKind.ClassDeclaration:
      case SyntaxKind.ModuleDeclaration:
      case SyntaxKind.ExportAssignment:
        return true
      case SyntaxKind.EnumDeclaration:
        return !hasModifier(statement, SyntaxKind.ConstKeyword)
      default:
        return false
    }
  }

  /** Whether the function a declaration binds has expando properties (T-P0-68): TypeScript gives a function
   * declaration, or a `const` bound to a function, the properties a module-level assignment `f.v = …` adds
   * (TypeScript 3.1 property declarations on functions), and those are state an unmodelled write changes. The type of
   * a function without them has no properties of its own (`length`, `name` are the `Function` interface's, not the
   * type's). A type that cannot be read may have them (a panic of either query is "holds state", in `holdsState`). */
  private hasExpandoProperties(name: Node): boolean {
    const type = certain(() => this.adapter.typesAt([name]))[0]
    return type === undefined || certain(() => this.adapter.properties(type)).length > 0
  }

  /** The modules whose code can reach a lowered module: every lowered one,
   * every module whose static imports (`import`, `export … from`, `import x =
   * require`) lead to one, and every module that builds code or imports
   * dynamically. With every module lowered, all of them. This is for a write that
   * names the state; code that is built at run time needs no name (`refusals`). */
  private relevantModules(): ReadonlySet<string> {
    const all = [...this.unitsByFile.keys()]
    if (all.every((rel) => this.lowered.has(rel))) return new Set(all)
    const edges = new Map<string, string[]>()
    const open = new Set<string>()
    for (const [rel, units] of this.unitsByFile) {
      const targets: string[] = []
      for (const unit of units) {
        const statement = unit.statement
        let specifier: Node | undefined
        if (statement.kind === SyntaxKind.ImportDeclaration || statement.kind === SyntaxKind.ExportDeclaration) specifier = (statement as unknown as { readonly moduleSpecifier?: Node }).moduleSpecifier
        else if (statement.kind === SyntaxKind.ImportEqualsDeclaration) specifier = (statement as unknown as { readonly moduleReference?: { readonly expression?: Node } }).moduleReference?.expression
        if (specifier === undefined) continue
        let symbolAt: SymbolRef | undefined
        try {
          symbolAt = certain(() => this.adapter.symbolAt(specifier))
        } catch (error) {
          // An import edge that could not be read: this module may lead to a lowered one, so it is relevant (T-CHK-13).
          if (!(error instanceof CheckerPanicError)) throw error
          open.add(rel)
        }
        const target = symbolAt === undefined ? undefined : this.adapter.declarationPaths(symbolAt)[0]
        const file = target === undefined ? undefined : this.files.get(target.toLowerCase())
        if (file !== undefined) targets.push(relPath(this.repoRoot, file.fileName))
      }
      edges.set(rel, targets)
      const text = (units[0]?.file as unknown as { readonly text?: string } | undefined)?.text ?? ""
      if (/\b(?:import|require|eval|Function)\s*\(|\bnew\s+Function\b/.test(text)) open.add(rel)
    }
    return addReaching(new Set([...this.lowered, ...open]), edges.keys(), (rel) => edges.get(rel)!)
  }

  /** The files whose text may name something. Each text is searched once: a file has as many units as declarations. */
  private filesWhere(mayName: (text: string) => boolean): ReadonlySet<SourceFile> {
    const files = new Set([...this.unitByKey.values()].map(({ file }) => file))
    return new Set([...files].filter((file) => mayName((file as unknown as { readonly text?: string }).text ?? "")))
  }

  /** Each call takes the units tainted since the last one, and gives the modelled units that fall with them: themselves, what names such a
   * unit, and what names one of those. What only hands on a name (`export default z`) has no declaration that could be refused, and stays. */
  private falling(present: ReadonlySet<string>): (tainted: readonly string[]) => readonly Unit[] {
    const byName = new Map<string, Unit[]>()
    const unreadable: string[] = []
    const seen = new Set<string>()
    let isRead = false
    const readNames = (): void => {
      isRead = true
      for (const [rel, units] of this.unitsByFile) {
        if (!this.lowered.has(rel)) continue
        for (const unit of units) {
          const code = this.unmodelledCode(unit)
          const { refs, modules, unreadable: isUnreadable } = code === "construction" ? this.memberSummary(unit) : this.summary(unit)
          // It may name any of them.
          if (isUnreadable) unreadable.push(unit.key)
          for (const name of [...refs, ...modules]) {
            const named = byName.get(name)
            if (named === undefined) byName.set(name, [unit])
            else named.push(unit)
          }
        }
      }
    }
    return (tainted) => {
      if (tainted.length === 0) return []
      if (!isRead) readNames()
      const fell: Unit[] = []
      const queue = [...tainted, ...unreadable.splice(0)]
      for (let key = queue.pop(); key !== undefined; key = queue.pop()) {
        if (seen.has(key)) continue
        seen.add(key)
        const unit = this.unitByKey.get(key) as Unit
        if (this.declsOf(unit, present).length > 0) {
          this.fallen.add(key)
          fell.push(unit)
        }
        for (const name of [key, unit.rel]) {
          pushAll(queue, (byName.get(name) ?? []).map((reader) => reader.key))
          byName.delete(name)
        }
      }
      return fell
    }
  }

  /** `underReads`: what only the keyed reads refuse, and what is accepted under the condition that none of them gives Function to a call (T-P6-498). */
  verdict(present: ReadonlySet<string>): ModuleInitVerdict & { readonly underReads: readonly ModuleInitRefusal[] } {
    const { refusals, isBuilt } = this.refusals(present, undefined)
    const reads = isBuilt ? [] : this.readsThatGoOn()
    if (!isBuilt) this.builtAt = reads.map(({ at }) => at)
    const first = reads[0]
    if (first === undefined) return { refusals, reads: undefined, underReads: [] }
    const calls = this.visibleCalls()
    const visible = calls.find()
    // The reads refuse where the source shows that the program makes the name (T-P6-585). Else the places that could are named, not judged.
    const { made: makers, open } = visible.length === 0 ? { made: [], open: [] } : this.textPlaces()
    // After the judgement without them: what fell there falls here too.
    const withReads = this.refusals(present, { ...first, visible: { calls: visible, reads: reads.length, makers } }).refusals
    if (makers.length > 0) return { refusals: withReads, reads: undefined, underReads: [] }
    const anyway = new Set(refusals.map(({ decl }) => decl))
    const underReads = withReads.filter(({ decl }) => !anyway.has(decl))
    return { refusals, reads: { places: reads.map(({ at }) => this.placeOf(at)), calls: visible.map((at) => this.placeOf(at)), keys: open.map((at) => this.placeOf(at)), decls: new Set(underReads.map(({ decl }) => decl)) }, underReads }
  }

  /** {@link loaderAt}. The names in an import or an `export { … }` are no use of a value: `importsLoader` judges the statement. */
  loaderAt(): Node | undefined {
    for (const unit of this.unitByKey.values()) {
      if (this.importsLoader(unit)) return unit.statement
      if (unit.statement.kind === SyntaxKind.ImportDeclaration || unit.statement.kind === SyntaxKind.ExportDeclaration) continue
      const { universal, universalAt } = this.summary(unit)
      if (universal !== false) return universalAt ?? unit.node
    }
    return undefined
  }

  private placeOf(at: Node): SourceSpan {
    return spanOf(at, at.getSourceFile() as SourceFile, this.repoRoot)
  }

  /** The refusals, and whether code of the program builds code. `reads`: the read under a key that counts as such code. */
  private refusals(present: ReadonlySet<string>, reads: Builder | undefined): { readonly refusals: readonly ModuleInitRefusal[]; readonly isBuilt: boolean } {
    // 0. A debugger changes the locals of a running function and constants that are numbers, so no list of state is enough (T-P6-522).
    const ofDebugger = this.filesWhere(mayNameDebugger)
    for (const unit of this.unitByKey.values()) {
      if (!ofDebugger.has(unit.file)) continue
      const at = this.takesDebugger(unit)
      if (at === undefined) continue
      const place = spanOf(at, unit.file, this.repoRoot)
      const refusals = [...present].sort().map((decl): ModuleInitRefusal => ({ decl: decl as DeclId, code: "TSL-E248", message: `the project takes it at ${place.file}:${place.line}:${place.column}, and what it runs can change ${idName(decl as DeclId)}` }))
      return { refusals, isBuilt: true }
    }
    // 1. Taint: the stateful units every writing unmodelled unit reaches, where one of its writes can change them.
    const tainted = new Map<string, Unit>() // key → the unmodelled unit that taints it
    const handed = new Set<string>() // those that it only hands to code nobody knows
    const builds: Builder[] = []
    let findsExports = false
    const texts: Node[] = []
    const scopes = new Set<string>()
    const relevant = this.relevantModules()
    const roots: UnmodelledCode[] = []
    const isWhole = relevant.size === this.unitsByFile.size
    // What a function the reach does not show can write to an object it is handed: what any code the model does not run writes.
    const strange = new Set<WriteKind>(isWhole ? [] : ["any"])
    let exposed = !isWhole
    let givesThis = false
    let added: UnmodelledCode[] = []
    let fresh: string[] = [] // tainted since the last round
    const taint = (key: string, by: Unit): void => {
      tainted.set(key, by)
      fresh.push(key)
    }
    const add = (unit: Unit): void => {
      const code = this.unmodelledCode(unit)
      if (code === undefined) return
      const closure = code === "all" ? this.closureOf(unit) : undefined
      let whole = closure === undefined ? this.constructionReach(unit) : closure.isOpen ? this.reach(unit) : undefined
      added.push({ unit, reach: () => (whole ??= this.reachesState(closure!, tainted) ? this.reach(unit) : undefined) })
      const reach = whole ?? { ...closure!, universalAt: undefined, scopes: [] }
      if (isWhole) for (const kind of reach.writes) strange.add(kind)
      givesThis ||= reach.givesThis
      exposed ||= reach.prototypes
      // It can be a method taken off an object, which code of the program runs on what it chooses.
      if (givesThis && strange.has("instance")) strange.add("any")
      if (reach.universalAt !== undefined) builds.push({ unit, at: reach.universalAt })
      for (const rel of reach.scopes) scopes.add(rel)
    }
    const judge = ({ unit, reach: reachOf }: UnmodelledCode): void => {
      const reach = reachOf()
      if (reach === undefined) return
      for (const key of reach.units) {
        const target = this.unitByKey.get(key)
        if (target === undefined || tainted.has(key) || !this.holdsState(target)) continue
        // A lookup table (T-P0-69), a constant regular expression (T-P6-87) or a list of primitives no code of the reach can hand
        // to a write keeps its value.
        if (this.staysPut(target, reach.escapes)) continue
        const written = this.changes(reach.writes, target)
        if (!written && !((reach.escapes.has(key) || (exposed && target.statement.kind === SyntaxKind.ClassDeclaration)) && this.changes(strange, target) && this.callsStranger(reach))) continue
        taint(key, unit)
        if (!written) handed.add(key)
      }
    }
    for (const [rel, units] of this.unitsByFile) if (relevant.has(rel)) units.forEach(add)
    // The import counts wherever it stands: code that it runs needs no name of the state, and a session of the inspector reads the scopes of every module.
    const ofEngine = this.filesWhere(mayNameEngine)
    let loader: { readonly unit: Unit; readonly at: Node } | undefined
    for (const unit of this.unitByKey.values()) {
      const at = this.importsLoader(unit) ? unit.statement : ofEngine.has(unit.file) ? this.namesEngine(unit) : undefined
      if (at === undefined) continue
      loader ??= { unit, at }
      this.buildersFound.add(at)
    }
    // What Node loads later need not be the code that was read (T-P6-533).
    const loaded = this.loading[0] === undefined ? undefined : { unit: this.unitAround(this.loading[0]), at: this.loading[0] }
    loader ??= loaded
    for (const at of this.loading) this.buildersFound.add(at)
    if (loader !== undefined) {
      findsExports = true
      for (const file of this.unitsByFile.keys()) scopes.add(file)
    }
    // Code that builds code reaches the state without a name of it, so no import has to lead there. The names in an import or an `export { … }`
    // are no use of a value: `importsLoader` judged the statement.
    for (const unit of this.allUnits()) {
      if (unit.statement.kind === SyntaxKind.ImportDeclaration || unit.statement.kind === SyntaxKind.ExportDeclaration) continue
      const { universal, universalAt, findsExports: finds, textAt } = this.summary(unit)
      findsExports ||= finds
      if (textAt !== undefined) texts.push(textAt)
      if (universal !== false) {
        builds.push({ unit, at: universalAt ?? unit.node })
        this.buildersFound.add(universalAt ?? unit.node)
      }
      if (universal === "scope") scopes.add(unit.rel)
      if (universal === "everywhere") for (const file of this.unitsByFile.keys()) scopes.add(file)
    }
    // A package that is asked for Function gives it (T-P6-521).
    for (const at of (this.askingPackages ??= this.visibleCalls().askingForFunction())) {
      builds.push({ unit: this.unitAround(at), at })
      texts.push(at)
      findsExports = true
    }
    // What is read before it has a value (T-P6-543, `load-order.ts`).
    const early = this.early()
    for (const key of early.keys()) taint(key, this.unitByKey.get(key)!)
    // Code on a built-in object can be handed Function, which makes code out of a text (T-P6-490).
    const received = builds.length > 0 || loader !== undefined || this.foreign === undefined ? undefined : { unit: this.unitAround(this.foreign.at[0]!), at: this.foreign.at[0]! }
    // What code writes through the object that holds the exports of a CommonJS file (T-P6-609, `exports-object.ts`).
    const { written, given, exported } = this.exportsUse()
    if (received !== undefined) texts.push(received.at)
    // An object that is given away while the program builds code can be given to that code, under another name.
    const isGivenToBuilt = texts.length > 0 || (reads?.visible?.makers.length ?? 0) > 0
    const throughExports = new Map<string, ExportsPlace>(this.refusesGiven || isGivenToBuilt ? [...given, ...written] : written)
    if (reads === undefined) this.builtAt = texts
    for (const key of throughExports.keys()) if (!tainted.has(key)) taint(key, this.unitByKey.get(key)!)
    const blanket = new Set<string>()
    let everything: Builder | undefined
    const fallenOf = this.falling(present)
    // Again with what fell, until nothing falls. A round judges the units that it added, and all of them only where the code of the whole
    // program can write more than before.
    for (let known = -1, sees = -1; known < 0 || added.length > 0; ) {
      const powers = strange.size + (exposed ? 1 : 0)
      const next = added
      added = []
      pushAll(roots, next)
      for (const root of powers === known ? next : roots) judge(root)
      known = powers
      everything ??= builds[0] ?? loader ?? received ?? reads
      if (everything !== undefined && sees !== scopes.size) {
        sees = scopes.size
        // Code built at run time can name every declaration but one its scope does not have: it runs in the global scope, which sees
        // what the modules export. A value that stays put in all code of the program, in a module that exports it to no one, is out of its reach.
        const all = this.allUnits()
        const escapes = new Set(all.flatMap((unit) => [...this.summary(unit).escapes]))
        // `L.includes(3)` hands `L` to what stands there.
        for (const unit of all) if (this.runsForeign(unit)) for (const key of this.summary(unit).refs) escapes.add(key)
        const readable = !all.some((unit) => this.summary(unit).unreadable)
        for (const unit of all) {
          // A number is state too where it is a member of the exports of a CommonJS file, and such code has a name of them.
          const isMember = (findsExports || this.refusesGiven) && exported.has(unit.key)
          if (tainted.has(unit.key) || !(isMember || this.holdsState(unit))) continue
          if (readable && !scopes.has(unit.rel) && isModule(unit.file) && !hasModifier(unit.statement, SyntaxKind.ExportKeyword) && this.staysPut(unit, escapes)) continue
          taint(unit.key, everything.unit)
          blanket.add(unit.key)
        }
      }
      const down = fresh
      fresh = []
      for (const unit of fallenOf(down)) add(unit)
    }
    const isBuilt = builds.length > 0 || loader !== undefined || received !== undefined
    if (tainted.size === 0) return { refusals: [], isBuilt }

    // 2. Readers: every unit of a lowered module whose source names a tainted
    // unit or a reader, transitively (compile-time reads included). Each
    // records what it names and the tainted unit behind it.
    const readers = new Map<string, { readonly via: string; readonly root: string }>()
    const candidates = new Map([...this.unitsByFile].flatMap(([rel, units]) => (this.lowered.has(rel) ? units : []).map((unit) => [unit.key, unit] as const)))
    settle(candidates.keys(), (key, reads) => {
      const unit = candidates.get(key)!
      if (tainted.has(key) || readers.has(key)) return false
      const summary = this.unmodelledCode(unit) === "construction" ? this.memberSummary(unit) : this.summary(unit)
      const named = (ref: string): boolean => {
        reads(ref)
        return tainted.has(ref) || readers.has(ref)
      }
      // A namespace object used as a value names every declaration of its module.
      const viaModule = [...summary.modules].sort().flatMap((rel) => (this.unitsByFile.get(rel) ?? []).map((u) => u.key)).find(named)
      // A unit whose names could not be read may name any tainted unit: it is a reader of the first one (the widest reading).
      const viaUnreadable = summary.unreadable ? [...tainted.keys(), ...readers.keys()].sort()[0] : undefined
      const via = [...summary.refs].sort().find(named) ?? viaModule ?? viaUnreadable
      if (via === undefined) return false
      readers.set(key, { via, root: tainted.has(via) ? via : (readers.get(via) as { root: string }).root })
      return true
    })

    // 3. The refusals of the declarations the program holds.
    const refusals: ModuleInitRefusal[] = []
    const where = (unit: Unit): string => {
      const span = spanOf(unit.statement, unit.file, this.repoRoot)
      return `${span.file}:${span.line}:${span.column}`
    }
    const idOf = (key: string): string => {
      const unit = this.unitByKey.get(key) as Unit
      return `v:${unit.rel}#${unit.name}`
    }
    const readRoots = new Set<string>()
    // What is read before it has a value ends the loading, whatever the reader holds.
    const loading = new Set([...present, ...this.wiring.decls])
    for (const [key, { via, root }] of [...readers].sort(([a], [b]) => a.localeCompare(b))) {
      const unit = this.unitByKey.get(key) as Unit
      const code = early.has(root) ? "TSL-E249" : "TSL-E244"
      const decls = this.declsOf(unit, code === "TSL-E249" ? loading : present)
      if (decls.length > 0) readRoots.add(root)
      const reason = via === root ? `it is refused (${code})` : `it reads ${idOf(root)}, which is refused (${code})`
      for (const decl of decls) {
        refusals.push({ decl, code: "TSL-E217", message: `${idName(decl)} uses ${idOf(via)}, and ${reason}`, span: spanOf(unit.statement, unit.file, this.repoRoot) })
      }
    }
    for (const [key, cause] of tainted) {
      const unit = this.unitByKey.get(key) as Unit
      const built = everything !== undefined && blanket.has(key) ? spanOf(everything.at, everything.at.getSourceFile() as SourceFile, this.repoRoot) : undefined
      const read = early.get(key)
      const code = read === undefined ? "TSL-E244" : "TSL-E249"
      const how = built === undefined ? "" : everything?.visible !== undefined ? this.readUnderAKey(everything.at, `${built.file}:${built.line}:${built.column}`, everything.visible) : showsMembers(everything!.at) !== undefined ? throughAShownMember(showsMembers(everything!.at)!, `${built.file}:${built.line}:${built.column}`) : everything === loaded ? `: it changes an object that Node loads modules with (${built.file}:${built.line}:${built.column}), so a module that is loaded later can be other code` : received !== undefined ? `: it puts code on a built-in object (${built.file}:${built.line}:${built.column}). Such code can get any object, the built-in Function too, which makes code out of a text, and that can write any object of the program` : `: it may build code at run time (${built.file}:${built.line}:${built.column}), which can write any object of the program`
      const place = blanket.has(key) ? undefined : throughExports.get(key)
      const message = read !== undefined ? tooEarly(unit, read, this.repoRoot) : place !== undefined ? this.writtenAsExport(unit, place) : `${unit.name} holds module state that ${this.describe(cause, this.declsOf(cause, present).length > 0)} (${where(cause)}) can write, and the model does not run that code${how}${this.wayOut(unit, handed.has(key))}`
      const span = spanOf(unit.statement, unit.file, this.repoRoot)
      const decls = this.declsOf(unit, read === undefined ? present : loading)
      for (const decl of decls) refusals.push({ decl, code, message, span })
      // Not in the program (already refused, an enum, a class type) but read
      // by a declaration that is: the refusal its readers name, located.
      if (decls.length === 0 && readRoots.has(key)) refusals.push({ decl: idOf(key) as DeclId, code, message, span })
    }
    return { refusals: refusals.sort((a, b) => a.decl.localeCompare(b.decl) || a.code.localeCompare(b.code)), isBuilt }
  }

  private writtenAsExport(unit: Unit, { at, file }: ExportsPlace): string {
    const { file: path, line, column } = this.placeOf(at)
    return `${unit.name} is a member of the object that holds the exports of ${relPath(this.repoRoot, file.fileName)}, a CommonJS file, and code can write that member (${path}:${line}:${column}): whoever imports it reads what is there then. As an ES module (\`"type": "module"\` and \`"module": "nodenext"\`) the file has no such object`
  }

  /** What the user can do about a refused constant: what stands in the way of a read function, and that a copy can be handed on, where the scan
   * takes a spread of it for no escape (`inertUse`, T-P6-511). A literal under `Object.freeze` is not refused here either, but the translation
   * has no such call, so it is not named. Not where the code itself writes: the program wants that write. */
  private wayOut(unit: Unit, handed: boolean): string {
    const read = this.differs.get(unit.key)
    const differs = read === undefined ? "" : `. ${read.what} is not the code that was read (${read.differs}), so it counts as unknown`
    const { name } = unit.node as unknown as { readonly name?: Node }
    // `export default { … }` has no name that a copy could be made by, and a pattern has no single one.
    if (!handed || name?.kind !== SyntaxKind.Identifier) return differs
    const copy = this.forText(() => (this.holdsPrimitives(name) ? `[...${unit.name}]` : this.flat(name) ? `{ ...${unit.name} }` : undefined))
    return copy === undefined ? differs : `${differs}. Code that gets a copy, \`${copy}\`, cannot write ${unit.name} through it`
  }

  /** What only words a refusal that is already decided. Where the checker gives no answer there is no such text, and the refusal stays as it is: nothing else of the
   * program hangs on the question. What the answer believes is no part of the verdict. */
  private forText<A>(ask: () => A): A | undefined {
    const believed = new Set(this.believes)
    try {
      return ask()
    } catch (error) {
      if (!(error instanceof CheckerPanicError)) throw error
      return undefined
    } finally {
      for (const at of this.believes) if (!believed.has(at)) this.believes.delete(at)
    }
  }

  /** Some code of `unit` runs code that the project puts on a built-in object: it can get each constant that the unit names. */
  private runsForeign({ node }: Unit): boolean {
    const isRunBy = this.foreign?.isRunBy
    const runs = (at: Node): boolean => isRunBy!(at) || children(at).some(runs)
    return isRunBy !== undefined && runs(node)
  }

  /** The statement or the declaration that `node` stands in: each of a file of the program is a unit. */
  private unitAround(node: Node): Unit {
    const units = this.unitsByFile.get(relPath(this.repoRoot, (node.getSourceFile() as SourceFile).fileName))!
    let at = node
    for (;;) {
      const around = units.find((unit) => same(unit.node, at) || same(unit.statement, at))
      if (around !== undefined) return around
      at = at.parent as Node
    }
  }

  /** Why a read under a key nobody knows refuses the state, and what ends it (T-P6-461): each way out is a row of `function-keys.ts`. */
  private readUnderAKey(read: Node, where: string, { calls, reads, makers }: NonNullable<Builder["visible"]>): string {
    const text = (read.getSourceFile() as SourceFile).text.slice(read.pos, read.end).trim().replace(/\s+/g, " ")
    const shown = text.length > 80 ? `${text.slice(0, 79)}…` : text
    // Accepted reads are looked at too, for what they would refuse: then there is no call.
    const [first] = calls
    const [maker] = makers
    if (first === undefined || maker === undefined) return ""
    const called = this.placeOf(first)
    const counted = reads === 1 && calls.length === 1 ? "" : `These are the first of ${reads} such ${reads === 1 ? "read" : "reads"} and ${calls.length} such ${calls.length === 1 ? "call" : "calls"}. `
    const made = this.placeOf(maker)
    const makes = `The program makes that name itself, at ${made.file}:${made.line}:${made.column}${makers.length === 1 ? "" : `, the first of ${makers.length} such places`}; where no place does, the reads are a condition of the claims and refuse nothing. `
    const why = `: it hands on \`${shown}\` (${where}), and nothing in the source says which member that is. Under the name "constructor" it can be the built-in Function, which makes code out of a text, and such code can write any object of the program. The program calls a value that the source does not show, at ${called.file}:${called.line}:${called.column}. ${counted}${makes}`
    // (Where nothing visibly calls one, the reads are a stated condition: `ModuleInitVerdict.reads`.)
    if (read.kind === SyntaxKind.CallExpression && this.forText(() => this.readByCall(read)) === "description") {
      return why + "Two changes end this. Read the value itself under the key with `Reflect.get`, keep it in a `const v`, and use `v` only where `typeof v === \"string\"` holds (or another kind that is no function and no object). Or take the members from `Object.entries(o)`: it gives those that `o` has itself and that are enumerable, and Function is never one. A comparison with `undefined` needs no change"
    }
    return why + `Three changes end this. Test the value: \`const v = ${shown}\`, then use \`v\` only where \`typeof v === "string"\` holds (or another kind that is no function and no object). Read a list with \`.at(i)\`. Keep a dictionary in a \`Map\`. A value that ends in an operator or a template (\`+v\`, \`!!v\`) needs none. This is asked too where the source itself writes the list or the dictionary: what it holds is not followed`
  }

  /** An extracted declaration writes no state itself: what it may build, or call under a key, does. */
  private describe(unit: Unit, extracted: boolean): string {
    if (extracted) return `code that ${unit.name} may build or call`
    switch (unit.statement.kind) {
      case SyntaxKind.FunctionDeclaration:
        return `the function ${unit.name}, which is not extracted`
      case SyntaxKind.ClassDeclaration:
        return this.unmodelledCode(unit) === "construction" ? `the construction of the class ${unit.name}, which has no constructor function,` : `the class ${unit.name}, which is not extracted`
      case SyntaxKind.VariableStatement:
        return `the initializer of ${unit.name}, which is not extracted`
      case SyntaxKind.ModuleDeclaration:
        return `the body of the namespace ${unit.name}`
      case SyntaxKind.ExportAssignment:
        return "the exported expression"
      case SyntaxKind.ImportDeclaration:
      case SyntaxKind.ImportEqualsDeclaration:
      case SyntaxKind.ExportDeclaration:
        return "what is imported here"
      default:
        return "a module-level statement"
    }
  }

  /** The program declarations (functions and constants) a unit stands for. */
  private declsOf(unit: Unit, present: ReadonlySet<string>): DeclId[] {
    const base = `v:${unit.rel}#${unit.name}`
    const out: DeclId[] = []
    for (const id of present) {
      if (id === base || id.startsWith(`${base}__`) || (unit.statement.kind === SyntaxKind.ClassDeclaration && id.startsWith(`${base}.`))) out.push(id as DeclId)
    }
    return out.sort()
  }
}

function tooEarly(unit: Unit, { at, name, from, isKept, isOnCycle, through }: EarlyRead, repoRoot: string): string {
  const place = spanOf(at, at.getSourceFile() as SourceFile, repoRoot)
  const where = `${name} of ${relPath(repoRoot, from.fileName)}`
  const by = through === undefined ? undefined : spanOf(through.at, through.at.getSourceFile() as SourceFile, repoRoot)
  const way = by === undefined ? "" : `. The way back goes through the code of \`${through!.name}\` (${by.file}:${by.line}:${by.column}), which loads a file of the project`
  if (isKept === true) return `${unit.name} reads ${where} (${place.file}:${place.line}:${place.column}) through files whose imports lead back to each other. An \`export default\` copies a value once, and CommonJS an \`export *\` and an \`export =\` too, perhaps before ${name} is there, and then no later read finds it`
  return `${unit.name} needs ${where} while the modules load (${place.file}:${place.line}:${place.column}), and ${unit.rel} can run before ${name} has a value: the imports of the two files lead back to each other, or the import stands below the code${isOnCycle === true ? `. So it is in a program that loads ${relPath(repoRoot, from.fileName)} first` : ""}${way}`
}

/** A class whose construction defines a member on `this`: a field, or a parameter that is one. */
function definesFields(declaration: Node): boolean {
  return (declaration as unknown as { readonly members: readonly Node[] }).members.some((member) => {
    if (member.kind === SyntaxKind.Constructor) return (member as unknown as { readonly parameters: readonly Node[] }).parameters.some((p) => modifiersOf(p).length > 0)
    return member.kind === SyntaxKind.PropertyDeclaration && !hasModifier(member, SyntaxKind.StaticKeyword) && !hasModifier(member, SyntaxKind.DeclareKeyword)
  })
}

/** The code `new` runs of a class's own body (T-P6-150): the initializers of its fields and its constructor. An
 * admitted class has no static field, and any other class is unmodelled code whole. */
function constructionCode(declaration: Node): Node[] {
  return (declaration as unknown as { readonly members: readonly Node[] }).members.flatMap((member) => {
    if (member.kind === SyntaxKind.Constructor) return [member]
    const initializer = member.kind === SyntaxKind.PropertyDeclaration ? (member as unknown as { readonly initializer?: Node }).initializer : undefined
    return initializer === undefined ? [] : [initializer]
  })
}

/** The `extends` clause of a class, if any. */
function enclosingClass(node: Node): Node | undefined {
  let at: Node | undefined = node.parent
  while (at !== undefined && at.kind !== SyntaxKind.ClassDeclaration && at.kind !== SyntaxKind.ClassExpression) at = at.parent
  return at
}

function heritageOf(declaration: Node): Node[] {
  return ((declaration as unknown as { readonly heritageClauses?: readonly Node[] }).heritageClauses ?? []).filter((c) => (c as unknown as { readonly token: SyntaxKind }).token === SyntaxKind.ExtendsKeyword)
}

/** The names of the members of the classes and the object literals in `node`. */
function memberNames(node: Node): string[] {
  const { members, properties } = node as unknown as { readonly members?: readonly Node[]; readonly properties?: readonly Node[] }
  const own = node.kind === SyntaxKind.ClassDeclaration || node.kind === SyntaxKind.ClassExpression ? members : node.kind === SyntaxKind.ObjectLiteralExpression ? properties : undefined
  return [...(own ?? []).flatMap((member) => textOf((member as unknown as { readonly name?: Node }).name) ?? []), ...children(node).flatMap(memberNames)]
}

function usesSuper(node: Node): boolean {
  return node.kind === SyntaxKind.SuperKeyword || children(node).some(usesSuper)
}

/** What the access reads is only the object of a member that is stored: `o[k].use = v`. */
function onlyWrittenTo(access: Node): boolean {
  let at = access
  while (at.parent !== undefined && isWrapper(at.parent)) at = at.parent
  const parent = at.parent
  return (parent?.kind === SyntaxKind.PropertyAccessExpression || parent?.kind === SyntaxKind.ElementAccessExpression) && same((parent as unknown as { readonly expression: Node }).expression, at) && storedInto(parent)
}

/** The member of a class, a field and a static block included, whose `this` a use of it is, arrow functions in it included. */
function memberOfThis(use: Node): Node | undefined {
  let at = use.parent
  while (at !== undefined && (!isFunctionLike(at) || at.kind === SyntaxKind.ArrowFunction) && at.kind !== SyntaxKind.PropertyDeclaration) at = at.parent
  return at?.parent !== undefined && (at.parent.kind === SyntaxKind.ClassDeclaration || at.parent.kind === SyntaxKind.ClassExpression) ? at : undefined
}

/** `this` is an object of a class: an instance, or the class itself in a static member. */
const thisIsAnInstance = (use: Node): boolean => memberOfThis(use) !== undefined

/** The class that `this` is in a static member. (A class with a static block is refused whole.) */
function staticThis(use: Node): Node | undefined {
  const member = memberOfThis(use)
  return member !== undefined && hasModifier(member, SyntaxKind.StaticKeyword) ? member.parent : undefined
}

/** An arrow function that has no parameter for the receiver of the member that calls it. */
function takesNoReceiver(callback: Node): boolean {
  if (callback.kind !== SyntaxKind.ArrowFunction) return false
  const parameters = (callback as unknown as { readonly parameters: readonly (Node & { readonly dotDotDotToken?: unknown })[] }).parameters
  return parameters.length <= 2 && parameters.every((p) => p.dotDotDotToken === undefined)
}

/** The built-in runs no code of what it is given that could get at its other arguments or at what it is called on: it calls no argument,
 * and gives no function its `this`. */
const callsNoArgument = ({ facts, ref }: BuiltinRow): boolean => facts.choosesThisAt === null && facts.callbacks.length === 0 && ref.owner !== "JSON"

/** A read of the prototype of an object, or of the member that gives it; `o.__proto__ = p` reads none. */
const givesPrototype = (member: string, access: Node): boolean => PROTOTYPE_READS.has(member) && !storedInto(access)

/** `typeof x`, through parentheses. */
function typeofOperand(identifier: Node): boolean {
  let at = identifier
  while (at.parent !== undefined && isWrapper(at.parent)) at = at.parent
  return at.parent?.kind === SyntaxKind.TypeOfExpression
}

/** What the call, the `new` or the template that runs `callee` gives it, or `undefined`: nothing runs it there. */
function argumentsGiven(callee: Node): readonly Node[] | undefined {
  const at = outermost(callee)
  const parent = at.parent as unknown as Node & { readonly expression?: Node; readonly arguments?: readonly Node[]; readonly tag?: Node; readonly template: Node }
  if (parent.kind === SyntaxKind.TaggedTemplateExpression) return same(parent.tag, at) ? valuesOf(parent.template) : undefined
  return (parent.kind === SyntaxKind.CallExpression || parent.kind === SyntaxKind.NewExpression) && same(parent.expression, at) ? (parent.arguments ?? []) : undefined
}

/** The values of a template, without its texts. */
function valuesOf(template: Node): readonly Node[] {
  return children(template).filter((part) => part.kind === SyntaxKind.TemplateSpan).map((part) => (part as unknown as { readonly expression: Node }).expression)
}

/** Under `declare`, or in a declaration file: the code of it is not in the program, whatever says that it exists. */
function isAmbient(declaration: Node): boolean {
  if ((declaration.getSourceFile() as SourceFile).isDeclarationFile) return true
  for (let at: Node | undefined = declaration; at !== undefined; at = at.parent) if (hasModifier(at, SyntaxKind.DeclareKeyword)) return true
  return false
}

/** What a function of the module, no callback in it, gives its caller: a result, a yielded or a thrown value. */
function givesOut(node: Node): boolean {
  const arrow = node.kind === SyntaxKind.ArrowFunction && (node as unknown as { readonly body: Node }).body.kind !== SyntaxKind.Block
  if (!arrow && node.kind !== SyntaxKind.ReturnStatement && node.kind !== SyntaxKind.YieldExpression && node.kind !== SyntaxKind.ThrowStatement) return false
  let functions = 0
  for (let at: Node | undefined = node; at !== undefined && at.kind !== SyntaxKind.SourceFile; at = at.parent) if (isFunctionLike(at)) functions++
  return node.kind === SyntaxKind.ThrowStatement || functions === 1
}

/** A declaration of a function or a block, not of a module or a namespace. */
function inBlock(declaration: Node): boolean {
  for (let at = declaration.parent; at !== undefined; at = at.parent) {
    if (at.kind === SyntaxKind.SourceFile || at.kind === SyntaxKind.ModuleBlock) return false
    if (isFunctionLike(at) || at.kind === SyntaxKind.Block || at.kind === SyntaxKind.ForStatement || at.kind === SyntaxKind.ForOfStatement || at.kind === SyntaxKind.ForInStatement || at.kind === SyntaxKind.CatchClause || at.kind === SyntaxKind.CaseBlock) return true
  }
  return false
}

/** A declaration in the code of a method, an accessor or a constructor of the class. */
function inMember(declaration: Node, owner: Node): boolean {
  for (let at = declaration.parent; at !== undefined && !same(at, owner); at = at.parent) {
    if (at.kind === SyntaxKind.Constructor || at.kind === SyntaxKind.MethodDeclaration || at.kind === SyntaxKind.GetAccessor || at.kind === SyntaxKind.SetAccessor) return true
  }
  return false
}

/** A value that is tested, compared, computed with or thrown away: nobody gets it, so nobody calls it. */
function onlyTested(value: Node): boolean {
  const parent = outermost(value).parent
  switch (parent?.kind) {
    case SyntaxKind.VoidExpression:
    case SyntaxKind.TypeOfExpression:
    case SyntaxKind.PrefixUnaryExpression:
    case SyntaxKind.ExpressionStatement:
    case SyntaxKind.IfStatement:
      return true
    case SyntaxKind.BinaryExpression: {
      const op = (parent as unknown as { readonly operatorToken: Node }).operatorToken.kind
      return !(op >= SyntaxKind.FirstAssignment && op <= SyntaxKind.LastAssignment) && op !== SyntaxKind.AmpersandAmpersandToken && op !== SyntaxKind.BarBarToken && op !== SyntaxKind.QuestionQuestionToken && op !== SyntaxKind.CommaToken
    }
    default:
      return false
  }
}

/** A use of the name of a library global that hands its object to no one: `Object.keys`, `typeof Object`, `x instanceof Object`,
 * `Object(x)`, `extends Object`. */
function namesNoValue(identifier: Node): boolean {
  const parent = identifier.parent
  return staticMember(identifier) || typeofOperand(identifier) || instanceOfOperand(identifier) || invokedThrough(identifier) || parent?.kind === SyntaxKind.ExpressionWithTypeArguments
}

/** The global object's names. */
const GLOBAL_OBJECTS: ReadonlySet<string> = new Set(["globalThis", "window", "self", "global"])

/** `x.name` or `x["name"]` for the identifier `x` (the member's own rules apply). */
function staticMember(identifier: Node): boolean {
  const parent = identifier.parent
  if (parent === undefined || !same((parent as unknown as { readonly expression?: Node }).expression, identifier)) return false
  if (parent.kind === SyntaxKind.PropertyAccessExpression) return true
  if (parent.kind !== SyntaxKind.ElementAccessExpression) return false
  const key = (parent as unknown as { readonly argumentExpression?: Node }).argumentExpression
  const literal = key === undefined ? undefined : strip(key)
  return literal !== undefined && (literal.kind === SyntaxKind.StringLiteral || literal.kind === SyntaxKind.NoSubstitutionTemplateLiteral || literal.kind === SyntaxKind.NumericLiteral)
}

/** `x instanceof Function`: a test, not a use of the constructor. */
function instanceOfOperand(identifier: Node): boolean {
  const parent = identifier.parent
  return parent !== undefined && parent.kind === SyntaxKind.BinaryExpression && (parent as unknown as { readonly operatorToken: Node }).operatorToken.kind === SyntaxKind.InstanceOfKeyword && same((parent as unknown as { readonly right: Node }).right, identifier)
}

type Root = "Object" | "Reflect" | "globalThis"

const rootCalled = (name: string | undefined): Root | undefined => name === "Object" || name === "Reflect" ? name : name !== undefined && GLOBAL_OBJECTS.has(name) ? "globalThis" : undefined

/** The member `member` of `root`, read at `access`, does what the catalogue says and no more. One that writes is counted by its name.
 * One that reads a member or a prototype must be called there: {@link ModuleInitAnalysis.memberByName} judges what it reads.
 * Of `Object.prototype` only a comparison, or a member with a row of its own. */
function isKnownMember(root: Root, member: string, access: Node): boolean {
  if (root === "Object" && member === "prototype") {
    const at = outermost(access)
    const inner = at.parent === undefined ? undefined : writtenMember(at.parent)
    return onlyTested(at) || (inner !== undefined && catalogued("Object", "instance", inner) !== undefined)
  }
  if (isKnownValue(root, member)) return true
  return catalogued(root, "static", member) !== undefined && isCalled(access)
}

/** The same for a member that is held as a value, `xs.map(Object.keys)`: one that writes (counted by its name), or one that hands on nothing. */
const isKnownValue = (root: Root, member: string): boolean => {
  const row = catalogued(root, "static", member)
  return row !== undefined && (row.facts.writes !== null || row.facts.handsOnNothing)
}

const catalogued = (owner: string, placement: string, member: string) => CATALOGUE_ROWS.find((row) => row.ref.owner === owner && row.ref.placement === placement && row.ref.member === member)

/** The written name of the member that an element of a pattern takes: `{ m }`, `{ m: n }`, `{ "m": n }`, `{ ["m"]: n }`; none for a rest or a
 * computed one. */
function patternName(element: Node): string | undefined {
  const view = element as unknown as { readonly propertyName?: Node; readonly name?: Node; readonly dotDotDotToken?: Node }
  const name = view.propertyName ?? view.name
  if (name === undefined || view.dotDotDotToken !== undefined) return undefined
  if (name.kind !== SyntaxKind.ComputedPropertyName) return textOf(name)
  const key = strip((name as unknown as { readonly expression: Node }).expression)
  return isStringLiteral(key) ? textOf(key) : undefined
}

/** `const { keys, values: v } = Object`, or the same in an assignment: every member by a written name, no rest. */
function isKnownPattern(root: Root, pattern: Node): boolean {
  if (pattern.kind !== SyntaxKind.ObjectBindingPattern && pattern.kind !== SyntaxKind.ObjectLiteralExpression) return false
  return children(pattern).every((element) => {
    const name = patternName(element)
    return name !== undefined && isKnownValue(root, name)
  })
}

/** The value of the declaration `const <pattern> = …`. */
function constInitializer(pattern: Node): Node | undefined {
  const declaration = pattern.parent as Node
  return declaration.kind === SyntaxKind.VariableDeclaration && declaration.parent?.kind === SyntaxKind.VariableDeclarationList && bindingKind(declaration.parent) === "const" ? (declaration as unknown as { readonly initializer?: Node }).initializer : undefined
}

/** The value of the assignment `<pattern> = …`. */
function assignedTo(pattern: Node): Node | undefined {
  const parent = outermost(pattern).parent as unknown as { readonly kind: SyntaxKind; readonly right: Node } | undefined
  return parent?.kind === SyntaxKind.BinaryExpression ? parent.right : undefined
}

/** The property `{ m: name }` or `{ name }` of an assigned pattern that is the one write of the local `let name` in its block: a name
 * of the same text that is written too, whatever it is, gives it up. Before that write the name holds nothing, and after
 * `name++` a number: a call throws. */
function onlyWrite(declaration: Node, name: string): Node | undefined {
  if (declaration.kind !== SyntaxKind.VariableDeclaration || (declaration as unknown as { readonly initializer?: Node }).initializer !== undefined) return undefined
  const block = declaration.parent?.parent?.parent
  const writes: Node[] = []
  const look = (node: Node): void => {
    if (node.kind === SyntaxKind.Identifier && textOf(node) === name && (isAssignmentTarget(node) || (node.parent?.kind === SyntaxKind.ShorthandPropertyAssignment && isAssignmentTarget(node.parent)))) writes.push(node)
    for (const child of children(node)) look(child)
  }
  if (block !== undefined) look(block)
  const [write] = writes
  const property = write?.parent
  return writes.length === 1 && (property?.kind === SyntaxKind.PropertyAssignment || property?.kind === SyntaxKind.ShorthandPropertyAssignment) ? property : undefined
}

/** The name in `o.m` or `o["m"]`; none for a computed one. */
function writtenMember(access: Node): string | undefined {
  const view = access as unknown as { readonly name: Node; readonly argumentExpression?: Node }
  if (access.kind === SyntaxKind.PropertyAccessExpression) return textOf(view.name)
  if (access.kind !== SyntaxKind.ElementAccessExpression || view.argumentExpression === undefined) return undefined
  const key = strip(view.argumentExpression)
  return isStringLiteral(key) ? textOf(key) : undefined
}

const isStringLiteral = (node: Node): boolean => node.kind === SyntaxKind.StringLiteral || node.kind === SyntaxKind.NoSubstitutionTemplateLiteral

/** The name of the module (`declare module "node:test"`) that a declaration stands in or is. */
function moduleOfNode(declaration: Node): Node | undefined {
  let at: Node | undefined = declaration
  while (at !== undefined && !(at.kind === SyntaxKind.ModuleDeclaration && isStringLiteral((at as unknown as { readonly name: Node }).name))) at = at.parent
  return at === undefined ? undefined : (at as unknown as { readonly name: Node }).name
}

/** The declarations in the imports of the file that give it the name. */
function importNamed(file: Node, name: string | undefined): readonly Node[] {
  return children(file).flatMap((statement) => {
    if (statement.kind !== SyntaxKind.ImportDeclaration && statement.kind !== SyntaxKind.ImportEqualsDeclaration) return []
    const clause = (statement as unknown as ImportOrExport).importClause
    const bindings = clause?.namedBindings
    const named = (node: Node | undefined): boolean => textOf((node as unknown as { readonly name?: Node } | undefined)?.name) === name
    return [statement, clause, bindings, ...(bindings?.elements ?? [])].filter((node): node is Node => node !== undefined && named(node))
  })
}

/** What an import takes: the specifier, and the name it has there; no name for the module whole. */
function importedBy(declaration: Node): { readonly specifier: string; readonly name?: string } | undefined {
  let at: Node | undefined = declaration
  while (at !== undefined && at.kind !== SyntaxKind.ImportDeclaration && at.kind !== SyntaxKind.ImportEqualsDeclaration) at = at.parent
  if (at === undefined) return undefined
  const { moduleSpecifier, moduleReference } = at as unknown as ImportOrExport
  const specifier = textOf(moduleSpecifier ?? moduleReference?.expression)
  if (specifier === undefined) return undefined
  if (declaration.kind !== SyntaxKind.ImportSpecifier) return { specifier }
  const { propertyName, name } = declaration as unknown as { readonly propertyName?: Node; readonly name: Node }
  return { specifier, name: textOf(propertyName ?? name)! }
}

/** The code of the function reads its own `this`; an arrow function in it has the same one. */
function readsThis(code: Node): boolean {
  const queue = [...children(code)]
  for (let node = queue.pop(); node !== undefined; node = queue.pop()) {
    if (node.kind === SyntaxKind.ThisKeyword) return true
    if (node.kind === SyntaxKind.ArrowFunction || !isFunctionLike(node)) pushAll(queue, children(node))
  }
  return false
}

const isNodeTest = (module: string | undefined): boolean => module === "node:test" || module === "test"

/** `x = …`, `x += …`, `x++`, a pattern or the head of a loop that gives `x` a value. */
function isGivenAValue(name: Node): boolean {
  if (isAssignmentTarget(name) || storedInto(name)) return true
  const at = outerOf(name)
  const parent = at.parent as (Node & { readonly left?: Node; readonly operatorToken?: Node; readonly operator?: SyntaxKind }) | undefined
  if (parent?.kind === SyntaxKind.PostfixUnaryExpression || parent?.kind === SyntaxKind.PrefixUnaryExpression) return parent.operator === SyntaxKind.PlusPlusToken || parent.operator === SyntaxKind.MinusMinusToken
  return parent?.kind === SyntaxKind.BinaryExpression && same(parent.left, at) && parent.operatorToken!.kind >= SyntaxKind.FirstAssignment && parent.operatorToken!.kind <= SyntaxKind.LastAssignment
}

/** The expression with the casts, brackets and `await` around it. */
function outerOf(value: Node): Node {
  let at = value
  while (at.parent !== undefined && (isWrapper(at.parent) || at.parent.kind === SyntaxKind.AwaitExpression)) at = at.parent
  return at
}

/** What a member is read from. */
const ownerOf = (access: Node): Node => strip((access as unknown as { readonly expression?: Node }).expression ?? access)

/** What decides which members an object shows, by the name written there (T-P6-497): it can show the Function of a prototype as an own
 * enumerable member, which `Object.values`, a spread and the like then give. */
const SHOWS_MEMBERS: ReadonlySet<string> = new Set(["Proxy", "defineProperty", "defineProperties"])
const showsMembers = (at: Node): string | undefined => [textOf(at), writtenMember(at)].find((name) => name !== undefined && SHOWS_MEMBERS.has(name))

/** `o.defineProperty(p, k, { value: v })`: the member is `v` from now on (`get`: what that answers), and not one that `p` had. */
function givesTheMember(callee: Node): boolean {
  let at = callee
  while (at.parent !== undefined && isWrapper(at.parent)) at = at.parent
  const call = at.parent as unknown as { readonly expression: Node; readonly arguments: readonly Node[] }
  if (at.parent?.kind !== SyntaxKind.CallExpression || !same(call.expression, at) || call.arguments.slice(0, 2).some((arg) => arg.kind === SyntaxKind.SpreadElement)) return false
  const description = call.arguments[2] === undefined ? undefined : strip(call.arguments[2])
  if (description?.kind !== SyntaxKind.ObjectLiteralExpression) return false
  return (description as unknown as { readonly properties: readonly { readonly name?: Node }[] }).properties.some(({ name }) => name !== undefined && ["value", "get"].includes(textOf(name) ?? ""))
}

/** The traps that do not decide which members a proxy shows (T-P6-631). */
const PLAIN_TRAPS: ReadonlySet<string | undefined> = new Set(["get", "set", "has", "deleteProperty", "apply", "construct"])

/** `new Proxy(target, { get(t, k) { … } })` (T-P6-631): the handler is written in place and nobody else holds it, so it has these traps for good, and the
 * proxy shows the members of its target. What the traps do is judged where they stand, and what they are given where it is handed over, as for any code. */
function showsWhatItsTargetHas(proxy: Node): boolean {
  const made = proxy.parent as unknown as { readonly kind: SyntaxKind; readonly expression: Node; readonly arguments?: readonly Node[] }
  if (made.kind !== SyntaxKind.NewExpression || !same(made.expression, proxy) || made.arguments?.length !== 2 || made.arguments[0]!.kind === SyntaxKind.SpreadElement) return false
  const handler = made.arguments[1]!
  if (handler.kind !== SyntaxKind.ObjectLiteralExpression) return false
  return (handler as unknown as { readonly properties: readonly Node[] }).properties.every((property) => {
    const { name, initializer } = property as unknown as { readonly name?: Node; readonly initializer?: Node }
    const trap = property.kind === SyntaxKind.MethodDeclaration ? property : initializer
    return trap !== undefined && PLAIN_TRAPS.has(textOf(name)) && [SyntaxKind.MethodDeclaration, SyntaxKind.ArrowFunction, SyntaxKind.FunctionExpression].includes(trap.kind) && !namesItsObject(trap)
  })
}

/** `this` or `super` anywhere in it: the handler, which can get more traps (`super.valueOf()` gives it back). */
function namesItsObject(node: Node): boolean {
  return node.kind === SyntaxKind.ThisKeyword || node.kind === SyntaxKind.SuperKeyword || node.forEachChild((child) => namesItsObject(child) || undefined) === true
}

/** Why one of {@link SHOWS_MEMBERS} refuses the state, and what ends it: a row of `members-given.ts` each. */
const throughAShownMember = (name: string, where: string): string => `: it uses \`${name}\` (${where}), which decides which members an object shows. It can show the built-in Function, which makes code out of a text, and such code can write any object of the program. One change ends this: ${name === "Proxy" ? "write the object without `Proxy`, with an accessor for each member that has to be computed (`{ get size() { … } }`)" : "call `Object.defineProperty` once for each member, and write the `value` or the `get` of the member in the call (`Object.defineProperty(o, k, { value: v, enumerable: true })`)"}`

/** A member access that can yield code built at run time: `eval`, `Function` or `Proxy`
 * (of the global object), a definition that can make a member enumerable (T-P6-497), or `constructor` (of a function, the Function
 * constructor) unless only its `name` is read or it is compared. */
function buildsCode(member: string, access: Node): boolean {
  if (member === "eval" || member === "Function" || member === "Proxy" || member === "defineProperties") return true
  if (member === "defineProperty") return !givesTheMember(access)
  if (member !== "constructor") return false
  let at = access
  while (at.parent !== undefined && isWrapper(at.parent)) at = at.parent
  const parent = at.parent
  if (parent === undefined) return true
  if (parent.kind === SyntaxKind.PropertyAccessExpression && same((parent as unknown as { readonly expression: Node }).expression, at)) return textOf((parent as unknown as { readonly name: Node }).name) !== "name"
  return !comparedOnly(at)
}

/** An operand of `===`, `!==`, `==` or `!=`. */
function comparedOnly(at: Node | undefined): boolean {
  const parent = at?.parent
  if (parent === undefined || parent.kind !== SyntaxKind.BinaryExpression) return false
  const op = (parent as unknown as { readonly operatorToken: Node }).operatorToken.kind
  return op === SyntaxKind.EqualsEqualsEqualsToken || op === SyntaxKind.ExclamationEqualsEqualsToken || op === SyntaxKind.EqualsEqualsToken || op === SyntaxKind.ExclamationEqualsToken
}

/** The members of a function that call it, or make a function that does, with a `this` of the caller's choice: they write that one,
 * and not the function, so a function out of a fresh container is no excuse. */
const CALLING_NAMES: ReadonlySet<string> = new Set(CATALOGUE_ROWS.filter(({ ref, facts }) => ref.owner === "Function" && ref.placement === "instance" && facts.choosesThisAt === "always").map((row) => row.ref.member))

/** The value of `expression` (through parentheses and assertions) is called,
 * constructed or used as a template tag. */
function invokedThrough(expression: Node): boolean {
  let at = expression
  while (at.parent !== undefined && isWrapper(at.parent)) at = at.parent
  const parent = at.parent
  if (parent === undefined) return false
  if (parent.kind === SyntaxKind.CallExpression || parent.kind === SyntaxKind.NewExpression) return same((parent as unknown as { readonly expression: Node }).expression, at)
  if (parent.kind === SyntaxKind.TaggedTemplateExpression) return same((parent as unknown as { readonly tag: Node }).tag, at)
  return false
}

/** A constructor body with `return <value>` (not inside a nested function). */
function returnsValue(constructor: Node): boolean {
  const body = (constructor as unknown as { readonly body?: Node }).body
  if (body === undefined) return false
  let found = false
  const visit = (node: Node): void => {
    if (found || isFunctionLike(node) || node.kind === SyntaxKind.ClassDeclaration || node.kind === SyntaxKind.ClassExpression) return
    if (node.kind === SyntaxKind.ReturnStatement && (node as unknown as { readonly expression?: Node }).expression !== undefined) {
      found = true
      return
    }
    for (const child of children(node)) visit(child)
  }
  for (const child of children(body)) visit(child)
  return found
}

/** Program declaration ids the pass may refuse: every function and constant. */
export function presentDeclarations(program: TsirProgram): Set<string> {
  const out = new Set<string>()
  for (const module of program.modules) {
    for (const fn of module.functions) out.add(fn.id)
    for (const constant of module.constants) out.add(constant.id)
  }
  return out
}
