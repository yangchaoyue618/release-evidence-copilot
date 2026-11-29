# Release Evidence Copilot — Codegeist 2026

Forge app (Jira issue panel + Rovo agent + Rovo MCP tool) that gives an
evidence-based release-readiness verdict for a Jira issue, using Teamwork
Graph to pull linked PRs, docs and related issues.

- Category: **Apps for Software Teams**
- Bonus targets: **Best Teamwork Graph Integration** (primary), **Best Rovo
  Agent**, **Best Atlassian MCP App** (one app can win at most 1 category +
  1 bonus)
- Deadline: **2026-12-22 12:00 PT** (internal submit target 2026-12-21)
- Prize pool: $120,000 (3 categories × $15K/$8K/$5K + 24 × $1,500 bonus)

## Status (2026-11-26 00:42, skeleton v0.2)

- ✅ Manifest, Rovo prompt, backend resolvers, Teamwork Graph client,
  issue-panel frontend skeleton — written and in this folder.
- ✅ Devpost registration DONE (2026-11-26 00:31, Siyu Wang / wangteng@muse.ai,
  Codegeist formally joined, 5,423 participants).
- ✅ v0.2 fixes (2026-11-26, checked against official Atlassian docs):
  - `src/twg.js` rewritten to the real API: `api.asUser().requestTeamworkGraph()`
    with the curated query `jiraWorkItemLinkedExternalPullRequests(id: ID!)`
    (takes a work-item ARI, not an issue key). v0.1's `@forge/teamwork-graph`
    import and invented `issue(key:)` query did not exist. Raw Cypher at
    request time is refused for new apps; no curated query exists for
    "Confluence pages linked from a work item", so docs/blockers now come
    from the Jira REST fallback in `src/index.js` (issuelinks + remotelinks)
    and TWG is PR enrichment, not load-bearing. Verdict never over-claims:
    a PR with unverified merge state caps the verdict at NEEDS REVIEW.
  - `manifest.yml` prompt-resource bug fixed: `prompt: resource:agent-prompt;prompt.md`
    requires the resource path to be the *directory* `prompts`, not the file
    `prompts/prompt.md` (v0.1 made lint resolve `prompts/prompt.md/prompts/prompt.md`).
  - `forge lint` now runs (with `FORGE_DISABLE_ANALYTICS=1 FORGE_NON_INTERACTIVE=true`
    + a writable XDG_CONFIG_HOME; plain `npm install` fails on the keytar
    native build — use `npm install --ignore-scripts`). Lint currently stops
    at "Not logged in" — manifest parses, login is the only remaining gate.
- ⏳ NOT deployed: needs an Atlassian account + `forge login` + a dev site
  (`forge site provision` gives a seeded demo site). Account creation attempt
  in progress (browser task, 2026-11-26 00:42, wangteng@muse.ai / Siyu Wang;
  regular terms pre-authorised by the user 2026-11-26 00:36; stop at any
  human verification).
- ⚠️ Still to verify on a real dev site (before Dec 11 self-test):
  `ExternalPullRequest` field names (title/state/url are documented
  candidates), the exact work-item ARI (needs the tenant cloudId, stored in
  Forge storage as `twgCloudId` at install time), and the PR scope for
  non-Bitbucket PRs.
- ⚠️ `manifest.yml` `app.id` is a placeholder: `forge create` / `forge
  register` writes the real id.

## Next steps (from the plan)

1. `npm install` then `forge login` (HQ decision on agent identity first)
2. `forge deploy` + `forge install` on the dev site; `forge site provision`
   if no site exists
3. MVP milestone 11-28–12-03: wire panel `view.invoke('getEvidence')`,
   verify verdict on a seeded issue with a linked PR
4. 12-04–10: Rovo agent + Graph integration end-to-end
5. 12-11–14: installation link + self-test on a clean tenant
6. 12-15–18: demo video (< 5 min) + Devpost write-up
7. 12-19–21: polish + submit (Devpost account must exist by then)

## Files

- `manifest.yml` — modules (jira:issuePanel, rovo:agent, rovo:mcp, action),
  per-object Graph scopes
- `src/index.js` — verdict scoring (READY / NEEDS REVIEW / NOT READY),
  release-notes draft
- `src/twg.js` — Teamwork Graph client (curated GraphQL only, never fakes
  evidence: on failure it returns empty evidence so the verdict degrades
  honestly)
- `src/frontend/index.jsx` — issue panel UI skeleton
- `prompts/prompt.md` — Rovo agent instructions
