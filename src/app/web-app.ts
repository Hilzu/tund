import { Hono } from "hono";
import { secureHeaders } from "hono/secure-headers";
import { csrf } from "hono/csrf";
import { renderView } from "../view-engine.ts";
import { origin } from "../config.ts";
import { getUserByID } from "../db/user.ts";
import type { HonoVariables } from "../app.ts";
import { logoutApp } from "./logout.ts";
import { loginApp } from "./login.ts";
import { timeEntryApp } from "./time-entry.ts";
import { exportApp } from "./export.ts";

export const webApp = new Hono<{ Variables: HonoVariables }>();

webApp.use(secureHeaders());

webApp.use(csrf({ origin: origin.origin }));

webApp.route("/logout", logoutApp);

webApp.route("/login", loginApp);

webApp.route("/time-entry", timeEntryApp);

webApp.route("/export", exportApp);

webApp.get("/", (c) => {
  const userID = c.get("userID");
  const user = userID ? getUserByID(userID) : undefined;
  return renderView(c, "index", { user });
});
