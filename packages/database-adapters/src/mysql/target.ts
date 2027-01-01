import { isIP } from "node:net";
import { databaseTarget } from "../core/target";
export function mysqlTarget(secret: string, env?: NodeJS.ProcessEnv) {
  const target = databaseTarget("mysql", secret, env);
  if (
    !/^[A-Za-z_][A-Za-z0-9_]{0,62}$/.test(target.database) ||
    /^(mysql|information_schema|performance_schema|sys)$/i.test(
      target.database,
    ) ||
    (target.tls === "verify-full" &&
      (isIP(target.host) || target.serverPublicKey)) ||
    target.user.toLowerCase() === "root"
  )
    throw Error("Invalid MySQL target.");
  return target;
}
