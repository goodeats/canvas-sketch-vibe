/** A store lookup or write failure with the HTTP status the routes should use. */
export class StoreError extends Error {
  readonly status: 400 | 404 | 409;

  constructor(message: string, status: 400 | 404 | 409 = 404) {
    super(message);
    this.name = 'StoreError';
    this.status = status;
  }
}
