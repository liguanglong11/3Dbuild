export class DesignCoreError extends Error {
  constructor(code, message, details = null, hint = null) {
    super(message)
    this.name = 'DesignCoreError'
    this.code = code
    this.details = details
    this.hint = hint
  }
}

export function codeOf(e) {
  return e && typeof e === 'object' && typeof e.code === 'string' ? e.code : null
}
