import { argon2Sync, randomBytes } from "node:crypto";
import { logger } from "../logger.ts";
import { loadQueryFromString } from "./db.ts";

const hashPassword = (
  password: string,
  salt = randomBytes(18),
  // https://cheatsheetseries.owasp.org/cheatsheets/Password_Storage_Cheat_Sheet.html#argon2id
  inputs = { memory: 47104, passes: 1, parallelism: 1, tagLength: 30 },
): string => {
  const hash = argon2Sync("argon2id", {
    ...inputs,
    message: password.normalize(),
    nonce: salt,
  });
  // eslint-disable-next-line @typescript-eslint/restrict-template-expressions
  const paramString = `m=${inputs.memory},t=${inputs.passes},p=${inputs.parallelism},l=${inputs.tagLength}`;
  return `$argon2id$v=19$${paramString}$${salt.toString("base64")}$${hash.toString("base64")}`;
};

const createUserQuery = loadQueryFromString(`
INSERT INTO app_user (username, password_hash) VALUES (:username, :passwordHash)
`);

export const createUser = (username: string, password: string): void => {
  createUserQuery.run({
    username,
    passwordHash: hashPassword(password),
  });
};

const getPasswordHashQuery = loadQueryFromString<{
  passwordHash: string;
  userID: number;
  username: string;
}>(`
SELECT password_hash AS passwordHash, user_id AS userID, username
FROM app_user
WHERE username = :username
`);

// Dummy invalid hash to mitigate timing attacks
const invalidHashRow = {
  passwordHash:
    "$argon2id$v=19$m=47104,t=1,p=1,l=30$q2wZpy8qTkqZRmF8PaOpDxpa$fN4r74o4RoIsvLi8KF/79Gr7ltF1z3B1l6oKQrlP",
  userID: -1,
  username: "",
} as const;

export const validateUserCredentials = (
  username: string,
  password: string,
): { userID: number; username: string } | undefined => {
  const user = getPasswordHashQuery.get({ username }) ?? invalidHashRow;

  const [, algorithm, _version, _params, saltB64, hashB64] =
    user.passwordHash.split("$");
  if (algorithm !== "argon2id") {
    logger.info(`Unsupported password hashing algorithm`, { algorithm });
    return undefined;
  }
  if (!saltB64 || !hashB64) {
    logger.info(`Invalid password hash format`);
    return undefined;
  }

  const salt = Buffer.from(saltB64, "base64");
  const computedHash = hashPassword(password, salt);
  if (computedHash !== user.passwordHash) return undefined;

  return {
    userID: user.userID,
    username,
  };
};

const getUserByIDQuery = loadQueryFromString<{
  userID: number;
  username: string;
}>(`
SELECT user_id AS userID, username
FROM app_user
WHERE user_id = :userID
`);

export const getUserByID = (
  userID: number,
): { userID: number; username: string } | undefined => {
  return getUserByIDQuery.get({ userID });
};
