# Security Questionnaire Answer Bank: <System name>

> Keep one answer per topic, each with its source. Model-provider answers must cite current official documentation
> or the customer's contract, never memory. Re-verify dates before each review.

| Topic | Answer | Source | Last verified |
|---|---|---|---|
| System purpose and users | <…> | Solution design §1 | |
| Data flow (diagram) | <…> | Solution design §4 | |
| Data classification handled | <…> | Data inventory | |
| What is sent to the model | <only redacted text needed for the task> | Solution design §4 | |
| Model platform, region, residency | <…> | <official platform page> | |
| Provider data retention and training terms | <…> | <official terms / contract> | |
| Encryption in transit / at rest | <…> | <…> | |
| Authentication and SSO | <…> | <…> | |
| Authorisation / document permissions | <ACL filter inside retrieval; permission tests in eval> | <…> | |
| PII handling | <redaction + egress guard + audit> | <…> | |
| Prompt injection | <documents treated as data; no write tools; output review> | <…> | |
| Human oversight | <user decides on every answer> | <…> | |
| Logging and retention | <metadata only by default; retention n days> | <…> | |
| Monitoring and incident response | <…> | Runbook | |
| Disabling the feature | <feature flag / kill switch, no deployment needed> | Runbook | |
| Third-party dependencies and patching | <…> | <…> | |
| Evaluation and quality controls | <golden set, CI gate> | Eval guide | |
