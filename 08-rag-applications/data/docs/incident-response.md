---
title: Incident Response
owner: sre-team
---
# Incident Response

## Severity levels
SEV1 means a full outage or data loss affecting many customers. SEV2 means a major feature is degraded. SEV3 is a minor issue with a workaround. SEV1 and SEV2 incidents page the on-call engineer immediately.

## Roles
Every SEV1 or SEV2 incident has an incident commander who coordinates, a communications lead who posts status updates, and subject-matter responders. The incident commander does not debug; they keep the response organised.

## Communication
Post a status update in the #incidents channel every 30 minutes during SEV1 incidents and every hour during SEV2 incidents. Customer-facing status page updates are written by the communications lead.

## Postmortems
A blameless postmortem is required for every SEV1 and SEV2 incident and must be published within five business days. It lists the timeline, root cause, contributing factors and action items with owners and due dates.
