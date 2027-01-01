// T-P6-802: the loading of this file always throws, so its schema is never there.
import * as S from "effect/Schema"
export const never = S.String
throw new ReferenceError("always")
