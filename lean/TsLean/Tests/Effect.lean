import TsLean

/-!
Tests for `TsLean.Lib.Effect` (T-P5-03a; EL-COMP-011): the carrier's failure
channels, every combinator row of the spec's §4, service ports (§5), recursion
through `partial_fixpoint`, and a facade proof over an Effect program.
-/

namespace TsLean.Tests.Effect

open TsLean TsLean.Lib.Effect Std.Do

/-- The error union of the tests: two tagged variants (`Data.TaggedError`). -/
inductive AppError where
  | notFound (id : Nat)
  | invalid (msg : String)
  deriving DecidableEq, Repr

/-- Tag discrimination for `catchTag "NotFound"`. -/
def notFoundTag : AppError → Option Nat
  | .notFound id => some id
  | _ => none

/-- A services record with one port (`Context.Service`, EL-COMP-011 §5). -/
structure Ports where
  limit : Nat
  bump : Nat → Nat

abbrev Eff (A : Type) := EffM Ports AppError A

/-- Observers: success value, typed failure, defect flag, model failure. -/
def okOf (x : JsResult (EffFault E) A) : Option A :=
  match run x with | some (.ok a) => some a | _ => none

def failOf (x : JsResult (EffFault E) A) : Option E :=
  match run x with | some (.error (.thrown (.fail e))) => some e | _ => none

def isDie (x : JsResult (EffFault E) A) : Bool :=
  match run x with | some (.error (.thrown (.die _))) => true | _ => false

def isModel (x : JsResult (EffFault E) A) : Bool :=
  match run x with | some (.error (.model _)) => true | _ => false

def isDiverge (x : JsResult (EffFault E) A) : Bool := (run x).isNone

def ports : Ports := { limit := 5, bump := (· + 10) }

-- Constructors -------------------------------------------------------------

#guard okOf ((succeed 3 : Eff Nat) ports) = some 3
#guard failOf ((throwEffect (.invalid "x") : Eff Nat) ports) = some (.invalid "x")
#guard failOf ((fail (.notFound 1) : Eff Nat) ports) = some (.notFound 1)
#guard isDie ((die (.bool true) : Eff Nat) ports)
#guard isModel ((outOfModel .unsupported : Eff Nat) ports)
#guard okOf ((sync (fun p => p.limit + 1) : Eff Nat) ports) = some 6
#guard okOf ((service Ports.limit : Eff Nat) ports) = some 5

-- Typed failures and defects are distinct channels (EL-COMP-011 §2).
#guard failOf ((die (.bool true) : Eff Nat) ports) = none
#guard !(isDie ((throwEffect (.invalid "x") : Eff Nat) ports))

-- A closed effect (`R = Unit`) is the plain carrier (§2).
#guard okOf ((succeed 7 : EffM Unit Empty Nat) ()) = some 7

-- map / flatMap (§4) ---------------------------------------------------------

#guard okOf ((mapM (· + 1) (succeed 2) : Eff Nat) ports) = some 3
#guard failOf ((mapM (· + 1) (throwEffect (.notFound 9)) : Eff Nat) ports) = some (.notFound 9)
#guard okOf ((flatMapM (fun n => succeed (n * 2)) (succeed 4) : Eff Nat) ports) = some 8
-- The continuation never runs after a typed failure or a defect.
#guard failOf ((flatMapM (fun (_ : Nat) => die (.bool false)) (throwEffect (.notFound 2) : Eff Nat) : Eff Nat) ports)
  = some (.notFound 2)
#guard isDie ((flatMapM (fun (_ : Nat) => throwEffect (.notFound 2)) (die (.bool false) : Eff Nat) : Eff Nat) ports)

-- catchTag (§4) ---------------------------------------------------------------

-- The tagged variant runs the handler.
#guard okOf ((catchTag notFoundTag (fun id => succeed (id + 100)) (throwEffect (.notFound 4)) : Eff Nat) ports)
  = some 104
-- Any other typed failure re-raises unchanged.
#guard failOf ((catchTag notFoundTag (fun id => succeed id) (throwEffect (.invalid "no")) : Eff Nat) ports)
  = some (.invalid "no")
-- Defects propagate untouched.
#guard isDie ((catchTag notFoundTag (fun id => succeed id) (die (.bool true)) : Eff Nat) ports)
-- The handler may itself fail.
#guard failOf ((catchTag notFoundTag (fun _ => throwEffect (.invalid "h")) (throwEffect (.notFound 1)) : Eff Nat) ports)
  = some (.invalid "h")
-- Success passes through.
#guard okOf ((catchTag notFoundTag (fun id => succeed id) (succeed 5) : Eff Nat) ports) = some 5

-- orElse (§4) -----------------------------------------------------------------

#guard okOf ((orElse (throwEffect (.invalid "a") : Eff Nat) (succeed 9) : Eff Nat) ports) = some 9
#guard okOf ((orElse (succeed 1 : Eff Nat) (succeed 9) : Eff Nat) ports) = some 1
#guard isDie ((orElse (die (.bool true) : Eff Nat) (succeed 9) : Eff Nat) ports)
-- `snd` may change the error type.
#guard failOf ((orElse (throwEffect (.invalid "a") : Eff Nat) (throwEffect 7) : EffM Ports Nat Nat) ports) = some 7

