# Max Mode Whitelist Plan for Cursor

## Goal

Build a local tool that lets specific whitelisted models bypass Cursor's local "Max only" behavior, so custom-added third-party models can run without Cursor forcing Max Mode and accidentally consuming the wrong context window or pricing path.

## Recommended Delivery Form

Do not build this as a Cursor plugin first.

Build it as a standalone local CLI, with an optional small app wrapper later.

Why:

- the real mechanism is an unsupported local app patch
- a CLI is easier to make deterministic, scriptable, and reversible
- a CLI is easier to rerun after Cursor upgrades
- a GUI wrapper can be added later without changing the patch engine

## Critical Constraint

Cursor's supported plugin system is not a frontend extension API.

From the current official plugin manifest and examples, a plugin can package:

- `commands`
- `agents`
- `skills`
- `rules`
- `hooks`
- `mcpServers`

There is no manifest field for:

- renderer/UI extensions
- preload scripts
- React component overrides
- model selector patches
- runtime interception of internal frontend state

That means a pure Cursor plugin cannot directly disable a renderer-side Max Mode guard.

## Product Shape

Treat this as one primary tool plus one optional wrapper:

1. A standalone CLI patcher that modifies Cursor's installed desktop bundle or its runtime-loaded model metadata.
2. An optional small app wrapper that calls the CLI for inspect, patch, verify, and restore actions.

The CLI is the real product.
Any app wrapper is just convenience.

## Architecture

### 1. Standalone CLI: `max-off`

Purpose:

- provide install, verify, and restore commands
- keep the whitelist config in one place
- make patching repeatable after Cursor upgrades
- fail closed on unsupported versions

Suggested repo layout:

```text
max-off/
├── package.json
├── README.md
├── bin/
│   └── max-off.mjs
├── src/
│   ├── cli.mjs
│   ├── detect-cursor-build.mjs
│   ├── patch-max-only-check.mjs
│   ├── verify-max-only-check.mjs
│   ├── restore-backup.mjs
│   ├── config.mjs
│   ├── anchors/
│   │   └── cursor-3.1.15.mjs
│   └── util/
├── config/
│   └── whitelist.example.json
└── docs/
    ├── patching.md
    ├── recovery.md
    └── version-support.md
```

Recommended runtime locations:

```text
~/.config/max-off/whitelist.json
~/.local/state/max-off/
├── backups/
├── fingerprints/
└── logs/
```

### 2. Optional wrapper app

Purpose:

- provide buttons for:
  - inspect
  - patch
  - verify
  - restore
  - edit whitelist
- show installed Cursor version and patch status

This wrapper should reuse the CLI, not duplicate patch logic.

Good later options:

- a tiny Tauri app
- a menubar app
- a Raycast command set
- a simple local web UI that shells out to the CLI

## CLI Surface

Recommended commands:

```bash
max-off inspect
max-off patch
max-off verify
max-off restore
max-off whitelist add <model-id>
max-off whitelist remove <model-id>
max-off whitelist list
max-off doctor
max-off diff
```

Recommended behaviors:

- `inspect`
  - detect Cursor install path
  - detect version
  - compute bundle fingerprint
  - report supported or unsupported
- `patch`
  - require exact version support
  - create backup
  - apply whitelist-aware patch
  - write patch marker and metadata
- `verify`
  - confirm patch marker
  - confirm whitelist present
  - confirm target anchor still matches expected post-patch state
- `restore`
  - restore the last clean backup for the detected version
- `doctor`
  - print likely failure causes after Cursor updates
- `diff`
  - show before and after snippets around the patch point

## Current Machine Recon

Local install found:

- app path: `/Applications/Cursor.app`
- version: `3.1.15`
- main desktop bundle: `/Applications/Cursor.app/Contents/Resources/app/out/vs/workbench/workbench.desktop.main.js`

Promising patch targets already present in that bundle:

- `doesModelSupportNonMaxMode(modelName)`
- `doesModelSupportMaxMode(modelName)`
- UI flow that passes `showMaxConfirmation`

Most important current finding:

`doesModelSupportNonMaxMode(modelName)` currently resolves support by checking model metadata fields such as `supportsNonMaxMode`.

That is a better first patch target than a raw UI click path, because it likely affects the model capability decision closer to the source of truth.

## Patch Strategy

Use a version-aware static patch first. Avoid runtime injection unless static patching proves too brittle.

### Preferred approach: patch the compiled renderer bundle

Flow:

1. Detect installed Cursor version and app path.
2. Back up the target JS bundle or `app.asar`.
3. Find the capability predicate that marks a model as non-Max-capable or Max-only.
4. Replace that predicate with a wrapped version that respects the local whitelist.
5. Write a patch marker and fingerprint so reapply and verify are deterministic.
6. Reload Cursor and verify behavior in the model picker and request flow.

For Cursor `3.1.15`, start by patching `doesModelSupportNonMaxMode(modelName)` instead of patching the later `showMaxConfirmation` UI branch.

