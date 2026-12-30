# GitHub integration

Use [OAuth account connection](OAUTH.md) as an alternative to manual token setup below. Both use the same workflow node.

The GitHub v1 action connects a published workflow to GitHub.com with a saved personal access token. Start with **Open GitHub issues** for a read-only test. **File a GitHub issue** creates real content when run.

## Set up

1. Start the updated API, web and worker services. API startup applies `Github1797670000000` to extend the credential kind constraint. Use the same [credential keys](../packages/credentials/README.md) on the API and worker. Both need HTTPS access to api.github.com.
2. Create a [fine-grained personal access token](https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/managing-your-personal-access-tokens) restricted to a test repository. Give it only the permissions needed below. Check organization approval if private repositories are missing.
3. In **Credentials**, add a GitHub personal access token and choose **Test connection**. A successful test identifies the account. It does not establish repository access or write permissions.
4. In **Templates**, select **Open GitHub issues**, configure the draft and create it. Open the GitHub node, choose the credential and browse or enter `owner/repository`. No token belongs in workflow JSON. Repository and ref selection is explicit. A selected branch name tracks that branch, so use a commit SHA for a fixed revision.
5. Save, publish and run on a worker. Inspect the node output in History. For a write test use a disposable repository, review the **File a GitHub issue** title and report, then run once and check the returned URL. Avoid including secrets or personal information in reports, titles and commit subjects. Workflow history persists node data.

## Operation reference

| Resource                                                                 | Operations                                                                                                                               | Typical fine-grained permissions |
| ------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------- |
| [Issues](https://docs.github.com/en/rest/issues/issues)                  | List open issues, get by number, create with a title and optional body                                                                   | Issues read or write             |
| [Pull requests](https://docs.github.com/en/rest/pulls/pulls)             | List open PRs, get by number, create with distinct head and base branches in one repository                                              | Pull requests read or write      |
| [Conversation comments](https://docs.github.com/en/rest/issues/comments) | Comment on an issue or PR by number. Both use the same conversation endpoint and shared numbering. Check the destination before posting. | Issues or pull requests write    |
| [Repository](https://docs.github.com/en/rest/repos/repos)                | Get owner/name, URL, default branch, private and archived flags                                                                          | Metadata read                    |
| [Branches](https://docs.github.com/en/rest/branches/branches)            | List or get branch name, SHA and protection flag                                                                                         | Contents read                    |
| [Commits](https://docs.github.com/en/rest/commits/commits)               | List by optional branch or SHA, get by ref. Returns SHA, URL and the first 500 characters of the subject                                 | Contents read                    |

The worker projects selected fields onto `out`. Issue, PR and comment receipts include the ID and URL plus available number, state, title, timestamps and merge status. Lists return `items` and `nextPage` (null at the end). Each run reads one page of up to 30 results, with pages 1–1000. Issue lists discard PRs after paging, so an empty page can have a successor.

Body accepts fixed text or an expression such as `{{ $json.report }}` resolving to a string up to 10,000 characters. Comments require nonblank text. Titles are fixed and limited to 256 characters. Resetting the operation clears operation-specific fields. Reconnect imported credential slots locally.

## Boundaries and troubleshooting

- The node stores `kind: github`, a v1 definition pin and the credential ID. Published worker leases resolve only a matching active `githubPat` in that workspace. Rotation applies on the next resolution. Revoke to block subsequent use. A rollback to the older check constraint requires migrating all GitHub credential rows first, including revoked ones.
- API POST endpoints under `/playground/credentials/:id/github` use workspace access controls and disable caching. Send an empty object to `/test` for `login`. Send `{"repository":"","page":1}` to `/options` to browse repositories, or specify a repository to browse branches. The response includes names in `items` and a nullable `next` page.
- The [client](../packages/integrations/src/github/client.ts) fixes the host and API version, rejects redirects and bounds each response to 1 MiB and each request to 10 seconds. Large commit details may exceed this limit. Network errors or incomplete receipts can leave a write uncertain. Check GitHub before rerunning. Preview, automatic retries and replay are disabled for this node.
- [Rate limits](https://docs.github.com/en/rest/using-the-rest-api/rate-limits-for-the-rest-api) apply locally per process and credential. The client respects Retry-After and exhausted reset headers and otherwise uses a 60-second cooldown on HTTP 429. No background retry or cross-worker quota coordination. A 404 can also mean missing access. On 422 check the fields, branch differences and existing PRs.
- [Provider tests](../packages/integrations/tests/actions.test.mjs) use synthetic responses. The [integration test](../tests/integration/github.test.ts) intercepts GitHub traffic and exercises the real API, database and worker processor. [Chromium tests](../apps/web/e2e/github.spec.ts) install a draft and publish a PR action without running it. Follow the [verification matrix](PROJECT_CONTEXT.md#verification-matrix).
