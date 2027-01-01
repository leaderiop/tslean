import { NODE_22_LACKS } from "@ts-lean/tsir/builtins"
import { SyntaxKind } from "../tsapi.ts"

/**
 * What cannot give a program the text "constructor", where no text that it works on has the word (`text-makers.ts`, EL-COMP-005 §2.1). Each
 * list says what is harmless. What stands in none of them, a form or a function that a new version brings too, is a place that the source does
 * not clear, so a missing name costs a line in the report and never a false claim.
 */

/** The forms of code that make no text: they hand a value on, or give a number, a truth value, an object or one of a few fixed words. What they
 * contain is asked itself. */
const FORMS: ReadonlySet<SyntaxKind> = new Set([
  // Declarations.
  SyntaxKind.ComputedPropertyName, SyntaxKind.Parameter, SyntaxKind.Decorator, SyntaxKind.PropertyDeclaration, SyntaxKind.MethodDeclaration, SyntaxKind.ClassStaticBlockDeclaration, SyntaxKind.Constructor,
  SyntaxKind.GetAccessor, SyntaxKind.SetAccessor, SyntaxKind.IndexSignature, SyntaxKind.SemicolonClassElement, SyntaxKind.HeritageClause, SyntaxKind.ExpressionWithTypeArguments, SyntaxKind.EnumDeclaration, SyntaxKind.EnumMember,
  SyntaxKind.ModuleDeclaration, SyntaxKind.ModuleBlock, SyntaxKind.VariableDeclaration, SyntaxKind.VariableDeclarationList, SyntaxKind.FunctionDeclaration, SyntaxKind.ObjectBindingPattern, SyntaxKind.ArrayBindingPattern,
  // Expressions.
  SyntaxKind.ArrayLiteralExpression, SyntaxKind.ObjectLiteralExpression, SyntaxKind.SpreadAssignment, SyntaxKind.SpreadElement, SyntaxKind.OmittedExpression, SyntaxKind.FunctionExpression, SyntaxKind.ArrowFunction,
  SyntaxKind.NewExpression, SyntaxKind.TaggedTemplateExpression, SyntaxKind.TemplateSpan, SyntaxKind.ParenthesizedExpression, SyntaxKind.AsExpression, SyntaxKind.SatisfiesExpression, SyntaxKind.TypeAssertionExpression,
  SyntaxKind.NonNullExpression, SyntaxKind.DeleteExpression, SyntaxKind.TypeOfExpression, SyntaxKind.VoidExpression, SyntaxKind.AwaitExpression, SyntaxKind.YieldExpression, SyntaxKind.PrefixUnaryExpression, SyntaxKind.PostfixUnaryExpression,
  SyntaxKind.ConditionalExpression,
  // Statements.
  SyntaxKind.Block, SyntaxKind.EmptyStatement, SyntaxKind.VariableStatement, SyntaxKind.ExpressionStatement, SyntaxKind.IfStatement, SyntaxKind.DoStatement, SyntaxKind.WhileStatement, SyntaxKind.ForStatement, SyntaxKind.ForInStatement,
  SyntaxKind.ForOfStatement, SyntaxKind.ContinueStatement, SyntaxKind.BreakStatement, SyntaxKind.ReturnStatement, SyntaxKind.SwitchStatement, SyntaxKind.CaseBlock, SyntaxKind.CaseClause, SyntaxKind.DefaultClause, SyntaxKind.LabeledStatement,
  SyntaxKind.ThrowStatement, SyntaxKind.TryStatement, SyntaxKind.DebuggerStatement,
  // Imports and exports: the text that names the module is asked.
  SyntaxKind.ImportDeclaration, SyntaxKind.ImportClause, SyntaxKind.NamespaceImport, SyntaxKind.NamedImports, SyntaxKind.ImportSpecifier, SyntaxKind.ImportEqualsDeclaration, SyntaxKind.ExternalModuleReference, SyntaxKind.QualifiedName,
  SyntaxKind.ExportAssignment, SyntaxKind.ExportDeclaration, SyntaxKind.NamedExports, SyntaxKind.NamespaceExport, SyntaxKind.ExportSpecifier, SyntaxKind.NamespaceExportDeclaration,
])
/** A token is a literal, a name, an operator or a word of the language. */
const isToken = (kind: SyntaxKind): boolean => kind <= SyntaxKind.LastToken && kind !== SyntaxKind.JsxText && kind !== SyntaxKind.JsxTextAllWhiteSpaces
export const hasNoNewText = (kind: SyntaxKind): boolean => isToken(kind) || FORMS.has(kind)

