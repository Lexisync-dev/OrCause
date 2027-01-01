import { databaseTarget } from "../core/target";
export const postgresTarget = (secret: string, env?: NodeJS.ProcessEnv) =>
  databaseTarget("postgres", secret, env);
