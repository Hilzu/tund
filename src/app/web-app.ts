import { Hono } from "hono";
import { secureHeaders } from "hono/secure-headers";
import { csrf } from "hono/csrf";
import { renderView } from "../view-engine.ts";
import { origin } from "../config.ts";
import { logoutApp } from "./logout.ts";
import { loginApp } from "./login.ts";
import { timeEntryApp } from "./time-entry.ts";

export const webApp = new Hono();

webApp.use(secureHeaders());

webApp.use(csrf({ origin: origin.origin }));

webApp.route("/logout", logoutApp);

webApp.route("/login", loginApp);

webApp.route("/time-entry", timeEntryApp);

webApp.get("/", (c) => {
  return renderView(c, "index");
});
