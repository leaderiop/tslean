import { type Issue, count } from "./errors.ts"
import { type Ctx, add } from "./parse.ts"
import { depth } from "./types.ts"
export const run = (n: number): number => {
  const none: Ctx = { issues: [], parent: undefined }
  const one: Issue = { code: "type", at: n }
  return depth(add(none, one)) + count({ code: "union", errors: [one, { code: "union", errors: [one] }] })
}
