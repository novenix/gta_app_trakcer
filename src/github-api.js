export class GitHubApiError extends Error {
  constructor(status, message, options) {
    super(message, options);
    this.name = 'GitHubApiError';
    this.status = status;
  }
}

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder('utf-8', { fatal: false });

/**
 * Codifica un string UTF-8 (con tildes, ñ, emojis) a Base64 de forma segura,
 * procesando en bloques para evitar límites de pila en archivos grandes.
 */
export function encodeUtf8Base64(text) {
  const bytes = textEncoder.encode(String(text));
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

/**
 * Decodifica Base64 devuelto por GitHub API a string UTF-8 sin corromper tildes o emojis.
 */
export function decodeUtf8Base64(base64) {
  const normalized = String(base64 || '').replace(/\s+/g, '');
  const binary = atob(normalized);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return textDecoder.decode(bytes);
}

function encodeRepoPath(path) {
  return String(path || '')
    .split('/')
    .filter(Boolean)
    .map((segment) => encodeURIComponent(segment))
    .join('/');
}

function buildContentsUrl(cfg, path, { ref, bustCache = false } = {}) {
  const owner = encodeURIComponent(cfg.owner.trim());
  const repo = encodeURIComponent(cfg.repo.trim());
  const encodedPath = encodeRepoPath(path);
  const url = new URL(`https://api.github.com/repos/${owner}/${repo}/contents/${encodedPath}`);
  if (ref) url.searchParams.set('ref', ref);
  if (bustCache) url.searchParams.set('_t', String(Date.now()));
  return url.toString();
}

function buildHeaders(token, hasBody = false) {
  const headers = {
    Authorization: `Bearer ${token.trim()}`,
    Accept: 'application/vnd.github+json',
    'X-GitHub-Api-Version': '2022-11-28',
  };
  if (hasBody) {
    headers['Content-Type'] = 'application/json';
  }
  return headers;
}

function friendlyGitHubError(status, apiMessage) {
  if (status === 401) {
    return 'Token inválido o expirado (401). Revisa tu Fine-grained PAT.';
  }
  if (status === 403) {
    return 'Permisos insuficientes o límite de GitHub API alcanzado (403). Verifica "Contents: Read and write".';
  }
  if (status === 404) {
    return 'Archivo, rama o repositorio no encontrado (404). Revisa usuario, repo, rama y ruta del CSV.';
  }
  if (status === 409 || status === 422) {
    return 'Conflicto de versión con GitHub (409/422).';
  }
  return apiMessage ? `Error GitHub (${status}): ${apiMessage}` : `Error GitHub (${status}).`;
}

export async function getGitHubFile(cfg, path, { allowNotFound = false } = {}) {
  const url = buildContentsUrl(cfg, path, { ref: cfg.branch, bustCache: true });
  const response = await fetch(url, {
    method: 'GET',
    cache: 'no-store',
    headers: buildHeaders(cfg.token, false),
    signal: AbortSignal.timeout(15_000),
  });

  if (response.status === 404 && allowNotFound) {
    return { exists: false, sha: null, text: null };
  }

  let payload = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }

  if (!response.ok) {
    throw new GitHubApiError(
      response.status,
      friendlyGitHubError(response.status, payload?.message),
    );
  }

  if (Array.isArray(payload)) {
    throw new GitHubApiError(400, `La ruta "${path}" apunta a una carpeta, no a un archivo.`);
  }

  let text = '';
  if (typeof payload.content === 'string' && payload.content.length > 0) {
    text = decodeUtf8Base64(payload.content);
  } else if (payload.download_url) {
    const rawResp = await fetch(payload.download_url, {
      cache: 'no-store',
      signal: AbortSignal.timeout(15_000),
    });
    if (!rawResp.ok) {
      throw new GitHubApiError(rawResp.status, 'No se pudo descargar el contenido del archivo.');
    }
    text = await rawResp.text();
  }

  return {
    exists: true,
    sha: payload.sha || null,
    text,
  };
}

export async function putGitHubFile(cfg, path, textContent, { sha = null, message } = {}) {
  const url = buildContentsUrl(cfg, path);
  const body = {
    message: message || `chore(tracker): update ${path}`,
    content: encodeUtf8Base64(textContent),
    branch: cfg.branch,
  };
  if (sha) {
    body.sha = sha;
  }

  const response = await fetch(url, {
    method: 'PUT',
    headers: buildHeaders(cfg.token, true),
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(20_000),
  });

  let payload = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }

  if (!response.ok) {
    throw new GitHubApiError(
      response.status,
      friendlyGitHubError(response.status, payload?.message),
    );
  }

  return {
    sha: payload?.content?.sha || null,
    commitSha: payload?.commit?.sha || null,
  };
}

function parseTimestamp(iso) {
  const ms = Date.parse(iso || '');
  return Number.isFinite(ms) ? ms : 0;
}

/**
 * Fusiona dos estructuras progress.json a nivel de cada id usando updatedAt.
 * En empate de timestamp, preserva el cambio local más reciente.
 */
