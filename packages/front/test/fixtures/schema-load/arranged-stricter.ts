// T-P6-806: effect 4.0.0-rc.117 makes each of these, and 4.1.2 throws: a length has to be finite, and the forms between two lengths are not there.
import { Function as Fn } from "effect"
import * as S from "effect/Schema"

const LIMIT = Infinity
const text = (most: number) => S.String.check(S.isMaxLength(most))

export const minLength = S.String.check(S.isMinLength(NaN))
export const maxLength = S.String.check(S.isMaxLength(Infinity))
export const maxLengthMinus = S.String.check(S.isMaxLength(-Infinity))
export const minSize = S.Any.check(S.isMinSize(Infinity))
export const maxSize = S.Any.check(S.isMaxSize(NaN))
export const minProperties = S.Any.check(S.isMinProperties(Infinity))
export const maxProperties = S.Any.check(S.isMaxProperties(Infinity))
export const ofConstant = S.String.check(S.isMaxLength(LIMIT))
export const ofNumber = S.String.check(S.isMaxLength(Number.POSITIVE_INFINITY))
export const ofProduct = S.String.check(S.isMaxLength(1e308 * 10))
export const ofFunction = text(Infinity)
export const ofPipe = S.String.check(Fn.pipe(1e308 * 10, S.isMaxLength))
export const ofSpread = S.String.check(S.isMaxLength(...([Infinity] as const)))
export const lengthBetween = S.Any.check(S.isLengthBetween(1, Infinity))
export const sizeBetween = S.Any.check(S.isSizeBetween(NaN, 2))
export const propertiesBetween = S.Any.check(S.isPropertiesLengthBetween(0, Infinity))
