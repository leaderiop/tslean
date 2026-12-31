// An untyped JavaScript parameter under checkJs: TS7006 (noImplicitAny) refuses the project, so no admitted project
// reaches the mapper with it; read through the untyped door, its `any` is named implicit.

export function untypedParam(x) {
  return 1
}
/** @returns {number} */
export function untypedLocal() {
  let y
  y = JSON.parse("1")
  return y
}
