import Std.Tactic.Do
import TsLean.Spec
import TsLean.Result
import TsLean.Value

/-!
`TsLean.Lib.Effect` — the Lean meaning of the supported Effect surface
(T-P5-03a; EL-COMP-011, ADR-EL-016). Effect is a *library adapter*: this module
lives beside the core, never inside it, and the core (`TsLean.Result` and the
`TsLean.Spec` facade) is used unchanged.

**Carrier** (EL-COMP-011 §2). `EffM R E A := R → JsResult (EffFault E) A`:
a reader over the `JsResult` carrier, so the verification facade
(`tsl_vcgen`, `@[tsl_spec]`) applies without a new proof mode.

* `R` is the services record (one field per `Context.Service` port).
* `EffFault.fail e` is a **typed failure** (`Effect.fail`), a value of the
  error union `E`; only the combinators of §4 observe it.
* `EffFault.die d` is a **defect** (untyped throw / `Schema.Defect` payload):
  observable, never caught by any combinator of this module (v0).
* `JsFault.model _` (out-of-model failures, `outOfModel`) is the core's own
  channel and also propagates through every combinator.

The two `EffFault` constructors are deliberately distinct: no combinator
turns a defect into a typed failure or back.

**Recursion.** `EffM R E` carries the `Lean.Order` instances of the
`ReaderT`-over-`JsResult` stack (`CCPO`, `MonoBind`), and every combinator has
a `@[partial_fixpoint_monotone]` lemma, so translated recursive Effect
functions can be defined with `partial_fixpoint` (ADR-EL-007/009) even when
the recursion passes through `catchTag`, `orElse`, `either` or `option`.
-/

open Std.Do

namespace TsLean.Lib.Effect

/-! ## The failure channel -/

/-- The failure channel of an `EffM` (EL-COMP-011 §2). `fail` is the typed
failure of `Effect.fail` (a value of the mapped error union `E`); `die` is a
defect carrying the untyped thrown value (`Schema.Defect`-annotated payloads
flow here, never into `E`). -/
inductive EffFault (E : Type) where
  | fail (error : E)
  | die (defect : TslValue)
  deriving Repr

/-- The result of `Effect.either` (EL-COMP-011 §4): a typed failure embedded
as `left`, success as `right`. -/
inductive Either (E A : Type) where
  | left (error : E)
  | right (value : A)
  deriving Repr, DecidableEq

/-! ## The carrier -/

/-- `Effect<A, E, R>` (EL-COMP-011 §2): a function from the services record
to a `JsResult` carrying a typed failure or a defect. `Effect<A>` (one type
argument) is `E = Empty`. -/
def EffM (R E A : Type) : Type := R → JsResult (EffFault E) A

/-- The postshape of `EffM`: the services record as a state argument, then
the `JsFault` exception channel, then divergence. -/
abbrev EffPost (R E : Type) : PostShape :=
  .arg R (.except (JsFault (EffFault E)) (.except PUnit .pure))

instance : Monad (EffM R E) :=
  inferInstanceAs (Monad (ReaderT R (JsResult (EffFault E))))

instance : LawfulMonad (EffM R E) :=
  inferInstanceAs (LawfulMonad (ReaderT R (JsResult (EffFault E))))

instance : WP (EffM R E) (EffPost R E) :=
  inferInstanceAs (WP (ReaderT R (JsResult (EffFault E))) (EffPost R E))

instance : WPMonad (EffM R E) (EffPost R E) :=
  inferInstanceAs (WPMonad (ReaderT R (JsResult (EffFault E))) (EffPost R E))

instance (α : Type) : Lean.Order.PartialOrder (EffM R E α) :=
  inferInstanceAs (Lean.Order.PartialOrder (ReaderT R (JsResult (EffFault E)) α))

instance (α : Type) : Lean.Order.CCPO (EffM R E α) :=
  inferInstanceAs (Lean.Order.CCPO (ReaderT R (JsResult (EffFault E)) α))

instance : Lean.Order.MonoBind (EffM R E) :=
  inferInstanceAs (Lean.Order.MonoBind (ReaderT R (JsResult (EffFault E))))

/-- An `EffM` with no computation yet: the divergent computation, so that
`EffM` is inhabited for opaque translated externals. -/
instance : Inhabited (EffM R E A) := ⟨fun _ => default⟩

/-! ## Constructors -/

/-- JS `Effect.succeed(a)`: the pure lift (EL-COMP-011 §4). -/
def succeed (a : A) : EffM R E A := fun _ => pure a

/-- JS `Effect.fail(e)`: a typed failure; `e` flows to the `E` channel
(EL-COMP-011 §4). It is `JsFault.thrown (EffFault.fail e)`, never a defect. -/
def throwEffect (e : E) : EffM R E A := fun _ => throwJs (.fail e)

