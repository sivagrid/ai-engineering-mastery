---
title: API Guidelines
owner: architecture-group
---
# API Guidelines

## Versioning
Public APIs are versioned in the URL path, for example /v2/orders. Breaking changes require a new major version. Deprecated versions remain available for twelve months after the deprecation announcement.

## Pagination
List endpoints use cursor-based pagination with a `limit` parameter (default 50, maximum 200) and a `next_cursor` field in the response. Offset pagination is not allowed for new endpoints because it is slow on large tables.

## Errors
Errors use the RFC 9457 problem details format with `type`, `title`, `status` and `detail` fields. Never return stack traces to clients.

## Rate limits
The public API allows 100 requests per minute per API key. Clients that exceed the limit receive HTTP 429 with a Retry-After header. Internal services are not rate limited but must use timeouts of at most 5 seconds.
