# API Guidelines (reference for the api-design-review skill)

## 1. Resources and paths
- Plural nouns, kebab-case: `/v2/purchase-orders/{id}`. No verbs in paths (`/getOrders` is wrong).
- Nest at most one level: `/customers/{id}/orders`.

## 2. Versioning
- Major version in the path (`/v2/`). Breaking changes require a new major version.
- Breaking = removing/renaming fields, changing types, tightening validation, changing status codes.

## 3. Pagination
- Cursor-based: `limit` (default 50, max 200) and `next_cursor` in the response. No offset pagination for new endpoints.

## 4. Errors
- RFC 9457 problem details: `type`, `title`, `status`, `detail`. Never return stack traces.
- 400 validation, 401 unauthenticated, 403 forbidden, 404 not found, 409 conflict, 422 semantic errors, 429 rate limited.

## 5. Idempotency
- POST endpoints that create resources accept an `Idempotency-Key` header.

## 6. Security
- Authenticate every endpoint; authorise per resource (no IDOR). Validate all input with a schema.
