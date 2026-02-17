export const isoDateStringToDate = (dateString: string): Date => {
  return new Date(`${dateString}T00:00:00`);
};

export const dateToISOMonthString = (date: Date): string => {
  const year = String(date.getFullYear());
  const month = String(date.getMonth() + 1).padStart(2, "0");
  return `${year}-${month}`;
};

export const dateToISODateString = (date: Date): string => {
  const day = String(date.getDate()).padStart(2, "0");
  return `${dateToISOMonthString(date)}-${day}`;
};
