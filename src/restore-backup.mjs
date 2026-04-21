import { copyFileSync, existsSync } from "node:fs";
import { join } from "node:path";

function backupPath(stateDir, version) {
  return join(
    stateDir,
    "backups",
    `cursor-${version}`,
    "workbench.desktop.main.js.orig"
  );
}

export function restoreBackup({ installation, stateDir }) {
  if (!installation.supported) {
    throw new Error(installation.reason ?? "Unsupported Cursor installation");
  }

  const source = backupPath(stateDir, installation.version);
  if (!existsSync(source)) {
    throw new Error(`Backup not found at ${source}`);
  }

  copyFileSync(source, installation.bundlePath);
  return {
    restored: true,
    source,
    bundlePath: installation.bundlePath,
  };
}
