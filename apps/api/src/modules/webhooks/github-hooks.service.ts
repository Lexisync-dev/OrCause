import { randomUUID } from "node:crypto";
import { CredentialVault, withHookSecret } from "@workflow/credentials";
import { LOCAL_WORKSPACE_ID } from "@workflow/database";
import { reconcileGithubHook } from "@workflow/integrations";
import { observe } from "@workflow/observability";
import {
  githubPolicy,
  type Limiter,
  quotaTransport,
} from "@workflow/rate-limiter";
import type { DataSource } from "typeorm";

interface Job {
  id: string;
  credential_id: string;
  keyId: string;
  ciphertext: Buffer;
  repository: string;
  event: string;
  callback: string;
  removing: boolean;
  remote_id: string | null;
}
export class GithubHooksService {
  private readonly vault: CredentialVault;
  constructor(
    private readonly db: DataSource,
    private readonly limiter?: Limiter,
    private readonly reconcile = reconcileGithubHook,
  ) {
    this.vault = new CredentialVault(db, LOCAL_WORKSPACE_ID);
  }
  async syncDue() {
    const lease = randomUUID();
    const jobs: Job[] = await this.db.query(
      `
 WITH due AS (SELECT id FROM github_hooks WHERE next_at<=now() ORDER BY next_at LIMIT 4 FOR UPDATE SKIP LOCKED),
 claimed AS (UPDATE github_hooks h SET lease=$1,next_at=now()+interval '2 minutes'
 FROM due WHERE h.id=due.id RETURNING h.*)
 SELECT id,credential_id,key_id AS "keyId",ciphertext,repository,event,callback,removing,remote_id FROM claimed`,
      [lease],
    );
    const results = await Promise.allSettled(
      jobs.map((job) =>
        observe(
          "github.hook_sync",
          { mode: job.removing ? "remove" : "ensure" },
          () => this.sync(job, lease),
        ),
      ),
    );
    if (results.some((r) => r.status === "rejected"))
      throw Error("GitHub hook synchronization failed.");
  }
  private async sync(job: Job, lease: string) {
    try {
      const signal = AbortSignal.timeout(60000);
      const remote = await this.vault.withGitHub(
        job.credential_id,
        (token, account) =>
          withHookSecret(job, (secret) =>
            this.reconcile(
              {
                token,
                credentialId: job.credential_id,
                signal,
                transport: this.limiter
                  ? quotaTransport(this.limiter, githubPolicy(account, "hooks"))
                  : undefined,
              },
              {
                secret,
                url: job.callback,
                repository: job.repository,
                event: job.event,
                remove: job.removing,
                remoteId: job.remote_id,
              },
            ),
          ),
      );
      if (job.removing) {
        await this.db.query(
          "DELETE FROM github_hooks WHERE id=$1 AND lease=$2 AND removing",
          [job.id, lease],
        );
      } else {
        await this.db.query(
          `UPDATE github_hooks SET remote_id=$3,lease=NULL,checked_at=now(),failures=0,
 next_at=CASE WHEN removing THEN now() ELSE now()+interval '1 hour' END WHERE id=$1 AND lease=$2`,
          [job.id, lease, remote],
        );
      }
    } catch {
      await this.db.query(
        `UPDATE github_hooks SET lease=NULL,checked_at=now(),failures=failures+1,
 next_at=now()+interval '1 second'*least(3600,15*power(2,least(8,failures))) WHERE id=$1 AND lease=$2`,
        [job.id, lease],
      );
      throw Error("Check GitHub hook permissions and callback.");
    }
  }
}
