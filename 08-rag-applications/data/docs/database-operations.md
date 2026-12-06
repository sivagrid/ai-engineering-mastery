---
title: Database Operations
owner: data-platform
---
# Database Operations

## Migrations
Migrations must be backward compatible: add new columns as nullable, deploy code that writes both, backfill, then remove old columns in a later release. Create indexes with CREATE INDEX CONCURRENTLY in production to avoid locking tables.

## Backups
Postgres takes nightly base backups and archives WAL continuously, which allows point-in-time recovery for the last 14 days. Restore drills are run on the first Monday of every month.

## Connection limits
Each service uses a connection pool of at most 20 connections per instance. Use PgBouncer for services with more than ten instances. Long-running analytics queries must run on the read replica, never on the primary.

## Access
Production database access is read-only by default and requires a just-in-time access request approved by a data-platform engineer. Access expires after four hours.
