import { DEFAULT_CONFIG, isSafeHttpUrl } from './config.js';
import { parseActivitiesCsv } from './csv-parser.js';
import {
  getGitHubFile,
  mergeProgress,
  mergeTodo,
  putGitHubFile,
  saveProgressWithMerge,
  saveTodoWithMerge,
} from './github-api.js';

const STORAGE_CONFIG_KEY = 'gta6_dossier_auth_v1';
const STORAGE_SUBSTEPS_KEY = 'gta6_dossier_substeps_v1';
const CACHE_PREFIX = 'gta6_dossier_cache_v1::';

const DEMO_CSV = `id,fecha_nota_usuario,link_original,plataforma,estado_acceso,categoria,titulo_o_tema,actividad_por_hacer,pasos_detallados,ubicacion_para_buscar_en_jeanropke,recompensa_o_requisito,info_adicional_duplicados_relacionados,notas_no_perder,hecho_pendiente
1,20/12,https://youtube.com/shorts/demo-vehicle,YouTube,accedido,auto_blindado,Ejemplo: Deportivo blindado en muelle sur | Demo Guide (2026-12-20),"Infiltrarse en el muelle sur y extraer el coupé blindado sin activar la alarma.","1 Ir al muelle sur de Vice Port al caer la noche. 2 Rodear la caseta de seguridad por la pasarela trasera. 3 Abrir el portón del hangar usando el teclado numérico con 4821. 4 Subir al vehículo y llevarlo al taller más cercano para registrarlo.","Vice Port, muelle sur junto a los almacenes portuarios.",Coupé blindado gratis + registro $18.500. Código puerta: 4821.,Relacionado con ID 2 (misma zona de muelles).,PERDIBLE si completas la misión final del puerto sin sacarlo antes.,pendiente
2,21/12,https://www.threads.com/share/demo-weapon,Threads,accedido,secreto_armas,Ejemplo: Maletín con subfusil táctico oculto | Demo Intel (2026-12-21),"Buscar el compartimento oculto bajo el puente norte para conseguir el subfusil.","1 Estacionar bajo el arco norte del puente principal. 2 Bajar por la escalerilla metálica hacia la plataforma del agua. 3 Forzar la reja oxidada y abrir el maletín negro.",Bajo el puente norte de Vice Port.,Subfusil táctico único + munición perforante.,Cerca de ID 1.,Verificar el nombre exacto en el HUD al recogerlo.,pendiente
3,22/12,https://www.instagram.com/reel/demo-heist/,Instagram,accedido,robo_joyeria,Ejemplo: Asalto silencioso a joyería del centro | Demo Heist (2026-12-22),"Neutralizar cámaras, apagar alarma trasera y vaciar vitrinas sin bajas.","1 Entrar por el callejón trasero con máscara equipada. 2 Desactivar la caja de alarma en el cuarto de servicio. 3 Vaciar las tres vitrinas principales y salir antes de 90 segundos.",Decor District, calle principal junto al café.,"~$42.000 en joyas + mejora de sigilo.",Sin duplicados.,Guardar partida antes de entrar al callejón.,pendiente
4,23/12 sin link,Revisar ruta de camiones nocturnos en autopista,nota,sin_link,robo_dinero,Ejemplo: Nota propia de ruta nocturna,Seguir convoy entre medianoche y las 03:00 AM.,1 Esperar en la salida norte de la autopista.,Autopista norte.,Efectivo variable.,Nota de prueba sin URL externa.,Confirmar horarios dentro del juego.,pendiente
5,24/12,https://www.instagram.com/reel/demo-humor/,Instagram,accedido,humor,Ejemplo: Sketch divertido de NPC pescando | Demo Meme (2026-12-24),"Solo clip de humor; no es misión ni coleccionable.",1 Ver clip en redes sociales cuando estés descansando.,Sin ubicación en el mapa.,Ninguna.,Ejemplo para probar el switch Ocultar Humor.,No confundir con secreto real.,pendiente
6,24/12,https://youtube.com/post/demo-manual,YouTube Post,pendiente_revision_manual,desconocida,,,,"","","","Publicación pendiente de abrir manualmente para completar datos.",pendiente
`;