const names = (lists: readonly string[]): readonly string[] => lists.flatMap((list) => list.trim().split(/\s+/))

/** Members of the library of the language, by name and not by the type of what they are read from, which a program can claim: under each of these
 * names no built-in object has a member that gives letters which its operands do not have, or puts two texts together. A text in other
 * letters (`toUpperCase`) counts as the same text. */
export const HARMLESS_MEMBERS: ReadonlySet<string> = new Set(names([
  // They give objects, members, names that the program wrote, or a truth value.
  `assign create defineProperty defineProperties entries freeze fromEntries getPrototypeOf groupBy hasOwn is isExtensible isFrozen isSealed keys preventExtensions seal setPrototypeOf values
   hasOwnProperty isPrototypeOf propertyIsEnumerable valueOf __defineGetter__ __defineSetter__ __proto__ prototype`,
  // A function runs its own code. Its source is a place of its own.
  "apply bind call caller arguments length name toLocaleString",
  // The elements of a list. Its text has a comma between each two.
  `at copyWithin every fill filter find findIndex findLast findLastIndex flat flatMap forEach from fromAsync includes indexOf isArray lastIndexOf map of pop push reduce reduceRight reverse shift some sort splice
   toReversed toSorted toSpliced unshift with`,
  // A part of a text, the text in other letters, a number.
  `charAt charCodeAt codePointAt endsWith isWellFormed localeCompare match matchAll search slice split startsWith substr substring toLocaleLowerCase toLocaleUpperCase toLowerCase toUpperCase toWellFormed trim trimEnd trimLeft trimRight trimStart`,
  // Numbers, and texts of digits, of a sign, of `Infinity` and `NaN`.
  `EPSILON MAX_SAFE_INTEGER MAX_VALUE MIN_SAFE_INTEGER MIN_VALUE NEGATIVE_INFINITY NaN POSITIVE_INFINITY asIntN asUintN isFinite isInteger isNaN isSafeInteger parseFloat parseInt toExponential toFixed toPrecision`,
  // What a symbol was given, and the symbols of the language whose method is not one of texts.
  "description keyFor asyncDispose asyncIterator dispose hasInstance isConcatSpreadable iterator species toPrimitive toStringTag unscopables",
  // Parts of a text, and its source: with a stroke before some letters.
  "exec test flags groups index indices source lastIndex dotAll global hasIndices ignoreCase input multiline sticky unicode unicodeSets",
  // Dates: numbers, and names of days, months and zones.
  `UTC now parse getDate getDay getFullYear getHours getMilliseconds getMinutes getMonth getSeconds getTime getTimezoneOffset getUTCDate getUTCDay getUTCFullYear getUTCHours getUTCMilliseconds getUTCMinutes getUTCMonth getUTCSeconds
   setDate setFullYear setHours setMilliseconds setMinutes setMonth setSeconds setTime setUTCDate setUTCFullYear setUTCHours setUTCMilliseconds setUTCMinutes setUTCMonth setUTCSeconds
   toDateString toISOString toJSON toLocaleDateString toLocaleTimeString toTimeString toUTCString`,
  // What a container holds.
  "add clear delete deref difference forEach get getOrInsert getOrInsertComputed has intersection isDisjointFrom isSubsetOf isSupersetOf register set size symmetricDifference union unregister",
  // What was thrown is given to the second function of `then`, to `catch` and to `allSettled`, which are not here. `all`, `any`, `race` and `try` give it to
  // the class that they are called on, so they are not here either.
  "finally reject resolve withResolvers done value next return throw drop take toArray adopt defer disposed disposeAsync move use",
  "cause error errors isError message suppressed",
  // Bytes.
  "BYTES_PER_ELEMENT buffer byteLength byteOffset detached grow growable isView maxByteLength resizable resize subarray transferToFixedLength",
]))

