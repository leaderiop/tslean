#!/usr/bin/env node
/**
 * Do two releases of `effect` do the same where our rows depend on it? It compares what both do with the same programs, and with what the rows say (T-P6-806).
 *
 *   node scripts/effect-releases.mjs <folder of a release> <folder of the other> [<programs>] [<seed>]
 *
 * A folder is the one of the package, with its `dist`. Default: 1000 random effects and as many random schemas, the seed 1. It only reads the folders.
 *
 *  - each function that the rule for schemas lists, with hard arguments: empty and broken texts, letters of two code units, `NaN`, the infinities, `-0`, double keys;
 *  - random effects out of the rows of EL-COMP-011 §4, against the model of them, and effects from outside with each kind of cause;
 *  - what the arms of `Match` do (EL-COMP-011 §4.1), and what `Brand.nominal` gives (§4.2);
 *  - random schemas out of the constructors of EL-COMP-011 §6, with values: whether it is one, decoded, encoded, and the text of the failure.
 *
 * Exit 0: nothing differs but what `KNOWN` and `KNOWN_OF_SCHEMAS` list. 1: something else differs, or a row is wrong. 2: usage.
 */
import { existsSync } from "node:fs"
import path from "node:path"
import { fileURLToPath, pathToFileURL } from "node:url"
import { below } from "../tests/support/random.ts"
import { brandPrograms, causePrograms, effectModel, effectProgram, effectRun, handedPrograms, hardCalls, matchPrograms, schemaProgram, schemaRun, shown } from "./effect-releases-programs.mjs"

const MODULES = ["Array", "Brand", "Cause", "Context", "Effect", "Function", "Match", "Option", "Record", "Result", "Schema", "SchemaGetter", "SchemaTransformation", "String", "Struct", "Tuple"]

/** A module that the releases have in different directories. */
const MOVED = { HttpApiSchema: ["unstable/httpapi", "http-api"] }

/** The modules of the release in `folder`. */
export async function releaseAt(folder) {
  const at = (...parts) => path.resolve(folder, "dist", ...parts)
  const files = [...MODULES.map((module) => [module, at(`${module}.js`)]), ...Object.entries(MOVED).map(([module, directories]) => [module, directories.map((directory) => at(directory, `${module}.js`)).find(existsSync) ?? at(`${module}.js`)])]
  return Object.fromEntries(await Promise.all(files.map(async ([module, file]) => [module, await import(pathToFileURL(file).href)])))
}

