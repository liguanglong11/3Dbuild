/**
 * The GLB preview page: path entry, a chooser over the workspace's `.glb`
 * files, file reading through the workspace-files Remote, and the WebGL view.
 *
 * The page is a read-only viewer. It never writes a model file, never changes
 * a project setting, and keeps its state in this mount only.
 */
// `React` arrives from the bundle prelude, which resolves it once for the whole
// client half; these modules are concatenated into that one scope at build time.
import { PAGE_CSS } from './styles.js';
import { createFallbackTranslate, DEFAULT_PATH, zh } from './locales.js';
import { buildGlbScene, GlbError } from './glb.js';
import { createViewer } from './viewer.js';

/**
 * Last model this page actually opened, remembered for the plugin's lifetime
 * so leaving the page and coming back shows the same model instead of
 * resetting to the default path. Nothing is written anywhere.
 */
let lastOpenedPath = null;

/** A session list that never resolves, used only if the injected face is absent. */
const NO_SESSIONS = Object.freeze({ ids: [], byId: {}, phase: 'pending', projectionsBySession: {} });

/**
 * Stand-in data face. The real one always arrives through the registration's
 * inject face; this keeps a rendering accident from blanking the slot entry.
 */
const NO_FACE = Object.freeze({
  translate: createFallbackTranslate(zh),
  subscribeSessions: () => () => {},
  getSessions: () => NO_SESSIONS,
  readBytes: () => Promise.reject(new Error('workspace files are unavailable')),
  searchModels: () => Promise.reject(new Error('workspace files are unavailable')),
});

/**
 * Choose the Session whose workspace this page reads.
 *
 * A global panel has no Session binding of its own, so it uses the workspace
 * of the Session the conversation is displaying, and otherwise the most
 * recently updated Session that has a working directory. The chosen workspace
 * is shown in the page header, and the path field accepts an absolute path
 * when the reader needs a different one.
 * @param {object | null} state - the Session list snapshot.
 * @returns {{ sessionId: string, cwd: string } | null} the chosen workspace or absence.
 */
function pickWorkspace(state) {
  if (state === null || state === undefined || !Array.isArray(state.ids)) return null;
  let fallback = null;
  for (const id of state.ids) {
    const row = state.byId === undefined ? undefined : state.byId[id];
    if (!row || typeof row.cwd !== 'string' || row.cwd === '') continue;
    const retained = row.retainedBy === undefined ? 0 : Number(row.retainedBy.mainView) || 0;
    if (retained > 0) return { sessionId: id, cwd: row.cwd };
    const updatedAt = Number(row.updatedAt) || 0;
    if (fallback === null || updatedAt > fallback.updatedAt) {
      fallback = { sessionId: id, cwd: row.cwd, updatedAt };
    }
  }
  return fallback === null ? null : { sessionId: fallback.sessionId, cwd: fallback.cwd };
}

/**
 * Turn a failure into the line the page shows.
 * @param {(key: string, params?: Record<string, unknown>) => string} t - translate.
 * @param {unknown} error - the settled failure.
 * @returns {string} the explanation.
 */
function describeFailure(t, error) {
  const code = error !== null && typeof error === 'object' && 'code' in error
    ? String(error.code)
    : '';
  const details = error !== null && typeof error === 'object' && 'details' in error
    ? error.details
    : undefined;
  if (code === 'workspace-file/not-found' || code === 'not-found' || code === 'ENOENT') {
    return t('errorNotFound');
  }
  if (code === 'workspace-file/too-large' || code === 'too-large') {
    const limit = details !== null && typeof details === 'object' && typeof details.limit === 'number'
      ? formatBytes(details.limit)
      : '—';
    return t('errorTooLarge', { limit });
  }
  if (code === 'workspace-file/not-regular-file') return t('errorNotFile');
  if (code === 'unsupported-extension') {
    const names = details !== null && typeof details === 'object' && Array.isArray(details.names)
      ? details.names.join(', ')
      : '';
    return t('errorUnsupported', { names });
  }
  if (code === 'external-buffer') return t('errorExternalBuffer');
  if (code === 'empty-model') return t('errorEmptyModel');
  if (code === 'too-complex') {
    const triangles = details !== null && typeof details === 'object' && typeof details.triangles === 'number'
      ? details.triangles.toLocaleString()
      : '—';
    const limit = details !== null && typeof details === 'object' && typeof details.limit === 'number'
      ? details.limit.toLocaleString()
      : '—';
    return t('errorTooComplex', { triangles, limit });
  }
  if (code === 'not-glb'
    || code === 'truncated'
    || code === 'unsupported-version'
    || code === 'bad-accessor'
    || code === 'missing-buffer') {
    return t('errorNotGlb');
  }
  if (error instanceof SyntaxError) return t('errorNotGlb');
  const message = error !== null && typeof error === 'object' && 'message' in error
    ? String(error.message)
    : String(error);
  return t('errorUnavailable', { message });
}

