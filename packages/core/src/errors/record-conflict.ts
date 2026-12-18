export class RecordConflictError extends Error {
  constructor() {
    super('Record version has changed or is required')
    this.name = 'RecordConflictError'
  }
}
