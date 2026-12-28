import { existsSync, readFileSync, readdirSync } from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"

const SOURCE_ROOT = "packages"
const SOURCE_FILE = /\.[cm]?[jt]sx?$/

export const FRONT_RULES = [
  ["positional child access", /\bchildren\s*\[\s*\d+\s*\]/g],
  ["positional kids helper", /\bkids\s*\(/g],
  ["string syntax-kind comparison", /\bkind\s*===\s*["'][^"']+["']/g],
  ["identifier text comparison", /\.text\s*===|\.getText\s*\([^)]*\)\s*===/g],
]

// The checker-adapter rules (ADR-EL-003, D-09 enforcement ii). Only the file
// `packages/front/src/tsapi.ts` and the directory `packages/front/src/tsapi/`
// are the adapter; a look-alike (`tsapi2.ts`, `tsapi-extra.ts`, `tsapiHelper.ts`)
// is an ordinary front-end file. In every other file of `packages/front/src/` a
// TypeScript import (in any syntax), a native handle member, a flag enum or a raw
// checker may not appear; the front end goes through the `CheckerAdapter`.
// No file is exempt; the `bridge` rule stays so that a raw-checker bridge cannot
// be reintroduced.
//
// Every rule table below is exported and the self-test iterates the exported
// tables (`ruleNames()`), so a rule added here without a planted case in
// `packages/front/test/front-hygiene.test.ts` fails that test by name.
//
// A specifier opens with `from`, `import(`, `require(` or a bare `import`; a
// quote is ", ' or a backtick.
const TS_SPECIFIER = "[\"'`]typescript(?:\\/[^\"'`]*)?[\"'`]"
// A member a handle exposes natively; reading one through a view is a native read.
const NATIVE_MEMBER = "(?:parent|getText|getSourceFile|declarations|valueDeclaration|getTarget|getSymbol|getAliasSymbol|elementFlags|objectFlags|value|hasRestParameter|flags|resolve|intrinsicName|getSignaturesOfType|getTypeArguments|getIndexInfosOfType)"

