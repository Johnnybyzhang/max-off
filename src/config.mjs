import { mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";

export const DEFAULT_MODELS = ["claude-opus-4-7-thinking-max"];

export function defaultWhitelistConfig() {
  return {
    models: [...DEFAULT_MODELS],
  };
}

export function resolveConfigPath(customPath) {
  return customPath ?? join(homedir(), ".config", "max-off", "whitelist.json");
}

export function resolveStateDir(customPath) {
  return customPath ?? join(homedir(), ".local", "state", "max-off");
}

export function ensureParentDirectory(path) {
  mkdirSync(dirname(path), { recursive: true });
}

export function readJsonFile(path) {
  return JSON.parse(readFileSync(path, "utf8"));
}

export function writeJsonFile(path, value) {
  ensureParentDirectory(path);
  writeFileSync(path, `${JSON.stringify(value, null, 2)}\n`, "utf8");
}

export function loadWhitelistConfig(configPath, { createIfMissing = false } = {}) {
  const resolvedPath = resolveConfigPath(configPath);
  if (!existsSync(resolvedPath)) {
    if (!createIfMissing) {
      throw new Error(
        `Whitelist config not found at ${resolvedPath}. Run "max-off patch" or create it first.`
      );
    }
    writeJsonFile(resolvedPath, defaultWhitelistConfig());
  }

  const parsed = readJsonFile(resolvedPath);
  const models = Array.isArray(parsed.models)
    ? [...new Set(parsed.models.map((model) => String(model).trim()).filter(Boolean))].sort()
    : [];

  if (models.length === 0) {
    throw new Error(`Whitelist config at ${resolvedPath} does not contain any models`);
  }

  return {
    path: resolvedPath,
    models,
  };
}

export function saveWhitelistConfig(configPath, models) {
  const resolvedPath = resolveConfigPath(configPath);
  writeJsonFile(resolvedPath, { models: [...new Set(models)].sort() });
  return resolvedPath;
}