export function mergeProgress(local, remote) {
  const baseLocal = local && typeof local === 'object' ? local : { version: 1, settings: {}, items: {} };
  const baseRemote = remote && typeof remote === 'object' ? remote : { version: 1, settings: {}, items: {} };

  const localRootTs = parseTimestamp(baseLocal.updatedAt);
  const remoteRootTs = parseTimestamp(baseRemote.updatedAt);

  const mergedSettings =
    remoteRootTs > localRootTs
      ? { ...(baseLocal.settings || {}), ...(baseRemote.settings || {}) }
      : { ...(baseRemote.settings || {}), ...(baseLocal.settings || {}) };

  const localItems = baseLocal.items || {};
  const remoteItems = baseRemote.items || {};
  const allIds = new Set([...Object.keys(remoteItems), ...Object.keys(localItems)]);
  const mergedItems = {};

  for (const id of allIds) {
    const lItem = localItems[id];
    const rItem = remoteItems[id];
    if (lItem && !rItem) {
      mergedItems[id] = structuredClone(lItem);
    } else if (!lItem && rItem) {
      mergedItems[id] = structuredClone(rItem);
    } else if (lItem && rItem) {
      const lTs = parseTimestamp(lItem.updatedAt);
      const rTs = parseTimestamp(rItem.updatedAt);
      mergedItems[id] = structuredClone(rTs > lTs ? rItem : lItem);
    }
  }

  return {
    version: 1,
    updatedAt: new Date().toISOString(),
    settings: mergedSettings,
    items: mergedItems,
  };
}

/**
 * Fusiona dos estructuras todo.json por id usando updatedAt (preserva tombstones de borrado).
 */
export function mergeTodo(local, remote) {
  const baseLocal = local && typeof local === 'object' ? local : { version: 1, items: [] };
  const baseRemote = remote && typeof remote === 'object' ? remote : { version: 1, items: [] };

  const mergedMap = new Map();
  for (const item of baseRemote.items || []) {
    if (item?.id) mergedMap.set(item.id, structuredClone(item));
  }

  for (const item of baseLocal.items || []) {
    if (!item?.id) continue;
    const prev = mergedMap.get(item.id);
    if (!prev) {
      mergedMap.set(item.id, structuredClone(item));
      continue;
    }
    const lTs = parseTimestamp(item.updatedAt);
    const rTs = parseTimestamp(prev.updatedAt);
    mergedMap.set(item.id, structuredClone(rTs > lTs ? prev : item));
  }

  const cutoffMs = Date.now() - 30 * 24 * 60 * 60 * 1000;
  const items = [...mergedMap.values()]
    .filter((item) => !item.deleted || parseTimestamp(item.updatedAt) > cutoffMs)
    .toSorted((a, b) => parseTimestamp(b.createdAt) - parseTimestamp(a.createdAt));

  return {
    version: 1,
    updatedAt: new Date().toISOString(),
    items,
  };
}

async function saveJsonWithMerge(cfg, filePath, localData, currentSha, mergeFn, commitMessage) {
  const serialized = `${JSON.stringify(localData, null, 2)}\n`;
  try {
    const result = await putGitHubFile(cfg, filePath, serialized, {
      sha: currentSha,
      message: commitMessage,
    });
    return {
      data: localData,
      sha: result.sha,
      mergedWithRemote: false,
    };
  } catch (err) {
    if (!(err instanceof GitHubApiError) || (err.status !== 409 && err.status !== 422)) {
      throw err;
    }

    const remoteFile = await getGitHubFile(cfg, filePath, { allowNotFound: true });
    let remoteParsed = null;
    if (remoteFile.exists && remoteFile.text) {
      remoteParsed = JSON.parse(remoteFile.text);
    }

    const merged = mergeFn(localData, remoteParsed);
    const retryResult = await putGitHubFile(
      cfg,
      filePath,
      `${JSON.stringify(merged, null, 2)}\n`,
      {
        sha: remoteFile.sha,
        message: `${commitMessage} (merge)`,
      },
    );

    return {
      data: merged,
      sha: retryResult.sha,
      mergedWithRemote: true,
    };
  }
}

/**
 * Guarda progress.json con reintento automático en caso de conflicto 409/422.
 */
export async function saveProgressWithMerge(cfg, localProgress, currentSha) {
  const res = await saveJsonWithMerge(
    cfg,
    cfg.progressPath,
    localProgress,
    currentSha,
    mergeProgress,
    'chore(progress): sync checklist progress',
  );
  return {
    progress: res.data,
    sha: res.sha,
    mergedWithRemote: res.mergedWithRemote,
  };
}

/**
 * Guarda todo.json con reintento automático en caso de conflicto 409/422.
 */
export async function saveTodoWithMerge(cfg, localTodo, currentSha) {
  const res = await saveJsonWithMerge(
    cfg,
    cfg.todoPath,
    localTodo,
    currentSha,
    mergeTodo,
    'chore(todo): sync research inbox',
  );
  return {
    todo: res.data,
    sha: res.sha,
    mergedWithRemote: res.mergedWithRemote,
  };
}
