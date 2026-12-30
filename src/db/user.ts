import { hashPasswordAsync, verifyPassword } from "../service/password.ts";
import { sql } from "./db.ts";

export interface User {
  userID: number;
  username: string;
  startDate: Temporal.PlainDate;
  isAdmin: boolean;
}

type UserRow = Omit<User, "startDate" | "isAdmin"> & {
  startDate: string;
  isAdmin: number;
};

const toUser = (row: UserRow): User => ({
  ...row,
  startDate: Temporal.PlainDate.from(row.startDate),
  isAdmin: row.isAdmin === 1,
});

export const getUsers = () =>
  sql.all`
    SELECT user_id AS userID, username, start_date AS startDate, is_admin AS isAdmin
    FROM app_user
    ORDER BY username
  `.map((row) => toUser(row as UserRow));

export const createUser = async (
  userCreate: Omit<User, "userID" | "isAdmin"> & {
    password: string;
    isAdmin?: boolean;
  },
): Promise<{ userID: number } | undefined> => {
  const passwordHash = await hashPasswordAsync(userCreate.password);
  const { changes, lastInsertRowid } = sql.run`
    INSERT INTO app_user (username, password_hash, start_date, is_admin)
    VALUES (
      ${userCreate.username},
      ${passwordHash},
      ${userCreate.startDate.toString()},
      ${Number(userCreate.isAdmin ?? false)}
    )
    ON CONFLICT(username) DO NOTHING
  `;
  return changes ? { userID: Number(lastInsertRowid) } : undefined;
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
  return { userID: user.userID };
};

export const getUserByID = (userID: number): User | undefined => {
  const row = sql.get`
    SELECT user_id AS userID, username, start_date AS startDate, is_admin AS isAdmin
    FROM app_user
    WHERE user_id = ${userID}
  ` as UserRow | undefined;
  return row && toUser(row);
};
