import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { homedir } from "node:os";
import { join } from "node:path";

import { cursor315Anchor } from "./anchors/cursor-3.1.15.mjs";

const SUPPORTED_ANCHORS = [cursor315Anchor];

function sha256File(path) {
  const hash = createHash("sha256");
  hash.update(readFileSync(path));
  return hash.digest("hex");
}

function readPlistValue(appPath, key) {
  const infoPath = join(appPath, "Contents", "Info");
  return execFileSync("defaults", ["read", infoPath, key], {
    encoding: "utf8",
  }).trim();
}

function candidateAppPaths(explicitAppPath) {
  const home = homedir();
  return [
    explicitAppPath,
    "/Applications/Cursor.app",
    join(home, "Applications", "Cursor.app"),
  ].filter(Boolean);
}

export function findCursorApp(explicitAppPath) {
  const appPath = candidateAppPaths(explicitAppPath).find((candidate) =>
    existsSync(candidate)
  );
  if (!appPath) {
    throw new Error("Cursor.app was not found in /Applications or ~/Applications");
  }
  return appPath;
}

export function anchorForVersion(version) {
  return SUPPORTED_ANCHORS.find((anchor) => anchor.cursorVersion === version) ?? null;
}

export function detectCursorInstallation(explicitAppPath) {
  const appPath = findCursorApp(explicitAppPath);
  const version = readPlistValue(appPath, "CFBundleShortVersionString");
  const build = readPlistValue(appPath, "CFBundleVersion");
  const anchor = anchorForVersion(version);

  if (!anchor) {
    return {
      appPath,
      version,
      build,
      supported: false,
      reason: `Cursor ${version} is not supported by this build of max-off`,
    };
  }

  const bundlePath = join(appPath, anchor.bundleRelativePath);
  if (!existsSync(bundlePath)) {
    throw new Error(`Cursor bundle not found at ${bundlePath}`);
  }

  const bundleSha256 = sha256File(bundlePath);

  return {
    appPath,
    version,
    build,
    bundlePath,
    bundleSha256,
    anchor,
    supported: true,
    hashMatchesOriginal:
      bundleSha256 === anchor.expectedOriginalBundleSha256,
  };
}
