const STATUS = { not_connected: 401, reauthorize: 401, rate_limited: 429, hevy_unavailable: 502, bad_response: 502 };

/** An expected failure with a public code. The message is the code itself, so nothing upstream can leak. */
export class AppError extends Error {
  /** @param {string} code @param {number} [status] */
  constructor(code, status) {
    super(code);
    this.name = 'AppError';
    this.code = code;
    this.status = status ?? STATUS[code] ?? 500;
  }
}
