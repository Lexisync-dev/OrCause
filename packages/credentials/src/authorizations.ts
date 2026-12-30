import type { DataSource } from "typeorm";
export interface Destination {
  credentialId: string | null;
  revision: number | null;
}
export class Authorizations {
  constructor(
    private readonly db: DataSource,
    private readonly workspace: string,
  ) {}
  async save(digest: string, provider: string, target: Destination) {
    await this.db.transaction(async (manager) => {
      await manager.query(
        "DELETE FROM oauth_authorizations WHERE expires_at<=now()",
      );
      await manager.query(
        "INSERT INTO oauth_authorizations (digest,workspace_id,provider,credential_id,revision) VALUES ($1,$2,$3,$4,$5)",
        [
          digest,
          this.workspace,
          provider,
          target.credentialId,
          target.revision,
        ],
      );
    });
  }
  async take(
    digest: string,
    provider: string,
  ): Promise<Destination | undefined> {
    const [rows] = await this.db.query<[Destination[], number]>(
      `DELETE FROM oauth_authorizations WHERE digest=$1 AND workspace_id=$2 AND provider=$3 AND expires_at>clock_timestamp() RETURNING credential_id AS "credentialId",revision`,
      [digest, this.workspace, provider],
    );
    return rows[0];
  }
}
