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

export const getWeekdaysInRange = (start: string, end: string): string[] => {
  const dates = [];
  const current = isoDateStringToDate(start);
  const last = isoDateStringToDate(end);

  while (current <= last) {
    if (current.getDay() !== 0 && current.getDay() !== 6) {
      dates.push(dateToISODateString(current));
    }
    current.setDate(current.getDate() + 1);
  }

  return dates;
};
