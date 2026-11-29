// Teamwork Graph client — CORRECTED 2026-11-26 (v0.2) against the official docs.
// What v0.1 got wrong: it imported a non-existent '@forge/teamwork-graph'
// package and invented a `graph.query({ query: "issue(key:) {...}" })` shape.
// The real API (Preview, Oct 2026) is:
//   - backend:  api.asUser().requestTeamworkGraph(graphql, variables)
//               from '@forge/api' — calls always run AS THE CURRENT USER,
//               never as the app, so the installing user must have the
//               Teamwork Graph permissions for the queried objects.
//   - frontend: requestTeamworkGraph() from '@forge/bridge'.
//   - raw Cypher at request time is REFUSED for new apps. Use either a
//     curated query (no registration, first <= 25) or a persisted Cypher
//     query registered once in TWG Labs and called by queryKey.
// Curated query used here (verified against the live GraphiQL schema on
// the dev site, 2026-11-28):
//   jiraWorkItemLinkedExternalPullRequests(id: ID!, first: Int)
//   — takes a work-item ARI, e.g. ari:cloud:jira:{cloudId}:issue/{issueId}.
//   ExternalPullRequest fields CONFIRMED: id, title, status
//   (ExternalPullRequestStatus), url — there is NO 'state' field (the
//   2026-11-26 draft used state; GraphiQL returns FieldUndefined for it).
//   Operation name MUST match [company]_[operation] (gateway rule, else
//   DataFetchingException) — hence muse_LinkedPullRequests.
//   KAN-4 returns edges: [] — its fixture PR is a fake example.com link,
//   not a real linked PR, so TWG has nothing to return for it. TWG stays
//   an enrichment source; the Jira REST fallback in src/index.js is
//   load-bearing and is what the panel renders for the fixture.
//   There is NO curated query for "Confluence pages linked from a work
//   item" in the current catalog, so docs/blockers come from the Jira REST
//   issuelinks + remotelinks fallback in src/index.js, and TWG is an
//   enrichment source for PRs, not load-bearing. If the TWG call fails for
//   any reason (wrong field names, missing scope, no ARI yet), return empty
//   evidence — never fake it; the verdict then degrades honestly.
// GraphiQL check DONE 2026-11-28 (see above): field names confirmed,
// KAN-4 edges: [] (fixture PR is fake). Remaining: re-test enrichment
// once a REAL PR is linked to an issue; fill TWG_QUERY_KEY only if a
// persisted Cypher query is registered for the docs/blockers traversal.
import api from '@forge/api';

const LINKED_PRS_QUERY = `
  query muse_LinkedPullRequests($id: ID!) {
    jiraWorkItemLinkedExternalPullRequests(id: $id, first: 25) {
      edges {
        node {
          ... on ExternalPullRequest {
            id
            title
            status
            url
          }
        }
      }
    }
  }
`;

export async function fetchGraphEvidence(issueAri) {
  if (!issueAri) return { pullRequests: [], docs: [], blockers: [], testsReferenced: false };
  try {
    const res = await api.asUser().requestTeamworkGraph(LINKED_PRS_QUERY, { id: issueAri });
    const body = await res.json();
    if (body?.errors?.length) {
      console.warn('Teamwork Graph returned errors, ignoring TWG enrichment:', JSON.stringify(body.errors));
      return { pullRequests: [], docs: [], blockers: [], testsReferenced: false };
    }
    const edges = body?.data?.jiraWorkItemLinkedExternalPullRequests?.edges || [];
    const pullRequests = edges
      .map((e) => e?.node)
      .filter(Boolean)
      .map((pr) => ({
        title: pr.title || pr.id || 'Untitled PR',
        // TWG field is 'status' (ExternalPullRequestStatus); internal code
        // keys on MERGED, so normalise to the same vocabulary.
        state: (pr.status || 'LINKED').toUpperCase(),
        url: pr.url || '',
      }));
    return {
      pullRequests,
      docs: [],
      blockers: [],
      testsReferenced: pullRequests.some((pr) => /test/i.test(pr.title || '')),
    };
  } catch (err) {
    console.warn('Teamwork Graph query failed, returning empty evidence:', err?.message);
    return { pullRequests: [], docs: [], blockers: [], testsReferenced: false };
  }
}

// Work-item ARI for a Jira issue: ari:cloud:jira:{cloudId}:issue/{issueId}.
// The numeric issue id comes from the Jira REST issue payload (issue.id);
// the cloudId is the tenant id, readable on the dev site from the site ARI
// (admin.atlassian.com) or from the GraphiQL endpoint host. Until both are
// known, callers pass null and TWG enrichment is skipped (REST fallback
// in index.js still produces the verdict).
export function buildIssueAri(cloudId, issueId) {
  if (!cloudId || !issueId) return null;
  return `ari:cloud:jira:${cloudId}:issue/${issueId}`;
}
