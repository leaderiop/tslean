/**
 * §93 pilot (CCR-EL-077) — inline, ANONYMOUS `{ …fields }` object-literal
 * parameter types (SUB-R-185, E042), qadi's own `makeSubject(config:
 * {…})`/`role(config: {…})`/`decisionSinkRing(options: {…})` idiom: an
 * options-bag param typed inline rather than by a reference to a
 * separately-declared interface. `TypeLiteral` is never in `TYPE_KINDS`,
 * so the ordinary parameter-type lookup never found a type node for one
 * at all — every declaration using this idiom refused at E042
 * ("parameters require explicit types") even though one is plainly
 * present, just an unsupported KIND.
 *
 * Synthesizes an anonymous interface (`${PascalCase(fnName)}
 * ${PascalCase(paramName)}`, e.g. `MakeStampConfig`) from the inline
 * type's own fields, mapped via the SAME `propSignatureFields` a plain
 * interface's own members already use — a parameter typed this way is
 * indistinguishable, downstream, from one typed by an explicitly-declared
 * interface of the same shape: `stampLabel`'s `options?.label` reads
 * through the SAME `ctx.optionalReceivers` `?.`-narrowing mechanism
 * (SUB-R-129) an Option-of-named-interface param already uses.
 *
 * `makeStamp`/`stampLabel` are SYNTHETIC demos, not byte-faithful to a
 * specific real qadi function — the same honest disclosure CCR-EL-066/
 * 067/068's own fixtures make.
 */

export const makeStamp = (config: { readonly id: string; readonly count?: number }): string => config.id

export const stampLabel = (options?: { readonly label: string }): string => options?.label ?? "unlabeled"
