import type { TsirType } from "@ts-lean/tsir"
import { compileRegex, isRegExpValueType, isRegexRefusal } from "@ts-lean/tsir/builtins"
import type { CompiledRegex, RegexNode } from "@ts-lean/tsir/builtins"
import { jsStringTerm } from "./print.ts"

/* The Lean term of a regular-expression literal (T-P6-07, EL-COMP-012 §6.1): `TsLean.RegExp.mk` of its source, its
 * flags, the compiled `TsLean.Regex.Node` (`lean/TsLean/Regex.lean`), the capture count and the run-time flags. The
 * pattern is compiled by `compileRegex`, the front end's own compiler, so the literal the front admitted compiles here.
 * `seq` and `alt` are associative (an ordered choice of an ordered choice is the flat one), so an n-ary node is emitted
 * as a balanced binary tree: the term's depth stays logarithmic in a long pattern. */

const NODE = "TsLean.Regex.Node"

function balanced(parts: readonly string[], ctor: string): string {
  if (parts.length === 1) return parts[0]!
  const mid = Math.ceil(parts.length / 2)
  return `(${NODE}.${ctor} ${balanced(parts.slice(0, mid), ctor)} ${balanced(parts.slice(mid), ctor)})`
}

/** The Lean term of a compiled node. */
export function regexNodeTerm(node: RegexNode): string {
  switch (node.k) {
    case "empty":
      return `${NODE}.empty`
    case "set":
      return `(${NODE}.set [${node.ranges.map(([lo, hi]) => `(${lo}, ${hi})`).join(", ")}])`
    case "seq":
      return balanced(node.parts.map(regexNodeTerm), "seq")
    case "alt":
      return balanced(node.options.map(regexNodeTerm), "alt")
    case "group":
      return `(${NODE}.group ${node.index} ${regexNodeTerm(node.body)})`
    case "rep":
      return `(${NODE}.rep ${node.min} ${node.max === null ? "none" : `(some ${node.max})`} ${node.greedy} ${node.capFrom} ${node.capTo} ${regexNodeTerm(node.body)})`
    case "lineStart":
      return `${NODE}.lineStart`
    case "lineEnd":
      return `${NODE}.lineEnd`
    case "wordBoundary":
      return `(${NODE}.wordBoundary ${node.negated})`
    case "look":
      return `(${NODE}.look ${node.negated} ${regexNodeTerm(node.body)})`
    case "backref":
      return `(${NODE}.backref ${node.index})`
  }
}

/** The arguments of `TsLean.RegExp.mk` for a compiled literal, in field order. */
export function regExpFields(re: CompiledRegex): readonly string[] {
  return [jsStringTerm(re.pattern), jsStringTerm(re.flags), regexNodeTerm(re.node), String(re.groups), String(re.global), String(re.multiline), String(re.unicode)]
}

/** Compile a literal's pattern and flags, or the refusal reason (the front end refused it first; reaching it here means
 * the TSIR was not the front end's). */
export function compileLiteral(pattern: string, flags: string): CompiledRegex | string {
  const re = compileRegex(pattern, flags)
  return isRegexRefusal(re) ? `${re.refused} at offset ${re.offset}` : re
}

/** The codec refusal of a position that holds the regex value: `TsLean.RegExp` is no `TslValue` (the wire format has no
 * regular expression, and Node's capture would not rebuild one), so a record field, an oracle parameter or result, and
 * a thrown value of that type have no tsl-value/0 codec. */
export const REGEXP_NO_CODEC = "a regular expression (`TsLean.RegExp`) has no tsl-value/0 codec (the wire format has no regular-expression value; T-P6-07)"

/** Does `type` mention the regex value anywhere inside it (an element, a field of a structural type, a parameter or the
 * result of a function type, a library type argument)? References are not followed (a declaration's codec is refused
 * on its own field, and the codec closure refuses every declaration that holds it). */
export function mentionsRegExp(type: TsirType): boolean {
  switch (type.k) {
    case "opaque":
      return isRegExpValueType(type)
    case "array":
    case "set":
      return mentionsRegExp(type.elem)
    case "tuple":
      return type.elems.some(mentionsRegExp)
    case "option":
      return mentionsRegExp(type.some)
    case "map":
      return mentionsRegExp(type.key) || mentionsRegExp(type.value)
    case "fn":
      return type.params.some(mentionsRegExp) || mentionsRegExp(type.result) || (type.throws !== null && mentionsRegExp(type.throws))
    case "lib":
      return type.args.some(mentionsRegExp)
    default:
      return false
  }
}
