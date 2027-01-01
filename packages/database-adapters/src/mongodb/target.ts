import { databaseTarget } from "../core/target";
export function mongodbTarget(secret: string, env?: NodeJS.ProcessEnv) {
  const target = databaseTarget("mongodb", secret, env);
  if (
    /^(admin|config|local)$/i.test(target.database) ||
    /^root$/i.test(target.user) ||
    target.allowQuery
  )
    throw Error("Invalid MongoDB target.");
  return target;
}
