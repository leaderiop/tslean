// T-P6-802: the loading of this file always throws, so its schema is never there.
import { Schema } from "effect"
export const never = Schema.String
throw new ReferenceError("always")
