# @modern-admin/ui

## 0.18.1

### Patch Changes

- [#202](https://github.com/modern-admin/modern-admin/pull/202) [`1f075e1`](https://github.com/modern-admin/modern-admin/commit/1f075e12eb0e673377d2aad234cd182da49c3bc4) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Update the service template to Prisma CLI 8.0.2 and NestJS 12.8.0. Add support for
  GraphQL 17.2, BullMQ 6.9.13, AI SDK 7.1.23 and AWS SDK for S3 3.1200.0 while
  keeping previously supported peer versions. Refresh the form, editor, icon,
  Markdown, HTML sanitization and JOSE dependencies.

## 0.18.0

### Patch Changes

- [#199](https://github.com/modern-admin/modern-admin/pull/199) [`6868a18`](https://github.com/modern-admin/modern-admin/commit/6868a18dcfd103f29977cdcc5ab526976c6e87a2) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Update NestJS, Better Auth, BullMQ, the AI SDK, A2UI, Radix UI, TanStack, and Vite
  to newer stable releases. Keep previously supported peer versions and add the
  new versions to the supported ranges. Refresh the corresponding scaffold dependencies.
  
  Keep the AI assistant panel open when reopened during its exit animation, and
  restore keyboard focus to the launcher when the panel closes.

## 0.17.2

### Patch Changes

- [#191](https://github.com/modern-admin/modern-admin/pull/191) [`76d0443`](https://github.com/modern-admin/modern-admin/commit/76d044362eaf8dd0c3eaef87774b23f71cb6db29) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Update the NestJS, Better Auth, BullMQ, Redis, AI SDK, S3, and WebSocket dependencies.
  Refresh Radix UI, Tiptap, form tooling, and Vite, including the versions used by new
  scaffolds. Update TypeScript and Bun types across the workspaces.

## 0.17.0

### Minor Changes

- [#186](https://github.com/modern-admin/modern-admin/pull/186) [`457552a`](https://github.com/modern-admin/modern-admin/commit/457552ad794ca5113dd516ee27587ab65e48d346) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Fill empty count and sum buckets with zero by default at minute and hour resolution. Open the resource list from an observed count point with the point's UTC interval and group filters, and keep the dashboard tab in browser history.

### Patch Changes

- [#186](https://github.com/modern-admin/modern-admin/pull/186) [`457552a`](https://github.com/modern-admin/modern-admin/commit/457552ad794ca5113dd516ee27587ab65e48d346) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Add an activity side panel with unread notifications and recent background exports, bulk edits, assistant tasks, and media tasks. Open it from the notification bell on any admin screen. Existing job permissions apply to cancellation, retry, reports, and downloads.
  
  Add per-user analytics alerts with consecutive measurement windows, recovery notifications, and a configurable repeat interval. Alerts use the dashboard metric's source aggregation and a current identity resolved with `analyticsAlerts.resolveCurrentAdmin` or the background export resolver. Alert rules and read markers use the existing configuration store's atomic writes. Hosts can inject `AnalyticsAlertsService` to provision example rules.
  
  Wrap tab strips to fit narrow layouts without scrollbars.

- [#186](https://github.com/modern-admin/modern-admin/pull/186) [`457552a`](https://github.com/modern-admin/modern-admin/commit/457552ad794ca5113dd516ee27587ab65e48d346) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Let dropdowns and other floating panels extend beyond dialogs and sheets without changing the modal's scroll area.

- [#186](https://github.com/modern-admin/modern-admin/pull/186) [`457552a`](https://github.com/modern-admin/modern-admin/commit/457552ad794ca5113dd516ee27587ab65e48d346) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Highlight inline code in rendered rich text, including assistant responses, and hide decorative backticks added by the typography styles.

## 0.16.0

### Minor Changes

- [#177](https://github.com/modern-admin/modern-admin/pull/177) [`0c3c16e`](https://github.com/modern-admin/modern-admin/commit/0c3c16e88a0a514e2b8f6cb0cc285459786039b4) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Add stat, gauge and bar gauge panels and a dashboard layout editor with drag, resize and keyboard controls. Existing charts retain their initial order and width until a grid layout is saved.

- [#177](https://github.com/modern-admin/modern-admin/pull/177) [`0c3c16e`](https://github.com/modern-admin/modern-admin/commit/0c3c16e88a0a514e2b8f6cb0cc285459786039b4) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Support live monitoring dashboards with sub-day windows, first/last readings, deltas, per-second rates, percentiles, boolean availability, compact heartbeat strips, state timelines, heatmaps, thresholds and explicit missing-data policies.

## 0.15.2

### Patch Changes

- [#173](https://github.com/modern-admin/modern-admin/pull/173) [`7ac941c`](https://github.com/modern-admin/modern-admin/commit/7ac941c1a9ba53118dda148ac2d5beceabfe0005) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Refresh stable dependencies across the framework. This includes Better Auth,
  the AI SDK, BullMQ, ioredis, GraphQL WebSocket support, Radix UI, Tiptap, and Vite.
  Align generated projects and custom UI workspaces with the updated dependencies,
  and use Redis 8.12.1 in the generated Compose configuration.

- [#175](https://github.com/modern-admin/modern-admin/pull/175) [`950075c`](https://github.com/modern-admin/modern-admin/commit/950075c4d225fd43ced2693ba4d5f0b25791b260) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Update the AI SDK integrations, BullMQ, S3 support, GraphQL WebSocket transport,
  form resolvers, icons, and date picker. The scaffold now uses Redis 8.12.2.

## 0.15.1

### Patch Changes

- [#162](https://github.com/modern-admin/modern-admin/pull/162) [`cf49fc0`](https://github.com/modern-admin/modern-admin/commit/cf49fc059b9b72cfa25a0683e160ee2e1723ebcc) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Update runtime and peer dependencies, including Better Auth, NestJS, the AI SDK,
  BullMQ, ioredis, Tiptap, and Vite. Align generated app and custom UI dependencies
  with the framework. New scaffolded projects use PostgreSQL 19 and Redis 8.12 for
  local development.

## 0.15.0

### Patch Changes

- [#144](https://github.com/modern-admin/modern-admin/pull/144) [`e5e7034`](https://github.com/modern-admin/modern-admin/commit/e5e7034b7cdd81682bbcbdbdf86ceca92f27af52) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Update Better Auth, NestJS, GraphQL WebSocket, React Hook Form, Tiptap, Vite, and the AI SDK.
  Keep the generated app's dependency pins aligned with the published packages.

## 0.14.1

### Patch Changes

- [#128](https://github.com/modern-admin/modern-admin/pull/128) [`c4a4411`](https://github.com/modern-admin/modern-admin/commit/c4a44111ac74b64fe2e7c23ebb5dd0898b43f7f8) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Update external dependencies to their latest stable releases, including NestJS,
  GraphQL, Better Auth, BullMQ, the AI SDK, Tiptap, and the frontend toolchain. Keep
  peer requirements, generated host and custom UI dependencies, and installation
  instructions aligned. Refresh transitive dependencies and the ProseMirror model
  override; update Playwright and its matching CI image together.

- [#127](https://github.com/modern-admin/modern-admin/pull/127) [`96b3665`](https://github.com/modern-admin/modern-admin/commit/96b36656d915a663d42ee7d6e901ecda31295205) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Keep required date and datetime fields in form-library validation so empty values
  show translated form errors and receive focus instead of blocking submission with
  native browser validation. Preserve the accessible required state.

## 0.14.0

### Minor Changes

- [#125](https://github.com/modern-admin/modern-admin/pull/125) [`b9849af`](https://github.com/modern-admin/modern-admin/commit/b9849af66ad788f0ca12f4ce237666a4b386c49e) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Complete the UI kit with semantic status and chart colors, accessible composite
  fields, React 19 ref props, and shared alert, spinner/loading-button, pagination,
  radio/toggle group, input group, progress, slider, hover card and button group
  components. Replace duplicated controls in React and add a localized component
  gallery, interaction tests and automated accessibility checks.
  
  Preserve external slider labels and focus invalid many-to-many fields through
  both picker variants, including their validation descriptions.
  
  Theme migration: color tokens now contain complete CSS colors. Wrap existing bare
  HSL channel overrides in `hsl(...)` and remove `hsl(var(--token))` wrappers in custom
  CSS. The placeholder `VERSION` export is removed. Legacy label/ARIA props and the
  old Form layout helpers remain available as deprecated compatibility APIs; use
  `labels`, standard `aria-*` attributes and `Field` for new code.

### Patch Changes

- [#123](https://github.com/modern-admin/modern-admin/pull/123) [`73efe60`](https://github.com/modern-admin/modern-admin/commit/73efe608d2dd40a821b0c842ded54223e8e35672) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Hide the tab focus ring after mouse or touch input while preserving keyboard focus indicators and the active tab underline.

- [#116](https://github.com/modern-admin/modern-admin/pull/116) [`4887e48`](https://github.com/modern-admin/modern-admin/commit/4887e4889c3cb6181d891717f0d0861e8a8c3835) Thanks [@dependabot](https://github.com/apps/dependabot)! - Update React Hook Form to 7.91.0 and its validation resolvers to 7.0.2.

- [#118](https://github.com/modern-admin/modern-admin/pull/118) [`e1bbb6a`](https://github.com/modern-admin/modern-admin/commit/e1bbb6a795b2fb46c3706a7c8849f5a664fa1bef) Thanks [@dependabot](https://github.com/apps/dependabot)! - Update the Tiptap editor packages together to 3.32.2.

- [#119](https://github.com/modern-admin/modern-admin/pull/119) [`4e38081`](https://github.com/modern-admin/modern-admin/commit/4e38081103a9ec826385f13dcbefd6df8e38b065) Thanks [@dependabot](https://github.com/apps/dependabot)! - Update runtime dependencies and Bun/Node development types, keeping queue peers and generated host dependencies aligned.

## 0.13.1

### Patch Changes

- [#106](https://github.com/modern-admin/modern-admin/pull/106) [`1ff58a6`](https://github.com/modern-admin/modern-admin/commit/1ff58a6be1712941ceb4e25ed8dc199c389c4489) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Publish the UI package on the same release line as the custom UI generator so
  new hosts can install the dependencies added by `modern-admin setup-ui`.

## 0.12.0

### Patch Changes

- [#98](https://github.com/modern-admin/modern-admin/pull/98) [`29c3a22`](https://github.com/modern-admin/modern-admin/commit/29c3a220a81cfa7018eada015fa6644edadab720) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Update external dependencies to the latest stable releases and pin the tested
  versions across packages and generated projects. Refresh the lockfile, move form
  resolvers to v6, and keep TypeScript 7 declaration builds working with the
  TypeScript 6 API alias and an updated unplugin-dts patch.
  
  Align Better Auth lookup indexes across the canonical Prisma and Drizzle
  schemas, reference app, and CLI scaffold. Existing installations should add
  missing indexes through their ORM migration workflow; the Prisma generator
  preserves existing models. The 1.7.5 → 1.7.12 upgrade itself adds no columns.
  
  Include `prisma.config.ts` in generated hosts so Prisma 7 database commands
  receive `DATABASE_URL` and the configured migration directory.

- [#100](https://github.com/modern-admin/modern-admin/pull/100) [`f26698c`](https://github.com/modern-admin/modern-admin/commit/f26698cc8743e222bf1442fd982da22783530e6f) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Keep toast notifications interactive over modal surfaces, supporting close buttons
  and swipes in every direction without dismissing the underlying dialog. Let info
  hints toggle on tap while preserving mouse hover and keyboard focus tooltips.

## 0.11.0

### Patch Changes

- [#76](https://github.com/modern-admin/modern-admin/pull/76) [`8b8b07e`](https://github.com/modern-admin/modern-admin/commit/8b8b07e152701cdcaa2c7c7f53704b3610787811) Thanks [@SergiyIva](https://github.com/SergiyIva)! - `TimeSeriesChart`: render the legend as plain DOM below the plot instead of Recharts' in-chart `<Legend>`. Wrapped legend rows were subtracted from the chart box, so a chart with many series (a `groupBy` breakdown) collapsed to a few pixels of plot on narrow cards. The legend now stacks under the chart, caps its own height (scrollable, tighter on narrow containers) and keeps click-to-toggle plus hover/focus dimming.

- [#51](https://github.com/modern-admin/modern-admin/pull/51) [`be19e9e`](https://github.com/modern-admin/modern-admin/commit/be19e9e9b331bafe23702ee2244b7b29db68c772) Thanks [@dependabot](https://github.com/apps/dependabot)! - Update @tiptap/pm to 3.31.3, @tiptap/react to 3.31.3, @tiptap/starter-kit to 3.31.3 and validate compatibility with the current stable releases.

- [#61](https://github.com/modern-admin/modern-admin/pull/61) [`6b3490f`](https://github.com/modern-admin/modern-admin/commit/6b3490ff10549c0e586a8a92267c11a5920c1f64) Thanks [@dependabot](https://github.com/apps/dependabot)! - Update react to 19.3.0, react-dom to 19.3.0, @types/react to 19.3.0, @types/react-dom to 19.3.0, react-hook-form to 7.88.0 and validate compatibility with the current stable releases.

- [#63](https://github.com/modern-admin/modern-admin/pull/63) [`f0aa056`](https://github.com/modern-admin/modern-admin/commit/f0aa0564aae700ca7b83746087bf6fb7911e3dc6) Thanks [@dependabot](https://github.com/apps/dependabot)! - Update @types/bun to 1.4.2, bullmq to 6.3.8, @types/node to 26.6.2, @changesets/changelog-github to 1.0.1, @changesets/cli to 3.0.3, zod to 4.6.5, jose to 6.2.12, @scalar/nestjs-api-reference to 1.2.19, lucide-react to 1.47.0, dompurify to 3.4.15, marked to 18.0.13 and validate compatibility with the current stable releases.

- [#74](https://github.com/modern-admin/modern-admin/pull/74) [`afdb6ef`](https://github.com/modern-admin/modern-admin/commit/afdb6eff2ddd0399ce81425cafa94bb2f7ec1109) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Update tailwind-merge to 3.7.0 and validate compatibility with the current stable releases.

- [#76](https://github.com/modern-admin/modern-admin/pull/76) [`8b8b07e`](https://github.com/modern-admin/modern-admin/commit/8b8b07e152701cdcaa2c7c7f53704b3610787811) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Wrap unbreakable record values instead of letting them overflow the card. Values with no break opportunity (api keys, hashes, urls without hyphens, pasted long words) ran past the container on narrow viewports and were clipped: show-view text, textarea values, the rich-text body and reference badges now use `wrap-anywhere`.

## 0.10.0

### Patch Changes

- [#42](https://github.com/modern-admin/modern-admin/pull/42) [`d7ba345`](https://github.com/modern-admin/modern-admin/commit/d7ba3455830e56f86409c912609e22014e04f802) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Move the toolchain to TypeScript 7 and replace ESLint with oxlint + Prettier.
  Dropping `typescript-eslint` (whose peer pinned `typescript <6.1`) unblocked the
  TypeScript 7 native compiler, which now handles both typecheck and build emit.
  This is a build-time change only — no runtime or public API changes; packages
  are rebuilt with the TS 7 compiler.

- [#40](https://github.com/modern-admin/modern-admin/pull/40) [`cd7e365`](https://github.com/modern-admin/modern-admin/commit/cd7e3659dd1a9c08438edbce726694e4244db32c) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Refresh the monorepo to the latest stable dependency lines. Headline: NestJS
  11 -> 12 across every transport package (`nest`, `graphql`, `queue`,
  `realtime`, `feature-upload`) — including `@nestjs/swagger` 12 and
  `@nestjs/bullmq` 12 — which raises the `@nestjs/*` peer range to `^12`, so
  consumers must move to NestJS 12 as well. Also on bun 1.4 (`@types/bun` 1.4).
  
  Other lines bumped to current stable: Prisma 7.10, BullMQ 6.3, better-auth
  1.7.2, Zod 4.5, jose 6.2, TanStack Query/Router/Table, lucide-react 1.37,
  react-hook-form 7.86, TipTap 3.30.5, Vite 8.2.2, and the AI SDK (`ai` 7.0.84).
  Prisma stays on the 7.x stable line (8.0 is still a release candidate).

- [#44](https://github.com/modern-admin/modern-admin/pull/44) [`86b07c4`](https://github.com/modern-admin/modern-admin/commit/86b07c45dc99542f0377d86847c3b9636666e16a) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Render tooltips in the document body so they are not clipped by dialog and sheet boundaries.

## 0.9.0

### Patch Changes

- [#39](https://github.com/modern-admin/modern-admin/pull/39) [`5118d63`](https://github.com/modern-admin/modern-admin/commit/5118d63c9e3db18c7e0ce6202c13ab02833780db) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Cap `DialogContent` height at the viewport (`max-h-[calc(100dvh-2rem)]`) and
  scroll overflow instead of clipping it. Tall modals (e.g. the media generation
  form) previously rendered content below the fold with no way to reach it. The
  close button is pinned above the scrolled content, and call-sites can still
  override `max-h`/`overflow`/padding via `className` (command palette, chart
  builder).

- [#39](https://github.com/modern-admin/modern-admin/pull/39) [`5118d63`](https://github.com/modern-admin/modern-admin/commit/5118d63c9e3db18c7e0ce6202c13ab02833780db) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Fix the `MediaPreview` URL text overflowing its container on the show page. The
  URL now renders on its own line under the "Preview" button, fills the available
  width, and truncates in the **middle** (`http://…/thumb.png`) so both the origin
  and the file name stay visible — instead of spilling past narrow columns or
  clipping only the (most useful) tail. The full URL remains in a `title` tooltip.

- [#39](https://github.com/modern-admin/modern-admin/pull/39) [`5118d63`](https://github.com/modern-admin/modern-admin/commit/5118d63c9e3db18c7e0ce6202c13ab02833780db) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Stop the `Select` dropdown from reserving a permanent 24px slot above the first
  and below the last option. The scroll chevrons are now absolutely positioned
  overlays that Radix only mounts while the list can scroll, so short lists no
  longer render large empty gaps and the list still doesn't jump when the buttons
  appear/disappear mid-scroll.

## 0.7.0

### Minor Changes

- [#26](https://github.com/modern-admin/modern-admin/pull/26) [`18a001e`](https://github.com/modern-admin/modern-admin/commit/18a001e875d4c5fa4b56592fbe9b1b54f9191558) Thanks [@zingerman-dev](https://github.com/zingerman-dev)! - Implement the 22 findings from the v0.5.0 audit: supported whitelabeling and UI-string
  overrides, an access-filtered and authenticated `/admin/api/config`, accessible names on the
  record editor, and the removal of nine declared-but-never-read public options.
  
  Contains behaviour changes that need a conscious upgrade:
  
  - `GET /admin/api/config` now requires a session. Its anonymous branch also no longer skips
    the `isAccessible` / `isVisible` filtering the authenticated branch performed, so an
    anonymous caller can never see more of the schema than an authenticated one. Opt back into
    anonymous access with `ModernAdminModule.forRoot({ publicConfig: true })`.
  - `ModernAdminModule.forRootAsync` takes an explicit `aiAssistant?: boolean` and throws at
    boot when it disagrees with the options the factory returned. Hosts that configure the AI
    assistant asynchronously must add `aiAssistant: true`.
  - `?sortBy=` is validated against `isSortable()` and returns 400 instead of reaching the ORM.
  - `IQueryableLogStore.list()` defaults to 50 rows in both shipped stores.
  - Production source maps are off by default (`AdminAppConfigOptions.sourcemap`), and `.map`
    files are excluded from the `@modern-admin/web` tarball.
  - `ModernAdminStaticUiModule` rejects a root mount (`path: '/'`) at boot.
  - The HTTP cache interceptor is bound to the admin controllers instead of `APP_INTERCEPTOR`.
  - `TimeSeriesQuery.filters` is removed and `StreamOptions.cursor` throws in the offset-based
    base implementation, rather than both being silently ignored.
  
  Covered by 30 new tests across core, nest, adapter-prisma and system-prisma.

## 0.6.0

### Patch Changes

- [`3d2a207`](https://github.com/modern-admin/modern-admin/commit/3d2a2077a466e87da55bf162dcafdb9a8b9bd652) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Refresh the monorepo to the latest stable dependency lines, including
  TypeScript 7, Vite 8.2, TanStack Table 9, BullMQ 6, ioredis 6, Prisma 7.9,
  NestJS 11.2, and the current React/UI toolchain. The table integration now
  uses TanStack Table 9's explicit feature API, and the queue lock processor uses
  BullMQ 6's backend client API. TypeScript 6 remains installed only as the
  temporary JavaScript Compiler API compatibility layer required by ESLint and
  declaration tooling while project compilation runs on TypeScript 7.

## 0.5.0

### Minor Changes

- [`4251f7a`](https://github.com/modern-admin/modern-admin/commit/4251f7a6ea01ad80fbd5515a27cec2e138d2ccb5) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Harden server caching across processes and expose cache observability.

### Patch Changes

- [`4251f7a`](https://github.com/modern-admin/modern-admin/commit/4251f7a6ea01ad80fbd5515a27cec2e138d2ccb5) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Added localized text search for resources on the admin home page and hid the
  native search reset control when an Input provides its own clear button. Select
  menus now retain their height after the down-scroll indicator disappears.
  JSON properties in the show view now offer a copy button.

## 0.4.2

### Patch Changes

- [`3ad467e`](https://github.com/modern-admin/modern-admin/commit/3ad467edaf7f219843d5468f39ceb1a9a09b0383) Thanks [@SergiyIva](https://github.com/SergiyIva)! - fix(ui): keep floating layers usable on mobile

  Floating content (Popover, Select, DropdownMenu incl. submenus, Tooltip) now
  portals into the enclosing Dialog / AlertDialog / Sheet instead of
  `document.body`. Radix wraps modal content in `react-remove-scroll`, which only
  lets touch gestures through inside that subtree — a dropdown portaled to the
  body rendered fine but could not be scrolled with a finger while the filter
  sheet was open.

  They also get a default `collisionPadding` that folds in the mobile browser's
  visual-viewport insets (URL bar, on-screen keyboard), so a layer that flips
  above its trigger no longer lands behind browser chrome, and they cap their
  height to the available viewport space — the reference combobox and the column
  filter popover now shrink their list instead of overflowing off-screen, keeping
  the search field visible.

- [`3ad467e`](https://github.com/modern-admin/modern-admin/commit/3ad467edaf7f219843d5468f39ceb1a9a09b0383) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Added user friendly chart's filters and selector component adoptation for mobile view

## 0.4.1

### Patch Changes

- [`d39e559`](https://github.com/modern-admin/modern-admin/commit/d39e559e5e1cdf9fdbba9cd53f3cdf386af6baee) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Stop `datetime` values drifting by the browser↔server timezone offset on save.

  `DatePicker` in `mode="datetime"` emitted browser-local wall time with no
  offset (`2026-08-04T15:00`). Per spec, `new Date(...)` resolves an offset-less
  date-time in the _running process's_ timezone, so the Prisma adapter stored a
  different instant than the user picked whenever the two timezones differed —
  and because the show/edit views render the instant back in browser-local time,
  re-saving an untouched record shifted it again. With a browser on UTC+3 and an
  API on UTC (the default in a plain Docker image), three hours were added per
  round trip.

  - `@modern-admin/ui` now emits a full UTC instant (`toISOString()`) for
    datetime. The visible text input keeps its human-readable
    `yyyy-MM-dd HH:mm` shape; only the wire format changed. `mode="date"` is
    unaffected — a bare `yyyy-MM-dd` is already spec'd to parse as UTC midnight.
  - `@modern-admin/core` exports `parseDateValue`, which reads an offset-less
    date-time as UTC instead of inheriting `process.env.TZ`, and uses it when
    coercing filter values. `@modern-admin/adapter-prisma` uses it when
    normalising `DateTime` writes. Explicit offsets (`Z`, `+03:00`) are honoured
    as given. This keeps older clients, form posts and hand-written API calls
    correct without depending on deployment config.

- [`d39e559`](https://github.com/modern-admin/modern-admin/commit/d39e559e5e1cdf9fdbba9cd53f3cdf386af6baee) Thanks [@SergiyIva](https://github.com/SergiyIva)! - fixed timezone gap, filter list by default

## 0.4.0

### Minor Changes

- [`48edd1d`](https://github.com/modern-admin/modern-admin/commit/48edd1da4dee37357d6c550f1e0a5df0e2e54cdc) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Fix styling and bundling for apps that build their own copy of the admin SPA.

  Three bugs made a custom SPA impossible to build against the published
  packages, forcing consumers to fork `@modern-admin/web` wholesale:

  - **Tailwind classes went missing.** `@modern-admin/ui/styles.css` scanned its
    sibling with `@source "../../react/src/**"`, a relative hop that only
    resolves when node_modules is hoisted. Under bun's isolated store (or pnpm)
    it matched zero files and every class used only by `@modern-admin/react` —
    the whole login page — was dropped from the bundle. Each package now scans
    itself, and apps import the new `@modern-admin/react/styles.css`, which
    composes `@modern-admin/ui/styles.css` on top. `@import` resolves package
    specifiers; `@source` never could.
  - **The published output was unimportable.** The shared React tsconfig used
    `jsx: "preserve"`, so `tsc` wrote `foo.jsx` to disk while rewriting import
    specifiers to `foo.js` — bundlers building against `dist/` failed with
    unresolved imports. Now `jsx: "react-jsx"`.
  - **No supported way to build a custom bundle.** `@modern-admin/web/vite` now
    exports `defineAdminAppConfig()` with the dev server, the
    `dist/standalone/` layout `ModernAdminStaticUiModule` expects, precompressed
    assets and prefetch hints. `packages/web` uses the same factory, so the two
    cannot drift.

  **Breaking:** `mount()` no longer imports the stylesheet — a second Tailwind
  root would compile the framework CSS twice and without the app's own
  `@source`. Apps calling `mount()` directly must now import
  `@modern-admin/react/styles.css` themselves, ideally from their own Tailwind
  root. The prebuilt standalone bundle is unaffected.

## 0.3.4

### Patch Changes

- [`596ad7d`](https://github.com/modern-admin/modern-admin/commit/596ad7dd27ec3da2538afcbeb342cac1e707c8e5) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Fixed sidebar animations performance and resource actions config

## 0.3.2

### Patch Changes

- [`cdc8639`](https://github.com/modern-admin/modern-admin/commit/cdc86393f211e8d10b856d9091baa910a11e739f) Thanks [@SergiyIva](https://github.com/SergiyIva)! - enhanced chart builder functionality

## 0.3.0

### Minor Changes

- [`69606d4`](https://github.com/modern-admin/modern-admin/commit/69606d4c2e2ee6204dde978fa59e4454e3ca7ac2) Thanks [@SergiyIva](https://github.com/SergiyIva)! - harden search fallback scan, avoid payload mutation in json-by-key, paginate cache invalidateTags, and make history writes fire-and-forget

## 0.2.1

### Patch Changes

- [`68ee72e`](https://github.com/modern-admin/modern-admin/commit/68ee72e721babf28158274b6fe98e3af8148cf92) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Republish with correct internal dependency ranges. 0.2.0 was published with internal `@modern-admin/*` dependencies pinned to the stale exact version `0.1.1` (bun substitutes `workspace:` ranges from a bun.lock that `changeset version` had not refreshed), which broke consumers with nested-copy resolution errors (`Export named 'recordsTag' not found`). Internal ranges are now published as `^<version>` (`workspace:^`), the release pipeline syncs bun.lock workspace versions after versioning, and publishing aborts if a packed tarball carries a wrong internal range.

## 0.2.0

### Minor Changes

- [`64f17a6`](https://github.com/modern-admin/modern-admin/commit/64f17a63626ab2990aee38fb035469aed8992e99) Thanks [@SergiyIva](https://github.com/SergiyIva)! - cache layer, realtime updates and bundle enhanced

## 0.1.1

### Patch Changes

- [`c151019`](https://github.com/modern-admin/modern-admin/commit/c151019f159f41c1574ae6993f582bfd21987983) Thanks [@SergiyIva](https://github.com/SergiyIva)! - Add npm package metadata: a per-package README (install + links back to the Modern Admin repo) plus `homepage` and `keywords` fields for better discoverability on npm.
