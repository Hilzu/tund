import { Router } from "express";
import * as z from "zod";
import { validateUserCredentials } from "../db/user.ts";

export const loginRouter = Router();

loginRouter.get("/", (req, res) => {
  res.render("login");
});

const Login = z.object({
  username: z.string().min(1, "Käyttäjätunnus vaaditaan"),
  password: z.string().min(1, "Salasana vaaditaan"),
});

loginRouter.post("/", (req, res, next) => {
  const result = Login.safeParse(req.body);
  if (!result.success) {
    const error = z.treeifyError(result.error);
    console.log(error);
    res.status(400).render("login", {
      errors: error.errors,
      fieldErrors: error.properties,
      fieldValues: req.body as unknown,
    });
    return;
  }

  const body = result.data;
  const user = validateUserCredentials(body.username, body.password);
  if (!user) {
    res.status(401).render("login", {
      errors: ["Invalid username or password"],
      fieldValues: { username: body.username },
    });
    return;
  }

  req.session.regenerate((err) => {
    if (err) {
      next(err);
      return;
    }
    req.session.userID = user.userID;
    req.session.save((err) => {
      if (err) {
        next(err);
        return;
      }
      res.redirect("/");
    });
  });
});
