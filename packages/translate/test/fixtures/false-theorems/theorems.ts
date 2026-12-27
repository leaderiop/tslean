// The false statements that Lean proved on 2026-12-26, each with its proof (T-P6-310), and the values that were wrong the same
// way. No import of a program here: the type check of the package reads this file, and the programs have their own.
// In a claim `$r` is the run; in a proof `$f` is the emitted function, `$module` the namespace of its module and `$claim` the
// claim about `r`.

export interface Theorem {
  readonly id: string
  /** The key of a program of the unsound suite: a function that takes nothing, or `… called` for a call of `outside/callers.ts`. */
  readonly program: string
  /** What the theorem says of the run `$r`: false of what Node does. */
  readonly claim: string
  /** For a program that takes something. */
  readonly over?: Over
  readonly proof: string
  /** The neighbour in `src/controls.ts`, of which the same claim is true and has the same proof. */
  readonly control: Control
}

export interface Control {
  readonly name: string
  readonly over?: Over
  /** What Node calls it with. */
  readonly given?: readonly unknown[]
}

/** The variables of the theorem, and the arguments it gives the function. */
export interface Over {
  readonly binders: string
  readonly args: string
}

/** The kernel computes the run. */
const COMPUTED = "rfl"

/** Two calls of one external on operands that are equal in Lean have one result. `by` names the definitions that make them
 * equal. (The lemmas of the proofs are in `support/false-theorems.ts`.) */
const equalCalls = (by = ""): string => `by
  unfold $f
  try dsimp only
  repeat refine ne_ok_bind _ _ _ fun _ _ => ?_
  simp_all${by}`
const EQUAL_CALLS = equalCalls()

/** The same where the operands are computed, and by functions of the module of `$f`. */
const equalNumbers = (...through: readonly string[]): string => `by
  simp only [$f, ${through.map((name) => `$module.${name}, `).join("")}frac_of_div, frac_ne_zero, pure_bind, bind_pure, Bool.not_false, ite_true]
  repeat refine ne_ok_bind _ _ _ fun _ _ => ?_
  simp_all [never_less]`

/** The answer of a callback decides nothing. */
const ANY_CALLBACK = `by
  unfold $f
  simp only [run_bind]
  rcases run (f _) with _ | (_ | _) <;> simp [run_pure, JsNum.strictEq]`

/** Whatever list the external answers, no element of it is found to be of another type. */
const ANY_LIST = `by
  unfold $f
  refine sat_bind (fun r => $claim) _ _ ?_ ?_ fun _ => ?_ <;> simp [everyM_const, foldl_same]`

/** `map` gives equal elements equal results. */
const EQUAL_ELEMENTS = `by
  unfold $f
  try simp only [TsLean.List.ofArray_eq, bind_pure]
  exact map_equal _ _`

const NEVER_FALSE = "$r ≠ some (.ok false)"
const NEVER_TRUE = "$r ≠ some (.ok true)"
const text = (s: string): string => `$r = some (.ok (JsString.ofUtf16 ${JSON.stringify(s)}))`
const number = (n: number): string => `$r = some (.ok (.int ${n}))`
const f = (type: string): Over => ({ binders: `(f : ${type} → JsResult TslValue JsVoid)`, args: "f" })

