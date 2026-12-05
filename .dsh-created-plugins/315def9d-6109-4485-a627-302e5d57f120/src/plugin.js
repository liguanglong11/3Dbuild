/**
 * Browser half of the GLB preview bundle.
 *
 * Registers the page in the layout's `main` keyed slot and its launcher in the
 * sidebar's `sidebar.panellist` list, both under one package-derived id, and
 * hands the page a small read-only face over the workspace-files Remote. Both
 * registrations live on the caller's Cordis context, so unloading the plugin
 * removes the row and the page and leaves every other panel in place.
 */
import { GlbViewerPage } from './app.js';

/** Services this browser half needs before it can register anything. */
export const inject = ['slots', 'locale', 'remote', 'remote.workspaceFiles', 'sessions'];

/** Dictionary namespace owned by this plugin. */
export const NS = 'glbview';

/**
 * Id shared by the sidebar row and the page it opens. The build replaces the
 * bare `__PACKAGE_NAME__` token with this package's name, so the id is
 * package-prefixed and cannot collide with another plugin's panel.
 */
export const PANEL_ID = __PACKAGE_NAME__ + ':page';

/** Sidebar row position: after the shipped panels, which order from 0. */
const PANEL_ORDER = 40;

/** A session list that never resolves, used when the service is absent. */
const EMPTY_SESSIONS = Object.freeze({ ids: [], byId: {}, phase: 'pending', projectionsBySession: {} });

/**
 * Draw the sidebar glyph for this page.
 * @param {{ size?: number }} props - the sidebar's presentation share.
 * @returns {object} an isometric box outline at the requested size.
 */
export function GlbViewerPanelIcon(props) {
  const size = typeof props.size === 'number' ? props.size : 16;
  return React.createElement(
    'svg',
    {
      viewBox: '0 0 36 36',
      width: size,
      height: size,
      fill: 'none',
      stroke: 'currentColor',
      strokeWidth: 1.7,
      strokeLinejoin: 'round',
      'aria-hidden': 'true',
      focusable: 'false',
      style: { display: 'block', pointerEvents: 'none' },
    },
    React.createElement('path', { d: 'M18 4.5 L30.5 11.2 L18 17.9 L5.5 11.2 Z' }),
    React.createElement('path', { d: 'M5.5 11.2 L18 17.9 L18 31.5 L5.5 24.8 Z' }),
    React.createElement('path', { d: 'M30.5 11.2 L18 17.9 L18 31.5 L30.5 24.8 Z' }),
  );
}

/**
 * Register the page, its sidebar row, and its dictionaries.
 * @param {object} ctx - the browser plugin context.
 * @returns {void}
 */
export function apply(ctx) {
  ctx.effect(() => ctx.locale.register(NS, { zh, en }), 'glbview: dictionaries');
  const t = ctx.locale.bind(NS);

  const sessions = ctx.get('sessions');
  const list = sessions === undefined || sessions === null || sessions.list === undefined
    || typeof sessions.list.subscribe !== 'function'
    || typeof sessions.list.getSnapshot !== 'function'
    ? null
    : sessions.list;
  const face = {
    translate: t,
    subscribeSessions: list === null
      ? () => () => {}
      : listener => list.subscribe(listener),
    getSessions: list === null ? () => EMPTY_SESSIONS : () => list.getSnapshot(),
    readBytes: (sessionId, path, signal) => ctx.remote.workspaceFiles.readBytes(sessionId, path, {}, signal),
    searchModels: (sessionId, signal) => ctx.remote.workspaceFiles.search(sessionId, {
      query: '.glb',
      excludedPaths: [],
      includeHidden: false,
      respectGitignore: true,
    }, signal),
  };

  ctx.slots.inject('sidebar.panellist', () => ctx.slots.register({
    name: 'sidebar.panellist',
    id: PANEL_ID,
    order: PANEL_ORDER,
    label: () => t('panel'),
    locale: NS,
  }, GlbViewerPanelIcon));

  ctx.slots.inject('main', function* registerPage() {
    yield ctx.slots.register({
      name: 'main',
      key: PANEL_ID,
      locale: NS,
      inject: () => ({ face }),
    }, GlbViewerPage);
  });
}
