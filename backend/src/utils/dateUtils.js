const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;
const MS_PER_DAY = 24 * 60 * 60 * 1000;

function isValidDateString(value) {
  if (typeof value !== 'string' || !DATE_REGEX.test(value)) {
    return false;
  }
  const [year, month, day] = value.split('-').map(Number);
  const dt = new Date(Date.UTC(year, month - 1, day));
  return (
    dt.getUTCFullYear() === year &&
    dt.getUTCMonth() === month - 1 &&
    dt.getUTCDate() === day
  );
}

function parseUtcDate(value) {
  if (!isValidDateString(value)) {
    return null;
  }
  const [year, month, day] = value.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day));
}

function formatDateOnly(dateValue) {
  if (!dateValue) return null;
  const dt = dateValue instanceof Date ? dateValue : new Date(dateValue);
  if (Number.isNaN(dt.getTime())) return null;
  return dt.toISOString().slice(0, 10);
}

function diffDaysUtc(startDate, endDate) {
  return Math.round((endDate.getTime() - startDate.getTime()) / MS_PER_DAY);
}

function getTodayUtcString() {
  return new Date().toISOString().slice(0, 10);
}

module.exports = {
  isValidDateString,
  parseUtcDate,
  formatDateOnly,
  diffDaysUtc,
  getTodayUtcString,
};
