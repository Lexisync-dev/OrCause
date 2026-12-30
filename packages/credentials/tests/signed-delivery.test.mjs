import { expect, test } from "bun:test";
import { createHmac, randomBytes } from "node:crypto";
import { Keyring } from "../src/keyring";
import { CredentialVault } from "../src/vault";

test("signature binds exact bytes, subscription, time and active webhook credential", async () => {
  const config = "test:" + randomBytes(32).toString("hex");
  const secret = randomBytes(32).toString("hex");
  const row = {
    workspaceId: crypto.randomUUID(),
    id: crypto.randomUUID(),
    kind: "webhook",
    revision: 1,
  };
  const sealed = new Keyring(config).seal(row, secret);
  const manager = {
    getRepository() {
      return this;
    },
    createQueryBuilder() {
      return this;
    },
    addSelect() {
      return this;
    },
    where() {
      return this;
    },
    setLock() {
      return this;
    },
    getOne() {
      return { ...row, ...sealed };
    },
  };
  const vault = new CredentialVault({}, row.workspaceId, config);
  const now = String(Math.floor(Date.now() / 1000));
  const raw = Buffer.from('{"id":"123"}');
  const sign = (date, bytes) =>
    createHmac("sha256", secret)
      .update("sub." + date + ".")
      .update(bytes)
      .digest("hex");
  const verify = (id, date, bytes, sig) =>
    vault.verifySignedDelivery(manager, row.id, id, date, bytes, sig);
  const sig = sign(now, raw);
  expect(await verify("sub", now, raw, sig)).toBe(true);
  expect(await verify("other", now, raw, sig)).toBe(false);
  expect(await verify("sub", now, Buffer.from('{"id": "123"}'), sig)).toBe(
    false,
  );
  expect(await verify("sub", "1000000000", raw, sign("1000000000", raw))).toBe(
    false,
  );
  const reflected = Buffer.from(JSON.stringify({ value: secret }));
  expect(await verify("sub", now, reflected, sign(now, reflected))).toBe(false);
});
