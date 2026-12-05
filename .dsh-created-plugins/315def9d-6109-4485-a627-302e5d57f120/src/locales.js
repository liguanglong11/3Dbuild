/**
 * Runtime dictionaries for this plugin's own namespace.
 *
 * The plugin-manager metadata (`meta.title`, `meta.description`) lives in
 * `locale/*.json`; these dictionaries only carry the page's visible text.
 */

/** Simplified Chinese copy. */
export const zh = {
  panel: 'GLB 预览',
  title: 'GLB 预览',
  subtitle: '在工作区中打开并查看 GLB 三维模型，不修改任何模型文件。',
  workspace: '工作区：{path}',
  pathLabel: '模型路径',
  pathPlaceholder: '工作区内的 .glb 路径，例如 新项目/out/B02_建筑.glb',
  load: '加载',
  reload: '重新加载',
  choose: '选择 .glb',
  reset: '重置视图',
  zoomIn: '放大',
  zoomOut: '缩小',
  loading: '正在读取文件…',
  parsing: '正在解析模型…',
  hint: '拖动旋转 · 滚轮缩放 · Shift 或右键拖动平移',
  canvasLabel: '三维模型视图：方向键旋转，加号减号缩放，数字 0 重置视图',
  stats: '{tris} 个三角面 · {meshes} 个网格 · {materials} 种材质',
  size: '包围盒 {x} × {y} × {z}',
  texturesIgnored: '模型包含贴图，当前视图不绘制贴图。',
  emptyTitle: '还没有打开模型',
  emptyBody: '输入工作区内的 .glb 路径，或点击“选择 .glb”。',
  errorNotFound: '找不到这个文件，请确认路径位于当前工作区内。',
  errorTooLarge: '文件太大，超过 Host 的完整读取上限（{limit}）。',
  errorNotFile: '这个路径不是普通文件，无法作为模型打开。',
  errorNotGlb: '这不是有效的 GLB 文件，或文件已损坏。',
  errorUnsupported: '模型使用了不支持的扩展：{names}',
  errorExternalBuffer: '模型引用了外部 .bin 文件，暂时无法打开。',
  errorNoWorkspace: '没有可用的工作区会话，无法读取工作区文件。',
  errorEmptyModel: '这个文件里没有可绘制的三角面。',
  errorTooComplex: '模型有 {triangles} 个三角面，超过本页一次绘制的上限（{limit} 个）。',
  errorNoWebgl: '当前浏览器无法创建 WebGL 上下文，无法绘制三维模型。',
  errorUnavailable: '读取失败：{message}',
  pickerTitle: '工作区中的 .glb 文件',
  pickerLoading: '正在搜索…',
  pickerEmpty: '没有找到 .glb 文件',
  pickerFailed: '搜索失败：{message}',
  pickerTruncated: '结果过多，只显示前 {shown} 个',
  pickerClose: '关闭',
  retry: '重试',
};

/** English copy. */
export const en = {
  panel: 'GLB preview',
  title: 'GLB preview',
  subtitle: 'Open and inspect a GLB 3D model from the workspace without changing any model file.',
  workspace: 'Workspace: {path}',
  pathLabel: 'Model path',
  pathPlaceholder: 'A .glb path inside the workspace, such as 新项目/out/B02_建筑.glb',
  load: 'Load',
  reload: 'Reload',
  choose: 'Choose .glb',
  reset: 'Reset view',
  zoomIn: 'Zoom in',
  zoomOut: 'Zoom out',
  loading: 'Reading the file…',
  parsing: 'Parsing the model…',
  hint: 'Drag to rotate · scroll to zoom · Shift-drag or right-drag to pan',
  canvasLabel: '3D model view: arrow keys rotate, plus and minus zoom, 0 resets the view',
  stats: '{tris} triangles · {meshes} meshes · {materials} materials',
  size: 'Bounds {x} × {y} × {z}',
  texturesIgnored: 'This model has textures; the view does not draw them.',
  emptyTitle: 'No model open',
  emptyBody: 'Type a .glb path inside the workspace, or choose one.',
  errorNotFound: 'That file was not found. Check that the path is inside the current workspace.',
  errorTooLarge: 'The file is larger than the Host read limit ({limit}).',
  errorNotFile: 'That path is not a regular file, so it cannot be opened as a model.',
  errorNotGlb: 'This is not a valid GLB file, or it is damaged.',
  errorUnsupported: 'The model needs extensions this viewer does not support: {names}',
  errorExternalBuffer: 'The model references an external .bin file, which cannot be opened here.',
  errorNoWorkspace: 'No workspace session is available, so workspace files cannot be read.',
  errorEmptyModel: 'This file contains no triangles to draw.',
  errorTooComplex: 'The model has {triangles} triangles, above this page\'s limit of {limit} for one draw.',
  errorNoWebgl: 'This browser could not create a WebGL context, so the model cannot be drawn.',
  errorUnavailable: 'The read failed: {message}',
  pickerTitle: 'GLB files in the workspace',
  pickerLoading: 'Searching…',
  pickerEmpty: 'No .glb file found',
  pickerFailed: 'The search failed: {message}',
  pickerTruncated: 'Too many results; showing the first {shown}',
  pickerClose: 'Close',
  retry: 'Retry',
};

/** The path the page starts with, exactly as accepted for this feature. */
export const DEFAULT_PATH = '新项目/out/B02_建筑.glb';

/**
 * Fill `{name}` placeholders the way the host locale service does.
 * @param {string} template - dictionary text.
 * @param {Record<string, unknown>} [params] - replacement values.
 * @returns {string} the filled text.
 */
export function formatText(template, params) {
  if (!params) return template;
  return template.replace(/\{(\w+)\}/g, (match, name) => (
    name in params ? String(params[name]) : match
  ));
}

/**
 * Build a translate function over one dictionary, used only when the host's
 * own `t` prop is unavailable.
 * @param {Record<string, string>} dictionary - copy for the fallback language.
 * @returns {(key: string, params?: Record<string, unknown>) => string} translate.
 */
export function createFallbackTranslate(dictionary) {
  return (key, params) => formatText(dictionary[key] === undefined ? key : dictionary[key], params);
}
