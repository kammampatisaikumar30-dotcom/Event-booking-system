export class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

const invalid = (message: string) => new HttpError(400, message);

export function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw invalid('Send a JSON object.');
  return value as Record<string, unknown>;
}

export function string(value: unknown, label: string, maximum: number): string {
  if (typeof value !== 'string' || !value.trim() || value.trim().length > maximum) {
    throw invalid(label + ' must contain 1 to ' + maximum + ' characters.');
  }
  return value.trim();
}

export function integer(value: unknown, label: string, minimum: number, maximum: number): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < minimum || value > maximum) {
    throw invalid(label + ' must be a whole number from ' + minimum + ' to ' + maximum + '.');
  }
  return value;
}

export function emailAddress(value: unknown): string {
  const email = string(value, 'Email', 254).toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw invalid('Enter a valid email address.');
  return email;
}

export function dateTime(value: unknown, label: string): string {
  const format = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,3})?)?(?:Z|[+-]\d{2}:\d{2})$/;
  if (typeof value !== 'string' || !format.test(value) || value.startsWith('0000') || !Number.isFinite(Date.parse(value))) {
    throw invalid(label + ' must be a valid date and time with a timezone.');
  }
  const calendarDate = new Date(value.slice(0, 10) + 'T00:00:00Z').toISOString().slice(0, 10);
  if (calendarDate !== value.slice(0, 10) || Number(value.slice(11, 13)) > 23) {
    throw invalid(label + ' must be a valid date and time with a timezone.');
  }
  return new Date(value).toISOString();
}

export function resourceId(value: unknown): string {
  if (typeof value !== 'string' || !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value)) {
    throw new HttpError(404, 'This record could not be found.');
  }
  return value;
}
