// The one function of the module that invents names, so they are numbered from 1: the locals have the spelling of the name
// made from the field `0`, which must be another one (T-P6-247).
const captured = (t: { readonly 0: string | undefined }): string => {
  const _0_some_1 = "b"
  const _0_some_2 = "c"
  const _0_some_3 = "d"
  return t[0] !== undefined ? _0_some_1 + _0_some_2 + _0_some_3 + t[0] : _0_some_1
}
export const runsCaptured = (): readonly string[] => [captured({ 0: "a" }), captured({ 0: undefined })]
