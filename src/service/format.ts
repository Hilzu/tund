const hourFormat = new Intl.NumberFormat("fi-FI", {
  minimumFractionDigits: 0,
  maximumFractionDigits: 1,
});

export const formatHours = (hours: number): string => {
  return hourFormat.format(hours);
};

const mediumDateFormat = new Intl.DateTimeFormat("fi-FI", {
  year: "numeric",
  month: "short",
  day: "numeric",
  weekday: "short",
});

export const formatDateMedium = (date: Date): string => {
  return mediumDateFormat.format(date);
};
