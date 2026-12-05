# Changelog

## v0.3 — 2026-11-26

- Deployed to development and installed in Jira + Confluence on the dev site (v2.0.0).
- Teamwork Graph pull-request scope corrected to `read:graph:pull-request:external`.
- Every Rovo action input now carries a description (required by the manifest linter).
- Frontend bundle fixed by adding `@forge/bridge` and `buffer` dependencies.
- Issue panel rewritten to call the `getEvidence` resolver and render the real
  verdict, evidence and missing items (previously a static placeholder).
- TWG query field corrected: `status` (not `state`); operation renamed
  `muse_LinkedPullRequests`.
