# Extending Support

This document is for contributors who want to add support for:

- a new Cursor version
- additional exact model IDs

## Model Support

In most cases, adding a new model does not require code changes.

Use the whitelist:

```bash
bun run ./bin/max-off.mjs whitelist add <exact-model-id>
```

Then reapply the patch:

```bash
bun run ./bin/max-off.mjs patch
```

Then verify:

```bash
bun run ./bin/max-off.mjs verify
```

### Rules for model support

- model support is exact-ID only
- no prefix matching
- no regex matching
- no heuristics based on substrings like `max`, `thinking`, `opus`, `sonnet`, or provider names

Good:

- `claude-opus-4-7-thinking-max`
- `provider-x/custom-model-y`

Bad:

- "anything containing `max`"
- "all Claude Opus models"
- "all OpenRouter models"

## Version Support

Adding a new Cursor version is a code change.

This tool is version-gated because the bundle is minified and brittle. A safe support addition requires a new exact anchor.

### Current support model

Each supported Cursor build needs:

- the exact Cursor version string
- the exact bundle path
- the exact original bundle SHA-256
- the exact original method snippet to replace
- a patched method template for that version
- test coverage for the anchor behavior

## Step-by-Step: Add a New Cursor Version

### 1. Install or locate the target Cursor build

Find the app bundle:

```bash
mdfind "kMDItemFSName == 'Cursor.app'"
```

Read the version:

```bash
defaults read /Applications/Cursor.app/Contents/Info CFBundleShortVersionString
```

### 2. Compute the bundle hash

```bash
shasum -a 256 /Applications/Cursor.app/Contents/Resources/app/out/vs/workbench/workbench.desktop.main.js
```

Record the SHA-256 exactly.

### 3. Extract the target method

For the current support line, the patch target is:

- `doesModelSupportNonMaxMode(e){...}`

Extract it from the real bundle:

```bash
node -e "const fs=require('fs'); const p='/Applications/Cursor.app/Contents/Resources/app/out/vs/workbench/workbench.desktop.main.js'; const s=fs.readFileSync(p,'utf8'); const q='doesModelSupportNonMaxMode(e){'; const i=s.indexOf(q); console.log(s.slice(i, i+1200));"
```

You need:

- the exact original method body
- the next stable method name after it
- confidence that the target appears exactly once

### 4. Create a new anchor file

Copy the existing anchor file and adapt it:

- [src/anchors/cursor-3.1.15.mjs](/Users/johnny/max-off/src/anchors/cursor-3.1.15.mjs)

Create a new file such as:

- `src/anchors/cursor-<new-version>.mjs`

Update:

- `cursorVersion`
- `expectedOriginalBundleSha256`
- `originalNeedle`
- `methodStart`
- `nextMethod`
- `patchId`

Do not reuse the old `patchId`.

### 5. Update version detection

Add the new anchor to:

- [src/detect-cursor-build.mjs](/Users/johnny/max-off/src/detect-cursor-build.mjs)

Specifically:

- import the new anchor
- include it in `SUPPORTED_ANCHORS`

If the new version uses a different patch target than `doesModelSupportNonMaxMode`, you will also need to update the patch and verify code paths so they dispatch by anchor rather than assuming the current file's method shape.

Relevant files:

- [src/patch-max-only-check.mjs](/Users/johnny/max-off/src/patch-max-only-check.mjs)
- [src/verify-max-only-check.mjs](/Users/johnny/max-off/src/verify-max-only-check.mjs)
- [src/cli.mjs](/Users/johnny/max-off/src/cli.mjs)

### 6. Add or update tests

Use the existing tests as the pattern:

- [tests/max-off.test.mjs](/Users/johnny/max-off/tests/max-off.test.mjs)

At minimum, cover:

- patching the original fixture
- idempotent patching with the same models
- updating the patch when models change
- detecting unpatched fixtures

If the new version has a different method shape, add a dedicated fixture for that anchor.

### 7. Run tests

```bash
bun test
```

### 8. Dry-run against the real install

Before writing to the live app, run:

```bash
bun run ./bin/max-off.mjs inspect
```

You want:

- `supported: true`
- `hashMatchesOriginal: true`

Then apply and verify:

```bash
bun run ./bin/max-off.mjs patch
bun run ./bin/max-off.mjs verify
```

Then rerun patch to confirm idempotency:

```bash
bun run ./bin/max-off.mjs patch
```

Expected result:

- `status: "unchanged"`

## When Model Support Requires Code Changes

Most new model IDs only require whitelist changes.

Code changes are needed only if a newer Cursor build changes one of these:

- the capability method name
- the method signature
- the supporting metadata field names
- the surrounding minified structure enough that the old anchor no longer matches

That is version-support work, not model-support work.

## Safety Checklist for Contributors

- do not remove the original hash gate
- do not broaden replacements to fuzzy regex over the whole bundle
- do not patch multiple occurrences at once
- do not use substring-based model matching
- do not assume a model ID containing `max` means Cursor Max Mode
- always keep the backup path working before changing live-patch logic
