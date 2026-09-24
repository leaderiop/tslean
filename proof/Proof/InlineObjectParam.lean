/-!
# InlineObjectParam — INV-PILOT-025 (CCR-EL-077, SUB-R-185)

Inline, ANONYMOUS `{ …fields }` object-literal parameter types (E042),
qadi's own `makeSubject(config: {…})`/`role(config: {…})`/
`decisionSinkRing(options: {…})` idiom. `TypeLiteral` is never in
`TYPE_KINDS`, so the ordinary parameter-type lookup never found a type
node for one at all — every declaration using this idiom refused at E042
even though one is plainly present, just an unsupported KIND.

Synthesizes an anonymous interface from the inline type's own fields — a
parameter typed this way is indistinguishable, downstream, from one typed
by an explicitly-declared interface of the same shape: `stampLabel`'s
`options?.label` reads through the SAME `?.`-narrowing mechanism
(SUB-R-129) an Option-of-named-interface param already uses.

`makeStamp`/`stampLabel` are SYNTHETIC demos, not byte-faithful to a
specific real qadi function. Nothing here is recursive, so every proof is
plain `rfl`.
-/

open EL.InlineObjectParam

theorem makeStamp_reads_id (config : MakeStampConfig) : makeStamp config = config.id := rfl

theorem makeStamp_concrete : makeStamp (MakeStampConfig.mk "s1" none) = "s1" := rfl

theorem stampLabel_some (label : String) :
    stampLabel (some (StampLabelOptions.mk label)) = label := rfl

theorem stampLabel_none : stampLabel none = "unlabeled" := rfl
