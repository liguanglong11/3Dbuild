/**
 * Bundle wiring check.
 *
 * Loads the built `client.js` the way the page's module loader does and drives
 * its `apply` against a recording stand-in for the Cordis context. It proves
 * the bundle registers one sidebar row and one `main` page under the same
 * package-prefixed id, that both dictionaries carry the same keys, and that
 * the injected data face has the shape the page calls. It does not render the
 * page or the model: rendered UI remains unverified without the live app.
 * Run with `node test/bundle-check.mjs`.
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const manifest = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
const bundle = readFileSync(join(root, 'client.js'), 'utf8');

const problems = [];
const check = (condition, message) => {
  if (!condition) problems.push(message);
};

let definition = null;
const fakeReact = {};
const sandbox = {
  console,
  window: {
    __ModuleLoader__: {
      load(registration) {
        definition = registration;
      },
    },
    setTimeout,
  },
  setTimeout,
  TextDecoder,
};
vm.createContext(sandbox);
vm.runInContext(bundle, sandbox, { filename: 'client.js' });

check(definition !== null, 'the bundle did not call window.__ModuleLoader__.load');
check(definition !== null && definition.id === manifest.name, `bundle id is not the package name: ${definition && definition.id}`);
check(definition !== null && typeof definition.factory === 'function', 'the bundle has no factory');
if (definition === null || typeof definition.factory !== 'function') {
  console.log(`bundle check failed:\n- ${problems.join('\n- ')}`);
  process.exit(1);
}

const requested = [];
const exportsObject = definition.factory(specifier => {
  requested.push(specifier);
  return fakeReact;
});
check(requested.length === 1 && requested[0] === 'react', `the factory must request only react, saw ${requested.join(', ')}`);
check(typeof exportsObject.apply === 'function', 'the factory did not export apply');
check(Array.isArray(exportsObject.inject), 'the factory did not export an inject list');
for (const service of ['slots', 'locale', 'remote', 'remote.workspaceFiles', 'sessions']) {
  check(exportsObject.inject.includes(service), `inject is missing ${service}`);
}

const EMPTY = Object.freeze({ ids: [], byId: {}, phase: 'pending', projectionsBySession: {} });
const registrations = [];
const localeRegistrations = [];
const subscriptions = [];
const fakeCtx = {
  effect: (callback) => {
    const disposer = callback();
    return () => { if (typeof disposer === 'function') disposer(); };
  },
  locale: {
    register: (namespace, dictionaries) => {
      localeRegistrations.push({ namespace, dictionaries });
      return () => {};
    },
    bind: () => (key, params) => (params === undefined ? key : `${key} ${JSON.stringify(params)}`),
  },
  get: name => (name === 'sessions'
    ? {
      list: {
        subscribe: listener => { subscriptions.push(listener); return () => {}; },
        getSnapshot: () => EMPTY,
      },
    }
    : undefined),
  remote: {
    workspaceFiles: {
      readBytes: async () => ({ data: new Uint8Array([1, 2, 3]), bytes: 3 }),
      search: async () => ({ matches: [], truncated: false }),
    },
  },
  slots: {
    inject: (key, callback) => {
      const effect = callback();
      if (effect !== null && typeof effect === 'object' && typeof effect.next === 'function') {
        let step = effect.next();
        while (step.done !== true) {
          check(typeof step.value === 'function', `slots.inject(${key}) yielded a non-disposer`);
          step = effect.next();
        }
      } else {
        check(typeof effect === 'function', `slots.inject(${key}) returned no disposer`);
      }
      return () => {};
    },
    register: (options, component) => {
      registrations.push({ options, component });
      return () => {};
    },
  },
};

exportsObject.apply(fakeCtx);

check(localeRegistrations.length === 1, 'apply must register exactly one locale namespace');
let zhKeys = [];
let enKeys = [];
if (localeRegistrations.length === 1) {
  const { namespace, dictionaries } = localeRegistrations[0];
  check(namespace === 'glbview', `unexpected locale namespace: ${namespace}`);
  const languages = Object.keys(dictionaries);
  check(languages.includes('zh') && languages.includes('en'), `locale dictionaries must cover zh and en, saw ${languages.join(', ')}`);
  zhKeys = Object.keys(dictionaries.zh || {}).sort();
  enKeys = Object.keys(dictionaries.en || {}).sort();
  check(JSON.stringify(zhKeys) === JSON.stringify(enKeys), 'zh and en dictionaries have different keys');
  for (const key of ['panel', 'title', 'pathLabel', 'load', 'choose', 'reset', 'zoomIn', 'zoomOut', 'errorNoWorkspace']) {
    check(zhKeys.includes(key), `the dictionaries are missing "${key}"`);
  }
}

check(registrations.length === 2, `apply must register exactly two slots, saw ${registrations.length}`);
const panelRow = registrations.find(entry => entry.options.name === 'sidebar.panellist');
const page = registrations.find(entry => entry.options.name === 'main');
check(panelRow !== undefined, 'no sidebar.panellist registration');
check(page !== undefined, 'no main registration');

if (panelRow !== undefined) {
  const id = panelRow.options.id;
  check(typeof id === 'string' && id.startsWith(`${manifest.name}:`),
    `the sidebar row id must start with the package name plus a colon: ${id}`);
  check(typeof panelRow.options.label === 'function', 'the sidebar row needs a locale-aware label');
  check(panelRow.options.label() === 'panel', 'the sidebar label does not resolve through the dictionary');
  check(panelRow.options.locale === 'glbview', 'the sidebar row must bind the page namespace');
  check(Number.isFinite(panelRow.options.order), 'the sidebar row needs a numeric order');
  check(typeof panelRow.component === 'function', 'the sidebar row needs an icon component');
}
if (page !== undefined && panelRow !== undefined) {
  check(page.options.key === panelRow.options.id, `the main panel key must equal the sidebar row id: ${page.options.key}`);
  check(page.options.locale === 'glbview', 'the page must bind the page namespace for its `t` prop');
  check(typeof page.options.inject === 'function', 'the page registration needs an inject face');
  const face = page.options.inject().face;
  check(face !== undefined && typeof face === 'object', 'the page inject face is missing');
  if (face !== undefined) {
    check(typeof face.readBytes === 'function', 'face.readBytes is missing');
    check(typeof face.searchModels === 'function', 'face.searchModels is missing');
    check(typeof face.subscribeSessions === 'function', 'face.subscribeSessions is missing');
    check(face.getSessions() === EMPTY, 'face.getSessions does not expose the session list snapshot');
    const unsubscribe = face.subscribeSessions(() => {});
    check(typeof unsubscribe === 'function', 'face.subscribeSessions must return an unsubscribe function');
    check(subscriptions.length === 1, 'face.subscribeSessions did not reach the session list');
    check(typeof face.translate === 'function', 'face.translate is missing');
  }
  check(typeof page.component === 'function', 'the page entry needs a component');
}

if (problems.length > 0) {
  console.log(`bundle check failed:\n- ${problems.join('\n- ')}`);
  process.exit(1);
}
console.log(`bundle check passed: one sidebar row + one main page, id = ${manifest.name}`);
