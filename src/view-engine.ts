import { readFile } from "node:fs/promises";
import type { Context } from "hono";
import Handlebars, { type TemplateDelegate } from "handlebars";
import { nodeEnv } from "./config.ts";

const viewCache = new Map<string, TemplateDelegate>();

const useViewCache = nodeEnv === "production";

const getCachedView = async (viewPath: string): Promise<TemplateDelegate> => {
  let cachedView = viewCache.get(viewPath);
  if (!cachedView) {
    const viewTemplate = await readFile(viewPath, "utf-8");
    cachedView = Handlebars.compile(viewTemplate, {
      data: false,
      compat: false,
      knownHelpers: {},
      knownHelpersOnly: true,
    });
    if (useViewCache) {
      viewCache.set(viewPath, cachedView);
    }
  }
  return cachedView;
};

export const renderView = async (
  c: Context,
  viewName: string,
  data: Record<string, unknown> = {},
) => {
  const view = await getCachedView(`./views/${viewName}.hbs`);
  const layout = await getCachedView(`./views/layout.hbs`);
  const viewParams = { ...c.var, ...data };
  const body = view(viewParams);
  return c.html(layout({ ...viewParams, body }));
};
