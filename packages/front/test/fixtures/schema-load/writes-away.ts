// T-P6-802: a third file that writes the list of another.
import * as S from "effect/Schema"
import { away } from "./parts.ts"
away.unshift(S.optionalKey(S.Number))
