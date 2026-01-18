/* eslint-disable import-x/no-named-as-default-member */
import express from "express";
import hbs from "hbs";
import session from "express-session";
import { cookieSecret, origin } from "./config.ts";
import { SessionStore } from "./session-store.ts";
import { loginRouter } from "./routes/login.ts";
import { getUserByID } from "./db/user.ts";
import { logoutRouter } from "./routes/logout.ts";
import { errorHandler, logRequests } from "./log-requests.ts";

export const app = express();

app.set("view engine", "hbs");
// eslint-disable-next-line @typescript-eslint/unbound-method
app.engine("hbs", hbs.__express);
app.set("view options", { layout: "layout" });
hbs.localsAsTemplateData(app);

app.use(logRequests());

app.use(express.static("public"));

app.use(
  session({
    cookie: {
      domain: origin.hostname,
      httpOnly: true,
      maxAge: 1000 * 60 * 60 * 24 * 7,
      sameSite: "lax",
      secure: origin.protocol === "https",
    },
    name: "tund_sid",
    resave: false,
    saveUninitialized: false,
    secret: cookieSecret,
    store: new SessionStore(),
  }),
);

app.use(express.urlencoded());

app.use((req, res, next) => {
  if (req.session.userID) {
    res.locals.user = getUserByID(req.session.userID);
  }

  next();
});

app.use("/login", loginRouter);
app.use("/logout", logoutRouter);

app.get("/", (req, res) => {
  res.render("index");
});

app.use(errorHandler);
