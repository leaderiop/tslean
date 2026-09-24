/**
 * §93 pilot — INV-PILOT-016 (CCR-EL-066): the first slice of "generic type
 * machinery" (E012, 65 refused real-qadi declarations) — narrowly scoped
 * to the STRING-SHAPED cases, which need no real generics/monomorphization
 * at all, just recognizing two qadi-idiomatic erasure shapes:
 *
 * `type Y = typeof X.Type` widens to `String` when `X` (a same-module
 * `const`) is demonstrably a string-shaped Effect `Schema` — either
 * `Schema.Literals([...string literals...])` directly (Policy.ts's
 * `Combining`/`RuleEffect`/`FieldStrategy`/`HistoryScope` idiom), or a
 * `Schema.String`-rooted builder chain reached directly OR through ONE
 * same-module helper call (Policy.ts's own `segmentBrand` idiom:
 * `const segmentBrand = (tag) => Schema.String.check(...).pipe(Schema.brand(tag))`,
 * then `export const RoleName = segmentBrand("RoleName")`).
 *
 * `type Y = string & Brand.Brand<Tag>` widens to `String` directly —
 * qadi's own nominal-typing idiom (Identity.ts's `SubjectId`/`ResourceId`).
 * A brand is TypeScript-only nominal typing: `Brand.nominal`'s own
 * "decode" does no runtime validation at all, and where a REAL pattern
 * check exists (`Schema.brand`'s decode-boundary constraint, which the
 * `segmentBrand` case above also has), the dialect doesn't model DECODE
 * validation for any String field, branded or not — this isn't a new gap,
 * it's the same thing every other extracted String field already accepts.
 *
 * Both are ERASURES, not real generics — this fixture exists to prove the
 * mechanism, not to claim the harder cases (`Schema.Struct`/`Schema.Union`
 * -backed `typeof X.Type`, or actually-parametric functions like
 * `Permission<TResource, TAction>`) are in scope. Those remain refused.
 */
import * as Brand from "effect/Brand"
import * as Schema from "effect/Schema"

const Combining = Schema.Literals(["FirstApplicable", "DenyOverrides", "PermitOverrides"])
export type Combining = typeof Combining.Type

const segmentBrand = (tag: string) => Schema.String.check(Schema.isPattern(/^[a-z]+$/)).pipe(Schema.brand(tag))

export const RoleName = segmentBrand("RoleName")
export type RoleName = typeof RoleName.Type

export type SubjectId = string & Brand.Brand<"SubjectId">

export const describeRole = (role: RoleName, subject: SubjectId): string => `${subject} has role ${role}`
