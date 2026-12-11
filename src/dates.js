export function dayBound(day, end = false) {
  if (!day) return '';
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(day);
  if (!match) return '';
  const [, year, month, date] = match;
  const bound = end
    ? new Date(Number(year), Number(month) - 1, Number(date), 23, 59, 59, 999)
    : new Date(Number(year), Number(month) - 1, Number(date), 0, 0, 0, 0);
  return bound.toISOString();
}
