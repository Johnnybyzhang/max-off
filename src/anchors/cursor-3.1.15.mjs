const PATCH_ID = "max-off-cursor-3.1.15-v1";
const MARKER_PREFIX = "/*__MAX_OFF_PATCH__";
const MARKER_SUFFIX = "__*/";

export const cursor315Anchor = {
  cursorVersion: "3.1.15",
  bundleRelativePath: "Contents/Resources/app/out/vs/workbench/workbench.desktop.main.js",
  expectedOriginalBundleSha256:
    "29aa9ec0549fa55452794c29f50f6d3ad3c1d5b24c51b068fd371a0a2aec44ef",
  methodStart: "doesModelSupportNonMaxMode(e){",
  nextMethod: "getAvailableDefaultModels(){",
  originalNeedle:
    'doesModelSupportNonMaxMode(e){const t=this.normalizeModelList(e);if(t.length===0)return!0;if(t.length>1)return t.every(l=>this.doesModelSupportNonMaxMode(l));const i=t[0];if(i==="default")return!0;const r=this.getAvailableDefaultModels(),s=[...ORe],o=r.find(l=>l.name===i),a=s.find(l=>l.name===i);return o!==void 0&&o.supportsNonMaxMode!==void 0?o.supportsNonMaxMode:a?.supportsNonMaxMode??!0}',
  patchId: PATCH_ID,
  markerPrefix: MARKER_PREFIX,
  markerSuffix: MARKER_SUFFIX,
};

function encodeBase64Url(value) {
  return Buffer.from(value, "utf8").toString("base64url");
}

function decodeBase64Url(value) {
  return Buffer.from(value, "base64url").toString("utf8");
}

export function normalizeModels(models) {
  return [...new Set(models.map((model) => model.trim()).filter(Boolean))].sort();
}

export function buildMarkerPayload(models) {
  return {
    patchId: PATCH_ID,
    cursorVersion: cursor315Anchor.cursorVersion,
    models: normalizeModels(models),
  };
}

export function buildMarkerComment(models) {
  const encoded = encodeBase64Url(JSON.stringify(buildMarkerPayload(models)));
  return `${MARKER_PREFIX}${encoded}${MARKER_SUFFIX}`;
}

export function parseMarkerComment(comment) {
  if (!comment.startsWith(MARKER_PREFIX) || !comment.endsWith(MARKER_SUFFIX)) {
    throw new Error("Invalid patch marker");
  }
  const encoded = comment.slice(MARKER_PREFIX.length, -MARKER_SUFFIX.length);
  return JSON.parse(decodeBase64Url(encoded));
}

export function buildPatchedNeedle(models) {
  const normalized = normalizeModels(models);
  const literal = JSON.stringify(normalized);
  const marker = buildMarkerComment(normalized);
  return (
    "doesModelSupportNonMaxMode(e){" +
    `const n=${literal},t=this.normalizeModelList(e);` +
    "if(t.length===0)return!0;" +
    "if(t.every(l=>n.includes(l)))return!0;" +
    "if(t.length>1)return t.every(l=>this.doesModelSupportNonMaxMode(l));" +
    'const i=t[0];if(i==="default")return!0;' +
    "const r=this.getAvailableDefaultModels(),s=[...ORe],o=r.find(l=>l.name===i),a=s.find(l=>l.name===i);" +
    "return o!==void 0&&o.supportsNonMaxMode!==void 0?o.supportsNonMaxMode:a?.supportsNonMaxMode??!0}" +
    marker
  );
}

export function inspectPatchedContent(content) {
  const start = content.indexOf(cursor315Anchor.methodStart);
  if (start === -1) {
    return { patched: false };
  }

  const markerStart = content.indexOf(cursor315Anchor.markerPrefix, start);
  if (markerStart === -1) {
    return { patched: false };
  }

  const markerEnd = content.indexOf(cursor315Anchor.markerSuffix, markerStart);
  if (markerEnd === -1) {
    throw new Error("Patch marker is truncated");
  }

  const comment = content.slice(
    markerStart,
    markerEnd + cursor315Anchor.markerSuffix.length
  );
  const payload = parseMarkerComment(comment);
  const end = markerEnd + cursor315Anchor.markerSuffix.length;

  return {
    patched: true,
    payload,
    comment,
    regionStart: start,
    regionEnd: end,
    patchedNeedle: content.slice(start, end),
  };
}

export function patchBundleContent(content, models) {
  const existing = inspectPatchedContent(content);
  const patchedNeedle = buildPatchedNeedle(models);

  if (existing.patched) {
    if (existing.payload.patchId !== PATCH_ID) {
      throw new Error(
        `Bundle is already patched by an unsupported patch id: ${existing.payload.patchId}`
      );
    }

    if (existing.patchedNeedle === patchedNeedle) {
      return {
        status: "unchanged",
        content,
        payload: existing.payload,
      };
    }

    return {
      status: "patched",
      content:
        content.slice(0, existing.regionStart) +
        patchedNeedle +
        content.slice(existing.regionEnd),
      payload: buildMarkerPayload(models),
    };
  }

  const occurrences = content.split(cursor315Anchor.originalNeedle).length - 1;
  if (occurrences !== 1) {
    throw new Error(
      `Expected exactly one original patch target, found ${occurrences}`
    );
  }

  return {
    status: "patched",
    content: content.replace(cursor315Anchor.originalNeedle, patchedNeedle),
    payload: buildMarkerPayload(models),
  };
}
