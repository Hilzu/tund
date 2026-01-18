import { Router } from "express";

export const logoutRouter = Router();

logoutRouter.get("/", (req, res, next) => {
  req.session.userID = null;
  req.session.save((err) => {
    if (err) {
      next(err);
      return;
    }
    req.session.regenerate((err) => {
      if (err) {
        next(err);
        return;
      }
      res.redirect("/");
    });
  });
});
