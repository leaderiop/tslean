// The type mapper's entry module (T-P0-80): the mapper lives in `./types/*.ts`, split from this file along the seams
// features extend; every importer keeps importing these names from here.
export { collectedType, createTypeMapContext, declarations, declarationSpan, declarationDiagnostics, isOfAnotherModule, refusedTypes, unionsWithVariant, recordClassOf, registerDeclaration, checkpointTypeMap, rollbackTypeMap, mapTypeDetached, withDetachedMapper } from "./types/context.ts"
export type { CheckerType, TypeMapContext, ConditionalInstantiation, TypeMapCheckpoint, RecordClassMembers, DetachedMapper } from "./types/context.ts"
export { typeCodeText, ANY_ORIGIN_TEXT, anyOrigin } from "./types/codes.ts"
export type { TypeDiagnosticCode, AnyOrigin } from "./types/codes.ts"
export { registerAnonymousRecord, checkerTextIsExact, checkerImage, exactStringLiteralOf, exactPropertyName, typeArgumentsOf } from "./types/naming.ts"
export { mapType } from "./types/map-type.ts"
export { restListOf } from "./types/structural.ts"
export type { GenericInstance } from "./types/structural.ts"
export { collectTypeDecls } from "./types/collect.ts"
export { recordClassShape, topLevelOf, programClassOf, isRecordClassRefusal, isErrorClassShape } from "./types/classes.ts"
export type { RecordClassRefusal, RecordClassMethod, RecordClassField, RecordClassBase, RecordClassShape, ErrorClassShape, ClassShapeEnv } from "./types/classes.ts"