function createEmptyProgress(existingSettings = {}) {
  return {
    version: 1,
    updatedAt: new Date().toISOString(),
    settings: {
      jeanropkeUrl: isSafeHttpUrl(existingSettings.jeanropkeUrl)
        ? existingSettings.jeanropkeUrl
        : DEFAULT_CONFIG.jeanropkeUrl,
      hideHumorByDefault:
        typeof existingSettings.hideHumorByDefault === 'boolean'
          ? existingSettings.hideHumorByDefault
          : true,
      mapStyle: existingSettings.mapStyle === 'day' ? 'day' : 'night',
    },
    items: {},
  };
}

function createEmptyTodo() {
  return {
    version: 1,
    updatedAt: new Date().toISOString(),
    items: [],
  };
}

const DEMO_TODO_ITEMS = [
  {
    id: 'demo-todo-1',
    title: 'Revisar ubicación de moto oculta bajo puente de Vice Port que comentó un amigo',
    link: '',
    note: 'Preguntar si aparece desde Capítulo 1 o solo de noche',
    tag: 'Vehículo',
    status: 'pending',
    createdAt: '2026-12-24T20:00:00Z',
    updatedAt: '2026-12-24T20:00:00Z',
  },
  {
    id: 'demo-todo-2',
    title: 'Buscar código de caja fuerte en estación de tren de Ambrosia',
    link: 'https://www.youtube.com/watch?v=demo',
    note: 'Pasar a la IA para extraer pasos en formato CSV',
    tag: 'Secreto',
    status: 'pending',
    createdAt: '2026-12-24T21:00:00Z',
    updatedAt: '2026-12-24T21:00:00Z',
  },
];

function readJsonStorage(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function writeJsonStorage(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignorar error si cuota de storage está llena o bloqueada
  }
}

export class TrackerStore {
  constructor() {
    this.listeners = new Set();
    this.mode = 'login'; // 'login' | 'demo' | 'github'
    this.config = this.loadSavedConfig();
    this.items = [];
    this.itemsById = new Map();
    this.rawCsvText = '';
    this.progress = createEmptyProgress();
    this.progressSha = null;
    this.todo = createEmptyTodo();
    this.todoSha = null;
    this.csvSha = null;
    this.syncState = 'synced'; // 'synced' | 'dirty' | 'saving' | 'error'
    this.progressDirty = false;
    this.todoDirty = false;
    this.lastSyncError = '';
    this.debounceTimer = null;
    this.isFlushing = false;
    this.pendingFlushAfterCurrent = false;

    this.activeSection = 'catalog'; // 'catalog' | 'todo'
    this.activeDetailId = null;
    this.filtersDrawerOpen = false;
    this.todoFilter = 'pending'; // 'pending' | 'done' | 'all'
    this.todoSearch = '';

    this.filters = {
      statusTab: 'pending', // 'pending' | 'favorites' | 'review' | 'done' | 'skipped' | 'all'
      macro: 'all',
      search: '',
      platform: 'all',
      category: 'all',
      access: 'all',
      sortBy: 'id-asc',
      viewMode: 'console', // 'console' | 'grid' | 'grouped'
      hideHumor: true,
      batchMode: false,
    };

    this.selectedIds = new Set();
  }

