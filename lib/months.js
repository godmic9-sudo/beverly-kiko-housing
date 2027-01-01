// Keep a rolling year of arrears and a year of upcoming rent available to both UI and API.
const monthParts = (date) => {
  const parts = new Intl.DateTimeFormat('en', {
    timeZone: 'Africa/Kampala',
    year: 'numeric',
    month: 'numeric',
  }).formatToParts(date);
  return {
    year: Number(parts.find((part) => part.type === 'year')?.value),
    month: Number(parts.find((part) => part.type === 'month')?.value),
  };
};

const now = monthParts(new Date());

export const MONTHS = Array.from({ length: 25 }, (_, index) => {
  const date = new Date(Date.UTC(now.year, now.month - 1 + index - 12, 1));
  const month = date.toLocaleString('en-US', { month: 'long', timeZone: 'UTC' });
  return `${month} ${date.getUTCFullYear()}`;
});

export function currentMonthLabel() {
  const { year, month } = monthParts(new Date());
  const date = new Date(Date.UTC(year, month - 1, 1));
  return `${date.toLocaleString('en-US', { month: 'long', timeZone: 'UTC' })} ${year}`;
}
