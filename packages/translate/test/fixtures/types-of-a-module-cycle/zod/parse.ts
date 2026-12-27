import type { Issue } from "./errors.ts"
export interface Ctx { readonly issues: readonly Issue[]; readonly parent: Ctx | undefined }
export const add = (c: Ctx, i: Issue): Ctx => ({ issues: [...c.issues, i], parent: c })
export const size = (c: Ctx): number => c.issues.length + (c.parent === undefined ? 0 : size(c.parent))
