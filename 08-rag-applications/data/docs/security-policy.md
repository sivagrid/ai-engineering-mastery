---
title: Security Policy
owner: security-team
---
# Security Policy

## Secrets
Secrets are stored in the vault. Never commit secrets, API keys or certificates to git. Services read secrets at startup with short-lived credentials. Leaked secrets must be rotated within one hour of discovery and reported to the security team.

## API keys
Customer API keys are rotated every 90 days. Rotation means creating a new key, updating clients, then revoking the old key after a 24-hour overlap.

## Dependencies
Dependency updates with critical vulnerabilities must be merged within 7 days; high severity within 30 days. Automated dependency scanning runs on every pull request.

## Data classification
Customer personal data is classified as confidential. It must not be copied to laptops, logged in plain text, or sent to third-party services without a data processing agreement.