/** Differences that were read, and what the front does about each. `text` and the two answers all have to fit, in one order or the other. */
export const KNOWN = [
  { text: /^Schema\.is(Min|Max)(Length|Size|Properties)\(-?(NaN|Infinity)\)$/, answers: [/^made$/, /^throws RangeError: Expected a finite number/], why: "4.1.2 takes only a finite length: a limit needs a finite number that is known" },
  { text: /^Schema\.Record\((String|Number|Symbol|TemplateLiteral|String\.check|NumberFromString|Union\(a, String\)), (optional|mutableKey\(optional\)|OptionFromOptional|withDecodingDefault|withDecodingDefaultKey)\)$/, answers: [/^made$/, /^throws /], why: "4.1.2 takes no optional value under an index signature: `Record` needs a value that is not optional" },
  { text: /^Schema\.Record\((Literals\(a, a\)|Enum), /, answers: [/^throws /, /^made$/], why: "rc.117 takes no key twice, and no enum as a key: `Record` needs literals that differ" },
  { text: /^Schema\.Record\(Literals\(1, '1'\), /, answers: [/^throws /, /^made$/], why: "4.2.3 takes no two keys that name one property: `Record` needs literals that differ as texts" },
  { text: /^String\.snakeToCamel\("(a_|__?)"\)$/, answers: [/^throws TypeError/, /^"/], why: "rc.117 reads past the last underscore: the text has to be known, with a letter after each" },
  { text: /^String\.(un)?capitalize\("[\u{10400}\u{10428}]/u, answers: [/^"\u{10428}/u, /^"\u{10400}/u], why: "4.1.2 changes a first letter of two code units: the text has to be known, and of Latin letters" },
  { text: /^Effect\.(catch|catchTag|result|option) of an effect from outside that ends with (both|a failure, and its finalizer throws)$/, answers: [/^\{end: "ok"/, /^\{end: "several"/], why: "rc.117 handles a failure beside a defect, 4.1.2 keeps the defect: the report names the assumption of an effect from outside" },
  { text: /^Effect\.(map|flatMap) of an effect from outside that ends with a failure, and its finalizer throws$/, answers: [/^\{end: "several", value: \[\{end: "fail"/, /^\{end: "several", value: \[\{end: "die"/], why: "`Effect.ensuring`, which is no row, makes the failure a defect in 4.1.2: the same assumption" },
  { text: /^Match: when array longer than the value/, answers: [/^"yes"$/, /^"no"$/], why: "rc.117 reads past the end of the value: no array is a pattern" },
  { text: /^Match: when object: a key that is not enumerable$/, answers: [/^"no"$/, /^"yes"$/], why: "4.2.3 leaves out a key of the pattern that is not enumerable: no object is a pattern" },
  { text: /^Match: tags: an arm that is undefined$/, answers: [/^throws TypeError/, /^"else"$/], why: "4.2.3 goes on where an arm is undefined: `tagsExhaustive` needs each arm written" },
  { text: /^Match: extra arguments .* (when|orElse)$/, answers: [/^4$/, /^1$/], why: "4.2.3 hands on no further argument of the function: an arm has at most one parameter" },
  { text: /^Match: how often a getter _tag is read/, answers: [/^\[3, 2\]$/, /^\[3, 3\]$/], why: "4.2.3 reads the tag once more: it is no getter" },
]

/** The methods of objects and of lists, without `constructor`. */
const OBJECT = Object.create(null, without("constructor", Object.prototype))
const LIST = Object.create(OBJECT, without("constructor", Array.prototype))
function without(name, prototype) {
  const { [name]: _, ...rest } = Object.getOwnPropertyDescriptors(prototype)
  return rest
}

/** `value` with these prototypes: no part of it has a `constructor` but one of its own. */
function withoutInherited(value) {
  if (typeof value !== "object" || value === null) return value
  const copy = Array.isArray(value) ? [] : {}
  for (const key of Object.keys(value)) Object.defineProperty(copy, key, { value: withoutInherited(value[key]), enumerable: true, configurable: true, writable: true })
  return Object.setPrototypeOf(copy, Array.isArray(value) ? LIST : OBJECT)
}

/** Differences between random schemas that were read. `names` has to stand in the schema. `values` takes the cause out of the values, `answer` takes what it does out of an
 * answer, and neither anything else: a program is known only when the releases then say the same. */
export const KNOWN_OF_SCHEMAS = [
  { names: "constructor", values: withoutInherited, answer: (text) => text, why: "4.2.3 takes no `constructor` of a prototype for a field that an object lacks: the front end accepts no such field" },
  { names: "NumberFromString", values: (value) => value, answer: (text) => text.replaceAll('"-0"', '"0"'), why: "4.2.3 encodes -0 with `NumberFromString` to \"-0\", the others to \"0\": the front end accepts no such encoding" },
]

/** What of `KNOWN_OF_SCHEMAS` makes `releases` differ for `schema`: null when something else does too. */
function causesOf(releases, schema) {
  const text = JSON.stringify(schema.node)
  const there = KNOWN_OF_SCHEMAS.filter(({ names }) => text.includes(`"name":"${names}"`))
  const differs = (removed) => {
    const values = schema.values.map((value) => removed.reduce((left, cause) => cause.values(left), value))
    const [a, b] = releases.map((release) => removed.reduce((left, { answer }) => answer(left), schemaRun(release, { ...schema, values })))
    return a !== b
  }
  if (differs(there)) return null
  const causes = there.filter((cause) => differs(there.filter((other) => other !== cause)))
  return causes.length === 0 ? null : causes
}

const isKnown = (known, { text, answers: [a, b] }) => known.text.test(text) && known.answers.some((first, i) => first.test(a) && known.answers[1 - i].test(b))

/** What `releases` do with the same programs. `different`: the programs with different answers, or with one that the rows do not give. */
export function compareReleases(releases, { programs = 1000, seed = 1 } = {}) {
  const different = []
  const ofSchemas = new Map(KNOWN_OF_SCHEMAS.map((cause) => [cause, []]))
  const once = new Set()
  const counts = { calls: 0, effects: 0, schemas: 0 }
  const names = new Set()
  const compare = (name, text, answers, isRight = true) => {
    if (isRight && answers[0] === answers[1]) return
    different.push({ name, text, answers })
  }
  for (const call of [...hardCalls(), ...causePrograms(), ...handedPrograms(), ...matchPrograms(), ...brandPrograms()]) {
    names.add(call.name)
    if (!releases.every((release) => call.isIn(release))) {
      // The function of one release only: no program of ours may call it in the other.
      if (releases.some((release) => call.isIn(release))) once.add(call.name)
      continue
    }
    counts.calls++
    const answers = releases.map((release) => call.run(release))
    if (call.expected !== undefined) compare(call.name, call.text, [...answers, call.expected], answers.every((answer) => answer === call.expected))
    // Why each of them throws is of no interest.
    else if (!answers.every((answer) => answer.startsWith("throws "))) compare(call.name, call.text, answers)
  }
  const next = below(seed)
  for (let i = 0; i < programs; i++) {
    const effect = effectProgram(next, 1 + next(4))
    const log = []
    const expected = shown([effectModel(effect, log), log])
    const ended = releases.map((release) => effectRun(release, effect))
    counts.effects++
    compare("a random effect", JSON.stringify(effect), [...ended, expected], ended.every((each) => each === expected))
    const schema = schemaProgram(next, 1 + next(3))
    counts.schemas++
    const answers = releases.map((release) => schemaRun(release, schema))
    const causes = answers[0] === answers[1] ? null : causesOf(releases, schema)
    if (causes === null) compare("a random schema", JSON.stringify(schema.node), answers)
    else {
      const [a, b] = answers.map((answer) => answer.split("\n"))
      const at = a.findIndex((line, j) => line !== b[j])
      for (const cause of causes) ofSchemas.get(cause).push({ name: "a random schema", text: JSON.stringify(schema.node), answers: [a[at], b[at]] })
    }
  }
  const known = [...KNOWN.map((each) => ({ why: each.why, found: different.filter((one) => isKnown(each, one)) })), ...[...ofSchemas].map(([{ why }, found]) => ({ why, found }))].filter(({ found }) => found.length > 0)
  return { counts, names, once: [...once], known, unknown: different.filter((one) => !KNOWN.some((each) => isKnown(each, one))) }
}

async function main(given) {
  const [folders, [programs = 1000, seed = 1, ...rest]] = [given.slice(0, 2), given.slice(2).map(Number)]
  if (folders.length < 2 || rest.length > 0 || !Number.isInteger(programs) || programs < 0 || !Number.isInteger(seed) || !folders.every((folder) => existsSync(path.join(folder, "dist/index.js")))) {
    console.error("usage: node scripts/effect-releases.mjs <folder of a release> <folder of the other> [<programs>] [<seed>]")
    return 2
  }
  const { counts, names, once, known, unknown } = compareReleases(await Promise.all(folders.map(releaseAt)), { programs, seed })
  for (const { why, found } of known) console.log(`known, ${found.length} programs: ${why}\n    ${found[0].text}: ${found[0].answers.join("  <>  ")}`)
  if (once.length > 0) console.log(`in one release only: ${once.join(", ")}`)
  for (const { name, text, answers } of unknown.slice(0, 20)) console.log(`DIFFERENT  ${name}\n    ${text.slice(0, 600)}\n${answers.map((answer) => `    ${answer.slice(0, 600)}`).join("\n")}`)
  console.log(`effect-releases: ${counts.calls} calls of ${names.size} functions, ${counts.effects} effects, ${counts.schemas} schemas, seed ${seed}: ${unknown.length} differences that are not known`)
  return unknown.length === 0 ? 0 : 1
}

if (process.argv[1] === fileURLToPath(import.meta.url)) process.exitCode = await main(process.argv.slice(2))
