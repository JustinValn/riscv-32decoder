/** Raised when a machine-code input or instruction word cannot be decoded. */
export class DecodeError extends Error {
  /**
   * @param {string} code Error code from §5.1 of the spec, e.g. 'BAD_FORMAT'.
   * @param {string} message Text shown to the user verbatim.
   */
  constructor(code, message) {
    super(message);
    this.name = 'DecodeError';
    this.code = code;
  }
}

/** Raised when assembly text cannot be encoded. */
export class EncodeError extends Error {
  /**
   * @param {string} code Error code from §5.2 of the spec, e.g. 'IMM_RANGE'.
   * @param {string} message Text shown to the user verbatim.
   */
  constructor(code, message) {
    super(message);
    this.name = 'EncodeError';
    this.code = code;
  }
}
