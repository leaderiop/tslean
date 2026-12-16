// T-P6-47: an anonymous class (a default export) has no name to key a record
// by: it is not one of the classes the record mapping keys, in any module.
export default class {
  readonly v!: number
}
