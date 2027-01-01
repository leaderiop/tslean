// T-P6-802
import * as S from "effect/Schema"
const parts: { inner: { a: S.Top } } = { inner: { a: S.String } }
parts.inner.a = S.suspend(() => S.String)
export const x = (parts.inner.a as S.String).check(S.isMinLength(1))
export const seven = (): number => 7
