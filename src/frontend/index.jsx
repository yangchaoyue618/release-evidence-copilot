// Release Evidence Copilot — Jira issue panel (UI Kit).
// MVP wiring (11-28): calls the backend 'getEvidence' resolver for the
// issue on screen and renders verdict + evidence + missing items.
// Before this, the panel was a static placeholder and never invoked the
// resolver — which is why the 11-28 browser check saw only skeleton bars.
import React, { useEffect, useState } from 'react';
import ForgeReconciler, { useProductContext, Text, SectionMessage, Lozenge, Stack } from '@forge/ui';
import { invoke } from '@forge/bridge';

const VERDICT_APPEARANCE = {
  READY: 'success',
  'NEEDS REVIEW': 'inprogress',
  'NOT READY': 'removed',
};

const App = () => {
  const context = useProductContext();
  const issueKey = context?.extension?.issue?.key;
  const [evidence, setEvidence] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!issueKey) return;
    invoke('getEvidence', { issueKey })
      .then(setEvidence)
      .catch((err) => setError(err?.message || String(err)));
  }, [issueKey]);

  if (!issueKey) {
    return (
      <Stack space="space.100">
        <Text>Release Evidence — loading…</Text>
      </Stack>
    );
  }

  if (error) {
    return (
      <Stack space="space.100">
        <Text>Release Evidence — {issueKey}</Text>
        <SectionMessage title="Could not load evidence" appearance="warning">
          <Text>{error}</Text>
        </SectionMessage>
      </Stack>
    );
  }

  if (!evidence) {
    return (
      <Stack space="space.100">
        <Text>Release Evidence — {issueKey}</Text>
        <Text>Loading release evidence…</Text>
      </Stack>
    );
  }

  return (
    <Stack space="space.100">
      <Text>Release Evidence — {evidence.issueKey}</Text>
      <Lozenge text={evidence.verdict} appearance={VERDICT_APPEARANCE[evidence.verdict] || 'default'} />
      <Text>{evidence.summary || ''} · {evidence.status || ''}</Text>

      <Text>Pull requests ({evidence.pullRequests.length})</Text>
      {evidence.pullRequests.length
        ? evidence.pullRequests.map((pr) => (
          <Text key={pr.url || pr.title}>- {pr.title} ({pr.state})</Text>
        ))
        : <Text>- None linked</Text>}

      <Text>Docs ({evidence.docs.length})</Text>
      {evidence.docs.length
        ? evidence.docs.map((d) => (
          <Text key={d.url || d.title}>- {d.title}</Text>
        ))
        : <Text>- None linked</Text>}

      {evidence.blockers.length > 0 && (
        <SectionMessage title="Open blockers" appearance="warning">
          <Text>{evidence.blockers.join(', ')}</Text>
        </SectionMessage>
      )}

      <Text>Missing before ship</Text>
      {evidence.missing.length
        ? evidence.missing.map((m) => <Text key={m}>- {m}</Text>)
        : <Text>- None found</Text>}
    </Stack>
  );
};

ForgeReconciler.render(<App />);