Recommended patch shape for this version:

```js
doesModelSupportNonMaxMode(e) {
  const t = this.normalizeModelList(e);
  if (t.length === 1 && whitelist.has(t[0])) return true;
  if (t.length > 1 && t.every(i => whitelist.has(i))) return true;
  // existing Cursor logic continues here
}
```

That preserves Cursor behavior for everything outside the whitelist.

### Fallback approach: patch model metadata instead of the predicate

If the guard is driven by model descriptors such as `supportsNonMaxMode: false` or equivalent flags, patch the local model metadata object for exact whitelisted IDs before the selector consumes it.

This is often more stable than replacing a later UI branch.

### Avoid as the first choice: runtime injection

Possible, but lower priority:

- wrapper launching Cursor with a preload shim
- Electron or Chromium devtools injection
- proxying network responses that return model metadata

These are harder to keep stable and harder to support across upgrades.

## Whitelist Design

Use exact IDs first. Add prefix or regex support only if needed.

Suggested config:

```json
{
  "cursorVersion": "3.1.x",
  "models": [
    "openrouter/anthropic/claude-4.5-sonnet",
    "openrouter/google/gemini-2.5-pro"
  ]
}
```

Rules:

- default deny
- exact ID match
- optional `reason` field for auditability
- optional `expectedContextWindow` field for verification tooling

Expanded form if needed later:

```json
{
  "models": [
    {
      "id": "openrouter/google/gemini-2.5-pro",
      "reason": "Provider supports larger context without Cursor Max Mode",
      "expectedContextWindow": 1048576
    }
  ]
}
```

## Implementation Phases

### Phase 0: recon

Goal:
identify exactly where Cursor decides a model is Max-only on the target installed version.

Tasks:

- locate Cursor install path on macOS
- inspect `app.asar` or unpacked resources
- search bundle strings for `max`, `maxOnly`, model metadata, and selector labels
- map the function or model object shape involved
- record file path, bundle hash, and patch anchor

Exit criteria:

- one stable patch point identified for the current Cursor build

### Phase 1: scaffold CLI

Goal:
create a local CLI that owns config and operator workflows.

Tasks:

- add CLI entrypoint
- add `README.md`
- add help for inspect, patch, verify, and restore
- define `config/whitelist.example.json`
- define runtime config path under the user home directory

Exit criteria:

- CLI runs locally and prints help and inspect output

### Phase 2: implement patcher

Goal:
make patch application repeatable and reversible.

Tasks:

- implement build detection
- implement backup creation
- implement patch apply logic
- implement restore logic
- implement verify logic

Exit criteria:

- patch can be applied twice safely without duplicate edits
- restore returns the installation to the pre-patch state

### Phase 3: verification

Goal:
prove whitelist behavior and avoid collateral damage.

Tasks:

- verify whitelisted models do not force Max Mode
- verify non-whitelisted Max-only models still behave normally
- verify model picker still renders
- verify chat and composer requests still route correctly
- verify context-window labels if available

Exit criteria:

- behavior matches whitelist expectations for both allowed and blocked models

### Phase 4: upgrade handling

Goal:
survive Cursor updates with minimal manual work.

Tasks:

- store bundle fingerprint for supported versions
- fail closed on unknown bundle hashes
- print a clear "needs re-baselining" message after Cursor updates
- add a dry-run mode that locates likely anchors without writing files

Exit criteria:

- updates do not silently apply a broken patch

## Safety Requirements

- always create a timestamped backup before writing
- fail closed if the expected anchor is not found exactly once
- never patch by broad regex without an exact fingerprint check
- add a restore command
- add a verify command
- keep the whitelist external to the compiled patch logic

## Main Risks

### 1. Unsupported surface

Cursor may change internal bundle structure at any release. This is the biggest risk.

### 2. Wrong patch point

If the selector UI check is not the only enforcement point, bypassing it may still fail later during request construction or server validation.

### 3. Semantic mismatch

A model may genuinely require Cursor Max Mode because Cursor couples Max Mode to pricing, routing, or tool behavior, not just context length.

### 4. Upgrade churn

Minified bundle patches are brittle. Expect to refresh anchors after updates.

## Decision

Do not frame this as "build a Cursor plugin that disables a frontend check."

Frame it as:

"Build a local CLI that manages an unsupported Cursor app patch, with a strict whitelist and safe rollback."

That is the simplest shape that matches the real mechanism.

## Minimal First Milestone

Ship the smallest useful version:

1. macOS-only
2. one exact whitelisted model ID
3. one supported Cursor version fingerprint
4. `inspect`, `patch`, `verify`, and `restore`
5. no regex matching
6. no automatic re-patching on upgrade
7. no GUI

## What to build next

If we move past planning, the next concrete step should be:

1. scaffold the CLI project
2. inspect the installed Cursor bundle on this machine
3. identify the exact `doesModelSupportNonMaxMode` patch anchor for Cursor `3.1.15`
4. only then implement the patch script against that exact build