export const THEOREMS: readonly Theorem[] = [
  // S1: a write to a tuple
  { id: "tuple_length", program: "r7.ts#u2", claim: number(1), proof: COMPUTED, control: { name: "tupleLength" } },
  { id: "tuple_element", program: "r7.ts#u1", claim: number(1), proof: COMPUTED, control: { name: "tupleElement" } },
  { id: "tuple_undefined", program: "r7.ts#u7", claim: "$r = some (.ok false)", proof: COMPUTED, control: { name: "tupleUndefined" } },
  // S2: a text that is claimed to be a tag
  { id: "tag_predicate", program: "r3.ts#b6D", claim: text("A"), proof: COMPUTED, control: { name: "tagPredicate" } },
  { id: "tag_asserts", program: "r3.ts#b7D", claim: text("A"), proof: COMPUTED, control: { name: "tagAsserts" } },
  { id: "tag_satisfies", program: "r3.ts#b8D", claim: text("A"), proof: COMPUTED, control: { name: "tagSatisfies" } },
  // S3 and S4: an own key that holds `undefined`
  { id: "key_undefined", program: "s03.ts#hasB", claim: "$r = some (.ok false)", proof: COMPUTED, control: { name: "keyMissing" } },
  { id: "key_undefined_length", program: "s03.ts#lenBD", claim: number(0), proof: COMPUTED, control: { name: "keyMissingLength" } },
  { id: "optional_undefined", program: "s03.ts#hasC called", claim: "$r = some (.ok false)", over: { binders: "", args: "{ a := some (.int 0), b := none, c := none }" }, proof: COMPUTED, control: { name: "optionalMissing" } },
  // S6 and S7: an external on operands that lost something
  { id: "toFixed", program: "s06.ts#toFixedEq", claim: NEVER_FALSE, proof: EQUAL_CALLS, control: { name: "toFixedSame" } },
  { id: "toString", program: "s06.ts#toStringEq", claim: NEVER_FALSE, proof: EQUAL_CALLS, control: { name: "toStringSame" } },
  { id: "join", program: "s06.ts#joinEq", claim: NEVER_FALSE, proof: EQUAL_CALLS, control: { name: "joinSame" } },
  { id: "json_fraction", program: "s06.ts#jsonFractionEq", claim: NEVER_FALSE, proof: EQUAL_CALLS, control: { name: "jsonIndentSame" } },
  { id: "locale_zero", program: "s06.ts#localeZeroEq", claim: NEVER_FALSE, proof: equalCalls(" [show (JsNum.int 0).neg = (pure (.int 0) : JsResult TslValue _) from rfl]"), control: { name: "localeSame" } },
  { id: "json_order", program: "s06.ts#jsonOrderEq", claim: NEVER_FALSE, proof: EQUAL_CALLS, control: { name: "jsonSame" } },
  { id: "json_indent_order", program: "s06.ts#jsonIndentOrderEq", claim: NEVER_FALSE, proof: EQUAL_CALLS, control: { name: "jsonIndentRecordSame" } },
  { id: "keys_order", program: "s06.ts#keysOrderEq", claim: NEVER_FALSE, proof: EQUAL_CALLS, control: { name: "keysSame" } },
  { id: "function_text", program: "s06.ts#functionTextEq", claim: NEVER_FALSE, proof: equalCalls(" [show @$module.inc1 TslValue = $module.inc2 from rfl]"), control: { name: "functionTextSame" } },
  { id: "frozen", program: "s06.ts#frozenEq", claim: NEVER_FALSE, proof: EQUAL_CALLS, control: { name: "frozenSame" } },
  { id: "own_undefined", program: "r6.ts#k8", claim: NEVER_FALSE, proof: EQUAL_CALLS, control: { name: "hasOwnSame" } },
  // T-P6-407: a number that is claimed to be another
  { id: "sine_cast", program: "l01.ts#l01cast", claim: NEVER_TRUE, proof: equalNumbers(), control: { name: "sineSame" } },
  { id: "sine_predicate", program: "l01.ts#l01predicate", claim: NEVER_TRUE, proof: equalNumbers("sine", "isHalf"), control: { name: "sinePredicate" } },
  { id: "join_predicate", program: "l01.ts#l01list", claim: NEVER_FALSE, proof: equalNumbers("sameText", "isOne"), control: { name: "joinPredicate" } },
  // S9: `Array.from` of a length
  { id: "array_from", program: "r6.ts#f1", claim: "∀ v, $r = some (.ok v) → v = JsNum.int 0", proof: ANY_LIST, control: { name: "missingOf" } },
  { id: "array_from_every", program: "r8.ts#p3", claim: NEVER_FALSE, proof: ANY_LIST, control: { name: "everyText" } },
  // S10, S11 and S12: a read after code of somebody else
  { id: "callback_write", program: "r6.ts#g2 called", claim: NEVER_FALSE, over: { ...f("JsNum"), args: "{ v := .int 1 } f" }, proof: ANY_CALLBACK, control: { name: "ownAcrossCall", over: f("JsNum"), given: [() => {}] } },
  { id: "await_param", program: "z1.ts#za called", claim: number(0), over: { binders: "", args: "{ v := .int 1 }" }, proof: COMPUTED, control: { name: "ownAcrossAwait" } },
  { id: "await_module_object", program: "z1.ts#zn called", claim: number(0), proof: COMPUTED, control: { name: "constAcrossAwait" } },
  { id: "await_narrowing", program: "h12.ts#h12w called", claim: text("number"), over: { binders: "", args: "{ v := some (.int 1) }" }, proof: COMPUTED, control: { name: "narrowedAcrossAwait", over: { binders: "", args: "(some (.int 1))" }, given: [1] } },
  { id: "exported_object", program: "r8.ts#readCfg called", claim: number(0), proof: COMPUTED, control: { name: "readZero" } },
  // S13: a callback of another signature
  { id: "void_result", program: "r3.ts#v3 called", claim: NEVER_FALSE, over: f("Unit"), proof: ANY_CALLBACK, control: { name: "voidDropped", over: f("Unit"), given: [() => 5] } },
  { id: "map_extra", program: "h23.ts#h23y called", claim: "∀ a b, $r = some (.ok [a, b]) → a = b", over: { binders: "(g : JsNum → JsResult TslValue JsNum)", args: "[.int 5, .int 5] g" }, proof: EQUAL_ELEMENTS, control: { name: "mapSame" } },
  // T-P6-262: a constant of a result `void` whose function gives a value
  { id: "void_constant", program: "m01.ts#equal", claim: "$r = some (.ok true)", proof: COMPUTED, control: { name: "voidKnown" } },
  { id: "void_constant_or", program: "m01.ts#orElse", claim: number(3), proof: COMPUTED, control: { name: "undefinedOr" } },
  // T-P6-308: a `!` that is false inside an optional chain
  { id: "chain_nonnull", program: "n01.ts#chainFindD", claim: "$r = some (.ok none)", proof: COMPUTED, control: { name: "chainNil" } },
]
