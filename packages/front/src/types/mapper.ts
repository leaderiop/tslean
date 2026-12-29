import { collectTypeDecls } from "./collect.ts"
import { newTypeMapContext, type TypeMapContext, type TypeMapper } from "./context.ts"
import { mapCheckerType } from "./map-type.ts"

/** The functions every {@link TypeMapContext} hands down. The one place that knows them both: a module of the mapper asks its context and
 * does not import this file. */
const MAPPER: TypeMapper = { map: mapCheckerType, collect: collectTypeDecls }

/** A context for the types of one file, with empty caches. */
export const createTypeMapContext = (input: Parameters<typeof newTypeMapContext>[0]): TypeMapContext => newTypeMapContext(input, MAPPER)
