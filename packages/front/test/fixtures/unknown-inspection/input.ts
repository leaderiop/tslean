export const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value)

export const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null

export const lengthOf = (value: unknown): number | undefined => {
  if (Array.isArray(value)) return value.length;
  if (typeof value === "string") return value.length;
  return undefined;
};

export const containsValue = (value: unknown, needle: unknown): boolean => {
  if (Array.isArray(value)) return value.includes(needle);
  if (typeof value === "string" && typeof needle === "string") return value.includes(needle);
  return false;
};

const isPlainRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value)

const getByPathAt = (current: unknown, parts: ReadonlyArray<string>, i: number): unknown | undefined => {
  if (i >= parts.length) return current
  if (isPlainRecord(current)) {
    if (typeof current === "object" && current !== null && !Array.isArray(current)) {
      const part = parts[i]!
      if (!Object.hasOwn(current, part)) return undefined
      return getByPathAt(current[part], parts, i + 1)
    }
    return undefined
  }
  return undefined
}

export const getByPath = (input: unknown, path: string): unknown | undefined =>
  path === "" ? input : getByPathAt(input, path.split("."), 0)

const exceedsJsonDepthRec = (value: unknown, maxDepth: number, depth: number): boolean => {
  if (depth > maxDepth) return true
  if (Array.isArray(value)) return value.some((c) => exceedsJsonDepthRec(c, maxDepth, depth + 1))
  if (typeof value === "object" && value !== null && !Array.isArray(value)) {
    return Object.values(value).some((v) => exceedsJsonDepthRec(v, maxDepth, depth + 1))
  }
  return false
}

export const exceedsJsonDepth = (root: unknown, maxDepth: number): boolean => exceedsJsonDepthRec(root, maxDepth, 0)

export interface Tagged {
  readonly _tag: string
  readonly params?: unknown
}

export const withParams = (name: string, params?: unknown): Tagged => ({
  _tag: name,
  ...(params === undefined ? {} : { params }),
})
