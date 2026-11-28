/** A store was asked for something that does not exist (or is not visible to the org). */
export class StoreNotFoundError extends Error {
  readonly code = 'not_found' as const;
  constructor(message: string) {
    super(message);
    this.name = 'StoreNotFoundError';
  }
}

/** A store write conflicts with what is already stored (for example a second plan for a run). */
export class StoreConflictError extends Error {
  readonly code = 'conflict' as const;
  constructor(message: string, options?: ErrorOptions) {
    super(message, options);
    this.name = 'StoreConflictError';
  }
}
