# Usage

## Normal Flow

Inspect the installed Cursor build:

```bash
bun run ./bin/max-off.mjs inspect
```

Expected outcomes:

- `supported: true` means this `max-off` build recognizes the installed Cursor version
- `hashMatchesOriginal: true` means the bundle still matches the known clean hash for that version
- `patched: true` means the `max-off` marker is already present in the bundle

Apply the current whitelist:

```bash
bun run ./bin/max-off.mjs patch
```

Verify the result:

```bash
bun run ./bin/max-off.mjs verify
```

If you want a compact status report:

```bash
bun run ./bin/max-off.mjs doctor
```

To inspect the live patched snippet:

```bash
bun run ./bin/max-off.mjs diff
```

## Updating the Whitelist

List configured models:

```bash
bun run ./bin/max-off.mjs whitelist list
```

Add a new model:

```bash
bun run ./bin/max-off.mjs whitelist add <exact-model-id>
```

Remove a model:

```bash
bun run ./bin/max-off.mjs whitelist remove <exact-model-id>
```

Apply the updated whitelist:

```bash
bun run ./bin/max-off.mjs patch
```

The patch command is idempotent:

- if the same whitelist is already applied, it should return `status: "unchanged"`
- if the whitelist changes, it should rewrite only the anchored method

## Restoring Cursor

Restore the original bundle from the stored backup:

```bash
bun run ./bin/max-off.mjs restore
```

After restoring:

```bash
bun run ./bin/max-off.mjs inspect
```

You should expect:

- `patched: false`
- the bundle hash to return to the original known value for that version

## Operational Rules

- always use exact model IDs
- do not use substring matching
- do not infer support from names containing `max`
- rerun `inspect` after Cursor upgrades before rerunning `patch`
- if `supported: false`, do not force a patch by editing hashes or broadening replacements

## Typical Failure Modes

`inspect` says unsupported:

- the installed Cursor version is newer or different than the versions this repo supports

`patch` fails because the hash does not match:

- Cursor was already modified
- Cursor shipped a different bundle for the same version string
- another tool already patched the same file

`verify` fails:

- the patch marker was not written
- the patch template no longer matches the code in the bundle
- the bundle was changed after patching
