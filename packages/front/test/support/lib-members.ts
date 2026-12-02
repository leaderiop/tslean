import { readdirSync, readFileSync } from "node:fs"
import { createRequire } from "node:module"
import path from "node:path"
import { pathToFileURL } from "node:url"
import { GLOBAL_OWNER } from "@ts-lean/tsir/builtins"

/** Test support: the members the pinned TypeScript lib declares, per SPELLED
 * owner (`Array` and `ReadonlyArray`, `Object` and `ObjectConstructor`, … stay
 * separate: canonicalisation is `@ts-lean/tsir/builtins`' job, never the
 * reader's). The reader moved here from the old mutating-member table test (T-P0-47);
 * its extraction rules are unchanged.
 *
 * The lib declarations sit next to the platform executable; `typescript` does
 * not export `getExePath` (only `./package.json`), so it is loaded by file URL. */
const typescriptRoot = path.dirname(createRequire(import.meta.url).resolve("typescript/package.json"))
const { default: getExePath } = (await import(pathToFileURL(path.join(typescriptRoot, "lib/getExePath.js")).href)) as { default: () => string }
const libDir = path.dirname(getExePath())

/** Interfaces whose members are reached as `Owner.member` with no `prototype`
 * (the global namespace-like objects, `lib:es/Math#max`), though the lib spells
 * them as plain interfaces or a `namespace`. Every `*Constructor` interface is
 * static too. */
const NAMESPACE_OWNERS: ReadonlySet<string> = new Set(["Math", "JSON", "Atomics", "Reflect", GLOBAL_OWNER])

/** One call signature of a lib member (an overload). `positional` counts the parameters before a
 * rest parameter; `rest` is the index of the rest parameter, or `null`; `callbackArity[i]` is the
 * parameter count of parameter `i`'s function type when it is written inline (`(a, b) => r`),
 * `null` otherwise. */
export interface LibSignature {
  readonly positional: number
  readonly rest: number | null
  readonly callbackArity: readonly (number | null)[]
}

/** Index of the delimiter closing the group opened at `open` (`(`, `<`, `[` or `{`), skipping `=>`. */
function closing(text: string, open: number): number {
  let depth = 0
  for (let i = open; i < text.length; i++) {
    const c = text[i]!
    if (c === ">" && text[i - 1] === "=") continue
    if (c === "(" || c === "<" || c === "[" || c === "{") depth++
    else if (c === ")" || c === ">" || c === "]" || c === "}") {
      depth--
      if (depth === 0) return i
    }
  }
  return -1
}

/** Top-level comma-separated pieces of `text` (no nesting level split, `=>` skipped). */
function splitTop(text: string): string[] {
  const parts: string[] = []
  let depth = 0
  let start = 0
  for (let i = 0; i < text.length; i++) {
    const c = text[i]!
    if (c === ">" && text[i - 1] === "=") continue
    if (c === "(" || c === "<" || c === "[" || c === "{") depth++
    else if (c === ")" || c === ">" || c === "]" || c === "}") depth--
    else if (c === "," && depth === 0) {
      parts.push(text.slice(start, i))
      start = i + 1
    }
  }
  if (text.slice(start).trim() !== "") parts.push(text.slice(start))
  return parts
}

/** The signature whose name ends at `at` in `text`, or `undefined` when the member is a property. */
function signatureAt(text: string, at: number): LibSignature | undefined {
  let i = at
  while (text[i] === "?" || text[i] === " ") i++
  if (text[i] === "<") {
    const end = closing(text, i)
    if (end < 0) return undefined
    i = end + 1
  }
  if (text[i] !== "(") return undefined
  const end = closing(text, i)
  if (end < 0) return undefined
  // a `this: T` parameter is a type annotation of the receiver, not a call argument
  const params = splitTop(text.slice(i + 1, end)).map((p) => p.trim()).filter((p) => !p.startsWith("this:"))
  const rest = params.findIndex((p) => p.startsWith("..."))
  const callbackArity = params.map((param) => {
    const colon = param.search(/\??:/)
    if (colon < 0) return null
    const type = param.slice(param.indexOf(":", colon) + 1).trim()
    if (!type.startsWith("(")) return null
    const close = closing(type, 0)
    return close < 0 || !type.slice(close + 1).trimStart().startsWith("=>") ? null : splitTop(type.slice(1, close)).length
  })
  return { positional: rest < 0 ? params.length : rest, rest: rest < 0 ? null : rest, callbackArity }
}

interface Lib {
  readonly members: Map<string, Set<string>>
  readonly signatures: Map<string, LibSignature[]>
}

