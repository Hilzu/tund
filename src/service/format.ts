const hourFormat = new Intl.NumberFormat("fi-FI", {
  minimumFractionDigits: 0,
  maximumFractionDigits: 1,
});

export const formatHours = (hours: number): string => {
  return hourFormat.format(hours);
};

export const formatProject = (projectID: number, projectName: string): string =>
  `#${String(projectID)} ${projectName}`;

const mediumDateFormat: Intl.DateTimeFormatOptions = {
  year: "numeric",
  month: "short",
  day: "numeric",
  weekday: "short",
};

export const formatDateMedium = (date: Temporal.PlainDate): string => {
  return date.toLocaleString("fi-FI", mediumDateFormat);
};

const shortDateFormat: Intl.DateTimeFormatOptions = {
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
};

export const formatDateShort = (date: Temporal.PlainDate): string => {
  return date.toLocaleString("fi-FI", shortDateFormat);
};
