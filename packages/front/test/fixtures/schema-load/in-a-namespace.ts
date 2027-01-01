// T-P6-802: a constant that no row stands for. Node does not take the syntax without a build.
import * as S from "effect/Schema"
const boom = (): string => { throw new Error("boom") }
namespace Held { export const title = boom() }
export const x = S.String.annotate({ title: Held.title })
