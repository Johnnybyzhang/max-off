import { describe, expect, test } from "bun:test";

import {
  buildPatchedNeedle,
  cursor315Anchor,
  inspectPatchedContent,
  patchBundleContent,
} from "../src/anchors/cursor-3.1.15.mjs";

function fixture(prefix = "prefix;", suffix = "getAvailableDefaultModels(){return []}") {
  return `${prefix}${cursor315Anchor.originalNeedle}${suffix}`;
}

describe("max-off patch anchor", () => {
  test("patchBundleContent patches an original fixture", () => {
    const models = ["claude-opus-4-7-thinking-max"];
    const patched = patchBundleContent(fixture(), models);

    expect(patched.status).toBe("patched");
    expect(patched.content).toContain("__MAX_OFF_PATCH__");
    expect(patched.content.includes(buildPatchedNeedle(models))).toBe(true);
  });

  test("patchBundleContent is idempotent for the same models", () => {
    const models = ["claude-opus-4-7-thinking-max"];
    const once = patchBundleContent(fixture(), models);
    const twice = patchBundleContent(once.content, models);

    expect(twice.status).toBe("unchanged");
    expect(twice.content).toBe(once.content);
  });

  test("patchBundleContent updates an existing patch when models change", () => {
    const once = patchBundleContent(fixture(), ["claude-opus-4-7-thinking-max"]);
    const twice = patchBundleContent(once.content, [
      "claude-opus-4-7-thinking-max",
      "another-model",
    ]);
    const inspected = inspectPatchedContent(twice.content);

    expect(twice.status).toBe("patched");
    expect(inspected.payload.models).toEqual([
      "another-model",
      "claude-opus-4-7-thinking-max",
    ]);
  });

  test("inspectPatchedContent reports unpatched fixtures correctly", () => {
    const inspected = inspectPatchedContent(fixture());
    expect(inspected.patched).toBe(false);
  });
});
