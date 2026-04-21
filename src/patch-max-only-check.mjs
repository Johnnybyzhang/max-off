import { createHash } from "node:crypto";
import {
  copyFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import { join } from "node:path";

import { inspectPatchedContent, patchBundleContent } from "./anchors/cursor-3.1.15.mjs";

function sha256Text(text) {
  const hash = createHash("sha256");
  hash.update(text, "utf8");
  return hash.digest("hex");
}

function sha256File(path) {
  return sha256Text(readFileSync(path, "utf8"));
}

function metadataPath(stateDir, version) {
  return join(stateDir, "installations", `cursor-${version}.json`);
}

function backupPath(stateDir, version) {
  return join(
    stateDir,
    "backups",
    `cursor-${version}`,
    "workbench.desktop.main.js.orig"
  );
}

export function createPatchMetadata({ installation, models, payload, bundleSha256After, stateDir }) {
  return {
    patchId: payload.patchId,
    cursorVersion: installation.version,
    bundlePath: installation.bundlePath,
    appPath: installation.appPath,
    originalBundleSha256: installation.anchor.expectedOriginalBundleSha256,
    bundleSha256After,
    whitelistModels: models,
    backupPath: backupPath(stateDir, installation.version),
  };
}

export function applyPatch({ installation, models, stateDir }) {
  if (!installation.supported || !installation.anchor) {
    throw new Error(installation.reason ?? "Unsupported Cursor installation");
  }

  const currentContent = readFileSync(installation.bundlePath, "utf8");
  const patchInfo = inspectPatchedContent(currentContent);

  if (!patchInfo.patched && !installation.hashMatchesOriginal) {
    throw new Error(
      `Bundle hash ${installation.bundleSha256} does not match supported original hash ${installation.anchor.expectedOriginalBundleSha256}`
    );
  }

  const next = patchBundleContent(currentContent, models);
  const nextSha = sha256Text(next.content);

  const backupFile = backupPath(stateDir, installation.version);
  const metadataFile = metadataPath(stateDir, installation.version);

  mkdirSync(join(stateDir, "backups", `cursor-${installation.version}`), {
    recursive: true,
  });
  mkdirSync(join(stateDir, "installations"), { recursive: true });

  if (!patchInfo.patched && !existsSync(backupFile)) {
    copyFileSync(installation.bundlePath, backupFile);
  }

  if (next.status === "patched") {
    writeFileSync(installation.bundlePath, next.content, "utf8");
  }

  const metadata = createPatchMetadata({
    installation,
    models,
    payload: next.payload,
    bundleSha256After: nextSha,
    stateDir,
  });
  writeFileSync(metadataFile, `${JSON.stringify(metadata, null, 2)}\n`, "utf8");

  return {
    ...metadata,
    status: next.status,
    bundleSha256After: next.status === "patched" ? sha256File(installation.bundlePath) : nextSha,
    metadataPath: metadataFile,
  };
}