// PACKAGE_RULES. The `typescript` package may be named only by the adapter, in a test, or nowhere: this table is
// applied to every non-test source under `packages/**` (not only `packages/front/src/`), so a
// barrel or helper in another package cannot re-export the API into the front end. A package that
// genuinely needs the compiler API adds a task that amends this table with its reason.
export const PACKAGE_RULES = [
  // ts-import: ANY way of naming the `typescript` package or a subpath of it:
  // `from`, a dynamic `import("typescript")`, `typeof import("typescript")`,
  // `require("typescript")`, `import x = require("typescript")`, a bare
  // `import "typescript"`, `export … from` and a triple-slash reference.
  ["ts-import", new RegExp(`(?:\\bfrom\\s*|\\bimport\\s*\\(\\s*|\\brequire\\s*\\(\\s*|\\bimport\\s+)${TS_SPECIFIER}`, "g")],
  ["ts-import", /\/\/\/\s*<reference\s+(?:path|types|lib)\s*=\s*["'][^"']*typescript[^"']*["']/g],
  // ts-import (literal): the package name as a quoted string ANYWHERE (`createRequire(..)("typescript")`,
  // `require.resolve("typescript")`, `import.meta.resolve(..)`, `const n = "typescript"; import(n)`,
  // `new Function("return import('typescript')")`, `"@typescript/native-preview"`). No file outside the adapter has a reason to hold one.
  ["ts-import", /["'`]@?typescript(?:\/[^"'`\n]*)?["'`]/g],
]

export const CHECKER_RULES = [
  // dynamic-import: a specifier assembled from a literal (`import("type" + "script")`,
  // a template with `${}`) is the same door as the literal one. (A specifier that is
  // a bare variable cannot be read textually; the registry loader's own `import(url)` is one.)
  ["dynamic-import", /\b(?:import|require)\s*\(\s*(?:"[^"\n]*"|'[^'\n]*')\s*\+/g],
  ["dynamic-import", /\b(?:import|require)\s*\(\s*`[^`\n]*\$\{/g],
  // dynamic-import (variable): `import(<anything but a literal>)` and `require(<anything but a literal>)`:
  // a specifier computed by a variable, `+`, `join`, `fromCharCode` is unreadable textually, so only the
  // registry loader's form `import(pathToFileURL(file).href)` is allowed.
  ["dynamic-import", /\bimport\s*\(\s*(?![)"'`])(?!pathToFileURL\s*\(\s*[\w$.]+\s*\)\s*\.href\s*\))/g],
  ["dynamic-import", /\brequire\s*\(\s*(?![)"'`])/g],
  // dynamic-code: the ways to get a module loader or run code by string without writing `import`/`require`
  ["dynamic-code", /\bcreateRequire\b|\bnew\s+Function\b|(?<![\w$])Function\s*\(|\bprocess\s*\.\s*(?:binding|mainModule|dlopen)\b|\bimport\s*\.\s*meta\s*\.\s*resolve\b|\brequire\s*\.\s*(?:resolve|main|cache)\b|\.constructor\s*\.\s*constructor\b/g],
  // checker: a `.checker` member, `checker.<member>`, `["checker"]`, and a
  // destructure of the name (`const { checker } = p`, `{ checker: c } = p`, a destructured parameter).
  ["checker", /\.checker\b|\bchecker\s*\.\s*[A-Za-z_]/g],
  ["checker", /\[\s*["'`]checker["'`]\s*\]/g],
  ["checker", /\{[^{}]*\bchecker\b[^{}]*\}\s*(?::|=(?![=>]))/g],
  // api-view: a view of a handle or of an API object through a cast. `as any` is
  // banned outright, as is `(<any>x)`; `as unknown as { <native member> }` is a
  // native read; `as unknown as Record<…>` and an index-signature type are untyped views.
  ["api-view", new RegExp(`\\bas\\s+(?:unknown|any)\\s+as\\s*\\{[^}]*\\b${NATIVE_MEMBER}\\b`, "g")],
  ["api-view", /\bas\s+any\b(?![ \t]+(?!as\b)[A-Za-z])|\(\s*<\s*any\s*>/g],
  ["api-view", /\bas\s+(?:unknown|any)\s+as\s+(?:Readonly\s*<\s*|Partial\s*<\s*)*Record\s*</g],
  ["api-view", /\bas\s+(?:unknown|any)\s+as\s+(?:Readonly\s*<\s*)?\{\s*(?:readonly\s+)?\[\s*[\w$]+\s*:/g],
  ["flag-enum", /\b(?:TypeFlags|SymbolFlags|ObjectFlags|ElementFlags|SignatureFlags|SignatureKind|NodeFlags)\s*\./g],
  ["flag-mask", /\bflags\b[^;\n]*&\s*(?:0[bx][0-9a-fA-F_]+|\d+)\b|\b1\s*<<\s*\d+/g],
  ["bridge", /\brawChecker\s*\(/g],
  // augmentation: `declare module "<a module naming tsapi or typescript>"` re-opens the adapter's
  // exports or the package (`"../tsapi.ts"`, `"typescript"`), and `declare global {` /
  // `declare namespace ts` re-open the globals. (An ambient stub of a Node builtin is not one.)
  ["augmentation", /\bdeclare\s+module\s+["'`][^"'`]*(?:tsapi|typescript)[^"'`]*["'`]/g],
  ["augmentation", /\bdeclare\s+global\s*\{|\bdeclare\s+namespace\s+ts\b/g],
]

const ADAPTER_FILE = "packages/front/src/tsapi.ts"
const ADAPTER_DIRECTORY = "packages/front/src/tsapi/"

/** The adapter is exactly the file `tsapi.ts` and the directory `tsapi/`; `tsapi2.ts`, `tsapi-extra.ts` and `tsapiHelper.ts` are not. */
const isAdapter = (file) => file === ADAPTER_FILE || file.startsWith(ADAPTER_DIRECTORY)

// Rules about the adapter file itself. The three refs are closed brands: a
// REQUIRED property keyed by a unique symbol that is private to the module, and
// nothing else. An optional brand (`[b]?:`), `{}`, an interface or any other
// shape is a weak type the checker no longer rejects a lookalike for.
const REFS = [["TypeRef", "typeBrand"], ["SymbolRef", "symbolBrand"], ["SignatureRef", "signatureBrand"]]
export const ADAPTER_RULES = [
  ...REFS.map(([ref, brand]) => [
    "brand-closed",
    new RegExp(`^export\\s+type\\s+${ref}\\s*=(?!\\s*\\{\\s*readonly\\s+\\[\\s*${brand}\\s*\\]\\s*:\\s*"${ref}"\\s*\\}\\s*$)[^\\n]*`, "gm"),
  ]),
  ["brand-closed", /^export\s+(?:interface|class|declare\s+type|const|let|var|function)\s+(?:TypeRef|SymbolRef|SignatureRef)\b[^\n]*/gm],
]

// The package that holds the module carrying the seam: the computed-access rules apply to it.
const FRONT_PACKAGE = /^packages\/front\//

// Test-only seams (T-CHK-07): a name that exists so a test can inject a fault
// must never be used by production code. Applies to every non-test source under
// `packages/**` (not `packages/*/test/**`; `testing/` and `tests/` are not test
// directories), exempting only the file that defines the seam. A future
// test-only seam is added to this one list.
//  - test-seam      the names of the seams
//  - computed-seam  (in `packages/front/**`) the ways to reach a member without writing its name: a key built
//                   by `+`, a template with `${}`, an array `join`, `Reflect.get`
//                   and the descriptor readers
//  - tsapi-namespace the object that carries the seam: a `* as` import, `export *`,
//                   `import x = require(…)` or a dynamic `import()` of the adapter;
//                   named imports are the only form, so every use of a seam is visible by name
export const TEST_SEAM_RULES = [
  ["test-seam", /\b(?:probeNativeReads|startCheckersWith)\b/g, ADAPTER_FILE],
  ["computed-seam", /(?<=[\w$)\]]|\?\.)\[\s*(?:"[^"\]\n]*"|'[^'\]\n]*'|`[^`\]\n]*`)\s*\+/g, ADAPTER_FILE, FRONT_PACKAGE],
  ["computed-seam", /(?<=[\w$)\]]|\?\.)\[[^\]\n]*\+\s*(?:"[^"\]\n]*"|'[^'\]\n]*'|`[^`\]\n]*`)\s*\]/g, ADAPTER_FILE, FRONT_PACKAGE],
  ["computed-seam", /(?<=[\w$)\]]|\?\.)\[\s*`[^`\]\n]*\$\{/g, ADAPTER_FILE, FRONT_PACKAGE],
  ["computed-seam", /(?<=[\w$)\]]|\?\.)\[\s*\[[^\]\n]*\]\s*\.\s*(?:join|reduce|concat)\s*\(/g, ADAPTER_FILE, FRONT_PACKAGE],
  ["computed-seam", /\bReflect\s*\.\s*(?:get|getOwnPropertyDescriptor|ownKeys|has)\s*\(|\bObject\s*\.\s*getOwnPropertyDescriptors?\s*\(/g, ADAPTER_FILE, FRONT_PACKAGE],
  ["tsapi-namespace", /\bimport\s*\*\s*as\s+[\w$]+\s*from\s*["'][^"']*\btsapi\b[^"']*["']/g, ADAPTER_FILE],
  ["tsapi-namespace", /\bexport\s*\*(?:\s*as\s+[\w$]+)?\s*from\s*["'][^"']*\btsapi\b[^"']*["']/g, ADAPTER_FILE],
  ["tsapi-namespace", /\bimport\s+[\w$]+\s*=\s*require\s*\(\s*["'][^"']*\btsapi\b/g, ADAPTER_FILE],
  ["tsapi-namespace", /\bimport\s*\(\s*["'`][^"'`]*\btsapi\b/g, ADAPTER_FILE],
]
const TEST_DIRECTORY = /^packages\/[^/]+\/test\//

// Frozen from the fixture corpus at the P0 boundary. These are application
// entry points, not language/library constructs; mentioning one in production
// packages is evidence that a corpus-specific recognizer has leaked into core.
const CORPUS_FUNCTION_NAMES = [
  "activate", "allOf", "anyOf", "applyCredit", "authorize", "batchDecide", "checkout",
  "clampDepth", "compareFieldPaths", "compareLabels", "compareShapes", "compileLeaf",
  "containsValue", "covers", "denyOverrides", "describeObligation", "describeRole",
  "describeSignature", "evalAll2", "evalAny2", "evalChain", "evalMatcher", "evalNegate",
  "evalNode", "evalTree", "evalTreeDirect", "evaluate", "evaluateMExpr", "everyMatch",
  "exceedsJsonDepth", "explainAll2", "explainAny2", "explainCompare", "explainNegate",
  "explainTree", "fieldMatch", "fieldMatchField", "fieldsKey", "findReceipt", "firstApplicable",
  "flattenAll", "flattenPermissions", "getByPath", "grantOf", "groupByHead", "hasActed",
  "hasActedPolicy", "hasCustom", "hasNotActedPolicy", "hasRelationship", "hasRole",
  "hasSignature", "initialPaymentState", "isAllow", "isBoundedValue", "isInvalidPermits",
  "isLeafMatcher", "isObject", "isPathRef", "isPlainObject", "isRules", "isValidPermits",
  "joinLabel", "labelDominates", "lengthOf", "lookupBalance", "lookupName", "makeReceipt",
  "makeRule", "makeStamp", "matcherDepth", "matcherKind", "meetLabel", "missingAttribute",
  "notHasActedNaive", "parseFieldPath", "permissionKey", "permissionProvenance", "processPayment",
  "refText", "referencesTag", "resolveAttribute", "resolverAnonymous", "resolverNever",
  "resourceIdentity", "roleNames", "ruleCount", "ruleEffect", "runAll2", "runAny2",
  "runFilter", "runNegate", "shapeOf", "signatureCount", "signatureHistoryFromSignatures",
  "simplify", "soloDecision", "someMatch", "stampLabel", "stampSubjectId", "subjectId",
  "traceLabel", "tracePolicyTag", "transfer", "unionFields", "valueRefKind", "withStoredReceipt",
]

/** The corpus rule: one expression over the frozen names. */
export const CORPUS_RULES = [
  ["corpus-specific function name", new RegExp(`\\b(?:${CORPUS_FUNCTION_NAMES.join("|")})\\b`, "g")],
]

/** Every rule table, by name: the self-test iterates this, so no rule can exist without a planted case. */
export const RULE_TABLES = { FRONT_RULES, PACKAGE_RULES, CHECKER_RULES, ADAPTER_RULES, TEST_SEAM_RULES, CORPUS_RULES }

/** The distinct rule names of every table, in table order. */
export function ruleNames() {
  return [...new Set(Object.values(RULE_TABLES).flatMap((table) => table.map(([rule]) => rule)))]
}

function filesBelow(directory) {
  const files = []
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const target = path.join(directory, entry.name)
    if (entry.isDirectory()) files.push(...filesBelow(target))
    else if (SOURCE_FILE.test(entry.name)) files.push(target)
  }
  return files
}

function lineNumber(source, offset) {
  return source.slice(0, offset).split("\n").length
}

function matches(file, source, rule, expression) {
  const failures = []
  expression.lastIndex = 0
  for (const match of source.matchAll(expression)) {
    failures.push(`${file}:${lineNumber(source, match.index ?? 0)}: ${rule}: ${match[0]}`)
  }
  return failures
}

/** The violations under `root` (`packages/**`); empty when the tree is clean. */
export function checkFrontHygiene(root = process.cwd()) {
  const failures = []
  const packages = path.resolve(root, SOURCE_ROOT)
  for (const file of filesBelow(packages)) {
    const relativeFile = path.relative(root, file).replaceAll("\\", "/")
    const source = readFileSync(file, "utf8")
    if (!TEST_DIRECTORY.test(relativeFile) && !isAdapter(relativeFile)) {
      for (const [rule, expression] of PACKAGE_RULES) {
        failures.push(...matches(relativeFile, source, rule, expression))
      }
    }
    if (relativeFile.startsWith("packages/front/src/")) {
      for (const [rule, expression] of FRONT_RULES) {
        failures.push(...matches(relativeFile, source, rule, expression))
      }
      if (!isAdapter(relativeFile)) {
        for (const [rule, expression] of CHECKER_RULES) {
          failures.push(...matches(relativeFile, source, rule, expression))
        }
      }
    }
    if (relativeFile === ADAPTER_FILE) {
      for (const [rule, expression] of ADAPTER_RULES) {
        failures.push(...matches(relativeFile, source, rule, expression))
      }
    }
    if (!TEST_DIRECTORY.test(relativeFile)) {
      for (const [rule, expression, definedIn, scope] of TEST_SEAM_RULES) {
        if (relativeFile !== definedIn && (scope === undefined || scope.test(relativeFile))) failures.push(...matches(relativeFile, source, rule, expression))
      }
    }
    if (relativeFile.includes("/src/")) {
      for (const [rule, expression] of CORPUS_RULES) {
        failures.push(...matches(relativeFile, source, rule, expression))
      }
    }
  }
  return failures
}

if (process.argv[1] !== undefined && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const failures = checkFrontHygiene()
  const front = readdirSync("packages/front/src", { recursive: true }).filter((name) => SOURCE_FILE.test(name)).length
  // Most rules are about these two paths; without them nothing could break one (T-P6-557).
  if (front === 0 || !existsSync(ADAPTER_FILE)) failures.push(`${front === 0 ? "packages/front/src holds no source file" : `${ADAPTER_FILE} is not there`}, so nothing was checked`)
  if (failures.length > 0) {
    console.error(["front hygiene violations:", ...failures.map((failure) => `  ${failure}`)].join("\n"))
    process.exitCode = 1
  } else {
    console.log(`front hygiene: ok (${front} source files of packages/front)`)
  }
}