  subscribe(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  emit(reason = 'update') {
    for (const fn of this.listeners) {
      fn(this, reason);
    }
  }

  loadSavedConfig() {
    const saved = readJsonStorage(STORAGE_CONFIG_KEY, null);
    return {
      ...DEFAULT_CONFIG,
      ...(saved && typeof saved === 'object' ? saved : {}),
      token: saved?.token || '',
    };
  }

  saveConfig(nextConfig) {
    this.config = {
      ...DEFAULT_CONFIG,
      ...nextConfig,
      progressPath: DEFAULT_CONFIG.progressPath,
      todoPath: DEFAULT_CONFIG.todoPath,
    };
    writeJsonStorage(STORAGE_CONFIG_KEY, this.config);
  }

  clearAuth() {
    clearTimeout(this.debounceTimer);
    this.debounceTimer = null;
    try {
      localStorage.removeItem(STORAGE_CONFIG_KEY);
    } catch {
      // noop
    }
    this.config = { ...DEFAULT_CONFIG, token: '' };
    this.mode = 'login';
    this.activeSection = 'catalog';
    this.items = [];
    this.itemsById = new Map();
    this.rawCsvText = '';
    this.progress = createEmptyProgress();
    this.progressSha = null;
    this.todo = createEmptyTodo();
    this.todoSha = null;
    this.csvSha = null;
    this.selectedIds.clear();
    this.progressDirty = false;
    this.todoDirty = false;
    this.syncState = 'synced';
    this.lastSyncError = '';
    this.emit('auth-cleared');
  }

  cacheKey() {
    if (this.mode === 'demo') return `${CACHE_PREFIX}demo`;
    return `${CACHE_PREFIX}${this.config.owner}/${this.config.repo}@${this.config.branch}`;
  }

  saveProgressLocalCache() {
    writeJsonStorage(this.cacheKey(), {
      progress: this.progress,
      progressSha: this.progressSha,
      todo: this.todo,
      todoSha: this.todoSha,
    });
  }

  loadProgressLocalCache() {
    return readJsonStorage(this.cacheKey(), null);
  }

  setCatalog(items, csvSha = null, rawCsvText = '') {
    this.items = items;
    this.itemsById = new Map(items.map((item) => [item.idKey, item]));
    this.csvSha = csvSha;
    this.rawCsvText = String(rawCsvText || '');
  }

  /**
   * Regla de precedencia: progress.json manda si existe el id; si no, hecho_pendiente del CSV.
   */
  getItemState(idKey) {
    const saved = this.progress.items?.[idKey];
    const item = this.itemsById.get(idKey);
    if (saved && typeof saved === 'object') {
      const steps = Array.isArray(saved.steps)
        ? saved.steps.filter((n) => Number.isInteger(n) && n >= 0)
        : [];
      const coords =
        saved.coords &&
        typeof saved.coords === 'object' &&
        ((Number.isFinite(saved.coords.x) && Number.isFinite(saved.coords.y)) ||
          (Number.isFinite(saved.coords.gx) && Number.isFinite(saved.coords.gy)))
          ? {
              x: Number(saved.coords.x),
              y: Number(saved.coords.y),
              gx: Number(saved.coords.gx),
              gy: Number(saved.coords.gy),
              ...(typeof saved.coords.label === 'string' && saved.coords.label
                ? { label: saved.coords.label }
                : {}),
            }
          : null;
      return {
        done: Boolean(saved.done),
        favorite: Boolean(saved.favorite),
        skipped: Boolean(saved.skipped),
        note: typeof saved.note === 'string' ? saved.note : '',
        steps,
        coords,
        updatedAt: saved.updatedAt || '',
      };
    }
    return {
      done: Boolean(item?.isDoneDefault),
      favorite: false,
      skipped: false,
      note: '',
      steps: [],
      coords: null,
      updatedAt: '',
    };
  }

  async connectGitHub(inputConfig) {
    const cfg = {
      ...DEFAULT_CONFIG,
      ...inputConfig,
      owner: inputConfig.owner.trim(),
      repo: inputConfig.repo.trim(),
      branch: inputConfig.branch.trim() || 'main',
      csvPath: inputConfig.csvPath.trim() || DEFAULT_CONFIG.csvPath,
      token: inputConfig.token.trim(),
    };

    const [csvFile, progressFile, todoFile] = await Promise.all([
      getGitHubFile(cfg, cfg.csvPath, { allowNotFound: false }),
      getGitHubFile(cfg, cfg.progressPath, { allowNotFound: true }),
      getGitHubFile(cfg, cfg.todoPath, { allowNotFound: true }),
    ]);

    const parsedItems = parseActivitiesCsv(csvFile.text);
    this.mode = 'github';
    this.saveConfig(cfg);
    this.setCatalog(parsedItems, csvFile.sha, csvFile.text);

    let remoteProgress = createEmptyProgress();
    if (progressFile.exists && progressFile.text) {
      const parsed = JSON.parse(progressFile.text);
      remoteProgress = {
        ...createEmptyProgress(parsed.settings),
        ...parsed,
        settings: {
          ...createEmptyProgress().settings,
          ...(parsed.settings || {}),
        },
        items: parsed.items && typeof parsed.items === 'object' ? parsed.items : {},
      };
    }

    let remoteTodo = createEmptyTodo();
    if (todoFile.exists && todoFile.text) {
      const parsedTodo = JSON.parse(todoFile.text);
      remoteTodo = {
        version: 1,
        updatedAt: parsedTodo.updatedAt || new Date().toISOString(),
        items: Array.isArray(parsedTodo.items) ? parsedTodo.items : [],
      };
    }

    const cached = this.loadProgressLocalCache();
    let hasUnsyncedProgress = false;
    if (cached?.progress && Object.keys(cached.progress.items || {}).length > 0) {
      const cachedTs = Date.parse(cached.progress.updatedAt || 0);
      const remoteTs = Date.parse(remoteProgress.updatedAt || 0);
      if (cachedTs > remoteTs) {
        remoteProgress = mergeProgress(cached.progress, remoteProgress);
        hasUnsyncedProgress = true;
      }
    }

    let hasUnsyncedTodo = false;
    if (cached?.todo && Array.isArray(cached.todo.items) && cached.todo.items.length > 0) {
      const cachedTodoTs = Date.parse(cached.todo.updatedAt || 0);
      const remoteTodoTs = Date.parse(remoteTodo.updatedAt || 0);
      if (cachedTodoTs > remoteTodoTs) {
        remoteTodo = mergeTodo(cached.todo, remoteTodo);
        hasUnsyncedTodo = true;
      }
    }

    this.progress = remoteProgress;
    this.progressSha = progressFile.sha;
    this.todo = remoteTodo;
    this.todoSha = todoFile.sha;
    this.filters.hideHumor = Boolean(this.progress.settings.hideHumorByDefault);
    this.selectedIds.clear();
    const migratedLegacy = this.migrateLegacyLocalSubsteps();
    this.progressDirty = hasUnsyncedProgress || migratedLegacy;
    this.todoDirty = hasUnsyncedTodo;
    this.saveProgressLocalCache();

    if (this.progressDirty || this.todoDirty) {
      this.syncState = 'dirty';
      this.scheduleFlush(400);
    } else {
      this.syncState = 'synced';
      this.lastSyncError = '';
    }

    this.emit('connected');
  }

  startDemoMode() {
    this.mode = 'demo';
    const parsedItems = parseActivitiesCsv(DEMO_CSV);
    this.setCatalog(parsedItems, null, DEMO_CSV);

    const cached = this.loadProgressLocalCache();
    this.progress = cached?.progress
      ? {
          ...createEmptyProgress(cached.progress.settings),
          ...cached.progress,
          items: cached.progress.items || {},
        }
      : createEmptyProgress();

    this.todo = cached?.todo && Array.isArray(cached.todo.items)
      ? { version: 1, updatedAt: cached.todo.updatedAt || new Date().toISOString(), items: cached.todo.items }
      : { version: 1, updatedAt: new Date().toISOString(), items: structuredClone(DEMO_TODO_ITEMS) };

    this.progressSha = null;
    this.todoSha = null;
    this.progressDirty = false;
    this.todoDirty = false;
    this.filters.hideHumor = Boolean(this.progress.settings.hideHumorByDefault);
    this.selectedIds.clear();
    this.migrateLegacyLocalSubsteps();
    this.syncState = 'synced';
    this.lastSyncError = '';
    this.emit('connected');
  }

  migrateLegacyLocalSubsteps() {
    const legacy = readJsonStorage(STORAGE_SUBSTEPS_KEY, null);
    if (!legacy || typeof legacy !== 'object') return false;
    const entries = Object.entries(legacy).filter(
      ([idKey, arr]) => this.itemsById.has(idKey) && Array.isArray(arr) && arr.length > 0,
    );
    if (entries.length === 0) return false;

    const now = new Date().toISOString();
    let changed = false;
    for (const [idKey, arr] of entries) {
      const current = this.getItemState(idKey);
      if (current.steps.length === 0) {
        const cleanSteps = [...new Set(arr.filter((n) => Number.isInteger(n) && n >= 0))].sort(
          (a, b) => a - b,
        );
        if (cleanSteps.length > 0) {
          this.progress.items[idKey] = { ...current, steps: cleanSteps, updatedAt: now };
          changed = true;
        }
      }
    }
    try {
      localStorage.removeItem(STORAGE_SUBSTEPS_KEY);
    } catch {
      // noop
    }
    if (changed) {
      this.progress.updatedAt = now;
    }
    return changed;
  }

  async refreshFromGitHub() {
    if (this.mode !== 'github') {
      this.startDemoMode();
      return;
    }
    if (this.syncState === 'dirty' || this.syncState === 'saving') {
      await this.flushProgress();
    }
    await this.connectGitHub(this.config);
  }

  mutateItems(updates) {
    const now = new Date().toISOString();
    if (!this.progress.items || typeof this.progress.items !== 'object') {
      this.progress.items = {};
    }

    for (const { idKey, patch } of updates) {
      if (!this.itemsById.has(idKey)) continue;
      const current = this.getItemState(idKey);
      const next = {
        ...current,
        ...patch,
        updatedAt: now,
      };
      // Si se marca hecho, quitar skipped automáticamente; si se descarta, quitar done.
      if (patch.done === true && patch.skipped === undefined) {
        next.skipped = false;
      } else if (patch.skipped === true && patch.done === undefined) {
        next.done = false;
      }
      this.progress.items[idKey] = next;
    }

    this.progress.updatedAt = now;
    this.saveProgressLocalCache();

    if (this.mode === 'github') {
      this.progressDirty = true;
      this.syncState = 'dirty';
      this.lastSyncError = '';
      this.scheduleFlush(1800);
    } else {
      this.syncState = 'synced';
    }

    this.emit('items-changed');
  }

  mutateItem(idKey, patch) {
    this.mutateItems([{ idKey, patch }]);
  }

  setItemCoords(idKey, { x, y, gx, gy, label = '' }) {
    const cleanLabel = String(label || '').trim();
    this.mutateItem(idKey, {
      coords: {
        x: Number(Number(x).toFixed(2)),
        y: Number(Number(y).toFixed(2)),
        gx: Math.round(gx),
        gy: Math.round(gy),
        ...(cleanLabel ? { label: cleanLabel } : {}),
      },
    });
  }

  clearItemCoords(idKey) {
    this.mutateItem(idKey, { coords: null });
  }

  updateSettings(partialSettings) {
    const now = new Date().toISOString();
    const nextUrl = isSafeHttpUrl(partialSettings.jeanropkeUrl)
      ? partialSettings.jeanropkeUrl.trim()
      : this.progress.settings.jeanropkeUrl;

    this.progress.settings = {
      ...this.progress.settings,
      ...partialSettings,
      jeanropkeUrl: nextUrl,
    };
    this.progress.updatedAt = now;
    this.filters.hideHumor = Boolean(this.progress.settings.hideHumorByDefault);
    this.saveProgressLocalCache();

    if (this.mode === 'github') {
      this.progressDirty = true;
      this.syncState = 'dirty';
      this.scheduleFlush(600);
    }
    this.emit('settings-changed');
  }

  scheduleFlush(delayMs = 1800) {
    if (this.mode !== 'github') return;
    clearTimeout(this.debounceTimer);
    this.debounceTimer = setTimeout(() => {
      this.flushProgress();
    }, delayMs);
  }

  async flushProgress() {
    if (this.mode !== 'github') return;
    clearTimeout(this.debounceTimer);
    this.debounceTimer = null;

    if (!this.progressDirty && !this.todoDirty) {
      this.syncState = 'synced';
      return;
    }

    if (this.isFlushing) {
      this.pendingFlushAfterCurrent = true;
      return;
    }

    this.isFlushing = true;
    this.syncState = 'saving';
    this.lastSyncError = '';
    this.emit('sync-state');

    let mergedAny = false;
    try {
      if (this.progressDirty) {
        const snapshot = structuredClone(this.progress);
        const result = await saveProgressWithMerge(this.config, snapshot, this.progressSha);
        this.progress = result.progress;
        this.progressSha = result.sha;
        this.progressDirty = false;
        if (result.mergedWithRemote) mergedAny = true;
      }

      if (this.todoDirty) {
        const todoSnapshot = structuredClone(this.todo);
        const todoResult = await saveTodoWithMerge(this.config, todoSnapshot, this.todoSha);
        this.todo = todoResult.todo;
        this.todoSha = todoResult.sha;
        this.todoDirty = false;
        if (todoResult.mergedWithRemote) mergedAny = true;
      }

      this.saveProgressLocalCache();
      this.syncState = this.progressDirty || this.todoDirty ? 'dirty' : 'synced';
      this.emit(mergedAny ? 'merged-remote' : 'sync-state');
    } catch (err) {
      this.syncState = 'error';
      this.lastSyncError = err?.message || 'Error al sincronizar con GitHub.';
      this.emit('sync-error');
    } finally {
      this.isFlushing = false;
      if (this.pendingFlushAfterCurrent) {
        this.pendingFlushAfterCurrent = false;
        this.scheduleFlush(300);
      }
    }
  }

  async uploadNewCsv(rawCsvText, nextItems) {
    if (this.mode === 'demo') {
      this.setCatalog(nextItems, null, rawCsvText);
      this.emit('catalog-updated');
      return;
    }

    const latestCsv = await getGitHubFile(this.config, this.config.csvPath, { allowNotFound: true });
    const putRes = await putGitHubFile(this.config, this.config.csvPath, rawCsvText, {
      sha: latestCsv.sha || this.csvSha,
      message: `chore(catalog): update ${this.config.csvPath} (${nextItems.length} rows)`,
    });
    this.setCatalog(nextItems, putRes.sha, rawCsvText);
    this.emit('catalog-updated');
  }

  importProgressBackup(importedObj, mode = 'merge') {
    if (!importedObj || typeof importedObj !== 'object' || typeof importedObj.items !== 'object') {
      throw new Error('El archivo JSON no tiene una estructura válida de progress.json.');
    }
    const normalizedImported = {
      ...createEmptyProgress(importedObj.settings),
      ...importedObj,
      items: importedObj.items || {},
    };

    if (mode === 'replace') {
      this.progress = {
        ...normalizedImported,
        updatedAt: new Date().toISOString(),
      };
    } else {
      this.progress = mergeProgress(normalizedImported, this.progress);
    }

    this.filters.hideHumor = Boolean(this.progress.settings.hideHumorByDefault);
    this.saveProgressLocalCache();

    if (this.mode === 'github') {
      this.progressDirty = true;
      this.syncState = 'dirty';
      this.scheduleFlush(300);
    }
    this.emit('progress-imported');
  }

  getActiveTodos() {
    return (this.todo.items || []).filter((item) => !item.deleted);
  }

  addTodoItem({ title, link = '', note = '', tag = 'Por verificar' }) {
    const cleanTitle = String(title || '').trim();
    if (!cleanTitle) return null;
    const now = new Date().toISOString();
    const id =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? `todo-${crypto.randomUUID().slice(0, 8)}`
        : `todo-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

    const entry = {
      id,
      title: cleanTitle,
      link: String(link || '').trim(),
      note: String(note || '').trim(),
      tag: String(tag || 'Por verificar').trim(),
      status: 'pending',
      createdAt: now,
      updatedAt: now,
    };

    this.todo.items = [entry, ...(this.todo.items || [])];
    this.todo.updatedAt = now;
    this.saveProgressLocalCache();
    if (this.mode === 'github') {
      this.todoDirty = true;
      this.syncState = 'dirty';
      this.scheduleFlush(1800);
    }
    this.emit('todo-changed');
    return entry;
  }

  updateTodoItem(todoId, patch) {
    const now = new Date().toISOString();
    let updated = false;
    this.todo.items = (this.todo.items || []).map((item) => {
      if (item.id !== todoId) return item;
      updated = true;
      return { ...item, ...patch, updatedAt: now };
    });
    if (!updated) return;
    this.todo.updatedAt = now;
    this.saveProgressLocalCache();
    if (this.mode === 'github') {
      this.todoDirty = true;
      this.syncState = 'dirty';
      this.scheduleFlush(1800);
    }
    this.emit('todo-changed');
  }

  updateTodoItems(todoIds, patch) {
    const idSet = new Set(todoIds);
    if (idSet.size === 0) return [];
    const now = new Date().toISOString();
    const updatedItems = [];

    this.todo.items = (this.todo.items || []).map((item) => {
      if (!idSet.has(item.id)) return item;
      const nextPatch = typeof patch === 'function' ? patch(item, now) : patch;
      const next = { ...item, ...nextPatch, updatedAt: now };
      updatedItems.push(next);
      return next;
    });

    if (updatedItems.length === 0) return [];
    this.todo.updatedAt = now;
    this.saveProgressLocalCache();
    if (this.mode === 'github') {
      this.todoDirty = true;
      this.syncState = 'dirty';
      this.scheduleFlush(900);
    }
    this.emit('todo-changed');
    return updatedItems;
  }

  deleteTodoItem(todoId) {
    this.updateTodoItem(todoId, { deleted: true });
  }

  toggleSubstep(idKey, stepIndex, checked) {
    const current = this.getItemState(idKey);
    const set = new Set(current.steps);
    if (checked) {
      set.add(stepIndex);
    } else {
      set.delete(stepIndex);
    }
    const nextSteps = [...set].sort((a, b) => a - b);
    this.mutateItem(idKey, { steps: nextSteps });
  }

  getSubstepSet(idKey) {
    return new Set(this.getItemState(idKey).steps);
  }

  clearAllSubsteps() {
    const updates = Object.keys(this.progress.items || {})
      .filter((idKey) => (this.progress.items[idKey]?.steps?.length || 0) > 0)
      .map((idKey) => ({ idKey, patch: { steps: [] } }));
    try {
      localStorage.removeItem(STORAGE_SUBSTEPS_KEY);
    } catch {
      // noop
    }
    if (updates.length > 0) {
      this.mutateItems(updates);
    }
    this.emit('substeps-cleared');
  }

  getOrphanProgressIds() {
    return Object.keys(this.progress.items || {})
      .filter((idKey) => !this.itemsById.has(idKey))
      .toSorted((a, b) => Number(a) - Number(b));
  }

  cleanOrphanProgressIds() {
    const orphans = this.getOrphanProgressIds();
    if (orphans.length === 0) return [];
    for (const idKey of orphans) {
      delete this.progress.items[idKey];
    }
    this.progress.updatedAt = new Date().toISOString();
    this.saveProgressLocalCache();
    if (this.mode === 'github') {
      this.progressDirty = true;
      this.syncState = 'dirty';
      this.scheduleFlush(400);
    }
    this.emit('orphans-cleaned');
    return orphans;
  }
}
