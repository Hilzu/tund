/**
 * Returns a submitted form field when it is a single string value, or
 * `undefined` when it is missing, a file upload, or a repeated field.
 */
export const formValue = (value: unknown): string | undefined =>
  typeof value === "string" ? value : undefined;
