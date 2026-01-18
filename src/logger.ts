/* eslint-disable no-console */

export const logger = {
  info: (message: string, data?: unknown) => {
    if (data) console.log(message, data);
    else console.log(message);
  },
  error: (message: string, data?: unknown) => {
    if (data) console.error(message, data);
    else console.error(message);
  },
  table: (data: unknown) => {
    console.table(data);
  },
};
