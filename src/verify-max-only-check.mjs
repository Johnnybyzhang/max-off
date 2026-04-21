import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

import {
  buildPatchedNeedle,
  inspectPatchedContent,
  normalizeModels,
} from "./anchors/cursor-3.1.15.mjs";

function metadataPath(stateDir, version) {
  return join(stateDir, "installations", `cursor-${version}.json`);
}

export function verifyPatch({ installation, stateDir }) {
  if (!installation.supported || !installation.anchor) {
    throw new Error(installation.reason ?? "Unsupported Cursor installation");
  }

  const content = readFileSync(installation.bundlePath, "utf8");
  const patched = inspectPatchedContent(content);
  if (!patched.patched) {
    return {
      patched: false,
      reason: "Patch marker not found in Cursor bundle",
    };
  }

  const expectedNeedle = buildPatchedNeedle(patched.payload.models);
  const exactMatch = content.includes(expectedNeedle);
  if (!exactMatch) {
    return {
      patched: false,
      reason: "Patch marker exists, but the patched function body does not match the expected template",
      payload: patched.payload,
    };
  }

  const metadataFile = metadataPath(stateDir, installation.version);
  const metadataExists = existsSync(metadataFile);
  const metadata = metadataExists
    ? JSON.parse(readFileSync(metadataFile, "utf8"))
    : null;

  return {
    patched: true,
    payload: patched.payload,
    metadataPath: metadataFile,
    metadataExists,
    metadata,
    models: normalizeModels(patched.payload.models),
  };
}
