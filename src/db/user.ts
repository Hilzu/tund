import { logger } from "../logger.ts";
import { hashPassword, verifyPassword } from "../service/password.ts";
import { sql } from "./db.ts";

export interface User {
  userID: number;
  username: string;
  startDate: string;
}

export const createUser = (
  userCreate: Omit<User, "userID"> & { password: string },
): void => {
  sql.run`
    INSERT INTO app_user (username, password_hash, start_date)
    VALUES (
      ${userCreate.username},
      ${hashPassword(userCreate.password)},
      ${userCreate.startDate}
    )
  `;
};

export const validateUserCredentials = async (
  username: string,
  password: string,
): Promise<{ userID: number } | undefined> => {
  const user = sql.get`
    SELECT password_hash AS passwordHash, user_id AS userID
    FROM app_user
    WHERE username = ${username}
  ` as { passwordHash: string; userID: number } | undefined;

  const verified = await verifyPassword({
    passwordToVerify: password,
    savedHashedPassword: user?.passwordHash,
  });

  if (!verified || !user) return undefined;
  logger.info("Verified user credentials", { userID: user.userID, username });
  return { userID: user.userID };
};

export const getUserByID = (userID: number): User | undefined => {
  return sql.get`
    SELECT user_id AS userID, username, start_date AS startDate
    FROM app_user
    WHERE user_id = ${userID}
  ` as User | undefined;
};
