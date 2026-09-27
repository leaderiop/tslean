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

export function checkFrontHygiene(root = process.cwd()) {
  const failures = []
  const packages = path.resolve(root, SOURCE_ROOT)
  for (const file of filesBelow(packages)) {
    const relativeFile = path.relative(root, file).replaceAll("\\", "/")
    const source = readFileSync(file, "utf8")
    if (relativeFile.startsWith("packages/front/src/")) {
      for (const [rule, expression] of FRONT_RULES) {
        failures.push(...matches(relativeFile, source, rule, expression))
      }
    }
    if (relativeFile.includes("/src/")) {
      for (const name of CORPUS_FUNCTION_NAMES) {
        const expression = new RegExp(`\\b${name}\\b`, "g")
        failures.push(...matches(relativeFile, source, "corpus-specific function name", expression))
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
