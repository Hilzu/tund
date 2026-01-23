import { logger } from "../logger.ts";
import { hashPassword, verifyPassword } from "../service/password.ts";
import { sql } from "./db.ts";

export interface User {
  userID: number;
  username: string;
}

export const createUser = (username: string, password: string): void => {
  sql.run`
    INSERT INTO app_user (username, password_hash)
    VALUES (
      ${username},
      ${hashPassword(password)}
    )
  `;
};

export const validateUserCredentials = (
  username: string,
  password: string,
): User | undefined => {
  const user = sql.get`
    SELECT password_hash AS passwordHash, user_id AS userID, username
    FROM app_user
    WHERE username = ${username}
  ` as { passwordHash: string; userID: number; username: string } | undefined;

  const verified = verifyPassword({
    passwordToVerify: password,
    savedHashedPassword: user?.passwordHash,
  });

  if (!verified || !user) return undefined;
  logger.info("Verified user credentials", { userID: user.userID, username });
  return {
    userID: user.userID,
    username,
  };
};

export const getUserByID = (userID: number): User | undefined => {
  return sql.get`
    SELECT user_id AS userID, username
    FROM app_user
    WHERE user_id = ${userID}
  ` as User | undefined;
};