const members = (list: string): ReadonlySet<string> => new Set(names([list]))
/** The globals of the language that hold nothing but numbers, or whose members {@link HARMLESS_MEMBERS} and the realm know by name. */
const OF_THE_LANGUAGE = names([
  `Array ArrayBuffer AggregateError AsyncDisposableStack BigInt BigInt64Array BigUint64Array Boolean DataView Date DisposableStack Error EvalError FinalizationRegistry Float16Array Float32Array Float64Array Function Infinity
   Int16Array Int32Array Int8Array Iterator Map NaN Number Object Promise RangeError ReferenceError RegExp Set SharedArrayBuffer String SuppressedError Symbol SyntaxError TypeError URIError Uint16Array Uint32Array Uint8Array
   Uint8ClampedArray WeakMap WeakRef WeakSet arguments encodeURI encodeURIComponent escape isFinite isNaN parseFloat parseInt undefined`,
])
/** Globals that a program can name without a place: "all" of them, or these members of one, `*` for every member. */
export const GLOBALS: ReadonlyMap<string, "all" | ReadonlySet<string>> = new Map<string, "all" | ReadonlySet<string>>([
  ...OF_THE_LANGUAGE.map((name): [string, "all"] => [name, "all"]),
  // Every member of these gives a number.
  ["Math", members("*")],
  ["Atomics", members("*")],
  ["JSON", members("stringify")],
  ["Reflect", members("apply construct defineProperty deleteProperty getPrototypeOf has isExtensible preventExtensions set setPrototypeOf")],
  // Of the host. They give nothing, a number, a value they are given, or a text of digits and strokes.
  ...names(["clearImmediate clearInterval clearTimeout queueMicrotask setImmediate setInterval setTimeout structuredClone"]).map((name): [string, "all"] => [name, "all"]),
  ["console", members("assert debug error info log warn")],
  ["crypto", members("randomUUID")],
  ["performance", members("now")],
])

/** The names of all members that the objects of the language have in the engine that runs this, those of its iterators too, and those that only a newer one
 * has: under Node 22 `toBase64` was a name of the program, so the answer was another one than under Node 26 (T-P6-830). A name that is not among them reads
 * what a program, a package or the host has put there. */
export const MEMBERS_OF_THE_REALM: ReadonlySet<string> = membersOfTheRealm()

function membersOfTheRealm(): ReadonlySet<string> {
  // (`@@name` is a symbol. What is inside a class that is missing counts as harmless above, or an older engine has it in another one.)
  const newer = NODE_22_LACKS.filter((path) => path.includes(".") && !path.includes("@@") && OF_THE_LANGUAGE.includes(path.split(".")[0]!))
  const found = new Set(newer.map((path) => path.split(".").at(-1)!))
  const seen = new Set<unknown>()
  const queue: unknown[] = [
    ...OF_THE_LANGUAGE.filter((name) => name !== "arguments").map((name) => (globalThis as Record<string, unknown>)[name]),
    (function* () {})(), (async function* () {})(), async () => {}, [].values(), new Map().values(), new Set().values(), ""[Symbol.iterator](), "".matchAll(/a/g), [].values().map((x) => x), Iterator.from({ next: () => ({ done: true, value: undefined }) }),
    // Members that only an instance has.
    new Error(""), "a".match(/a/d),
  ]
  for (let at = queue.pop(); queue.length > 0 || at !== undefined; at = queue.pop()) {
    if ((typeof at !== "object" && typeof at !== "function") || at === null || seen.has(at)) continue
    seen.add(at)
    queue.push(Object.getPrototypeOf(at))
    for (const name of Object.getOwnPropertyNames(at)) {
      found.add(name)
      try {
        queue.push((at as Record<string, unknown>)[name])
      } catch {
        // A getter of a prototype, which has no object to read from.
      }
    }
  }
  found.delete("constructor")
  return found
}