function readLib(): Lib {
  const members = new Map<string, Set<string>>()
  const signatures = new Map<string, LibSignature[]>()
  const add = (owner: string, member: string, text: string, at: number): void => {
    const set = members.get(owner) ?? new Set<string>()
    set.add(member)
    members.set(owner, set)
    const signature = signatureAt(text, at)
    if (signature !== undefined) signatures.set(`${owner}#${member}`, [...(signatures.get(`${owner}#${member}`) ?? []), signature])
  }
  for (const file of readdirSync(libDir).filter((f) => /^lib\..*\.d\.ts$/.test(f))) {
    const text = readFileSync(path.join(libDir, file), "utf8")
    for (const block of text.matchAll(/^(?:declare )?interface ([A-Za-z0-9_$]+)(?:<[^{]*?>)?(?: extends [^{]*)? \{\n([\s\S]*?)^\}/gm)) {
      const body = block[2]!
      for (const member of body.matchAll(/^    (?:readonly )?(?:\/\*[^*]*\*\/ )?([A-Za-z_$][\w$]*)\??\s*[(<:]/gm)) add(block[1]!, member[1]!, body, member.index + member[0].indexOf(member[1]!) + member[1]!.length)
    }
    for (const block of text.matchAll(/^declare namespace Reflect \{\n([\s\S]*?)^\}/gm)) {
      const body = block[1]!
      for (const member of body.matchAll(/^    function ([A-Za-z_$][\w$]*)/gm)) add("Reflect", member[1]!, body, member.index + member[0].length)
    }
  }
  // The global object's function bindings (T-P6-18), read from the ES lib files only (a DOM global is no ES built-in):
  // every `declare function f(…)`, and every `declare var C: T` whose interface `T` has a call signature (a constructor
  // a program can call without `new`: `String(x)`, `Date()`). A value that is not callable (`NaN`, `Math`) is no member.
  const callable = new Set<string>()
  const esFiles = readdirSync(libDir).filter((f) => /^lib\.es[0-9a-z.]*\.d\.ts$/.test(f))
  for (const file of esFiles) {
    const text = readFileSync(path.join(libDir, file), "utf8")
    for (const block of text.matchAll(/^(?:declare )?interface ([A-Za-z0-9_$]+)(?:<[^{]*?>)?(?: extends [^{]*)? \{\n([\s\S]*?)^\}/gm)) {
      if (/^    (?:<[^>\n]*>)?\(/m.test(block[2]!)) callable.add(block[1]!)
    }
  }
  for (const file of esFiles) {
    const text = readFileSync(path.join(libDir, file), "utf8")
    for (const fn of text.matchAll(/^declare function ([A-Za-z_$][\w$]*)/gm)) add(GLOBAL_OWNER, fn[1]!, text, fn.index + fn[0].length)
    for (const binding of text.matchAll(/^declare var ([A-Za-z_$][\w$]*): ([A-Za-z_$][\w$]*);/gm)) {
      if (callable.has(binding[2]!)) add(GLOBAL_OWNER, binding[1]!, text, binding.index + binding[0].length)
    }
  }
  return { members, signatures }
}

const LIB = readLib()

/** Every interface (and `namespace Reflect`) the lib files declare, and the global object (`GLOBAL_OWNER`). */
export function libOwners(): readonly string[] {
  return [...LIB.members.keys()].sort()
}

/** The members the lib declares on one spelled owner, split by how a call
 * reaches them: `instance` (`#prototype.m`) or `static` (`Owner#m`: a
 * `*Constructor`, `Math`, `JSON`, `Atomics`, `Reflect`, the global object). */
export function libMembers(spelledOwner: string): { readonly instance: readonly string[]; readonly static: readonly string[] } {
  const members = [...(LIB.members.get(spelledOwner) ?? [])].sort()
  return /Constructor$/.test(spelledOwner) || NAMESPACE_OWNERS.has(spelledOwner) ? { instance: [], static: members } : { instance: members, static: [] }
}

/** Every overload of one lib member (`new` for a constructor); empty for a property or a missing member. */
export function libSignatures(spelledOwner: string, member: string): readonly LibSignature[] {
  return LIB.signatures.get(`${spelledOwner}#${member}`) ?? []
}

/** T-P0-41: the members of the non-retaining ES owners that cannot throw on well-typed operands, by
 * SPELLED owner (ECMA-262's algorithm text of each member). Together with the pinned throwing reads of
 * `builtins-lib.test.ts` it decides every member of those owners; a member a new lib version adds is in
 * neither and fails there until somebody reads its algorithm. The control loop of
 * `ownership-params.test.ts` reads the same table. */
export const NON_THROWING: Readonly<Record<string, ReadonlySet<string>>> = Object.fromEntries(
  Object.entries({
    String: "anchor at big blink bold charAt charCodeAt codePointAt concat endsWith fixed fontcolor fontsize includes indexOf isWellFormed italics lastIndexOf length link padEnd padStart replace slice small split startsWith strike sub substr substring sup toLowerCase toString toUpperCase toWellFormed trim trimEnd trimLeft trimRight trimStart valueOf",
    StringConstructor: "fromCharCode raw",
    Number: "valueOf",
    NumberConstructor: "EPSILON MAX_SAFE_INTEGER MAX_VALUE MIN_SAFE_INTEGER MIN_VALUE NEGATIVE_INFINITY NaN POSITIVE_INFINITY isFinite isInteger isNaN isSafeInteger parseFloat parseInt",
    Boolean: "valueOf",
    BigInt: "valueOf",
    Math: "E LN10 LN2 LOG10E LOG2E PI SQRT1_2 SQRT2 abs acos acosh asin asinh atan atan2 atanh cbrt ceil clz32 cos cosh exp expm1 f16round floor fround hypot imul log log10 log1p log2 max min pow random round sign sin sinh sqrt tan tanh trunc",
    Array: "at concat entries every filter find findIndex findLast findLastIndex flat flatMap forEach includes indexOf keys lastIndexOf length map slice some toReversed toSpliced values",
    ReadonlyArray: "at concat entries every filter find findIndex findLast findLastIndex flat flatMap forEach includes indexOf keys lastIndexOf length map slice some toReversed toSpliced values",
    ArrayConstructor: "isArray of",
    Map: "entries forEach get has keys size values",
    ReadonlyMap: "entries forEach get has keys size values",
    MapConstructor: "groupBy",
    Set: "entries forEach has keys size values",
    ReadonlySet: "entries forEach has keys size values",
  }).map(([owner, members]) => [owner, new Set(members.split(" "))]),
)
