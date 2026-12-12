// T-P5-09 (the JSON adapter, `TsLean.Json.parse`): `JSON.parse` as a verified trust boundary, the shapes business code
// uses to read a settings or payload text. A parsed value is admitted through verified narrowing guards (`typeof`,
// `Array.isArray`, `=== null`, `Object.keys`) on its `unknown` result, or through the ASSUMED cast `JSON.parse(s) as T`
// (a located `cast` assumption), which the model checks by decoding the parsed value at `T`. A text that is not JSON
// throws a `SyntaxError`; every export catches it (the DRT keeps a JavaScript `Error` apart from every model value). The
// DRT gate runs every export in Node against the Lean corpus; `SAMPLE_TEXTS` puts JSON texts in its literal pool.

/** JSON texts of the shapes below (and a few that are not JSON), for the DRT's literal pool. */
export const SAMPLE_TEXTS: readonly string[] = [
  "3",
  "-0",
  "1e2",
  "2.5",
  "9007199254740993",
  "null",
  "true",
  "\"text\"",
  "[]",
  "[1,2,3]",
  "[\"a\",\"b\"]",
  "[\"a\",1]",
  "{}",
  "{\"retries\":3,\"label\":\"x\"}",
  "{\"label\":\"y\",\"retries\":1,\"verbose\":true,\"extra\":null}",
  "{\"retries\":\"3\",\"label\":\"x\"}",
  "{\"retries\":1,\"label\":\"a\",\"retries\":2}",
  "{\"b\":1,\"a\":2,\"1\":0}",
  "{\"score\":null}",
  "{\"score\":7}",
  " [ 1 , { } ] ",
  "{\"retries\":3,",
  "[1,]",
]

/** A settings record read from a text by the ASSUMED cast. */
export interface Settings {
  readonly retries: number
  readonly label: string
  readonly verbose?: boolean
}

/** The retry count of a text that holds a number: `-2` when it holds another value, `-1` when it is not JSON. */
export const retryCount = (text: string): number => {
  try {
    const value: unknown = JSON.parse(text)
    return typeof value === "number" ? value : -2
  } catch {
    return -1
  }
}

/** Whether a text holds a JSON object (not `null`, not an array). */
export const isObjectText = (text: string): boolean => {
  try {
    const value: unknown = JSON.parse(text)
    return typeof value === "object" && value !== null && !Array.isArray(value)
  } catch {
    return false
  }
}

/** The number of elements of an array text or of keys of an object text: `-1` for another value, `-2` when not JSON. */
export const entryCount = (text: string): number => {
  try {
    const value: unknown = JSON.parse(text)
    if (Array.isArray(value)) return value.length
    if (typeof value === "object" && value !== null) return Object.keys(value).length
    return -1
  } catch {
    return -2
  }
}

/** The retries of a settings text, through the ASSUMED cast: `-1` when the text is not JSON. */
export const settingsRetries = (text: string): number => {
  try {
    const settings = JSON.parse(text) as Settings
    return settings.retries
  } catch {
    return -1
  }
}

/** The label of a settings text, marked when it is verbose. */
export const settingsLabel = (text: string): string => {
  try {
    const settings = JSON.parse(text) as Settings
    return settings.verbose === true ? `${settings.label}!` : settings.label
  } catch {
    return ""
  }
}

/** The number of tags of a text that holds a list of strings. */
export const tagCount = (text: string): number => {
  try {
    return (JSON.parse(text) as readonly string[]).length
  } catch {
    return -1
  }
}

/** A score that may be `null` in the text: `0` then. */
export const scoreOf = (text: string): number => {
  try {
    const parsed = JSON.parse(text) as { readonly score: number | null }
    return parsed.score ?? 0
  } catch {
    return -1
  }
}