-- either / option (§4) --------------------------------------------------------

#guard okOf ((either (succeed 3 : Eff Nat) : EffM Ports Empty (Either AppError Nat)) ports) = some (.right 3)
#guard okOf ((either (throwEffect (.notFound 3) : Eff Nat) : EffM Ports Empty (Either AppError Nat)) ports)
  = some (.left (.notFound 3))
#guard isDie ((either (die (.bool true) : Eff Nat) : EffM Ports Empty (Either AppError Nat)) ports)
#guard okOf ((option (succeed 3 : Eff Nat) : EffM Ports Empty (Option Nat)) ports) = some (some 3)
#guard okOf ((option (throwEffect (.notFound 3) : Eff Nat) : EffM Ports Empty (Option Nat)) ports)
  = some none
#guard isDie ((option (die (.bool true) : Eff Nat) : EffM Ports Empty (Option Nat)) ports)

-- Model failures and divergence propagate through every catch ----------------

#guard isModel ((catchTag notFoundTag (fun id => succeed id) (outOfModel .unsafeNumber) : Eff Nat) ports)
#guard isModel ((orElse (outOfModel .unsafeNumber : Eff Nat) (succeed 1) : Eff Nat) ports)
#guard isDiverge ((orElse (fun _ => ExceptT.mk none : Eff Nat) (succeed 1) : Eff Nat) ports)

-- Effect.gen: a `do` block over the carrier (§3) --------------------------------

/-- `Effect.gen(function* () { const l = yield* limit; if (l < n) yield*
Effect.fail(...); return bump(n) })`. -/
def guarded (n : Nat) : Eff Nat := do
  let l ← service Ports.limit
  let f ← service Ports.bump
  if n < l then throwEffect (.invalid "below limit")
  else succeed (f n)

#guard failOf (guarded 2 ports) = some (.invalid "below limit")
#guard okOf (guarded 7 ports) = some 17
-- Proofs quantify over `R`: another services record, another answer (§5).
#guard okOf (guarded 7 { limit := 0, bump := (· * 2) }) = some 14

-- partial_fixpoint recursion through the combinators (monotonicity lemmas) -----

/-- Recursion through `catchTag`: retry a countdown after each `notFound`. -/
def retry (n : Nat) : Eff Nat :=
  catchTag notFoundTag
    (fun _ => if n = 0 then succeed 0 else retry (n - 1))
    (if n % 2 = 0 then throwEffect (.notFound n) else succeed n)
partial_fixpoint

#guard okOf (retry 4 ports) = some 3
#guard okOf (retry 3 ports) = some 3

/-- Recursion through `flatMapM`, `orElse`, `either` and `option`. -/
def walk (n : Nat) : EffM Ports AppError Nat :=
  if n = 0 then succeed 0 else
  orElse (flatMapM (fun k => succeed (k + 1)) (walk (n - 1))) (succeed 99)
partial_fixpoint

#guard okOf (walk 3 ports) = some 3

def eitherRec (n : Nat) : EffM Ports Empty (Either AppError Nat) :=
  if n = 0 then succeed (.left (.notFound 0))
  else either (flatMapM (fun _ => throwEffect (.invalid "e"))
    (option (eitherRec (n - 1)) : EffM Ports AppError (Option (Either AppError Nat))))
partial_fixpoint

#guard okOf (eitherRec 2 ports) = some (.left (.invalid "e"))

def mapRec (n : Nat) : Eff Nat :=
  if n = 0 then succeed 0 else mapM (· + 1) (mapRec (n - 1))
partial_fixpoint

#guard okOf (mapRec 4 ports) = some 4

-- Facade proofs ----------------------------------------------------------------

/-- `guarded` never fails and returns `bump n` when `n` is at least the limit,
proved with `tsl_vcgen` over the `EffM` combinators. -/
theorem guarded_spec (n : Nat) :
    ⦃fun r => ⌜r.limit ≤ n⌝⦄ guarded n ⦃⇓ v r => ⌜v = r.bump n⌝⦄ := by
  unfold guarded
  tsl_vcgen
  case vc1 => exfalso; omega   -- the failing branch contradicts the precondition
  tsl_finish

/-- Equational reasoning: a typed failure caught by `orElse` behaves as the
fallback, for every services record. -/
example (e : AppError) (r : Ports) :
    ((orElse (throwEffect e) (succeed 9) : Eff Nat) r) = pure 9 := by
  simp

/-- `catchTag` with a non-matching tag is the identity on runs. -/
example (r : Ports) (h : AppError → Eff Nat) (ea : Eff Nat) :
    run (catchTag (fun _ : AppError => (none : Option Nat)) (fun _ => h (.invalid "")) ea r) =
      run (ea r) := catchTag_never _ ea r

/-- `either` cannot fail with a typed failure. -/
example (ea : Eff Nat) (r : Ports) (e : Empty) :
    run ((either ea : EffM Ports Empty (Either AppError Nat)) r) ≠
      some (.error (.thrown (.fail e))) := either_no_typed_failure ea r e

end TsLean.Tests.Effect
