# max-off

`max-off` is a Bun-based local CLI for patching Cursor's local model capability checks so exact whitelisted model IDs can be treated as non-Max-capable by the renderer.

This tool is intentionally narrow:

- it patches exact model IDs, not fuzzy names
- it is version-gated to exact Cursor builds
- it keeps a local backup before writing
- it fails closed on unknown bundle hashes or unsupported versions

Current supported Cursor build:

- `3.1.15`

Default whitelist seed:

- `claude-opus-4-7-thinking-max`

## Why this exists

Some custom-added third-party models are incorrectly treated by Cursor's local frontend logic as requiring Cursor Max Mode.

In this tool, `max` inside a model ID such as `claude-opus-4-7-thinking-max` is treated as ordinary model naming. It does not imply Cursor Max Mode. Only exact whitelisted IDs are overridden.

## Quick Start

Inspect the current install:

```bash
bun run ./bin/max-off.mjs inspect
```

Apply the patch with the current whitelist:

```bash
bun run ./bin/max-off.mjs patch
```

Verify the patch:

```bash
bun run ./bin/max-off.mjs verify
```

Restore the original bundle:

```bash
bun run ./bin/max-off.mjs restore
```

## Whitelist Management

List the configured model IDs:

```bash
bun run ./bin/max-off.mjs whitelist list
```

Add a model:

```bash
bun run ./bin/max-off.mjs whitelist add claude-opus-4-7-thinking-max
```

Remove a model:

```bash
bun run ./bin/max-off.mjs whitelist remove claude-opus-4-7-thinking-max
```

Use exact model IDs only. Do not rely on substrings such as `max`, `thinking`, or provider names.

## Commands

```bash
bun run ./bin/max-off.mjs inspect
bun run ./bin/max-off.mjs patch
bun run ./bin/max-off.mjs verify
bun run ./bin/max-off.mjs restore
bun run ./bin/max-off.mjs diff
bun run ./bin/max-off.mjs doctor
bun run ./bin/max-off.mjs whitelist list
bun run ./bin/max-off.mjs whitelist add <model-id>
bun run ./bin/max-off.mjs whitelist remove <model-id>
```

## Paths

Default config path:

- `~/.config/max-off/whitelist.json`

Default state path:

- `~/.local/state/max-off`

Important state files:

- backup bundle: `~/.local/state/max-off/backups/cursor-<version>/workbench.desktop.main.js.orig`
- patch metadata: `~/.local/state/max-off/installations/cursor-<version>.json`

## Safety Model

`max-off` is an unsupported local app patcher.

Safety rules:

- only patch an exact supported Cursor version
- only patch when the original bundle hash matches the expected hash
- keep a clean backup before the first write
- write a marker comment into the patched method
- make repeated `patch` runs idempotent

## Tests

Run the Bun test suite:

```bash
bun test
```

## Docs

- usage and operator notes: [docs/usage.md](/Users/johnny/max-off/docs/usage.md)
- extending support for new Cursor builds and model IDs: [docs/extending-support.md](/Users/johnny/max-off/docs/extending-support.md)
