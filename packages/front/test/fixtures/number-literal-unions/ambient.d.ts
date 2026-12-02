// T-P6-21: an ambient numeric enum the extractor does not collect (a declaration file): its members are number literal
// types flagged `enum`, which the refused-enum check of a union does not know, so only the enum test of
// `numberLiteralMember` keeps a union of them out of the number model.
declare enum Remote {
  A = 0,
  B = 1,
  C = 2,
}
