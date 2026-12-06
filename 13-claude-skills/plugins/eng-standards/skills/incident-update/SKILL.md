---
description: Drafts a status update for an ongoing incident following the incident-response policy (severity, impact, next update time). Use when the user is handling an incident and needs to communicate.
argument-hint: "[raw notes]"
disable-model-invocation: true
---

# Incident status update

Notes: $ARGUMENTS

Write a status update with exactly these sections:
- **Severity:** SEV1/SEV2/SEV3 with one-line justification (SEV1 = outage or data loss for many customers; SEV2 = major feature degraded; SEV3 = minor with workaround)
- **Impact:** who is affected and how, in customer terms
- **Current status:** what we know, what we are doing
- **Next update:** SEV1 in 30 minutes, SEV2 in 60 minutes (give a clock time)
Never speculate about root cause as fact; say "investigating" until confirmed.
