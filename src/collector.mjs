import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';

export const DEFAULT_T3_USERDATA = path.join(os.homedir(), '.t3', 'userdata');

function safeJsonParse(raw, fallback = null) {
  if (typeof raw !== 'string' || !raw) return fallback;
  try {
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function readJsonFileSafe(filePath) {
  try {
    if (!fs.existsSync(filePath)) return null;
    return JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch {
    return null;
  }
}

function openReadOnlyDb(dbPath) {
  let lastErr = null;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      const db = new DatabaseSync(dbPath, { readOnly: true });
      db.exec('PRAGMA busy_timeout = 1200;');
      return db;
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr;
}

function buildModelNameMap(manifestJson) {
  const bySlug = new Map();
  const providers = manifestJson?.manifest?.providers;
  if (providers && typeof providers === 'object') {
    for (const providerData of Object.values(providers)) {
      const list = Array.isArray(providerData?.models) ? providerData.models : [];
      for (const m of list) {
        if (!m?.slug) continue;
        bySlug.set(m.slug.toLowerCase(), m.name || m.slug);
        if (Array.isArray(m.aliases)) {
          for (const alias of m.aliases) {
            if (typeof alias === 'string') {
              bySlug.set(alias.toLowerCase(), m.name || m.slug);
            }
          }
        }
      }
    }
  }
  return bySlug;
}

function resolveModelDisplayName(modelSlug, modelMap) {
  if (!modelSlug || typeof modelSlug !== 'string') return null;
  const exact = modelMap.get(modelSlug.toLowerCase());
  if (exact) return exact;
  const stripped = modelSlug
    .replace(/-(?:tiered-)?(?:xhigh|high|medium|low|max|none)$/i, '')
    .toLowerCase();
  return modelMap.get(stripped) || modelSlug;
}

function extractReasoningEffort(modelSelection) {
  const opts = modelSelection?.options;
  if (!Array.isArray(opts)) return null;
  const hit = opts.find((o) => o && (o.id === 'thought_level' || o.id === 'effort' || o.id === 'reasoning_effort'));
  return hit?.value ? String(hit.value) : null;
}

function readConfiguredProviders(userdataDir) {
  const settings = readJsonFileSafe(path.join(userdataDir, 'settings.json'));
  const raw = settings?.providerInstances;
  const defaultId = settings?.defaultModelSelection?.instanceId;

  if (Array.isArray(raw)) {
    return raw.map((inst) => ({
      id: inst.id || inst.provider || 'unknown',
      driver: inst.driver || inst.provider || 'unknown',
      displayName: inst.displayName || inst.label || inst.id || inst.driver || 'Provider',
      enabled: inst.enabled !== false,
      isDefault: Boolean(defaultId && defaultId === inst.id)
    }));
  }

  if (raw && typeof raw === 'object') {
    return Object.entries(raw).map(([id, inst]) => ({
      id,
      driver: inst?.driver || id,
      displayName: inst?.displayName || inst?.label || id,
      enabled: inst?.enabled !== false,
      isDefault: Boolean(defaultId && defaultId === id)
    }));
  }

  return [];
}

/**
 * Lightweight read-only probe of T3 Code local metadata.
 * Only reads active thread model/provider & configured provider instances;
 * never reads credentials or modifies T3 Code files.
 */
export function collectT3ActiveContext({ userdataDir = DEFAULT_T3_USERDATA } = {}) {
  const dbPath = path.join(userdataDir, 'statev2.sqlite');
  const manifestJson = readJsonFileSafe(path.join(userdataDir, 'model-manifest.json'));
  const modelMap = buildModelNameMap(manifestJson);
  const configuredProviders = readConfiguredProviders(userdataDir);

  if (!fs.existsSync(dbPath)) {
    return {
      connected: false,
      activeModel: null,
      configuredProviders
    };
  }

  let db = null;
  try {
    db = openReadOnlyDb(dbPath);
    const row = db
      .prepare(
        `SELECT thread_id, project_id, title, default_provider, updated_at, payload_json
         FROM orchestration_v2_projection_threads
         WHERE deleted_at IS NULL
         ORDER BY updated_at DESC
         LIMIT 1`
      )
      .get();

    if (!row) {
      return { connected: true, activeModel: null, configuredProviders };
    }

    const pj = safeJsonParse(row.payload_json, {});
    const proj = db
      .prepare('SELECT title, workspace_root FROM projection_projects WHERE project_id = ?')
      .get(row.project_id);

    const modelSlug = pj?.modelSelection?.model || null;

    return {
      connected: true,
      activeModel: {
        threadId: row.thread_id,
        threadTitle: row.title || 'Active Thread',
        projectTitle: proj?.title || (proj?.workspace_root ? path.basename(proj.workspace_root) : 'Workspace'),
        provider: row.default_provider || 'unknown',
        modelSlug,
        modelDisplayName: resolveModelDisplayName(modelSlug, modelMap) || 'Unknown Model',
        reasoningEffort: extractReasoningEffort(pj?.modelSelection),
        updatedAt: row.updated_at
      },
      configuredProviders
    };
  } catch {
    return {
      connected: false,
      activeModel: null,
      configuredProviders
    };
  } finally {
    try {
      db?.close();
    } catch {
      // ignore
    }
  }
}