/**
 * Copy one Uint8Array payload into a standalone ArrayBuffer for the parser.
 * @param {Uint8Array | ArrayBuffer} data - Remote byte result.
 * @returns {ArrayBuffer} an ArrayBuffer that starts at byte 0.
 */
function asArrayBuffer(data) {
  if (data instanceof ArrayBuffer) return data;
  if (ArrayBuffer.isView(data)) {
    if (data.byteOffset === 0 && data.byteLength === data.buffer.byteLength) return data.buffer;
    return data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength);
  }
  throw new GlbError('not-glb', 'the read returned no bytes');
}

/**
 * Format a byte count for a failure line.
 * @param {number} value - bytes.
 * @returns {string} a short human-readable size.
 */
function formatBytes(value) {
  if (!Number.isFinite(value) || value <= 0) return '—';
  if (value >= 1024 * 1024) return `${Math.round(value / (1024 * 1024))} MB`;
  if (value >= 1024) return `${Math.round(value / 1024)} KB`;
  return `${value} B`;
}

/**
 * Format a model-space length for the statistics line.
 * @param {number} value - length in model units.
 * @returns {string} a short fixed-point rendering.
 */
function formatLength(value) {
  if (!Number.isFinite(value)) return '0';
  const rounded = Math.round(value * 100) / 100;
  return String(rounded);
}

/**
 * Render the GLB preview page.
 * @param {object} props - slot props plus this plugin's injected face.
 * @returns {object} the page tree.
 */