/-- Spelling of `throwEffect` matching the JS name `Effect.fail`. -/
abbrev fail (e : E) : EffM R E A := throwEffect e

/-- A defect (untyped throw, `Schema.Defect` payload; EL-COMP-011 §2). Not a
combinator row of the supported surface: it is the model of the defect channel
the surface's out-of-model rows classify into, and the way tests and proofs
build defects. -/
def die (defect : TslValue) : EffM R E A := fun _ => throwJs (.die defect)

/-- Stop because execution left the verified model (`TsLean.failModel`),
lifted into `EffM`. Propagates through every combinator. -/
def outOfModel (error : ModelError) : EffM R E A := fun _ => failModel error

/-- JS `Effect.sync(f)`: a pure computation lifted into `EffM`
(EL-COMP-011 §4). `f` is a verified pure function of the services record;
effects inside `f` are refused before this point, so it cannot fail. -/
def sync (f : R → A) : EffM R E A := fun r => pure (f r)

/-- Read a service port (EL-COMP-011 §3, §5): `yield* port.op(args)` reads the
`R` field named by the port. `proj` is the field accessor. -/
def service (proj : R → S) : EffM R E S := fun r => pure (proj r)

/-- Embed an already-computed `JsResult` (the "computation" half of
EL-COMP-011 §4's `lift`) into `EffM`, ignoring the services record. -/
def ofJs (c : JsResult (EffFault E) A) : EffM R E A := fun _ => c

/-- Run a JavaScript computation inside an effect (T-P5-03b; EL-COMP-011 §2): a
JavaScript exception it raises becomes a **defect** (`EffFault.die`), never a
typed failure; a model failure stays a model failure, and success and
divergence are unchanged. The translator routes every call that can throw
inside an `Effect.gen` body or a row's callback through it. -/
def liftJs (c : JsResult TslValue A) : JsResult (EffFault E) A :=
  ExceptT.mk <| c.run.bind fun result =>
    match result with
    | .ok a => some (.ok a)
    | .error (.thrown v) => some (.error (.thrown (.die v)))
    | .error (.model m) => some (.error (.model m))

/-- Embed an effect into wider channels (T-P5-03b; EL-COMP-011 §4 "Composition
widens the channels"): the services record is projected by `π : R → R1` and
a typed failure is re-tagged by the union injection `ι : E1 → E`. Defects,
model failures, success and divergence are unchanged. -/
def embed (π : R → R1) (ι : E1 → E) (ea : EffM R1 E1 A) : EffM R E A :=
  fun r => ExceptT.mk <| (ea (π r)).run.bind fun result =>
    match result with
    | .ok a => some (.ok a)
    | .error (.thrown (.fail e)) => some (.error (.thrown (.fail (ι e))))
    | .error (.thrown (.die d)) => some (.error (.thrown (.die d)))
    | .error (.model m) => some (.error (.model m))

/-! ## Combinators -/

/-- JS `Effect.map(ea, f)`: functor map (EL-COMP-011 §4). -/
def mapM (f : A → B) (ea : EffM R E A) : EffM R E B :=
  fun r => (ea r) >>= fun a => pure (f a)

/-- JS `Effect.flatMap(ea, f)`: monadic bind (EL-COMP-011 §4; the JavaScript
spelling is data-first, the Lean arguments keep the model's order). A typed
failure or defect of `ea` short-circuits. -/
def flatMapM (f : A → EffM R E B) (ea : EffM R E A) : EffM R E B :=
  fun r => (ea r) >>= fun a => f a r

/-- Catch a *typed failure* of `ea` with the handler `h`; success values,
defects, model failures and divergence propagate unchanged. The shared core
of `catchTag`, `orElse`, `either` and `option` (EL-COMP-011 §4). The error
type may change (`E → E'`): the handler decides what the typed failure
becomes. -/
def catchFail (ea : EffM R E A) (h : E → EffM R E' A) : EffM R E' A :=
  fun r => ExceptT.mk <| (ea r).run.bind fun result =>
    match result with
    | .ok a => some (.ok a)
    | .error (.thrown (.fail e)) => (h e r).run
    | .error (.thrown (.die d)) => some (.error (.thrown (.die d)))
    | .error (.model m) => some (.error (.model m))

/-- JS `Effect.catchTag(ea, "Tag", handler)` (EL-COMP-011 §4). `sel` is the tag
discrimination of the mapped error union: it returns the tagged variant's
payload when the failure carries the tag. The tagged variant runs `handler`;
every other typed failure is re-raised; defects propagate untouched.

The result keeps the error type `E`: JS narrows `E` by the caught tag
(`Exclude<E, …>`), the Lean model conservatively keeps the wider union, which
is sound (a wider error type only adds unreachable variants). -/
def catchTag (sel : E → Option T) (handler : T → EffM R E A)
    (ea : EffM R E A) : EffM R E A :=
  catchFail ea fun e =>
    match sel e with
    | some t => handler t
    | none => throwEffect e

/-- JS `Effect.catch(fst, () => snd)`, the *orElse* row (EL-COMP-011 §4;
`Effect.orElse` is not an export of the pinned version): a typed failure of
`fst` runs `snd`; a defect propagates. -/
def orElse (fst : EffM R E A) (snd : EffM R E' A) : EffM R E' A :=
  catchFail fst fun _ => snd

/-- JS `Effect.result(ea)`, the *either* row (EL-COMP-011 §4; `Effect.either`
is not an export of the pinned version): a typed failure becomes
`Either.left`, success `Either.right`; defects propagate. The result cannot
fail with a typed failure (`either_no_typed_failure`). -/
def either (ea : EffM R E A) : EffM R E' (Either E A) :=
  catchFail (mapM Either.right ea) fun e => succeed (Either.left e)

/-- JS `Effect.option(ea)` (EL-COMP-011 §4): a typed failure becomes `none`,
success `some a`; defects propagate. -/
def option (ea : EffM R E A) : EffM R E' (Option A) :=
  catchFail (mapM some ea) fun _ => succeed none

/-! ## Distinctness of the failure channels -/

/-- Typed failures and defects are distinct (EL-COMP-011 §2). -/
theorem EffFault.fail_ne_die (e : E) (d : TslValue) :
    (EffFault.fail e : EffFault E) ≠ EffFault.die d := nofun

/-- `fail` is injective: the typed error is recovered exactly. -/
theorem EffFault.fail_inj {e₁ e₂ : E} (h : (EffFault.fail e₁ : EffFault E) = .fail e₂) :
    e₁ = e₂ := by
  cases h; rfl

/-- The runs of a typed failure and of a defect differ, for every services
record: the channels do not collapse in the carrier. -/
theorem run_throwEffect_ne_die (e : E) (d : TslValue) (r : R) :
    run ((throwEffect e : EffM R E A) r) ≠ run ((die d : EffM R E A) r) := by
  intro h
  simp only [throwEffect, die, run_throwJs, Option.some.injEq, Except.error.injEq,
    JsFault.thrown.injEq] at h
  exact EffFault.fail_ne_die e d h

/-! ## Application equations (definitional) -/

@[simp] theorem succeed_apply (a : A) (r : R) :
    (succeed a : EffM R E A) r = pure a := rfl

@[simp] theorem throwEffect_apply (e : E) (r : R) :
    (throwEffect e : EffM R E A) r = throwJs (.fail e) := rfl

@[simp] theorem die_apply (d : TslValue) (r : R) :
    (die d : EffM R E A) r = throwJs (.die d) := rfl

@[simp] theorem outOfModel_apply (m : ModelError) (r : R) :
    (outOfModel m : EffM R E A) r = failModel m := rfl

@[simp] theorem sync_apply (f : R → A) (r : R) :
    (sync f : EffM R E A) r = pure (f r) := rfl

@[simp] theorem service_apply (proj : R → S) (r : R) :
    (service proj : EffM R E S) r = pure (proj r) := rfl

@[simp] theorem ofJs_apply (c : JsResult (EffFault E) A) (r : R) :
    (ofJs c : EffM R E A) r = c := rfl

/-- Bind in the carrier threads the same services record through both
sides. -/
@[simp] theorem bind_apply (ea : EffM R E A) (f : A → EffM R E B) (r : R) :
    (ea >>= f) r = (ea r >>= fun a => f a r) := rfl

@[simp] theorem pure_apply (a : A) (r : R) :
    (pure a : EffM R E A) r = pure a := rfl

/-- `Effect<_, _, Unit>` (a closed function, EL-COMP-011 §2) is the plain
`JsResult` carrier after applying the unit record. -/
theorem closed_eq (ea : EffM Unit E A) (r : Unit) :
    ea r = ea () := by cases r; rfl

/-! ## Run equations for the constructors -/

@[simp] theorem run_succeed (a : A) (r : R) :
    run ((succeed a : EffM R E A) r) = some (.ok a) := rfl

@[simp] theorem run_throwEffect (e : E) (r : R) :
    run ((throwEffect e : EffM R E A) r) = some (.error (.thrown (.fail e))) := rfl

@[simp] theorem run_die (d : TslValue) (r : R) :
    run ((die d : EffM R E A) r) = some (.error (.thrown (.die d))) := rfl

@[simp] theorem run_outOfModel (m : ModelError) (r : R) :
    run ((outOfModel m : EffM R E A) r) = some (.error (.model m)) := rfl

@[simp] theorem run_sync (f : R → A) (r : R) :
    run ((sync f : EffM R E A) r) = some (.ok (f r)) := rfl

@[simp] theorem run_service (proj : R → S) (r : R) :
    run ((service proj : EffM R E S) r) = some (.ok (proj r)) := rfl

/-- `Effect.sync` is `Effect.succeed` of the applied function. -/
theorem sync_eq_bind_service (f : R → A) :
    (sync f : EffM R E A) = (service id >>= fun r => succeed (f r)) := rfl

/-! ## `mapM` and `flatMapM` -/

theorem mapM_eq_map (f : A → B) (ea : EffM R E A) : mapM f ea = f <$> ea := by
  funext r
  simp [mapM, Functor.map, bind_pure_comp]
  rfl

theorem flatMapM_eq_bind (f : A → EffM R E B) (ea : EffM R E A) :
    flatMapM f ea = ea >>= f := rfl

@[simp] theorem mapM_succeed (f : A → B) (a : A) :
    (mapM f (succeed a : EffM R E A) : EffM R E B) = succeed (f a) := rfl

@[simp] theorem flatMapM_succeed (f : A → EffM R E B) (a : A) :
    flatMapM f (succeed a : EffM R E A) = f a := by
  funext r; rfl

/-- A typed failure short-circuits `map`. -/
@[simp] theorem mapM_throwEffect (f : A → B) (e : E) :
    (mapM f (throwEffect e : EffM R E A) : EffM R E B) = throwEffect e := rfl

/-- A typed failure short-circuits `flatMap`: the continuation never runs. -/
@[simp] theorem flatMapM_throwEffect (f : A → EffM R E B) (e : E) :
    flatMapM f (throwEffect e : EffM R E A) = throwEffect e := rfl

/-- A defect short-circuits `map`. -/
@[simp] theorem mapM_die (f : A → B) (d : TslValue) :
    (mapM f (die d : EffM R E A) : EffM R E B) = die d := rfl

/-- A defect short-circuits `flatMap`. -/
@[simp] theorem flatMapM_die (f : A → EffM R E B) (d : TslValue) :
    flatMapM f (die d : EffM R E A) = die d := rfl

/-- Model failures short-circuit `flatMap` too. -/
@[simp] theorem flatMapM_outOfModel (f : A → EffM R E B) (m : ModelError) :
    flatMapM f (outOfModel m : EffM R E A) = outOfModel m := rfl

/-- `flatMap` is associative (the monad law, in the Effect data-last
spelling). -/
theorem flatMapM_assoc (f : A → EffM R E B) (g : B → EffM R E C)
    (ea : EffM R E A) :
    flatMapM g (flatMapM f ea) = flatMapM (fun a => flatMapM g (f a)) ea := by
  simp only [flatMapM_eq_bind]
  exact bind_assoc ea f g

/-- `map` fuses. -/
theorem mapM_mapM (f : A → B) (g : B → C) (ea : EffM R E A) :
    mapM g (mapM f ea) = mapM (fun a => g (f a)) ea := by
  simp only [mapM_eq_map]
  exact (comp_map f g ea).symm

/-! ## The translator's lift and embedding (T-P5-03b) -/

@[simp] theorem liftJs_pure (a : A) :
    (liftJs (pure a : JsResult TslValue A) : JsResult (EffFault E) A) = pure a := rfl

/-- A JavaScript exception inside an effect is a defect, never a typed
failure (EL-COMP-011 §2). -/
@[simp] theorem liftJs_throwJs (v : TslValue) :
    (liftJs (throwJs v : JsResult TslValue A) : JsResult (EffFault E) A) = throwJs (.die v) := rfl

@[simp] theorem liftJs_failModel (m : ModelError) :
    (liftJs (failModel m : JsResult TslValue A) : JsResult (EffFault E) A) = failModel m := rfl

@[simp] theorem embed_succeed (π : R → R1) (ι : E1 → E) (a : A) :
    embed π ι (succeed a : EffM R1 E1 A) = (succeed a : EffM R E A) := rfl

/-- A typed failure is re-tagged by the injection, and stays a typed failure. -/
@[simp] theorem embed_throwEffect (π : R → R1) (ι : E1 → E) (e : E1) :
    embed π ι (throwEffect e : EffM R1 E1 A) = (throwEffect (ι e) : EffM R E A) := rfl

/-- A defect passes the embedding unchanged. -/
@[simp] theorem embed_die (π : R → R1) (ι : E1 → E) (d : TslValue) :
    embed π ι (die d : EffM R1 E1 A) = (die d : EffM R E A) := rfl

@[simp] theorem embed_outOfModel (π : R → R1) (ι : E1 → E) (m : ModelError) :
    embed π ι (outOfModel m : EffM R1 E1 A) = (outOfModel m : EffM R E A) := rfl

/-- Reading a port through the embedding reads the projected record. -/
@[simp] theorem embed_service (π : R → R1) (ι : E1 → E) (proj : R1 → S) :
    embed π ι (service proj : EffM R1 E1 S) = (service (fun r => proj (π r)) : EffM R E S) := rfl

/-! ## `catchFail` and the tagged/fallback rows -/

@[simp] theorem catchFail_succeed (a : A) (h : E → EffM R E' A) :
    catchFail (succeed a : EffM R E A) h = succeed a := rfl

@[simp] theorem catchFail_throwEffect (e : E) (h : E → EffM R E' A) :
    catchFail (throwEffect e : EffM R E A) h = h e := by
  funext r
  show ExceptT.mk ((h e r).run) = h e r
  rfl

/-- Defects are not caught. -/
@[simp] theorem catchFail_die (d : TslValue) (h : E → EffM R E' A) :
    catchFail (die d : EffM R E A) h = die d := rfl

/-- Model failures are not caught. -/
@[simp] theorem catchFail_outOfModel (m : ModelError) (h : E → EffM R E' A) :
    catchFail (outOfModel m : EffM R E A) h = outOfModel m := rfl

/-- Divergence of the protected computation is divergence of the catch. -/
theorem run_catchFail_none (ea : EffM R E A) (h : E → EffM R E' A) (r : R)
    (hdiv : run (ea r) = none) : run (catchFail ea h r) = none := by
  simp only [catchFail, run] at hdiv ⊢
  show (ea r).run.bind _ = none
  rw [hdiv]; rfl

@[simp] theorem catchTag_succeed (sel : E → Option T) (handler : T → EffM R E A)
    (a : A) : catchTag sel handler (succeed a : EffM R E A) = succeed a := rfl

/-- The failure carries the tag: the handler runs on the tagged payload. -/
theorem catchTag_throwEffect_match (sel : E → Option T) (handler : T → EffM R E A)
    (e : E) (t : T) (hsel : sel e = some t) :
    catchTag sel handler (throwEffect e : EffM R E A) = handler t := by
  simp [catchTag, hsel]

/-- Every other typed failure is re-raised, the same failure. -/
theorem catchTag_throwEffect_other (sel : E → Option T) (handler : T → EffM R E A)
    (e : E) (hsel : sel e = none) :
    catchTag sel handler (throwEffect e : EffM R E A) = throwEffect e := by
  simp [catchTag, hsel]

/-- Defects propagate untouched. -/
@[simp] theorem catchTag_die (sel : E → Option T) (handler : T → EffM R E A)
    (d : TslValue) :
    catchTag sel handler (die d : EffM R E A) = die d := rfl

@[simp] theorem catchTag_outOfModel (sel : E → Option T) (handler : T → EffM R E A)
    (m : ModelError) :
    catchTag sel handler (outOfModel m : EffM R E A) = outOfModel m := rfl

/-- `catchTag` with a selector that never matches is the identity (on the
runs), so an unmatched tag never changes behaviour. -/
theorem catchTag_never (handler : T → EffM R E A) (ea : EffM R E A) (r : R) :
    run (catchTag (fun _ => none) handler ea r) = run (ea r) := by
  simp only [catchTag, catchFail, run, throwEffect]
  show ((ea r).run.bind _) = (ea r).run
  cases h : (ea r).run with
  | none => rfl
  | some res =>
    cases res with
    | ok a => rfl
    | error f =>
      cases f with
      | thrown x => cases x <;> rfl
      | model m => rfl

@[simp] theorem orElse_succeed (a : A) (snd : EffM R E' A) :
    orElse (succeed a : EffM R E A) snd = succeed a := rfl

/-- A typed failure of `fst` runs `snd`. -/
@[simp] theorem orElse_throwEffect (e : E) (snd : EffM R E' A) :
    orElse (throwEffect e : EffM R E A) snd = snd := by
  simp [orElse]

/-- A defect of `fst` propagates; `snd` never runs. -/
@[simp] theorem orElse_die (d : TslValue) (snd : EffM R E' A) :
    orElse (die d : EffM R E A) snd = die d := rfl

@[simp] theorem orElse_outOfModel (m : ModelError) (snd : EffM R E' A) :
    orElse (outOfModel m : EffM R E A) snd = outOfModel m := rfl

@[simp] theorem either_succeed (a : A) :
    (either (succeed a : EffM R E A) : EffM R E' (Either E A)) =
      succeed (Either.right a) := rfl

/-- A typed failure becomes `Either.left`. -/
@[simp] theorem either_throwEffect (e : E) :
    (either (throwEffect e : EffM R E A) : EffM R E' (Either E A)) =
      succeed (Either.left e) := by
  simp [either, catchFail_throwEffect]

/-- A defect propagates through `either`. -/
@[simp] theorem either_die (d : TslValue) :
    (either (die d : EffM R E A) : EffM R E' (Either E A)) = die d := rfl

@[simp] theorem either_outOfModel (m : ModelError) :
    (either (outOfModel m : EffM R E A) : EffM R E' (Either E A)) = outOfModel m := rfl

@[simp] theorem option_succeed (a : A) :
    (option (succeed a : EffM R E A) : EffM R E' (Option A)) = succeed (some a) := rfl

/-- A typed failure is erased to `none`. -/
@[simp] theorem option_throwEffect (e : E) :
    (option (throwEffect e : EffM R E A) : EffM R E' (Option A)) = succeed none := by
  simp [option, catchFail_throwEffect]

/-- A defect propagates through `option`. -/
@[simp] theorem option_die (d : TslValue) :
    (option (die d : EffM R E A) : EffM R E' (Option A)) = die d := rfl

@[simp] theorem option_outOfModel (m : ModelError) :
    (option (outOfModel m : EffM R E A) : EffM R E' (Option A)) = outOfModel m := rfl

/-- `catchFail`'s result never fails with a typed failure unless the handler
does: with a handler that never raises a typed failure, neither does the
catch. The instance used by `either` and `option`. -/
theorem catchFail_no_typed_failure (ea : EffM R E A) (h : E → EffM R E' A) (r : R)
    (hh : ∀ e r', ∀ e', run (h e r') ≠ some (.error (.thrown (.fail e'))))
    (e' : E') : run (catchFail ea h r) ≠ some (.error (.thrown (.fail e'))) := by
  intro hrun
  simp only [catchFail, run] at hrun
  change (ea r).run.bind _ = _ at hrun
  cases hea : (ea r).run with
  | none => rw [hea] at hrun; cases hrun
  | some res =>
    rw [hea] at hrun
    cases res with
    | ok a => cases hrun
    | error f =>
      cases f with
      | thrown x =>
        cases x with
        | fail e => exact hh e r e' hrun
        | die d => cases hrun
      | model m => cases hrun

/-- `Effect.either` cannot fail with a typed failure (EL-COMP-011 §4): a
typed failure of `ea` is always embedded as `Either.left`. -/
theorem either_no_typed_failure (ea : EffM R E A) (r : R) (e' : E') :
    run ((either ea : EffM R E' (Either E A)) r) ≠ some (.error (.thrown (.fail e'))) := by
  apply catchFail_no_typed_failure
  intro e r' e' h
  simp at h

/-- `Effect.option` cannot fail with a typed failure (EL-COMP-011 §4). -/
theorem option_no_typed_failure (ea : EffM R E A) (r : R) (e' : E') :
    run ((option ea : EffM R E' (Option A)) r) ≠ some (.error (.thrown (.fail e'))) := by
  apply catchFail_no_typed_failure
  intro e r' e' h
  simp at h

/-! ## Monotonicity for `partial_fixpoint`

`EffM R E α` is ordered pointwise over the flat order of `JsResult`
(`none` = divergence is the bottom). Every combinator is monotone in every
computation argument, so recursion may pass through it. -/

section monotonicity

open Lean.Order

/-- Flat-order unfolding: `x ⊑ y` on `JsResult` iff `x` diverges or the runs
agree. -/
theorem rel_run {x y : JsResult ε α} (h : PartialOrder.rel x y) :
    x.run = none ∨ x.run = y.run := by
  change FlatOrder.rel (b := (none : Option (Except (JsFault ε) α)))
    (FlatOrder.mk _ x.run) (FlatOrder.mk _ y.run) at h
  cases h with
  | bot => exact .inl rfl
  | refl => exact .inr rfl

/-- Converse of `rel_run`. -/
theorem rel_of_run {x y : JsResult ε α} (h : x.run = none ∨ x.run = y.run) :
    PartialOrder.rel x y := by
  change FlatOrder.rel (b := (none : Option (Except (JsFault ε) α)))
    (FlatOrder.mk _ x.run) (FlatOrder.mk _ y.run)
  rcases h with h | h
  · rw [h]; exact .bot
  · rw [h]; exact .refl

/-- `catchFail` is monotone in the protected computation. -/
theorem catchFail_mono_left {ea₁ ea₂ : EffM R E A} {h : E → EffM R E' A}
    (hle : PartialOrder.rel ea₁ ea₂) :
    PartialOrder.rel (catchFail ea₁ h) (catchFail ea₂ h) := by
  intro r
  apply rel_of_run
  rcases rel_run (hle r) with hd | he
  · left
    show (ea₁ r).run.bind _ = none
    rw [hd]; rfl
  · right
    show (ea₁ r).run.bind _ = (ea₂ r).run.bind _
    rw [he]

/-- `catchFail` is monotone in the handler. -/
theorem catchFail_mono_right {ea : EffM R E A} {h₁ h₂ : E → EffM R E' A}
    (hle : ∀ e, PartialOrder.rel (h₁ e) (h₂ e)) :
    PartialOrder.rel (catchFail ea h₁) (catchFail ea h₂) := by
  intro r
  apply rel_of_run
  show (ea r).run.bind _ = none ∨ (ea r).run.bind _ = (ea r).run.bind _
  cases hea : (ea r).run with
  | none => right; rfl
  | some res =>
    cases res with
    | ok a => right; rfl
    | error f =>
      cases f with
      | thrown x =>
        cases x with
        | fail e => exact rel_run (hle e r)
        | die d => right; rfl
      | model m => right; rfl

@[partial_fixpoint_monotone]
theorem monotone_catchFail {γ : Sort w} [PartialOrder γ]
    (f : γ → EffM R E A) (g : γ → E → EffM R E' A)
    (hf : monotone f) (hg : monotone g) :
    monotone (fun x => catchFail (f x) (g x)) := by
  intro x₁ x₂ hx
  apply PartialOrder.rel_trans
  · exact catchFail_mono_left (hf _ _ hx)
  · exact catchFail_mono_right (fun e => monotone_apply e _ hg _ _ hx)

@[partial_fixpoint_monotone]
theorem monotone_flatMapM {γ : Sort w} [PartialOrder γ]
    (f : γ → A → EffM R E B) (ea : γ → EffM R E A)
    (hf : monotone f) (hea : monotone ea) :
    monotone (fun x => flatMapM (f x) (ea x)) :=
  monotone_bind (EffM R E) ea f hea hf

@[partial_fixpoint_monotone]
theorem monotone_mapM {γ : Sort w} [PartialOrder γ]
    (f : A → B) (ea : γ → EffM R E A) (hea : monotone ea) :
    monotone (fun x => mapM f (ea x)) :=
  monotone_bind (EffM R E) ea (fun _ a => succeed (f a)) hea (monotone_const fun a => succeed (f a))

@[partial_fixpoint_monotone]
theorem monotone_catchTag {γ : Sort w} [PartialOrder γ]
    (sel : E → Option T) (handler : γ → T → EffM R E A) (ea : γ → EffM R E A)
    (hh : monotone handler) (hea : monotone ea) :
    monotone (fun x => catchTag sel (handler x) (ea x)) := by
  refine monotone_catchFail ea
    (fun x e => match sel e with
      | some t => handler x t
      | none => throwEffect e) hea ?_
  intro x₁ x₂ hx e
  dsimp only
  split
  · exact monotone_apply _ _ hh _ _ hx
  · apply PartialOrder.rel_refl

@[partial_fixpoint_monotone]
theorem monotone_orElse {γ : Sort w} [PartialOrder γ]
    (fst : γ → EffM R E A) (snd : γ → EffM R E' A)
    (hfst : monotone fst) (hsnd : monotone snd) :
    monotone (fun x => orElse (fst x) (snd x)) :=
  monotone_catchFail fst (fun x _ => snd x) hfst (fun _ _ hx _ => hsnd _ _ hx)

@[partial_fixpoint_monotone]
theorem monotone_either {γ : Sort w} [PartialOrder γ]
    (ea : γ → EffM R E A) (hea : monotone ea) :
    monotone (fun x => (either (ea x) : EffM R E' (Either E A))) :=
  monotone_catchFail (fun x => mapM Either.right (ea x))
    (fun _ e => succeed (Either.left e)) (monotone_mapM _ ea hea) (monotone_const fun e => succeed (Either.left e))

@[partial_fixpoint_monotone]
theorem monotone_option {γ : Sort w} [PartialOrder γ]
    (ea : γ → EffM R E A) (hea : monotone ea) :
    monotone (fun x => (option (ea x) : EffM R E' (Option A))) :=
  monotone_catchFail (fun x => mapM some (ea x))
    (fun _ _ => succeed none) (monotone_mapM _ ea hea) (monotone_const fun _ => succeed none)

end monotonicity

/-! ## Spec lemmas for the verification facade

Hoare-triple rules in the shape `tsl_vcgen` consumes (registered with
`@[tsl_spec]`, ADR-EL-011): each is stated for an arbitrary postcondition
`Q`, exactly like Std.Do's `Spec.pure`/`Spec.bind`, so `mvcgen` can apply
them to `EffM` programs written with these combinators. The exception
components of `Q` (the `JsFault` channel and divergence) are the caller's:
a "no-fail" spec `⇓ r => …` makes them `False`, so proving it also proves
that no typed failure, defect or model failure occurs. -/

/-- Reading the services record. -/
theorem service_id_spec {Q : PostCond R (EffPost R E)} :
    ⦃fun r => Q.1 r r⦄ (service id : EffM R E R) ⦃Q⦄ := by
  have h : ⦃fun r => Q.1 r r⦄
      (MonadReaderOf.read : ReaderT R (JsResult (EffFault E)) R) ⦃Q⦄ := by
    apply Triple.iff.mpr
    rw [WP.read_ReaderT]
  exact h

/-- `Effect.succeed`. -/
@[tsl_spec] theorem succeed_spec {Q : PostCond A (EffPost R E)} (a : A) :
    ⦃Q.1 a⦄ (succeed a : EffM R E A) ⦃Q⦄ :=
  Triple.pure (m := EffM R E) a SPred.entails.rfl

/-- Reading a service port yields the field of the services record. -/
@[tsl_spec] theorem service_spec {Q : PostCond S (EffPost R E)} (proj : R → S) :
    ⦃fun r => Q.1 (proj r) r⦄ (service proj : EffM R E S) ⦃Q⦄ := by
  have h : (service proj : EffM R E S) = proj <$> (service id : EffM R E R) := rfl
  rw [h]
  exact Spec.map' (service_id_spec (Q := (fun a => Q.1 (proj a), Q.2)))

/-- `Effect.sync`. -/
@[tsl_spec] theorem sync_spec {Q : PostCond A (EffPost R E)} (f : R → A) :
    ⦃fun r => Q.1 (f r) r⦄ (sync f : EffM R E A) ⦃Q⦄ :=
  service_spec (E := E) f

/-- `Effect.fail`: the typed failure is handed to the postcondition's `JsFault` handler (a no-fail spec makes it `False`, so the branch is unreachable). -/
@[tsl_spec] theorem throwEffect_spec {Q : PostCond A (EffPost R E)} (e : E) :
    ⦃fun _ => Q.2.1 (JsFault.thrown (EffFault.fail e))⦄ (throwEffect e : EffM R E A) ⦃Q⦄ := by
  have h : Triple (m := ReaderT R (JsResult (EffFault E))) (ps := EffPost R E)
      (throw (JsFault.thrown (EffFault.fail e)) : ReaderT R (JsResult (EffFault E)) A)
      (fun _ => Q.2.1 (JsFault.thrown (EffFault.fail e))) Q := by
    apply Triple.iff.mpr
    simp [WP.throw_ReaderT]
  exact h

/-- A defect is handed to the postcondition's `JsFault` handler. -/
@[tsl_spec] theorem die_spec {Q : PostCond A (EffPost R E)} (d : TslValue) :
    ⦃fun _ => Q.2.1 (JsFault.thrown (EffFault.die d))⦄ (die d : EffM R E A) ⦃Q⦄ := by
  have h : Triple (m := ReaderT R (JsResult (EffFault E))) (ps := EffPost R E)
      (throw (JsFault.thrown (EffFault.die d)) : ReaderT R (JsResult (EffFault E)) A)
      (fun _ => Q.2.1 (JsFault.thrown (EffFault.die d))) Q := by
    apply Triple.iff.mpr
    simp [WP.throw_ReaderT]
  exact h

/-- A model failure is handed to the postcondition's `JsFault` handler. -/
@[tsl_spec] theorem outOfModel_spec {Q : PostCond A (EffPost R E)} (m : ModelError) :
    ⦃fun _ => Q.2.1 (JsFault.model m)⦄ (outOfModel m : EffM R E A) ⦃Q⦄ := by
  have h : Triple (m := ReaderT R (JsResult (EffFault E))) (ps := EffPost R E)
      (throw (JsFault.model m) : ReaderT R (JsResult (EffFault E)) A)
      (fun _ => Q.2.1 (JsFault.model m)) Q := by
    apply Triple.iff.mpr
    simp [WP.throw_ReaderT]
  exact h

/-- `Effect.flatMap`: the usual bind rule. -/
@[tsl_spec] theorem flatMapM_spec {P : Assertion (EffPost R E)}
    {Q : A → Assertion (EffPost R E)} {Q' : PostCond B (EffPost R E)}
    (f : A → EffM R E B) (ea : EffM R E A)
    (hx : ⦃P⦄ ea ⦃(Q, Q'.2)⦄) (hf : ∀ a, ⦃Q a⦄ f a ⦃Q'⦄) :
    ⦃P⦄ flatMapM f ea ⦃Q'⦄ :=
  Triple.bind (m := EffM R E) ea f hx hf

/-- `Effect.map`: the postcondition is pulled back along `f`. -/
@[tsl_spec] theorem mapM_spec {P : Assertion (EffPost R E)}
    {Q : PostCond B (EffPost R E)} (f : A → B) (ea : EffM R E A)
    (hx : ⦃P⦄ ea ⦃(fun a => Q.1 (f a), Q.2)⦄) :
    ⦃P⦄ mapM f ea ⦃Q⦄ := by
  rw [mapM_eq_map]
  exact Spec.map' hx

end TsLean.Lib.Effect
