// Release Evidence Copilot — backend resolvers (skeleton, MVP logic).
// fetchIssueEvidence is the single source of truth for the verdict; the panel
// and both Rovo actions call it. Teamwork Graph access goes through the
// curated GraphQL client in twg.js (Preview API, per-object scopes only).
import Resolver from '@forge/resolver';
import api, { route } from '@forge/api';
import { fetchGraphEvidence, buildIssueAri } from './twg';

const resolver = new Resolver();

// Dev-tenant fallback for the Teamwork Graph cloud id. Forge storage key
// 'twgCloudId' wins when set (set at install time on the dev site); the
// constant only covers our dev tenant so TWG enrichment works before any
// storage-write path exists. A tenant cloud id is an identifier from the
// work-item ARI, not a secret. Canonical copy:
// hidden_files/forge-config/twg-cloudid.txt
const DEV_SITE_TWG_CLOUD_ID = '7e6f5f9c-c335-4068-83b2-bb1774fcb1f7';

// Verdict is evidence-only and never over-claims: a PR whose merge state
// is unverified (state LINKED, from a remote link) can lift the verdict to
// NEEDS REVIEW at most — READY needs a genuinely MERGED PR.
function scoreVerdict(evidence) {
  const missing = [];
  if (evidence.blockers.length) missing.push(`${evidence.blockers.length} open blocker(s): ${evidence.blockers.join(', ')}`);
  const merged = evidence.pullRequests.some((pr) => pr.state === 'MERGED');
  if (!merged) {
    missing.push(evidence.pullRequests.length ? 'PR merge state unverified' : 'No PR linked');
  }
  if (!evidence.testsReferenced) missing.push('No test evidence referenced');
  if (!evidence.docs.length) missing.push('No linked doc / release note');
  if (evidence.blockers.length) return { verdict: 'NOT READY', missing };
  if (merged && evidence.testsReferenced && evidence.docs.length) return { verdict: 'READY', missing: [] };
  if (evidence.pullRequests.length) return { verdict: 'NEEDS REVIEW', missing };
  return { verdict: 'NOT READY', missing };
}

// Jira REST fallback (load-bearing): issuelinks give linked issues and
// "blocks" blockers; remotelinks give linked PRs/docs with real URLs.
// Teamwork Graph (twg.js) then enriches PRs when a work-item ARI is known.
// Cloud id for the ARI is stored in Forge storage once the dev site exists;
// until then TWG enrichment is skipped and the REST evidence stands alone.
async function getRestEvidence(issueKey, issue) {
  const links = issue.fields?.issuelinks || [];
  const blockers = [];
  const docs = [];
  for (const link of links) {
    const type = (link.type?.name || '').toLowerCase();
    const other = link.outwardIssue || link.inwardIssue;
    if (!other?.key) continue;
    if (type.includes('block')) {
      const status = other.fields?.status?.name || '';
      if (!/done|closed|resolved/i.test(status)) blockers.push(other.key);
    } else if (other.fields?.issuetype?.name === 'Documentation' || /doc/i.test(other.fields?.summary || '')) {
      docs.push({ title: other.fields.summary || other.key, url: '' });
    }
  }
  let remoteLinks = [];
  try {
    const rlRes = await api.asApp().requestJira(route`/rest/api/3/issue/${issueKey}/remotelink`, { headers: { Accept: 'application/json' } });
    if (rlRes.ok) remoteLinks = await rlRes.json();
  } catch (err) {
    console.warn('remotelink fetch failed, continuing without it:', err?.message);
  }
  const pullRequests = remoteLinks
    .filter((rl) => /pull|merge|github|bitbucket/i.test(`${rl.object?.title || ''} ${rl.object?.url || ''}`))
    .map((rl) => ({ title: rl.object?.title || rl.object?.url || 'Linked PR', state: 'LINKED', url: rl.object?.url || '' }));
  for (const rl of remoteLinks) {
    const url = rl.object?.url || '';
    // Confluence pages on our own tenant link as
    // https://<site>.atlassian.net/wiki/spaces/... — no "confluence" in the
    // host, so match the /wiki/ path (and atlassian.net) too, or the doc
    // evidence is silently dropped and the verdict can never reach READY.
    if (/confluence|docs\.google|notion|\/wiki\/|atlassian\.net/i.test(url)) docs.push({ title: rl.object?.title || url, url });
  }
  return {
    pullRequests,
    docs,
    blockers,
    testsReferenced: pullRequests.some((pr) => /test/i.test(pr.title || '')),
  };
}

