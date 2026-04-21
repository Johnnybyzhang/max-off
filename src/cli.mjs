import { readFileSync } from "node:fs";
import { join } from "node:path";

import {
  loadWhitelistConfig,
  resolveConfigPath,
  resolveStateDir,
  saveWhitelistConfig,
} from "./config.mjs";
import { detectCursorInstallation } from "./detect-cursor-build.mjs";
import { applyPatch } from "./patch-max-only-check.mjs";
import { restoreBackup } from "./restore-backup.mjs";
import { verifyPatch } from "./verify-max-only-check.mjs";
import { cursor315Anchor, inspectPatchedContent, normalizeModels } from "./anchors/cursor-3.1.15.mjs";

function usage() {
  return `max-off

Usage:
  max-off inspect
  max-off patch
  max-off verify
  max-off restore
  max-off diff
  max-off doctor
  max-off whitelist list
  max-off whitelist add <model-id>
  max-off whitelist remove <model-id>

Options:
  --app-path <path>     Override Cursor.app path
  --config <path>       Override whitelist config path
  --state-dir <path>    Override state directory
`;
}

function parseArgs(argv) {
  const positionals = [];
  let appPath;
  let configPath;
  let stateDir;

  for (let index = 0; index < argv.length; index += 1) {
    const token = argv[index];
    if (token === "--app-path") {
      appPath = argv[index + 1];
      index += 1;
    } else if (token === "--config") {
      configPath = argv[index + 1];
      index += 1;
    } else if (token === "--state-dir") {
      stateDir = argv[index + 1];
      index += 1;
    } else {
      positionals.push(token);
    }
  }

  return {
    appPath,
    configPath,
    stateDir,
    positionals,
  };
}

function printJson(value) {
  console.log(JSON.stringify(value, null, 2));
}

function readCurrentFunctionSnippet(bundlePath) {
  const content = readFileSync(bundlePath, "utf8");
  const start = content.indexOf(cursor315Anchor.methodStart);
  const nextMethod = content.indexOf(cursor315Anchor.nextMethod, start);
  if (start === -1 || nextMethod === -1) {
    throw new Error("Unable to locate doesModelSupportNonMaxMode snippet in bundle");
  }
  return content.slice(start, nextMethod);
}

function metadataFilePath(stateDir, version) {
  return join(stateDir, "installations", `cursor-${version}.json`);
}

async function handleWhitelist(subcommand, arg, configPath) {
  if (subcommand === "list") {
    const whitelist = loadWhitelistConfig(configPath, { createIfMissing: true });
    printJson({
      configPath: whitelist.path,
      models: whitelist.models,
    });
    return;
  }

  if (!arg) {
    throw new Error("Missing model id");
  }

  const whitelist = loadWhitelistConfig(configPath, { createIfMissing: true });
  const models = new Set(whitelist.models);

  if (subcommand === "add") {
    models.add(arg);
  } else if (subcommand === "remove") {
    models.delete(arg);
  } else {
    throw new Error(`Unknown whitelist command: ${subcommand}`);
  }

  const savedPath = saveWhitelistConfig(whitelist.path, [...models]);
  printJson({
    configPath: savedPath,
    models: [...models].sort(),
  });
}

export async function main(argv) {
  const parsed = parseArgs(argv);
  const [command, subcommand, arg] = parsed.positionals;

  if (!command) {
    console.log(usage());
    return;
  }

  const configPath = resolveConfigPath(parsed.configPath);
  const stateDir = resolveStateDir(parsed.stateDir);

  if (command === "whitelist") {
    await handleWhitelist(subcommand, arg, configPath);
    return;
  }

  if (command === "inspect") {
    const installation = detectCursorInstallation(parsed.appPath);
    if (!installation.supported) {
      printJson(installation);
      return;
    }

    const verification = verifyPatch({ installation, stateDir });
    printJson({
      appPath: installation.appPath,
      version: installation.version,
      build: installation.build,
      bundlePath: installation.bundlePath,
      bundleSha256: installation.bundleSha256,
      supported: installation.supported,
      hashMatchesOriginal: installation.hashMatchesOriginal,
      patched: verification.patched,
      patchedModels: verification.patched ? verification.models : [],
      configPath,
      stateDir,
    });
    return;
  }

  if (command === "patch") {
    const installation = detectCursorInstallation(parsed.appPath);
    const whitelist = loadWhitelistConfig(configPath, { createIfMissing: true });
    const result = applyPatch({
      installation,
      models: whitelist.models,
      stateDir,
    });
    printJson({
      status: result.status,
      version: result.cursorVersion,
      bundlePath: result.bundlePath,
      bundleSha256After: result.bundleSha256After,
      whitelistModels: result.whitelistModels,
      metadataPath: result.metadataPath,
      configPath: whitelist.path,
    });
    return;
  }

  if (command === "verify") {
    const installation = detectCursorInstallation(parsed.appPath);
    const result = verifyPatch({ installation, stateDir });
    printJson(result);
    return;
  }

  if (command === "restore") {
    const installation = detectCursorInstallation(parsed.appPath);
    const result = restoreBackup({ installation, stateDir });
    printJson(result);
    return;
  }

  if (command === "diff") {
    const installation = detectCursorInstallation(parsed.appPath);
    if (!installation.supported) {
      throw new Error(installation.reason ?? "Unsupported Cursor installation");
    }
    const originalMetadataPath = metadataFilePath(stateDir, installation.version);
    const currentSnippet = readCurrentFunctionSnippet(installation.bundlePath);
    printJson({
      metadataPath: originalMetadataPath,
      currentSnippet,
    });
    return;
  }

  if (command === "doctor") {
    const installation = detectCursorInstallation(parsed.appPath);
    if (!installation.supported) {
      printJson({
        supported: false,
        reason: installation.reason,
      });
      return;
    }
    const whitelist = loadWhitelistConfig(configPath, { createIfMissing: true });
    const verification = verifyPatch({ installation, stateDir });
    const content = readFileSync(installation.bundlePath, "utf8");
    const patchMarker = inspectPatchedContent(content);
    printJson({
      supported: true,
      version: installation.version,
      hashMatchesOriginal: installation.hashMatchesOriginal,
      configPath: whitelist.path,
      configuredModels: normalizeModels(whitelist.models),
      patched: verification.patched,
      patchedModels: verification.patched ? verification.models : [],
      patchMarkerFound: patchMarker.patched,
    });
    return;
  }

  throw new Error(`Unknown command: ${command}`);
}
