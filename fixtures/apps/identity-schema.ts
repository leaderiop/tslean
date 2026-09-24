import * as Schema from "effect/Schema"

/**
 * §93 pilot (CCR-EL-080) — a SUPPORTING module, not checked on its own:
 * qadi's own `Identity.ts` idiom (`SubjectIdSchema`/`ResourceIdSchema`), a
 * string-shaped schema const imported by name into ANOTHER module rather
 * than referenced through a call. See cross-module-tagged-error.ts, which
 * imports `SubjectIdSchema` from here.
 */
export const SubjectIdSchema = Schema.String.pipe(Schema.brand("SubjectId"))
