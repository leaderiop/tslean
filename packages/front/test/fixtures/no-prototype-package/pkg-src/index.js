export const parse = (text) => {
  const out = Object.create(null)
  const [key, value] = text.split("=")
  out[key] = value ?? ""
  return out
}
export const parseAny = parse
export const count = (text) => text.length
export const defaults = Object.create(null)
export const asked = (f) => f(parse("a=1"))
