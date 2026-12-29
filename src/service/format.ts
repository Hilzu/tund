const hourFormat = new Intl.NumberFormat("fi-FI", {
  minimumFractionDigits: 0,
  maximumFractionDigits: 1,
});

export const formatHours = (hours: number): string => {
  return hourFormat.format(hours);
};

export const formatProject = (projectID: number, projectName: string): string =>
  `#${String(projectID)} ${projectName}`;

const mediumDateFormat = new Intl.DateTimeFormat("fi-FI", {
  year: "numeric",
  month: "short",
  day: "numeric",
  weekday: "short",
});

export const formatDateMedium = (date: Date): string => {
  return mediumDateFormat.format(date);
};

const shortDateFormat = new Intl.DateTimeFormat("fi-FI", {
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

export const formatDateShort = (date: Date): string => {
  return shortDateFormat.format(date);
};
