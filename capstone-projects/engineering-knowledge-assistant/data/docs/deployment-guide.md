---
title: Deployment Guide
owner: platform-team
---
# Deployment Guide

## Release process
All services deploy through the CI pipeline. A merge to main builds an immutable container image, runs unit and integration tests, and deploys to staging automatically. Production deploys require a green staging run and approval from the service owner.

## Deployment windows
Production deploys are allowed Monday to Thursday between 09:00 and 16:00 local time. Friday deploys need written approval from the engineering manager. No deploys during the end-of-year freeze from December 20 to January 3.

## Rolling back
To roll back, run the `rollback` job in the pipeline and select the previous build number. Rollbacks redeploy the last known good image and take about four minutes. Database migrations are not rolled back automatically; write backward-compatible migrations so the old code keeps working.

## Canary releases
High-risk changes use a canary: 5% of traffic for 30 minutes. The canary is aborted automatically if the error rate exceeds 1% or p95 latency rises by more than 20%.