export function GlbViewerPage(props) {
  const h = React.createElement;
  const face = props.face === undefined || props.face === null ? NO_FACE : props.face;
  const t = typeof props.t === 'function' ? props.t : face.translate;
  const sessions = React.useSyncExternalStore(
    face.subscribeSessions,
    face.getSessions,
    face.getSessions,
  );
  const resolved = pickWorkspace(sessions);
  const [pinned, setPinned] = React.useState(null);
  React.useEffect(() => {
    if (pinned === null && resolved !== null) setPinned(resolved);
  }, [pinned, resolved]);
  const pinnedAlive = pinned !== null
    && sessions !== null
    && sessions.byId !== undefined
    && sessions.byId[pinned.sessionId] !== undefined
    ? pinned
    : null;
  const workspace = pinnedAlive === null ? resolved : pinnedAlive;

  const [pathInput, setPathInput] = React.useState(lastOpenedPath === null ? DEFAULT_PATH : lastOpenedPath);
  const [request, setRequest] = React.useState({ path: pathInput, token: 0 });
  const [status, setStatus] = React.useState('idle');
  const [failure, setFailure] = React.useState(null);
  const [model, setModel] = React.useState(null);
  const [loaded, setLoaded] = React.useState(null);
  const [glFailure, setGlFailure] = React.useState(null);
  const [picker, setPicker] = React.useState({ open: false, status: 'idle', items: [], message: null, truncated: false });
  const canvasRef = React.useRef(null);
  const viewerRef = React.useRef(null);
  const inputId = React.useId();

  const sessionId = workspace === null ? null : workspace.sessionId;

  React.useEffect(() => {
    const canvas = canvasRef.current;
    if (canvas === null) return undefined;
    try {
      viewerRef.current = createViewer(canvas);
      setGlFailure(null);
    } catch (error) {
      setGlFailure(error !== null && error !== undefined && error.message !== undefined
        ? String(error.message)
        : String(error));
    }
    return () => {
      if (viewerRef.current !== null) {
        viewerRef.current.dispose();
        viewerRef.current = null;
      }
    };
  }, []);

  React.useEffect(() => {
    if (model === null || viewerRef.current === null) return;
    viewerRef.current.setModel(model);
  }, [model]);

  React.useEffect(() => {
    if (sessionId === null) return undefined;
    const controller = new AbortController();
    let live = true;
    setStatus('loading');
    setFailure(null);
    const run = async () => {
      try {
        const file = await face.readBytes(sessionId, request.path, controller.signal);
        if (!live) return;
        setStatus('parsing');
        // Let the reading state paint before the synchronous parse.
        await new Promise(resolve => { window.setTimeout(resolve, 0); });
        if (!live) return;
        const scene = buildGlbScene(asArrayBuffer(file.data));
        if (!live) return;
        if (scene.vertexCount === 0) {
          throw new GlbError('empty-model', 'the model contains no drawable triangles');
        }
        lastOpenedPath = request.path;
        setModel(scene);
        setLoaded({
          path: request.path,
          bytes: typeof file.bytes === 'number' ? file.bytes : file.data.byteLength,
          scene,
        });
        setStatus('ready');
      } catch (error) {
        if (!live || controller.signal.aborted) return;
        setFailure(error);
        setStatus('error');
      }
    };
    void run();
    return () => {
      live = false;
      controller.abort();
    };
  }, [sessionId, request.token]);

  React.useEffect(() => {
    if (!picker.open || sessionId === null) return undefined;
    const controller = new AbortController();
    let live = true;
    setPicker(previous => ({ ...previous, status: 'loading', message: null }));
    const run = async () => {
      try {
        const result = await face.searchModels(sessionId, controller.signal);
        if (!live) return;
        const items = (Array.isArray(result.matches) ? result.matches : [])
          .filter(match => match.type === 'file' && /\.glb$/i.test(match.path))
          .slice(0, 60);
        setPicker(previous => ({
          ...previous,
          status: 'ready',
          items,
          message: null,
          truncated: result.truncated === true,
        }));
      } catch (error) {
        if (!live || controller.signal.aborted) return;
        setPicker(previous => ({
          ...previous,
          status: 'error',
          items: [],
          message: describeFailure(t, error),
        }));
      }
    };
    void run();
    return () => {
      live = false;
      controller.abort();
    };
  }, [picker.open, sessionId]);

  React.useEffect(() => {
    if (!picker.open) return undefined;
    const onKeyDown = event => {
      if (event.key !== 'Escape') return;
      event.preventDefault();
      setPicker(previous => ({ ...previous, open: false }));
    };
    document.addEventListener('keydown', onKeyDown);
    return () => { document.removeEventListener('keydown', onKeyDown); };
  }, [picker.open]);

  const submit = React.useCallback(() => {
    const next = pathInput.trim();
    if (next === '') return;
    setPicker(previous => ({ ...previous, open: false }));
    setRequest(previous => ({ path: next, token: previous.token + 1 }));
  }, [pathInput]);

  const retry = React.useCallback(() => {
    setRequest(previous => ({ path: previous.path, token: previous.token + 1 }));
  }, []);

  const openPicker = React.useCallback(() => {
    setPicker(previous => ({ ...previous, open: !previous.open }));
  }, []);

  const closePicker = React.useCallback(() => {
    setPicker(previous => ({ ...previous, open: false }));
  }, []);

  const choose = React.useCallback(path => {
    setPathInput(path);
    setPicker(previous => ({ ...previous, open: false }));
    setRequest(previous => ({ path, token: previous.token + 1 }));
  }, []);

  const zoomIn = React.useCallback(() => {
    if (viewerRef.current !== null) viewerRef.current.zoomBy(0.8);
  }, []);
  const zoomOut = React.useCallback(() => {
    if (viewerRef.current !== null) viewerRef.current.zoomBy(1.25);
  }, []);
  const resetView = React.useCallback(() => {
    if (viewerRef.current !== null) viewerRef.current.resetView();
  }, []);

  const busy = status === 'loading' || status === 'parsing';
  const ready = status === 'ready' && model !== null;

  const header = h('header', { className: 'glbview-head' },
    h('div', { className: 'glbview-headrow' },
      h('div', { className: 'glbview-titles' },
        h('h1', { className: 'glbview-title' }, t('title')),
        h('p', { className: 'glbview-subtitle' }, t('subtitle')),
        workspace === null
          ? null
          : h('p', {
            className: 'glbview-subtitle glbview-subtitle--mono',
            title: workspace.cwd,
          }, t('workspace', { path: workspace.cwd })),
      ),
      h('div', { className: 'glbview-actions' },
        h('button', {
          type: 'button', className: 'glbview-button', onClick: zoomIn, disabled: !ready,
        }, t('zoomIn')),
        h('button', {
          type: 'button', className: 'glbview-button', onClick: zoomOut, disabled: !ready,
        }, t('zoomOut')),
        h('button', {
          type: 'button', className: 'glbview-button', onClick: resetView, disabled: !ready,
        }, t('reset')),
      ),
    ),
    h('form', {
      className: 'glbview-pathrow',
      onSubmit: event => { event.preventDefault(); submit(); },
    },
    h('label', { className: 'glbview-sr', htmlFor: inputId }, t('pathLabel')),
    h('input', {
      id: inputId,
      className: 'glbview-input',
      type: 'text',
      value: pathInput,
      spellCheck: false,
      autoComplete: 'off',
      placeholder: t('pathPlaceholder'),
      'aria-label': t('pathLabel'),
      onChange: event => { setPathInput(event.target.value); },
    }),
    h('button', {
      type: 'submit',
      className: 'glbview-button glbview-button--primary',
      disabled: sessionId === null || pathInput.trim() === '',
    }, status === 'idle' ? t('load') : t('reload')),
    h('div', { className: 'glbview-pickerwrap' },
      h('button', {
        type: 'button',
        className: 'glbview-button',
        disabled: sessionId === null,
        'aria-haspopup': 'dialog',
        'aria-expanded': picker.open ? 'true' : 'false',
        onClick: openPicker,
      }, t('choose')),
      picker.open
        ? h('div', {
          className: 'glbview-picker',
          role: 'dialog',
          'aria-label': t('pickerTitle'),
        },
        h('div', { className: 'glbview-pickerhead' }, t('pickerTitle')),
        picker.status === 'loading'
          ? h('div', { className: 'glbview-stagenote' }, t('pickerLoading'))
          : null,
        picker.status === 'error'
          ? h('div', { className: 'glbview-stagenote glbview-stagenote--error' }, picker.message)
          : null,
        picker.status === 'ready' && picker.items.length === 0
          ? h('div', { className: 'glbview-stagenote' }, t('pickerEmpty'))
          : null,
        picker.status === 'ready'
          ? picker.items.map(item => h('button', {
            key: item.path,
            type: 'button',
            className: 'glbview-pickeritem',
            title: item.path,
            onClick: () => { choose(item.path); },
          }, item.path))
          : null,
        picker.status === 'ready' && picker.truncated
          ? h('div', { className: 'glbview-stagenote' }, t('pickerTruncated', { shown: picker.items.length }))
          : null,
        h('button', {
          type: 'button',
          className: 'glbview-button',
          style: { marginTop: '4px', alignSelf: 'flex-start' },
          onClick: closePicker,
        }, t('pickerClose')))
        : null,
    )),
  );

  const hud = ready
    ? h('div', { className: 'glbview-hud' },
      h('div', { className: 'glbview-hudpath', title: loaded === null ? request.path : loaded.path },
        loaded === null ? request.path : loaded.path),
      h('div', null, t('stats', {
        tris: loaded === null ? 0 : loaded.scene.triangleCount.toLocaleString(),
        meshes: loaded === null ? 0 : loaded.scene.meshCount,
        materials: loaded === null ? 0 : loaded.scene.materialCount,
      })),
      h('div', null, t('size', {
        x: formatLength(loaded === null ? 0 : loaded.scene.bounds.size[0]),
        y: formatLength(loaded === null ? 0 : loaded.scene.bounds.size[1]),
        z: formatLength(loaded === null ? 0 : loaded.scene.bounds.size[2]),
      })),
      loaded !== null && loaded.scene.hasTextures
        ? h('div', { className: 'glbview-hudnote' }, t('texturesIgnored'))
        : null,
      h('div', { className: 'glbview-hudnote' }, t('hint')),
    )
    : null;

  let overlay = null;
  if (glFailure !== null) {
    overlay = h('div', { className: 'glbview-state' },
      h('div', { className: 'glbview-card' },
        h('p', { className: 'glbview-cardtitle' }, t('errorNoWebgl')),
        h('p', { className: 'glbview-cardbody' }, glFailure)));
  } else if (busy) {
    overlay = h('div', { className: 'glbview-state' },
      h('div', { className: 'glbview-card' },
        h('div', { className: 'glbview-spinner', 'aria-hidden': 'true' }),
        h('p', { className: 'glbview-cardbody', role: 'status' },
          status === 'parsing' ? t('parsing') : t('loading'))));
  } else if (status === 'error') {
    overlay = h('div', { className: 'glbview-state' },
      h('div', { className: 'glbview-card' },
        h('p', { className: 'glbview-cardbody', role: 'alert' }, describeFailure(t, failure)),
        h('button', {
          type: 'button',
          className: 'glbview-button',
          onClick: retry,
        }, t('retry'))));
  } else if (sessionId === null) {
    const pendingList = sessions === null || sessions.phase === 'pending';
    overlay = h('div', { className: 'glbview-state' },
      pendingList
        ? h('div', { className: 'glbview-card' },
          h('div', { className: 'glbview-spinner', 'aria-hidden': 'true' }),
          h('p', { className: 'glbview-cardbody', role: 'status' }, t('loading')))
        : h('div', { className: 'glbview-card' },
          h('p', { className: 'glbview-cardtitle' }, t('emptyTitle')),
          h('p', { className: 'glbview-cardbody' }, t('errorNoWorkspace'))));
  }

  const stage = h('div', { className: 'glbview-stage' },
    h('canvas', {
      ref: canvasRef,
      className: 'glbview-canvas',
      tabIndex: 0,
      role: 'img',
      'aria-label': t('canvasLabel'),
    }),
    hud,
    overlay,
  );

  return h('div', { className: 'glbview-root' },
    h('style', null, PAGE_CSS),
    header,
    stage,
    picker.open ? h('div', { className: 'glbview-backdrop', 'aria-hidden': 'true', onClick: closePicker }) : null,
  );
}
