# @modern-admin/react

[![npm version](https://img.shields.io/npm/v/@modern-admin/react)](https://www.npmjs.com/package/@modern-admin/react)
[![license](https://img.shields.io/npm/l/@modern-admin/react)](https://github.com/modern-admin/modern-admin/blob/main/LICENSE)

> React 19 frontend layer for Modern Admin — translation boundary, routing, hooks.

Part of [**Modern Admin**](https://github.com/modern-admin/modern-admin) — a universal, modern admin panel framework
built on NestJS + React 19, with Prisma/Drizzle adapters, Tailwind 4 UI, and
end-to-end Zod validation.

## Installation

```sh
bun add @modern-admin/react
```

## Documentation

Setup guides, architecture, and usage examples live in the
[Modern Admin README](https://github.com/modern-admin/modern-admin#readme).

## Monitoring dashboards

Expose an admin resource with one stored row per reading. Use a timestamp such as
`observedAt` for the date field and a service or device ID for the filter or
breakdown. The host app schedules the probes and writes the readings. Record
failed probes explicitly so they can be distinguished from missing observations.

| Goal                          | Panel and metric                        | Display                                                                        |
| ----------------------------- | --------------------------------------- | ------------------------------------------------------------------------------ |
| Uptime since the last restart | Stat, `last(uptimeSeconds)`             | Duration in seconds                                                            |
| Share of successful checks    | Gauge, `avg(ok)` over the window        | Percent, 2 decimals, bounds 0–1                                                |
| Outages by service            | State timeline, `min(ok)` per minute    | Group by service, red below 1, green from 1, gaps for missing samples          |
| Recent checks                 | Status history, `last(ok)` per interval | Match the step to the probe interval                                           |
| Battery level                 | Line, `last(batteryPercent)`            | For a 0–100 source use the % suffix or divide by 100 before percent formatting |
| Battery change                | KPI, `delta(batteryPercent)`            | Signed percentage points over the window                                       |
| Battery drain per hour        | KPI, `rate(batteryPercent)`             | Multiply by −3600 to make discharge positive and charging negative             |
| Latency by service            | Heatmap, `p95(latencyMs)`               | Group by service, 5-minute buckets, ms suffix                                  |

A boolean average counts true as 1 and false as 0. Only recorded non-null
checks contribute. The result estimates availability under regular sampling.
Irregular sampling requires a separate time-weighted calculation. Timeline
durations describe the displayed buckets and are limited to the selected window.

`first` and `last` order readings by timestamp and then primary key. `delta`
subtracts the first reading from the last within each bucket. `rate` divides
that difference by elapsed seconds. Both require two readings, and `rate`
also requires distinct times. For one reading per interval, increase the step
or use a KPI to cover the full window. P95 and P99 use linear interpolation.
These six metrics return the top N groups without combining unrelated readings
into an Other group.

The rolling presets cover 1 minute, 15 minutes, 1 hour, 6 hours and 24 hours.
Choose auto-refresh every 5, 15, 30 or 60 seconds to move the window while the
dashboard is open. Buckets align to UTC. The dashboard increases the step on
long windows. Set thresholds in transformed units before formatting, such as
0.999 for 99.9%. Missing values can stay blank, become zero or carry forward
the previous reading within the window.

## License

[MIT](https://github.com/modern-admin/modern-admin/blob/main/LICENSE) © Modern Admin
