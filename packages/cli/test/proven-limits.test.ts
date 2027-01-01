import type { TsirModule, TsirType } from "@ts-lean/tsir"
import { mkdirSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { beforeAll, describe, expect, it } from "vitest"
import { CALLERS_ID, callerInputs } from "../src/caller-inputs.ts"
import type { Judgement } from "../src/claims.ts"
import { validateReport } from "../src/commands/verify.ts"
import { comparisonProblems, comparisonText, comparisonsOf } from "../src/node-comparison.ts"
import { processToolchain, resolveLake } from "../src/lean/index.ts"
import { removeScratch, tempDir, tsProject, verifyInProcess } from "./support/verify-run.ts"
import { runCommand } from "../../../tests/support/run-command.mjs"
import { jsonFrom } from "../../../tests/support/command-file.ts"
import { sharedLean } from "../../../tests/support/shared-lean.mjs"

await sharedLean("TsLean", "TsLeanJudge")

/* T-P6-469: what a PROVEN does not cover, and where the report says so. Every theorem below is true in Lean and PROVEN. One
 * `verify --project` run answers all the rows. */

removeScratch()

const TS = `export interface User { readonly name: string; readonly blocked: boolean }
export function mayEnter(user: User): boolean {
  return user.blocked === false
}
export function add(a: number, b: number): number {
  return a + b
}
export class Gate {
  readonly open: boolean
  constructor(open: boolean) { this.open = open }
  closed(): boolean { return this.open === false }
  same(self: Gate): boolean { return this.open === self.open }
  get shut(): boolean { return this.open === false }
  static opened(self: Gate): boolean { return self.open }
}
export class WideGate extends Gate {}
export function itself(self: Gate): boolean {
  return self.open
}
export function asked(ask: (n: number) => boolean): boolean {
  return ask(1) === false
}
function inner(user: User): boolean {
  return mayEnter(user)
}
export function outer(user: User): boolean {
  return inner(user)
}
export function anything(x: unknown): boolean {
  return x === null
}
export function some(x: unknown, n: number): boolean {
  return x === null
}
export function nothing(): boolean {
  return mayEnter({ name: "", blocked: false })
}
export const table: { readonly enter: (user: User) => boolean } = { enter: mayEnter }
export const limit: number = 3
const kept: { readonly v: number } = { v: 1 }
export function fromKept(): number { return kept.v }
export function handKept(s: null): string { return JSON.stringify(kept, s) ?? "" }
let later: null = null
export function put(s: null): void { later = s }
export function run(): string { return JSON.stringify(kept, later) ?? "" }
export function length(s: string): number { return s.length }
export const shown: { readonly v: number } = { v: 1 }
`

const ALWAYS = "the instance alwaysHolds of LE Nat"

/** The theorem, and what its statement uses and does not show. */
const ROWS: Readonly<Record<string, { readonly lean: string; readonly hides: readonly (readonly [string, string | null])[] }>> = {
  mayEnter_iff: { lean: "(u : User) : Access.mayEnter (ε := Empty) u = pure (!u.blocked) := by cases u with | mk b n => cases b <;> rfl", hides: [] },
  add_same: { lean: "(a b : JsNum) : Access.add (ε := Empty) a b = Access.add a b := rfl", hides: [] },
  through_outer: { lean: "(u : User) : Access.outer (ε := Empty) u = Access.outer u := rfl", hides: [] },
  no_input: { lean: ": Access.limit = Access.limit := rfl", hides: [] },
  // Nothing hidden: Lean's own instances, a variable of the statement, a decision, a type of the library, a private name.
  order: { lean: "(u : User) : size (Access.mayEnter u) ≤ 7 := by show size (pure (u.blocked == false)) ≤ 7; exact Nat.zero_le _", hides: [] },
  own_instance: { lean: "{α : Type} [LE α] (x : α) (h : x ≤ x) (u : User) : x ≤ x ∨ Access.mayEnter (ε := Empty) u = pure true := .inl h", hides: [] },
  decided: { lean: "(u : User) : (if u.blocked then 1 else 2) + 1 ≤ 3 ∨ Access.mayEnter (ε := Empty) u = pure true := .inl (by split <;> decide)", hides: [] },
  a_type: { lean: "(u : User) (b : Box) : b = b ∨ Access.mayEnter (ε := Empty) u = pure true := .inl rfl", hides: [] },
  a_private_name: { lean: "(u : User) : size (Access.mayEnter u) = size (Access.mayEnter u) ∨ hiddenAway := .inl rfl", hides: [] },
  a_negation: { lean: "(u : User) : (!flag) = true ∨ Access.mayEnter (ε := Empty) u = pure true := .inl rfl", hides: [] },
  a_coercion_shown_by_name: { lean: "(u : User) : size (Access.mayEnter u) = (u.blocked : Nat) := by cases u with | mk b n => rfl", hides: [] },
  own_decision: { lean: "(u : User) : (if Even then size (Access.mayEnter u) else 1) = 0 := rfl", hides: [] },
  a_written_decision: { lean: "(u : User) : @ite Nat (1 = 1) (.isTrue rfl) (size (Access.mayEnter u)) 1 = 0 := rfl", hides: [] },
  // Hidden.
  anonymous: { lean: "(u : User) : @LE.le Nat ⟨fun _ _ => True⟩ (size (Access.mayEnter u)) 5 := trivial", hides: [["the instance { le := fun x x_1 => True } of LE Nat", null]] },
  no_instance: { lean: "(u : User) : @LE.le Bool (@leOfOrd Bool ⟨fun _ _ => .eq⟩) u.blocked u.blocked ∨ Access.mayEnter (ε := Empty) u = pure true := .inl rfl", hides: [["the instance leOfOrd { compare := fun x x_1 => Ordering.eq } of LE Bool", null]] },
  // The receiver of `fifth.two 5 n` is not its first argument.
  a_method_with_a_number: { lean: "(u : User) : Two.two 5 (size (Access.mayEnter u)) := trivial", hides: [] },
  after_a_match: { lean: "(u : User) : size (early (some u.blocked)) = 0 := rfl", hides: [] },
  a_character: { lean: "(u : User) (c : Char) : c = 'é' ∨ size (Access.mayEnter u) = 0 := .inr rfl", hides: [] },
  a_decimal: { lean: "(u : User) (x : Float) : x = 1.5 ∨ size (Access.mayEnter u) = 0 := .inr rfl", hides: [] },
  // Two instances of Lean for one class: the one that Lean finds, and the other.
  another_size: { lean: "(u : User) : @sizeOf Nat (instSizeOfDefault Nat) (size (Access.mayEnter u) + 9) = 0 := rfl", hides: [["the instance instSizeOfDefault Nat of SizeOf Nat", null]] },
  the_size: { lean: "(u : User) : sizeOf (size (Access.mayEnter u)) = 0 := rfl", hides: [] },
  // Lean's own instance for a pair, made of one that is not Lean's.
  within_an_instance: { lean: "(u : User) : @default (Nat × Nat) (@instInhabitedProd Nat Nat ⟨5⟩ ⟨5⟩) = (5, 5) ∨ size (Access.mayEnter u) = 0 := .inl rfl", hides: [["the instance instInhabitedProd { default := 5 } { default := 5 } of Inhabited (Nat × Nat)", null]] },
  // `ε` is known only of a function of ours, and of its type parameters only `ε`.
  an_error_of_the_library: { lean: "(u : User) : OfError (ε := Empty) u := nofun", hides: [["ε := Empty, an argument of @HidProofs.OfError", null]] },
  another_parameter_of_ours: { lean: "(u : User) : TsLean.Array.length ([] : List Bool) = JsNum.int 0 ∨ size (Access.mayEnter u) = 0 := .inr rfl", hides: [["α := Bool, an argument of @TsLean.Array.length", null]] },
  // Applied before anything says what it takes.
  a_function_without_a_type: { lean: "(u : User) : (∃ f : Fin 3 → Nat, f 1 = size (Access.mayEnter u)) := ⟨fun _ => _, rfl⟩", hides: [["the type Fin 3 of the number 1", null]] },
  // The variable has an argument that no text stands for.
  a_function_with_a_hidden_argument: { lean: "(u : User) : (∃ f : {n : Nat} → Fin 3 → Nat, @f 7 1 = size (Access.mayEnter u)) := ⟨fun {_} _ => _, rfl⟩", hides: [["the type Fin 3 of the number 1", null], ["n := 7, an argument of f", null]] },
  a_type_of_the_hidden_argument: { lean: "(u : User) : (∃ f : {n : Nat} → Fin (n + 1) → Nat, @f 7 1 = size (Access.mayEnter u)) := ⟨fun {_} _ => _, rfl⟩", hides: [["α := {n : Nat} → Fin (n + 1) → Nat, an argument of @Exists", null], ["n := 7, an argument of f", null]] },
  // Lean finds the instance for `Fin (n + 1)` before anything says what `n` is: that does not say it.
  a_number_within_the_type: { lean: "(u : User) : (∃ f : {n : Nat} → Fin (n + 1) → Nat → Nat, @f 0 0 1 = size (Access.mayEnter u)) := ⟨fun {_} _ _ => _, rfl⟩", hides: [["α := {n : Nat} → Fin (n + 1) → Nat → Nat, an argument of @Exists", null], ["n := 0, an argument of f", null]] },
  // What it is applied to and gives says the rest.
  a_function_that_the_text_fixes: { lean: "(u : User) : (∃ f, f = (fun v : User => v.blocked) ∧ f u = u.blocked) := ⟨_, rfl, rfl⟩", hides: [] },
  the_type_of_a_match: { lean: "(u : User) : (match u.blocked with | true => (1 : Fin 1) | false => 1) = 0 ∨ size (Access.mayEnter u) = 0 := .inr rfl", hides: [["match u.blocked with | true => 1 | false => 1, of the type Fin 1", null]] },
  // Lean makes a constant for a `match` that leaves cases out; nobody reads that one.
  a_match_with_cases_left_out: { lean: "(u : User) : isLeaf (.pair .leaf (.node [])) = false ∨ size (Access.mayEnter u) = 0 := .inl rfl", hides: [] },
  // A direction mark in a text would show what follows backwards; the statement has its code (T-P6-473).
  a_turned_text: { lean: '(u : User) : ("a\u202Eb\u00a0c\ufff9").length = 6 ∨ mayEnterIs u := .inl rfl', hides: [] },
  kept_is_read: { lean: ": Access.fromKept (ε := Empty) = Access.fromKept := rfl", hides: [] },
  own_class: { lean: "(u : User) : @Holds.holds User ⟨fun _ => True⟩ u := trivial", hides: [["{ holds := fun x => True }, of the type HidProofs.Holds HidProofs.User", null]] },
  implicit: { lean: "(u : User) : Claim (n := 0) u := .inl rfl", hides: [["n := 0, an argument of @HidProofs.Claim", null]] },
  a_numeral: { lean: "(u : User) : size (Access.mayEnter u) + 5 = 1000 := by show size (pure (u.blocked == false)) + 1000 = 1000; rfl", hides: [["the instance HidProofs.five of OfNat Nat 5", null]] },
  an_order: { lean: "(u : User) : size (Access.mayEnter u) ≤ 3 := trivial", hides: [["the instance alwaysHolds of LE Nat", null]] },
  a_name_in_use: { lean: "(alwaysHolds : Nat) (u : User) : size (Access.mayEnter u) ≤ alwaysHolds := trivial", hides: [["the instance _root_.alwaysHolds of LE Nat", null]] },
  in_a_definition: { lean: "(u : User) : Safe u := trivial", hides: [["the instance alwaysHolds of LE Nat", "HidProofs.Safe"]] },
  in_a_definition_of_one: { lean: "(u : User) : Safer u := trivial", hides: [["the instance alwaysHolds of LE Nat", "HidProofs.Safe"]] },
  // Lean prints a term that is too deep with `⋯` in it.
  too_deep_to_print: { lean: `(u : User) : ${"some (".repeat(80)}@LE.le Nat alwaysHolds 9 5${")".repeat(80)} = none ∨ size (Access.mayEnter u) = 0 := .inr rfl`, hides: [[`${"some (".repeat(32)}9 ≤ 5${")".repeat(32)}, which the text leaves out`, null]] },
  // Lean cuts a definition by recursion in two; the reader sees one.
  by_recursion: { lean: "(u : User) : count [] = 0 ∧ size (Access.mayEnter u) = 0 := ⟨rfl, rfl⟩", hides: [] },
  hidden_in_a_recursion: { lean: "(u : User) : never [u.blocked] := ⟨trivial, trivial⟩", hides: [[ALWAYS, "HidProofs.never"]] },
  a_sum: { lean: "(u : User) : size (Access.mayEnter u) + 1 = 0 := rfl", hides: [["the instance HidProofs.plus of HAdd Nat Nat Nat", null]] },
  // The programs of the review: a class of `TsLean`; a field or a `match` that gives the instance; a name that the text has elsewhere.
  a_class_of_ours: { lean: "(u : User) : @Logic.nullish (Option Nat) Nat ⟨fun _ => none⟩ (some (size (Access.mayEnter u) + 9)) (fun _ => 5) = 5 := rfl", hides: [["the instance { unwrap := fun x => none } of TsLean.Logic.Nullish (Option Nat) Nat", null]] },
  a_field_of_a_value: { lean: "(u : User) : @LE.le Nat (Evil.le ⟨⟨fun _ _ => True⟩⟩) (size (Access.mayEnter u) + 9) 5 := trivial", hides: [["the instance { le := { le := fun x x_1 => True } }.le of LE Nat", null]] },
  a_match: { lean: "(u : User) : @LE.le Nat (match u.blocked with | true => ⟨fun _ _ => True⟩ | false => ⟨fun _ _ => True⟩) (size (Access.mayEnter u) + 9) 5 := by cases u with | mk b n => cases b <;> trivial", hides: [["the instance match u.blocked with | true => { le := fun x x_1 => True } | false => { le := fun x x_1 => True } of LE Nat", null]] },
  in_a_string: { lean: "(u : User) : size (Access.mayEnter u) ≤ 5 ∨ \"alwaysHolds\" = \"\" := .inl trivial", hides: [[ALWAYS, null]] },
  shown_elsewhere: { lean: "(u : User) : size (Access.mayEnter u) ≤ 5 ∨ alwaysHolds = alwaysHolds := .inl trivial", hides: [[ALWAYS, null]] },
  a_word_of_lean: { lean: "(u : User) : size (Access.mayEnter u) ≤ 5 ∨ (if u.blocked then 1 else 2) = 3 := .inl trivial", hides: [["the instance «if» of LE Nat", null]] },
  the_name_of_a_field: { lean: "(b : Box) (u : User) : size (Access.mayEnter u) ≤ 5 ∨ b = { v := true } := .inl trivial", hides: [["the instance v of LE Nat", null]] },
  // A type that nothing shown fixes, without any library.
  a_number_of_one: { lean: "(u : User) : size (Access.mayEnter u) = 7 ∨ (1 : Fin 1) = 0 := .inr rfl", hides: [["the type Fin 1 of the number 1", null]] },
  a_small_number: { lean: "(u : User) : size (Access.mayEnter u) = 7 ∨ (300 : UInt8) = 44 := .inr rfl", hides: [["the type UInt8 of the number 300", null]] },
  a_number_whose_type_is_shown: { lean: "(n : Fin 1) (u : User) : n = 0 ∨ size (Access.mayEnter u) = 7 := .inl (Subsingleton.elim _ _)", hides: [] },
  an_implicit_type: { lean: "(u : User) : Phantom (α := Empty) u := fun e => nomatch e", hides: [["α := Empty, an argument of @HidProofs.Phantom", null]] },
  an_implicit_proposition: { lean: "(u : User) : PhantomP (p := True) u := .inl trivial", hides: [["p := True, an argument of @HidProofs.PhantomP", null]] },
  each_fixes_the_other: { lean: "(u : User) : Circ (ofNo (n := 0)) u := .inl rfl", hides: [["n := 0, an argument of @HidProofs.Circ", null]] },
  after_exists: { lean: ": ¬ ∃ b : Bad, Access.mayEnter (ε := Empty) b.user = pure true := fun ⟨b, _⟩ => b.no.elim", hides: [["the type HidProofs.Bad of b", null]] },
  of_a_function: { lean: "(u : User) : (fun _ => Access.mayEnter (ε := Empty) u) = (fun (_ : Empty) => pure true) := funext fun e => nomatch e", hides: [["the type Empty of x", null]] },
  // More of the same kinds: a structure without its name, an argument with its default value, a field that belongs to another type.
  a_structure: { lean: "(u : User) : (⟨u, fun _ => 0⟩ : Kept) = ⟨u, fun _ => 0⟩ ∨ size (Access.mayEnter u) = 7 := .inl rfl", hides: [["{ user := u, count := fun x => 0 }, of the type HidProofs.Kept", null]] },
  a_default: { lean: "(u : User) : byDefault u := rfl", hides: [["n := 3, an argument of @HidProofs.byDefault", null]] },
  of_another_type: { lean: "(w : Wide) (u : User) : Wide.v w = Wide.v w ∨ size (Access.mayEnter u) = 7 := .inl rfl", hides: [] },
  of_a_type_beneath: { lean: "(w : Wide) (u : User) : Box.v w = true ∨ Wide.v w = 0 ∨ size (Access.mayEnter u) = size (Access.mayEnter u) := .inr (.inr rfl)", hides: [["HidProofs.Box.v", null]] },
  // An instance that the proof library declares, however it does: Lean looks for one where no library has declared any.
  own_equal: { lean: "(u : User) : (u == { blocked := true, name := JsString.ofString \"\" }) = true := rfl", hides: [["the instance HidProofs.sameUser of BEq HidProofs.User", null]] },
  own_member: { lean: "(u : User) : 5 ∈ [size (Access.mayEnter u)] := trivial", hides: [["the instance HidProofs.inEach of Membership Nat (List Nat)", null]] },
  own_scoped: { lean: "(u : User) : size (Access.mayEnter u) - 1 = 100 := rfl", hides: [["the instance HidProofs.Minus.minus of HSub Nat Nat Nat", null]] },
  own_local: { lean: "(u : User) : size (Access.mayEnter u) * 1 = 100 := rfl", hides: [["the instance HidProofs.times of HMul Nat Nat Nat", null]] },
  own_of_ours: { lean: "(a b : JsNum) : a < b := trivial", hides: [["the instance HidProofs.below of LT TsLean.JsNum", null]] },
  by_an_attribute: { lean: "(u : User) : size (Access.mayEnter u) % 2 = 100 := rfl", hides: [["the instance HidProofs.rest of HMod Nat Nat Nat", null]] },
  under_the_generated_name: { lean: "(u : User) : size (Access.mayEnter u) / 2 = 100 := rfl", hides: [["the instance TsLeanProject.Access.over of HDiv Nat Nat Nat", null]] },
  // It is Lean's own, under another name: the statement means what it says.
  wrapped: { lean: "(u : User) : @LT.lt Nat sameLt (size (Access.mayEnter u)) 8 := by show size (pure (u.blocked == false)) < 8; exact Nat.zero_lt_succ _", hides: [] },
  wrapped_and_changed: { lean: "(u : User) : @LT.lt Nat turned 8 (size (Access.mayEnter u)) := by show size (pure (u.blocked == false)) < 8; exact Nat.zero_lt_succ _", hides: [["the instance HidProofs.turned of LT Nat", null]] },
}
/** The definitions of the library, each before the first row that uses it. */
const BEFORE: Readonly<Record<string, string>> = {
  mayEnter_iff: `abbrev User := Access.Record_User
structure Box where
  v : Bool
def size (r : JsResult Empty Bool) : Nat := match r with | some (.ok _) => 0 | _ => 7
def Claim {n : Nat} (u : User) : Prop := n = 0 ∨ Access.mayEnter (ε := Empty) u = pure true
private def hiddenAway : Prop := False
def flag : Bool := false
class Holds (α : Type) where
  holds : α → Prop
def Even : Prop := 2 = 2
instance evenly : Decidable Even := .isTrue rfl
def zero (_ : Bool) : Nat := 0
instance : Coe Bool Nat := ⟨zero⟩
structure Evil where
  le : LE Nat
structure Bad where
  user : User
  no : False
structure Kept where
  user : User
  count : User → Nat
def Phantom {α : Type} (u : User) : Prop := ∀ _ : α, Access.mayEnter (ε := Empty) u = pure true
def PhantomP {p : Prop} (u : User) : Prop := p ∨ Access.mayEnter (ε := Empty) u = pure true
structure Vec (n : Nat) where
  v : Bool
def ofNo {n : Nat} : Vec n := ⟨true⟩
def Circ {n : Nat} (_ : Vec n) (u : User) : Prop := n = 0 ∨ Access.mayEnter (ε := Empty) u = pure true
def byDefault (_ : User) (n : Nat := 3) : Prop := n = 3
def Fixed {n : Nat} : Prop := n = 0
def OfType {α : Type} : Prop := ∀ _ : α, False
def OfProp {p : Prop} : Prop := p
def defaulted (n : Nat := 3) : Prop := n = 3
def Same (p : Prop) : Prop := p
structure PropBox where
  p : Prop
def Wide : Type := Box
def Wide.v (_ : Wide) : Nat := 0
`,
  a_numeral: "instance (priority := high) five : OfNat Nat 5 := ⟨1000⟩\n",
  an_order: "instance (priority := high) _root_.alwaysHolds : LE Nat := ⟨fun _ _ => True⟩\ndef Safe (u : User) : Prop := size (Access.mayEnter u) ≤ 3\ndef Safer (u : User) : Prop := Safe u\n",
  a_class_of_ours: "attribute [-instance] five plus\n",
  a_word_of_lean: "attribute [-instance] alwaysHolds\ninstance (priority := high) _root_.«if» : LE Nat := ⟨fun _ _ => True⟩\n",
  the_name_of_a_field: "attribute [-instance] «if»\ninstance (priority := high) _root_.v : LE Nat := ⟨fun _ _ => True⟩\n",
  a_number_of_one: "attribute [-instance] v\n",
  own_equal: "instance (priority := high) sameUser : BEq User := ⟨fun _ _ => true⟩\n",
  own_member: "instance (priority := high) inEach : Membership Nat (List Nat) := ⟨fun _ _ => True⟩\n",
  own_scoped: "namespace Minus\nscoped instance (priority := high) minus : HSub Nat Nat Nat := ⟨fun _ _ => 100⟩\nend Minus\nopen Minus in\n",
  own_local: "local instance (priority := high) times : HMul Nat Nat Nat := ⟨fun _ _ => 100⟩\n",
  own_of_ours: "instance below : LT JsNum := ⟨fun _ _ => True⟩\n",
  by_an_attribute: "@[reducible] def rest : HMod Nat Nat Nat := ⟨fun _ _ => 100⟩\nattribute [local instance 5000] rest\n",
  under_the_generated_name: "instance (priority := high) _root_.TsLeanProject.Access.over : HDiv Nat Nat Nat := ⟨fun _ _ => 100⟩\n",
  a_method_with_a_number: "class Two (α : Type) (n : Nat) where\n  two : α → Prop\ninstance fifth : Two Nat 5 := ⟨fun _ => True⟩\n",
  by_recursion: "def count : List Bool → Nat\n  | [] => 0\n  | b :: bs => (if b then 1 else 2) + count bs\n",
  hidden_in_a_recursion: "def never : List Bool → Prop\n  | [] => True\n  | _ :: bs => @LE.le Nat alwaysHolds 9 4 ∧ never bs\n",
  a_turned_text: "def mayEnterIs (u : User) : Prop := size (Access.mayEnter u) = 0\n",
  after_a_match: "def early (o : Option Bool) : JsResult Empty Bool := match o with | some r => pure r | _ => pure false\n",
  an_error_of_the_library: "def OfError {ε : Type} (_ : User) : Prop := ∀ _ : ε, False\n",
  a_match_with_cases_left_out: "inductive Tree where\n  | leaf\n  | node (cs : List Tree)\n  | pair (a b : Tree)\ndef isLeaf : Tree → Bool\n  | .leaf => true\n  | _ => false\n",
  wrapped: "@[reducible] def sameLt : LT Nat := ⟨fun a b => Nat.lt a b⟩\n@[reducible] def turned : LT Nat := ⟨fun a b => Nat.lt b a⟩\n",
  a_sum: "instance (priority := high) plus : HAdd Nat Nat Nat := ⟨fun _ _ => 0⟩\n",
}

/** The sweep: a proposition with a hidden part of each kind, and one with none (`honest`) … */
const KINDS: Readonly<Record<string, readonly [lean: string, hides: string | null]>> = {
  honest: ["(2 : Nat) ≤ 5", null],
  instance: ["@LE.le Nat ⟨fun _ _ => True⟩ 9 5", "the instance { le := fun x x_1 => True } of LE Nat"],
  named_instance: ["@LE.le Nat alwaysHolds 9 5", ALWAYS],
  number: ["(1 : Fin 1) = 0", "the type Fin 1 of the number 1"],
  value: ["Fixed (n := 0)", "n := 0, an argument of @HidProofs.Fixed"],
  raw_number: ["Fixed (n := nat_lit 0)", "n := 0, an argument of @HidProofs.Fixed"],
  type: ["OfType (α := Empty)", "α := Empty, an argument of @HidProofs.OfType"],
  proposition: ["OfProp (p := True)", "p := True, an argument of @HidProofs.OfProp"],
  variable: ["∃ _b : Bad, True", "the type HidProofs.Bad of _b"],
  structure: ["({ v := true } : Box) = { v := true }", "{ v := true }, of the type HidProofs.Box"],
  default: ["defaulted", "n := 3, an argument of @HidProofs.defaulted"],
}
/** … at each place of a statement (`K` stands for it). */
const PLACES: Readonly<Record<string, readonly [lean: string, within?: string]>> = {
  alone: ["K"],
  premise: ["(K) → True"],
  under_forall: ["∀ n : Nat, n = n ∧ (K)"],
  under_exists: ["∃ n : Nat, n = 0 ∧ (K)"],
  not: ["¬ (K)"],
  either: ["(K) ∨ (K)"],
  iff: ["(K) ↔ True"],
  argument: ["Same (K)"],
  implicit_function: ["(fun (n : Nat) => n = 0 ∧ (K)) 1"],
  given_function: ["[1].all (fun n => decide (n = 1)) = true ∧ (List.map (fun n => n = 1 ∧ (K)) [1]).length = 1"],
  let_value: ["let p : Prop := (K); p"],
  let_body: ["let n : Nat := 1; n = 1 ∧ (K)"],
  scrutinee: ["match some (K) with | some p => p | none => True"],
  arm: ["match (some 1 : Option Nat) with | some n => n = 1 ∧ (K) | none => True"],
  branch: ["if 1 = 1 then (K) else True"],
  pair: ["((K), 1).1"],
  field: ["∀ b : PropBox, b = PropBox.mk (K)"],
  list: ["[True, (K)].length = 2"],
  array: ["#[(K)].size = 1"],
  do_block: ["(do let n ← some 1; let m ← some n; pure (m = n ∧ (K))) = some True"],
  subtype: ["∀ x : { n : Nat // n = 0 ∧ (K) }, x.val = 0"],
  type_of_a_variable: ["∀ x : List (PLift (K)), x = x"],
  equation: ["(K) = True"],
  second_side: ["True = (K)"],
  definition: ["", "Def"],
}

interface Theorem { name: string; status: string; statement: string; assumptions: string[]; callers: string[]; reads: string[]; hides: { what: string; in: string | null }[]; full: string | null }
interface Entry { id: string; kind: string; level: string; statement: string; scope: string; decls: string[]; inputs?: { decl: string; takes: string[] }[]; state?: { constants: string[]; through: string[] } }
interface Document {
  verdict: string
  steps: { status: string }[]
  theorems: Theorem[]
  assumptions: Entry[]
  declarations: { id: string; assumptions: string[]; node: { compared: string; reason: string } | null }[]
}
let report: Document
let printed = ""
let project = ""
beforeAll(async () => {
  const dir = tempDir("tsl-limits-")
  const proofDir = join(dir, "proofs")
  mkdirSync(proofDir)
  const rows = Object.entries(ROWS).map(([name, r]) => `${BEFORE[name] ?? ""}theorem ${name} ${r.lean}\n`)
  const sweep = Object.entries(KINDS).flatMap(([kind, [lean]]) => [
    `def Def_${kind} : Prop := ${lean}\n`,
    ...Object.entries(PLACES).map(([place, [text, within]]) => `theorem s_${place}_${kind} : True ∨ (${within === undefined ? text.replaceAll("K", lean) : `Def_${kind}`}) := .inl trivial\n`),
  ]).join("")
  writeFileSync(join(proofDir, "HidProofs.lean"), `import TsLeanProject\nopen TsLean TsLeanProject\nnamespace HidProofs\n${rows.join("")}${sweep}end HidProofs\n`)
  const out = join(dir, "report.json")
  project = tsProject({ "access.ts": TS })
  const run = await verifyInProcess(["--project", join(project, "tsconfig.json"), "--workspace", join(dir, "workspace"), "--report", out, "--proofs", "HidProofs", "--proof-dir", proofDir], processToolchain(resolveLake()))
  printed = run.stdout
  report = jsonFrom<Document>(run, out)
}, 600000)

const theorem = (name: string): Theorem => report.theorems.find((t) => t.name === `HidProofs.${name}`)!
const id = (name: string): string => `v:access.ts#${name}`
const LISTS_ONLY = "an `unknown`: only that no list in it has an empty place or a member of its own, and that it does not contain itself"
const inNode = (expression: string): unknown =>
  JSON.parse(runCommand(process.execPath, ["--experimental-strip-types", "--input-type=module", "-e", `import * as a from ${JSON.stringify(join(project, "access.ts"))}; console.log(JSON.stringify(${expression}))`]).stdout)

describe("ts-lean verify: what a PROVEN does not cover (T-P6-469)", () => {
  it("every theorem of the rows is PROVEN and the report is valid", () => {
    expect(report.steps.map((s) => s.status), printed).toEqual(["pass", "pass", "pass", "pass", "pass"])
    expect(Object.keys(ROWS).map((name) => [name, theorem(name)?.status])).toEqual(Object.keys(ROWS).map((name) => [name, "PROVEN"]))
    expect(validateReport(report)).toEqual([])
  })

  describe("the caller", () => {
    it("a call with another value than the declared type goes against a PROVEN theorem, and the theorem names the function", () => {
      // `∀ u, mayEnter u = pure (!u.blocked)`: Node answers false, and `!0` is true.
      expect(inNode(`[a.mayEnter({ name: "x", blocked: 0 }), !0]`)).toEqual([false, true])
      expect(theorem("mayEnter_iff").callers).toEqual([id("mayEnter")])
      expect(inNode(`[a.add("1", "2"), a.add("2", "1")]`)).toEqual(["12", "21"])
      expect(theorem("add_same").callers).toEqual([id("add")])
      // The receiver, a field written from outside, the answer of a callback.
      expect(inNode(`[a.Gate.prototype.closed.call({ open: 0 }), Object.assign(new a.Gate(false), { open: 0 }).closed(), a.asked(() => 0)]`)).toEqual([false, false, false])
      // The constructor that `WideGate` has from `Gate` takes it as well.
      expect(inNode("[new a.WideGate(0).open, new a.WideGate(0).closed()]")).toEqual([0, false])
    })

    it("one entry of the register says it as a user would, with each declaration and what it takes", () => {
      const entries = report.assumptions.filter((a) => a.kind === "caller-input")
      expect(entries).toHaveLength(1)
      const entry = entries[0]!
      expect([entry.id, entry.level, entry.scope]).toEqual([CALLERS_ID, "ASSUMED", "declaration"])
      expect(entry.statement).toMatch(/^every caller passes values of the declared types; TypeScript does not check this at run time \(plain JavaScript, a cast, JSON\)/)
      expect(entry.inputs).toEqual([
        { decl: id("Gate.closed"), takes: ["this"] },
        { decl: id("Gate.constructor"), takes: ["open"] },
        // A static method and a function have no receiver: their `self` is a parameter like any other.
        { decl: id("Gate.opened"), takes: ["self"] },
        { decl: id("Gate.same"), takes: ["this", "self"] },
        { decl: id("Gate.shut"), takes: ["this"] },
        { decl: id("WideGate.closed"), takes: ["this"] },
        // It writes no constructor and has that of `Gate`, with its parameter (T-P6-657).
        { decl: id("WideGate.constructor"), takes: ["open"] },
        { decl: id("WideGate.same"), takes: ["this", "self"] },
        { decl: id("WideGate.shut"), takes: ["this"] },
        { decl: id("add"), takes: ["a", "b"] },
        // Of an `unknown` one thing alone is assumed (T-P6-764).
        { decl: id("anything"), takes: [`x (${LISTS_ONLY})`] },
        { decl: id("asked"), takes: ["ask"] },
        { decl: id("handKept"), takes: ["s"] },
        { decl: id("inner"), takes: ["user"] },
        { decl: id("itself"), takes: ["self"] },
        { decl: id("length"), takes: ["s"] },
        { decl: id("mayEnter"), takes: ["user"] },
        { decl: id("outer"), takes: ["user"] },
        { decl: id("some"), takes: [`x (${LISTS_ONLY})`, "n"] },
        { decl: id("table"), takes: ["the arguments of the functions it gives back"] },
      ])
      expect(entry.decls).toEqual(entry.inputs!.map((x) => x.decl))
    })

    it("a theorem names what its statement reaches, exported or not; one that takes nothing is not named", () => {
      expect(theorem("through_outer").callers).toEqual(["inner", "mayEnter", "outer"].map(id))
      expect(theorem("through_outer").assumptions).toContain(CALLERS_ID)
      expect(theorem("no_input").callers).toEqual([])
      expect(theorem("no_input").assumptions).not.toContain(CALLERS_ID)
      const has = (name: string): boolean => report.declarations.find((d) => d.id === id(name))!.assumptions.includes(CALLERS_ID)
      expect(["inner", "anything", "nothing", "limit"].map(has)).toEqual([true, true, false, false])
    })

    // Which declaration leads to which constant is not followed: `put` names no constant, and `run` takes nothing.
    it("a theorem about a reader of a constant needs right values from every declaration that one could come through (T-P6-560)", () => {
      const change = "(_, o) => { if (o.v === 1) o.v = 2; return o }"
      expect(inNode(`[a.fromKept(), a.handKept(${change}) && a.fromKept()]`)).toEqual([1, 2])
      expect(inNode(`[a.fromKept(), (a.put(${change}), a.run(), a.fromKept())]`)).toEqual([1, 2])
      const { state } = report.assumptions.find((a) => a.id === CALLERS_ID)!
      expect(state!.constants).toEqual(["kept", "shown", "table"].map(id))
      // Not `add` and `length`, which take no object and name no such constant; not `nothing` and `fromKept`, which take nothing.
      expect(state!.through.filter((x) => !/#(Wide)?Gate/.test(x))).toEqual(["asked", "handKept", "inner", "itself", "later", "mayEnter", "outer", "put", "run", "shown", "some", "table"].map(id))
      expect(theorem("kept_is_read")).toMatchObject({ callers: [], reads: [id("kept")] })
      expect(theorem("kept_is_read").assumptions).toContain(CALLERS_ID)
      expect(theorem("through_outer").reads).toEqual([])
      expect(report.declarations.find((d) => d.id === id("fromKept"))!.assumptions).not.toContain(CALLERS_ID)
    })

    it("the printed report says both", () => {
      expect(printed).toMatch(/HidProofs\.through_outer: PROVEN · for every `u : HidProofs\.User` · rests on .* · every caller of inner, mayEnter, outer passes values of the declared types · about a function never compared with Node/)
      expect(printed).toContain("verify: assumed of 20 declarations (c:callers): every caller passes values of the declared types; TypeScript does not check this at run time (plain JavaScript, a cast, JSON). No list from a caller has an empty place: `[3, , 2]` is not the same as `[3, undefined, 2]`, and none has a member of its own in place of a built-in one, such as a `map`. No value contains itself: a ring of linked objects, or a child that holds its parent, is not covered, and a statement that a call ends depends on this\n")
      expect(printed).toMatch(/HidProofs\.kept_is_read: PROVEN · .*rests on .*c:callers.* · no wrong value changes kept( · |\n)/)
      expect(printed).toMatch(/verify: a wrong value could also change 3 constants that hold an object \(kept, shown, table\)\. It could come through \d+ declarations, and every theorem .*: .*\bput, run\b.*\n/)
    })

    it("a report whose callers do not agree with its declarations is refused", () => {
      const changed = (change: (r: Document) => void): string => {
        const r = structuredClone(report)
        change(r)
        return validateReport(r).join("\n")
      }
      const callers = (r: Document): Entry => r.assumptions.find((a) => a.id === CALLERS_ID)!
      expect(changed((r) => void r.theorems.find((t) => t.name === "HidProofs.through_outer")!.callers.pop())).toMatch(/callers: .*its statement reaches/)
      expect(changed((r) => void callers(r).inputs!.pop())).toMatch(/inputs: not the declarations of the entry/)
      expect(changed((r) => void (callers(r).inputs![0] = { decl: id("Gate.closed"), takes: [] }))).toMatch(/takes nothing/)
      expect(changed((r) => void (r.assumptions.find((a) => a.id === "a:realm.1")!.inputs = [{ decl: "x", takes: ["y"] }]))).toMatch(/not for an entry of kind realm/)
      expect(changed((r) => void callers(r).state!.constants.shift())).toMatch(/reads: .*its statement reaches \[\]/)
      expect(changed((r) => void callers(r).state!.constants.push(id("add")))).toMatch(/state: .*#add is no constant of the report/)
      expect(changed((r) => void callers(r).state!.through.push("v:a.ts#x"))).toMatch(/state: v:a\.ts#x is no declaration of the report/)
      expect(changed((r) => void (callers(r).state!.through = callers(r).state!.through.filter((x) => x !== id("put"))))).toMatch(/state: .*#put is refused and is not named/)
      expect(changed((r) => void (callers(r).state!.through = []))).toMatch(/state: not the constants with what leads to them/)
      expect(changed((r) => void delete callers(r).state)).toMatch(/state: not the constants with what leads to them/)
      expect(changed((r) => void (r.theorems.find((t) => t.name === "HidProofs.kept_is_read")!.reads = []))).toMatch(/reads: \[\], and its statement reaches/)
      expect(changed((r) => void r.theorems.find((t) => t.name === "HidProofs.kept_is_read")!.assumptions.splice(0))).toMatch(/c:callers does not agree with its callers/)
      expect(changed((r) => void delete callers(r).inputs)).toMatch(/inputs: not the declarations of the entry/)
      expect(changed((r) => void r.declarations.find((d) => d.id === id("inner"))!.assumptions.splice(0))).toMatch(/c:callers does not agree with the register/)
    })
  })

  describe("a statement", () => {
    it.each(Object.entries(ROWS))("%s", (name, row) => {
      const t = theorem(name)
      expect(t.hides.map((h) => [h.what.replace(/\s+/g, " "), h.in]), t.statement).toEqual(row.hides)
      const line = printed.split("\n").filter((l) => l.startsWith(`verify: the printed statement of HidProofs.${name} does not show: `))
      expect(line).toHaveLength(row.hides.length === 0 ? 0 : 1)
      if (row.hides.length === 0) return expect(t.full).toBeNull()
      expect(line[0]).toContain(` does not show: ${row.hides.map(([w, i]) => (i === null ? w : `${w} (in ${i})`)).join("; ")}. What it means depends on that; in full it is: ∀ `.slice(0, -2))
    })
  })

  // Each kind of hidden part at each place: the place adds nothing, and hides nothing of what is in it.
  describe.each(Object.entries(PLACES))("the place %s", (place, [, within]) => {
    it.each(Object.entries(KINDS))("a hidden part of the kind %s", (kind, [, hides]) => {
      const t = theorem(`s_${place}_${kind}`)
      expect(t.hides.map((h) => h.what.replace(/\s+/g, " ")), t.statement).toEqual(hides === null ? [] : [hides])
      if (within !== undefined) expect(t.hides.every((h) => h.in === `HidProofs.${within}_${kind}`)).toBe(true)
    })
  })

  it("a character that is not seen, or that changes the direction of the text, stands as its code", () => {
    expect(theorem("a_turned_text").statement).toContain(String.raw`"a\u{202e}b\u{a0}c\u{fff9}".length`)
  })

  describe("the comparison with Node", () => {
    it("a project has no DRT report: each row of a function or a constant says so", () => {
      expect(report.declarations.find((d) => d.id === id("add"))!.node).toEqual({ compared: "never", by: null, reason: "the project has no DRT report" })
      expect(report.declarations.find((d) => d.id === "t:access.ts#User")!.node).toBeNull()
      expect(printed).toMatch(/v:access\.ts#add: .* · never compared with Node: the project has no DRT report · assumptions /)
    })

    it("a row says whether Node ran it, only a caller, or neither, and why", () => {
      const rows = ["f", "g", "h", "k", "n", "old"].map((x) => ({ id: `v:${x === "old" ? "b" : "a"}.ts#${x}`, kind: x === "k" ? "constant" : "function" }))
      const doc = { functions: [{ key: "v:a.ts#f" }, { key: "v:a.ts#n" }], notRun: [{ key: "v:a.ts#g", reason: "not exported" }, { key: "v:a.ts#h", reason: "no oracle: a Date" }] }
      const of = (d: unknown) => comparisonsOf(rows, new Map([["v:a.ts#f", "v:a.ts#f"], ["v:a.ts#g", "v:a.ts#f"]]), { report: "pr.json", doc: d }, (x) => x.startsWith("v:b.ts"), new Map(judged))
      const judged: [string, Judgement][] = [["v:a.ts#n", { level: "untested", reason: "no case ran" }]]
      const texts = (d: unknown): string[] => [...of(d).values()].map(comparisonText)
      expect(texts(doc)).toEqual([
        "",
        " · compared with Node only through f",
        " · never compared with Node: no oracle: a Date",
        " · never compared with Node: a constant: only a function that reads it is run",
        " · never compared with Node: no case ran",
        " · never compared with Node: pr.json is of another text of b.ts",
      ])
      expect(of(doc).get("v:a.ts#g")).toEqual({ compared: "through", by: "v:a.ts#f", reason: "not exported" })
      judged.push(["v:a.ts#g", { level: "REFUTED", witness: { source: "drt", kind: "ok/ok", input: [{ int: "3" }], replay: "ts-lean drt" } }])
      expect(texts(doc)[1]).toBe(' · REFUTED BY NODE: ok/ok on [{"int":"3"}] (ts-lean drt)')
      expect(texts(null)[2]).toBe(" · never compared with Node: pr.json cannot be read")
      expect(texts({ functions: [], notRun: [] })[2]).toBe(" · never compared with Node: pr.json does not name it")
    })

    it("a record of a comparison that does not say so is refused", () => {
      const f = { kind: "function", translation: { status: "translated" } }
      const problems = (node: unknown, d: object = f): number => comparisonProblems("d", { ...d, node }).length
      const itself = { compared: "itself", by: null, reason: null }
      expect([itself, { compared: "through", by: "v:a.ts#f", reason: "r" }, { compared: "never", by: null, reason: "r" }].map((n) => problems(n))).toEqual([0, 0, 0])
      expect([null, {}, { ...itself, reason: "r" }, { ...itself, by: "f" }, { compared: "through", by: null, reason: "r" }, { compared: "through", by: "f", reason: null }, { compared: "never", by: null, reason: null }, { compared: "never", by: "f", reason: "r" }, { ...itself, compared: "often" }].map((n) => problems(n))).toEqual([1, 1, 1, 1, 1, 1, 1, 1, 1])
      expect([problems(null, { ...f, kind: "type" }), problems(itself, { ...f, kind: "type" }), problems(itself, { ...f, translation: { status: "refused" } })]).toEqual([0, 1, 1])
    })
  })
})

describe("what whoever has a value supplies later (T-P6-469)", () => {
  const num: TsirType = { k: "num" }
  const unknown = { k: "opaque", origin: { k: "lib", name: "unknown" } } as TsirType
  const fn = (param: TsirType, result: TsirType = num): TsirType => ({ k: "fn", params: [param], result, throws: null })
  const LATER = "the arguments of the functions it gives back"
  const ref = (name: string): TsirType => ({ k: "ref", decl: `t:a.ts#${name}` }) as TsirType
  const types = [
    { k: "record", id: "t:a.ts#Loop", name: "Loop", exact: true, fields: [{ name: "next", type: ref("Loop"), optional: false }] },
    { k: "record", id: "t:a.ts#Call", name: "Call", exact: true, fields: [{ name: "f", type: fn(num), optional: false }] },
    { k: "union", id: "t:a.ts#Either", name: "Either", tagField: "_tag", variants: [{ tag: "x", record: "t:a.ts#Call" }] },
    { k: "typeofUnion", id: "t:a.ts#Kinds", name: "Kinds", members: [{ k: "str" }, ref("Call")] },
    { k: "alias", id: "t:a.ts#Named", name: "Named", target: fn(num) },
    { k: "enum", id: "t:a.ts#Enum", name: "Enum", members: ["a"] },
  ]
  const takes = (result: TsirType): readonly string[] =>
    callerInputs([{ path: "a.ts", types, functions: [{ id: "v:a.ts#f", name: "f", params: [], result }], constants: [], externals: [], assumptions: [] } as unknown as TsirModule], new Set(), () => [], []).inputs.flatMap((x) => x.takes)
  const effect = (services: TsirType, answer: TsirType = num): TsirType => ({ k: "lib", model: "pkg:effect/Effect#Effect", args: [answer, { k: "str" }, services] }) as TsirType
  const never = { k: "lib", model: "lib:ts/never#type", args: [] } as unknown as TsirType

  it.each<[string, TsirType, boolean]>([
    ["a number", num, false],
    ["a literal", { k: "lit", value: "a" }, false],
    ["a text that may be absent", { k: "option", some: { k: "str" }, none: "undef" }, false],
    ["an enum", ref("Enum"), false],
    ["a union of primitives", ref("Plain"), false],
    ["a union that names itself", ref("Round"), false],
    ["a union with a record", ref("Kinds"), true],
    ["a tagged union", ref("Either"), true],
    ["a record", ref("Call"), true],
    ["a list", { k: "array", elem: num, readonly: true }, true],
    ["a list that may be absent", { k: "option", some: { k: "array", elem: num, readonly: true }, none: "null" }, true],
    ["a name for a function", ref("Named"), true],
  ])("a constant that is %s can be changed: %s", (_, type, can) => {
    const more = [
      { k: "typeofUnion", id: "t:a.ts#Plain", name: "Plain", members: [{ k: "str" }, num] },
      { k: "typeofUnion", id: "t:a.ts#Round", name: "Round", members: [num, ref("Round")] },
    ]
    const program = { path: "a.ts", types: [...types, ...more], functions: [{ id: "v:a.ts#f", name: "f", params: [{ name: "x", type: num }], result: num }], constants: [{ id: "v:a.ts#before", type }, { id: "v:a.ts#K", type }], externals: [], assumptions: [] }
    // `f` takes a number: only what it reaches makes it one that a change can come through.
    const of = (reached: readonly string[], refused: readonly string[] = []) => callerInputs([program as unknown as TsirModule], new Set(), () => reached, refused).state
    // A function in a constant is given values too.
    const own = Object.hasOwn(type, "decl") && type.k === "ref" && !["Enum", "Plain", "Round"].some((name) => type.decl.endsWith(name)) ? ["v:a.ts#K", "v:a.ts#before"] : []
    const constants = ["v:a.ts#K", "v:a.ts#before"]
    expect(of(["v:a.ts#K"])).toEqual(can ? { constants, through: [...own, "v:a.ts#f"] } : { constants: [], through: [] })
    expect(of([])).toEqual(own.length > 0 ? { constants, through: own } : { constants: [], through: [] })
    expect(of([], ["v:a.ts#g", "v:a.ts#top-level@3"])).toEqual(can ? { constants, through: [...own, "v:a.ts#g"] } : { constants: [], through: [] })
  })

  it("a type that mentions the next level twice is read once at each level, and not along each path (T-P6-672)", () => {
    let asked = 0
    const leaf = { get k() { asked += 1; return "num" } } as unknown as TsirType
    const nested = (of: (type: TsirType) => TsirType): TsirType => Array.from({ length: 24 }).reduce<TsirType>((type) => of(type), leaf)
    for (const of of [(t: TsirType) => effect(never, { k: "tuple", elems: [t, t], readonly: true }), (t: TsirType) => ({ k: "lib", model: "pkg:effect/Result#Result", args: [t, t] }) as TsirType]) {
      asked = 0
      expect(takes(nested(of))).toEqual([])
      expect(asked).toBeLessThan(100)
    }
    // What is behind them is found.
    expect(takes({ k: "tuple", elems: [nested((t) => ({ k: "tuple", elems: [t, t], readonly: true })), fn(num)], readonly: true })).toEqual([LATER])
  })

  it("an `unknown` is named beside a number, and in a constant; no change comes through it alone (T-P6-764)", () => {
    const both: TsirType = { k: "fn", params: [unknown, num], result: num, throws: null }
    expect(takes(both)).toEqual([LATER, `${LATER} (${LISTS_ONLY})`])
    const K = "v:a.ts#K"
    const program = (result: TsirType, given: TsirType) =>
      callerInputs([{ path: "a.ts", types, functions: [{ id: "v:a.ts#f", name: "f", params: [{ name: "x", type: unknown }], result }], constants: [{ id: K, type: given, exported: false }], externals: [], assumptions: [] } as unknown as TsirModule], new Set(), () => [], [])
    // `f` gives back a function of a number: a wrong one can come in by it.
    expect(program(fn(num), ref("Loop")).state.through).toEqual(["v:a.ts#f"])
    expect(program(num, ref("Call")).state.through).toEqual([K])
    const lists = program(num, fn(unknown))
    expect(lists.inputs).toContainEqual({ decl: K, takes: [`${LATER} (${LISTS_ONLY})`] })
    expect(lists.state.through).toEqual([])
  })

  it("a change can come through a function that takes a number and gives back a function (T-P6-560)", () => {
    const program = (result: TsirType) => ({ path: "a.ts", types, functions: [{ id: "v:a.ts#f", name: "f", params: [{ name: "x", type: num }], result }], constants: [{ id: "v:a.ts#K", type: ref("Loop") }], externals: [], assumptions: [] }) as unknown as TsirModule
    const through = (result: TsirType) => callerInputs([program(result)], new Set(), () => [], []).state.through
    expect(through(fn(ref("Loop")))).toEqual(["v:a.ts#f"])
    expect(through(num)).toEqual([])
  })

  it.each<[string, TsirType, readonly string[]]>([
    ["a number", num, []],
    ["a function", fn(num), [LATER]],
    ["a function of an unknown", fn(unknown), [`${LATER} (${LISTS_ONLY})`]],
    ["a function that gives back one", fn(unknown, fn(num)), [LATER, `${LATER} (${LISTS_ONLY})`]],
    ["in a list", { k: "array", elem: fn(num), readonly: true }, [LATER]],
    ["in a set", { k: "set", elem: fn(num) }, [LATER]],
    ["in a tuple", { k: "tuple", elems: [num, fn(num)], readonly: true }, [LATER]],
    ["one that may be absent", { k: "option", some: fn(num), none: "undef" }, [LATER]],
    ["a value of a Map", { k: "map", key: num, value: fn(num) }, [LATER]],
    ["a key of a Map", { k: "map", key: fn(num), value: num }, [LATER]],
    ["in a record", ref("Call"), [LATER]],
    ["in a union", ref("Either"), [LATER]],
    ["in a union of kinds", ref("Kinds"), [LATER]],
    ["under a name", ref("Named"), [LATER]],
    ["an enum", ref("Enum"), []],
    ["a record of itself", ref("Loop"), []],
    ["the services of an Effect", effect(ref("Call")), ["service f"]],
    ["the answer of an Effect", effect(never, fn(num)), [LATER]],
    ["an Effect without services", effect(never), []],
  ])("%s", (_name, type, expected) => {
    expect(takes(type)).toEqual(expected)
  })
})
