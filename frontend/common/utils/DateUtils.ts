/**
 * Helper to reset the date to local timezone, since `Date` is UTC.
 */
export function createLocalDateFromString(dateString: string) {
  const date = new Date(dateString);
  date.setFullYear(date.getUTCFullYear());
  date.setMonth(date.getUTCMonth());
  date.setDate(date.getUTCDate());
  date.setHours(date.getUTCHours());
  date.setMinutes(date.getUTCMinutes());

  return date;
}

/**
 * Make a YYYY-MM-DD string from `Date`
 */
export const formatDateToString = (day: Date) => {
  return `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(
    2,
    "0",
  )}-${String(day.getDate()).padStart(2, "0")}`;
};

/**
 * Make a YYYY-MM-DD HH:mm string from `Date`
 */
export const formatDateToTimeString = (day: Date) => {
  return `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(
    2,
    "0",
  )}-${String(day.getDate()).padStart(2, "0")} ${String(
    day.getHours(),
  ).padStart(2, "0")}:${String(day.getMinutes()).padStart(2, "0")}`;
};
