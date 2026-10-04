import { readFileSync, readdirSync } from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"

const SOURCE_ROOT = "packages"
const SOURCE_FILE = /\.[cm]?[jt]sx?$/

const FRONT_RULES = [
  ["positional child access", /\bchildren\s*\[\s*\d+\s*\]/g],
  ["positional kids helper", /\bkids\s*\(/g],
  ["string syntax-kind comparison", /\bkind\s*===\s*["'][^"']+["']/g],
  ["identifier text comparison", /\.text\s*===|\.getText\s*\([^)]*\)\s*===/g],
]

// The checker-adapter rules (ADR-EL-003, D-09 enforcement ii). `packages/front/src/tsapi.ts`
// (and a `tsapi/` directory) is the one place a TypeScript import, a native
// handle member, a flag enum or a raw checker may appear; every other file of
// the front end goes through the `CheckerAdapter`.
const CHECKER_RULES = [
  ["ts-import", /from\s+["']typescript(?:\/[^"']*)?["']/g],
  ["checker", /\.checker\b|\bchecker\s*\.\s*[A-Za-z_]/g],
  ["api-view", /as\s+unknown\s+as\s*\{[^}]*\b(?:parent|getText|getSourceFile|declarations|valueDeclaration|getTarget|getSymbol|getAliasSymbol|elementFlags|objectFlags|value|hasRestParameter|flags|resolve|intrinsicName|getSignaturesOfType|getTypeArguments|getIndexInfosOfType)\b/g],
  ["flag-enum", /\b(?:TypeFlags|SymbolFlags|ObjectFlags|ElementFlags|SignatureFlags|SignatureKind|NodeFlags)\s*\./g],
  ["flag-mask", /\bflags\b[^;\n]*&\s*(?:0[bx][0-9a-fA-F_]+|\d+)\b|\b1\s*<<\s*\d+/g],
  ["bridge", /\brawChecker\s*\(/g],
]

const ADAPTER_FILE = "packages/front/src/tsapi.ts"
const ADAPTER_DIRECTORY = "packages/front/src/tsapi/"

/**
 * The migration ratchet: each not-yet-migrated `(file, rule)` pair is exempt
 * until the task that migrates the file removes the entry. An entry whose pair
 * has no match any more is STALE and fails the gate, so the list can only
 * shrink. T-CHK-07 deletes it.
 */
export const CHECKER_RATCHET = [
  { file: "packages/front/src/types.ts", rules: ["checker", "api-view", "flag-enum", "flag-mask"], until: "T-CHK-03" },
  { file: "packages/front/src/lower/expr.ts", rules: ["checker", "api-view", "flag-enum", "flag-mask"], until: "T-CHK-04" },
  { file: "packages/front/src/lower/call-flows.ts", rules: ["checker", "api-view", "flag-enum"], until: "T-CHK-04" },
  { file: "packages/front/src/adapters/effect.ts", rules: ["checker", "api-view", "flag-enum", "bridge"], until: "T-CHK-05" },
  { file: "packages/front/src/mono.ts", rules: ["checker", "api-view", "flag-enum", "bridge"], until: "T-CHK-05" },
  { file: "packages/front/src/lower/module.ts", rules: ["checker"], until: "T-CHK-02" },
  { file: "packages/front/src/specs.ts", rules: ["checker"], until: "T-CHK-02" },
  { file: "packages/front/src/lower/context.ts", rules: ["checker", "bridge"], until: "T-CHK-07" },
]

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

/** `options.rules` and `options.ratchet` replace the committed ones (the self-test injects its own). */
export function checkFrontHygiene(root = process.cwd(), options = {}) {
  const checkerRules = options.rules ?? CHECKER_RULES
  const ratchet = options.ratchet ?? CHECKER_RATCHET
  const failures = []
  const matched = new Set()
  const packages = path.resolve(root, SOURCE_ROOT)
  for (const file of filesBelow(packages)) {
    const relativeFile = path.relative(root, file).replaceAll("\\", "/")
    const source = readFileSync(file, "utf8")
    if (relativeFile.startsWith("packages/front/src/")) {
      for (const [rule, expression] of FRONT_RULES) {
        failures.push(...matches(relativeFile, source, rule, expression))
      }
      if (relativeFile !== ADAPTER_FILE && !relativeFile.startsWith(ADAPTER_DIRECTORY)) {
        for (const [rule, expression] of checkerRules) {
          const found = matches(relativeFile, source, rule, expression)
          if (found.length === 0) continue
          const entry = ratchet.find((candidate) => candidate.file === relativeFile && candidate.rules.includes(rule))
          if (entry === undefined) failures.push(...found)
          else matched.add(`${relativeFile}\0${rule}`)
        }
      }
    }
    if (relativeFile.includes("/src/")) {
      for (const name of CORPUS_FUNCTION_NAMES) {
        const expression = new RegExp(`\\b${name}\\b`, "g")
        failures.push(...matches(relativeFile, source, "corpus-specific function name", expression))
      }
    }
  }
  for (const entry of ratchet) {
    for (const rule of entry.rules) {
      if (!matched.has(`${entry.file}\0${rule}`)) {
        failures.push(`${entry.file}: stale ratchet entry (${rule}, until ${entry.until}): its migration is done: remove the entry`)
      }
    }
  }
  return failures
}

if (process.argv[1] !== undefined && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const failures = checkFrontHygiene()
  if (failures.length > 0) {
    console.error(["front hygiene violations:", ...failures.map((failure) => `  ${failure}`)].join("\n"))
    process.exitCode = 1
  } else {
    console.log("front hygiene: ok")
  }
}
