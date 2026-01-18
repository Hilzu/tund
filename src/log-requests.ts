import type { ErrorRequestHandler, Handler } from "express";
import { logger } from "./logger.ts";

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      id: string;
    }
  }
}

export const logRequests = (): Handler => (req, res, next) => {
  const start = Date.now();
  req.id = Math.random().toString(36).substring(2, 10);
  logger.info(`Incoming request`, {
    id: req.id,
    method: req.method,
    url: req.originalUrl,
  });

  const onResponseComplete = (err: unknown) => {
    res.removeListener("close", onResponseComplete);
    res.removeListener("finish", onResponseComplete);
    res.removeListener("error", onResponseComplete);

    const durationMs = Date.now() - start;
    logger.info(`Request completed`, {
      id: req.id,
      statusCode: res.statusCode,
      durationMs,
    });
    if (err) logger.error(`Response error`, { data: { id: req.id }, err });
  };

  res.on("error", onResponseComplete);
  res.on("close", onResponseComplete);
  res.on("finish", onResponseComplete);
  next();
};

export const errorHandler: ErrorRequestHandler = (err, req, res, next) => {
  logger.error("Error handling request", { data: { id: req.id }, err });
  if (res.headersSent) {
    next(err);
    return;
  }
  res.status(500);
  res.send("Internal Server Error");
};
