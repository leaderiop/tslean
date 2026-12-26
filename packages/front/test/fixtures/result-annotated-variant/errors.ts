import { Data } from "effect"
export class Gone extends Data.TaggedError("Gone")<{ readonly id: number }> {}
export class Late extends Data.TaggedError("Late")<{ readonly by: number }> {}
