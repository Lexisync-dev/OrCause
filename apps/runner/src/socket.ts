import { lstatSync, unlinkSync } from "node:fs";
import { createConnection } from "node:net";
import { dirname, isAbsolute } from "node:path";

// A SIGKILL can leave the socket on a persistent volume. Never replace a
// listener, a symlink, or a file belonging to another process/user.
export async function prepareSocket(path: string) {
  if (!isAbsolute(path) || Buffer.byteLength(path) > 103)
    throw Error("Choose a short absolute runner socket path.");
  const parent = lstatSync(dirname(path));
  if (
    !parent.isDirectory() ||
    parent.uid !== process.getuid?.() ||
    (parent.mode & 0o077) !== 0
  )
    throw Error("Use a private socket directory owned by the runner (0700).");
  const prior = lstatSync(path, { throwIfNoEntry: false });
  if (!prior) return;
  if (!prior.isSocket() || prior.uid !== parent.uid)
    throw Error("Runner socket path already in use.");
  const stale = await new Promise<boolean>((resolve) => {
    const client = createConnection({ path });
    const finish = (refused: boolean) => {
      client.destroy();
      resolve(refused);
    };
    client.once("connect", () => finish(false));
    client.once("error", (error: NodeJS.ErrnoException) =>
      finish(error.code === "ECONNREFUSED"),
    );
    client.setTimeout(1000, () => finish(false));
  });
  const current = lstatSync(path);
  if (
    !stale ||
    prior.ino !== current.ino ||
    prior.dev !== current.dev ||
    !current.isSocket()
  )
    throw Error("Runner socket path already in use.");
  unlinkSync(path);
}
