# Privacy Policy — Release Evidence Copilot

Last updated: 2026-12-10. Developer: Siyu Wang (individual). Contact: wangteng@muse.ai.

Release Evidence Copilot is a Forge app for Jira and Confluence that aggregates
release evidence (linked pull requests, documents, tests) and produces a
release-readiness verdict.

## What the app stores

The app stores **no personal data**. The only value it writes to Forge
storage is the tenant's Teamwork Graph cloud ID (`twgCloudId`), a
non-personal identifier used to call the Teamwork Graph API.

## What the app reads

When you ask for a release verdict, the app reads, at that moment only,
the Jira issue, its linked pull requests (via Teamwork Graph and Jira REST),
linked Confluence pages, and issue links. This data is processed inside
Atlassian Forge to compute the verdict and is not sent to any third-party
service, and it is not retained after the request.

## Data sharing

The app does not sell, share, or transfer any data to third parties.

## Contact

Questions about this policy: wangteng@muse.ai.
