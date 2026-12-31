# Design

## Source of truth
- Status: Active
- Date: 2026-12-29
- Product surfaces: browser-based developer toolbox with a console home and six focused workspaces (JSON, SQL, XML, Hex/charset, network diagnostics, and Cron), served as a static GitHub Pages site.
- Evidence reviewed: product brief, open-source references, browser constraints, and repository state before implementation.

## Brand
- Personality: calm, exact, modern, and quietly technical.
- Trust signals: immediate feedback, precise error locations, predictable controls, and explicit local-only processing.
- Avoid: generic purple gradients, glassmorphism, neon glow, oversized rounded cards, decorative emoji, and gratuitous motion.

## Product goals
- Goals: make JSON, SQL, XML, Hex/charset conversion, network diagnostics command generation, and Cron schedule analysis fast, safe, and pleasant to use every day.
- Non-goals: accounts, cloud sync, history, file upload, server-side processing, offline installation, and runtime plugins.
- Success signals: a first-time visitor can identify and run a tool in seconds; repeated users can switch tools and execute with the keyboard.

## Personas and jobs
- Primary persona: a developer working on a desktop browser who frequently inspects structured text, byte encodings, and scheduled jobs.
- Jobs: format or minify text without corrupting data; understand errors at a precise location; generate outbound and return network test commands; inspect future Cron runs; copy the result confidently.

## Information architecture
- Persistent tool navigation with JSON, SQL, XML, Hex/charset, network diagnostics, and Cron workspaces.
- Hash routes: `#/json`, `#/sql`, `#/xml`, `#/hex`, `#/network`, `#/cron`.
- The console header provides a direct GitHub repository link without leaving the static-site model.
- Command search is available from every workspace through `Ctrl/Cmd+K`.
- Each workspace's primary action runs with `Ctrl/Cmd+Enter`; the shortcut is inactive while a dialog is open.

## Design principles
- The editor is the primary surface; chrome stays compact.
- Precision beats decoration. Every state has one clear visual treatment.
- Results are never silently rewritten or stored.
- Motion explains change and never delays work.

## Visual language
- Light canvas `#F7F7F5`, raised surface `#FFFFFF`, graphite text `#17191C`, muted text `#66707C`, indigo accent `#4058D6`.
- Dark canvas `#0E1013`, raised surface `#15181D`, text `#F1F3F5`, muted text `#9DA5B1`, indigo accent `#91A2FF`.
- Semantic colors use low-saturation red, green, and amber; dark values are separately tuned.
- Typography: self-hosted Inter Variable, Noto Sans SC Variable, and JetBrains Mono Variable. UI text is 13–14px; code is 13px with 21px line height.
- Geometry: 4px base grid, 8px rhythm, 32/36px controls, 8px compact radius, 12px panel radius, 16px overlay radius, 1px borders.
- Elevation: tonal surface steps, 1px borders, a subtle inner highlight, and short soft shadows. No heavy drop shadows.
- Iconography: Lucide icons at 1.75px stroke; no emoji as controls.
- Motion: 120ms micro-feedback, 180ms state changes, 240ms overlays; smooth deceleration, no bounce.

## Components
- Console home: full-width header, GitHub repository link, centered search hero, filter chips, and six tool cards with restrained hover elevation.
- App shell: sidebar at desktop, icon rail at medium widths, top switcher on mobile.
- Workbench: options bar, paired input/output editors, status strip, primary and secondary actions.
- Cron workbench: compact expression editor, preset strip, schedule summary, field breakdown, and timezone-aware upcoming run list.
- Network workbench: outbound/return endpoint cards, platform and probe options, command cards with explicit copy actions, stale/error states, and an external node-directory reference. It generates commands only and never performs a probe.
- Editor: CodeMirror 6 with shared theme, language highlighting, read-only mode, search, and focus styling.
- Controls: button, segmented control, select, switch, icon button, badge, inline error, command dialog, toast-free copy feedback.
- Every component documents hover, focus-visible, pressed, disabled, loading, success, error, and stale states through tokens.

## Accessibility
- Target WCAG 2.2 AA for contrast, semantics, and focus visibility.
- All operations are keyboard reachable; dialogs trap and restore focus.
- Status and errors use text or icons in addition to color.
- Respect `prefers-reduced-motion`; disable transforms and shorten fades.

## Responsive behavior
- `>= 1024px`: 224px navigation sidebar and split workbench.
- `769–1023px`: 72px icon rail.
- `<= 768px`: top mobile header and horizontally arranged tool tabs; console cards collapse to one column.
- `< 960px`: input/output become tabs rather than side-by-side panels; Cron and network result panels stack.
- Console tool grid: 3 columns above 1080px, 2 columns at 769–1080px, 1 column at 768px and below.
- Editors must never cause page-level horizontal overflow.

## Interaction states
- Idle: empty editors show concise guidance and a sample action.
- Running: inline progress indicator and cancel action; previous result is not presented as current.
- Success: result panel receives focus-visible status and copy action; no blocking toast.
- Error: inline error strip with message and line/column or byte offset; no partial output.
- Stale: old result remains visible with a clear “input changed” badge until rerun.
- Empty: actions that require input are disabled; console search shows a clear-filter recovery action when no tools match.

## Content voice
- Direct, calm, concise Chinese with familiar technical terms.
- Buttons use verbs: 格式化, 压缩, 转换, 解析并预览, 复制, 清空.
- Errors state what failed and where, without blame or filler.

## Implementation constraints
- React, TypeScript, Vite, CodeMirror 6, CSS custom properties, no pre-styled component framework.
- Static output with relative asset URLs and hash routing for GitHub Pages.
- No external runtime requests, analytics, CDN assets, or input persistence.
- Visual regression baselines cover 1440×900 light/dark and 390×844 mobile for the console home and tool workspaces.

## Open questions
- None blocking the first release.