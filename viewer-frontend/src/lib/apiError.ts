import type { UnavailableReason } from '@sketchup-viewer/shared';

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly reason?: UnavailableReason;

  constructor(
    status: number,
    code: string,
    message: string,
    reason?: UnavailableReason,
  ) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.reason = reason;
  }
}