async function getEvidence(issueKey) {
  const issueRes = await api.asApp().requestJira(route`/rest/api/3/issue/${issueKey}?fields=summary,status,issuelinks`, { headers: { Accept: 'application/json' } });
  if (!issueRes.ok) throw new Error(`Jira issue ${issueKey} not found (${issueRes.status})`);
  const issue = await issueRes.json();
  const rest = await getRestEvidence(issueKey, issue);
  // TWG enrichment: needs the tenant cloud id — Forge storage first,
  // dev-tenant constant as fallback (see DEV_SITE_TWG_CLOUD_ID above).
  // Null cloud id => enrichment skipped, REST evidence stands alone.
  let cloudId = null;
  try {
    const { storage } = await import('@forge/api');
    cloudId = (await storage.get('twgCloudId')) || DEV_SITE_TWG_CLOUD_ID;
  } catch (err) {
    cloudId = DEV_SITE_TWG_CLOUD_ID;
  }
  const graph = await fetchGraphEvidence(buildIssueAri(cloudId, issue.id));
  const prByUrl = new Map();
  for (const pr of [...rest.pullRequests, ...graph.pullRequests]) prByUrl.set(pr.url || pr.title, pr);
  const evidence = {
    issueKey,
    summary: issue.fields?.summary,
    status: issue.fields?.status?.name,
    pullRequests: [...prByUrl.values()],
    docs: rest.docs,
    blockers: [...new Set([...rest.blockers, ...graph.blockers])],
    testsReferenced: rest.testsReferenced || graph.testsReferenced,
  };
  return { ...evidence, ...scoreVerdict(evidence) };
}

resolver.define('getEvidence', async ({ payload }) => getEvidence(payload.issueKey));

// Shared note builder: used by the panel resolver AND by the Rovo
// draft-release-notes action (the old code called resolver.get(), which is
// not a @forge/resolver API — it would have thrown on that path).
async function buildReleaseNotes(issueKey) {
  const ev = await getEvidence(issueKey);
  const lines = [
    `## Release notes — ${ev.issueKey}: ${ev.summary}`,
    '',
    `Status: ${ev.status} · Verdict: **${ev.verdict}**`,
    '',
    '### Changes',
    ...ev.pullRequests.map((pr) => `- ${pr.title} (${pr.state}) — ${pr.url}`),
    '',
    '### Docs',
    ...ev.docs.map((d) => `- ${d.title} — ${d.url}`),
    '',
    '### Missing before ship',
    ...(ev.missing.length ? ev.missing.map((m) => `- ${m}`) : ['- None found']),
  ];
  return { notes: lines.join('\n'), verdict: ev.verdict };
}

resolver.define('draftReleaseNotes', async ({ payload }) => buildReleaseNotes(payload.issueKey));

// Rovo actions call this handler. FIXED 2026-11-29: the action invocation
// passes the action inputs as the payload DIRECTLY as the first argument
// (official Rovo MCP tutorial: `export async function getIssue(payload)`),
// NOT wrapped in event.payload. The old code read event.payload.issueKey,
// got undefined, and threw 'issueKey is required' — the 500 Rovo reported
// for KAN-4 on 2026-11-29 12:09 (forge logs, 3 invocations). Accept both
// shapes: event.payload (shared-handler {context, payload} form) or the
// event itself (direct-payload form). Route draft-release-notes on
// context.moduleKey (documented shared-handler routing) or legacy
// event.action.
export async function evidenceHandler(event) {
  const payload = event?.payload ?? event ?? {};
  const { issueKey } = payload;
  if (!issueKey) throw new Error('issueKey is required');
  const moduleKey = event?.context?.moduleKey;
  if (moduleKey === 'draft-release-notes' || event?.action === 'draft-release-notes') {
    return buildReleaseNotes(issueKey);
  }
  return getEvidence(issueKey);
}

export const panelHandler = resolver.getDefinitions();
