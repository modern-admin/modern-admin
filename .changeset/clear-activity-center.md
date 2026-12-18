---
'@modern-admin/core': minor
'@modern-admin/i18n': minor
'@modern-admin/nest': minor
'@modern-admin/react': minor
'@modern-admin/ui': patch
---

Add an activity side panel with unread notifications and recent background exports, bulk edits, assistant tasks, and media tasks. Open it from the notification bell on any admin screen. Existing job permissions apply to cancellation, retry, reports, and downloads.

Add per-user analytics alerts with consecutive measurement windows, recovery notifications, and a configurable repeat interval. Alerts use the dashboard metric's source aggregation and a current identity resolved with `analyticsAlerts.resolveCurrentAdmin` or the background export resolver. Alert rules and read markers use the existing configuration store's atomic writes. Hosts can inject `AnalyticsAlertsService` to provision example rules.

Wrap tab strips to fit narrow layouts without scrollbars.
