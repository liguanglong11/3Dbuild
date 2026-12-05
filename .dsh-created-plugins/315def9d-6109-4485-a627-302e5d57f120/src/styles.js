/**
 * Styles for the GLB preview page.
 *
 * Every class carries the page's own prefix, every colour comes from the
 * host's alias tokens so light/dark and user themes follow the app, and the
 * rules are scoped to classes rendered inside the page mount, so unmounting
 * the page removes the whole skin.
 */
export const PAGE_CSS = `
.glbview-root {
  display: flex;
  flex: 1 1 auto;
  flex-direction: column;
  height: 100%;
  min-height: 0;
  box-sizing: border-box;
  color: var(--dsw-alias-label-primary);
  background: var(--dsw-alias-bg-base);
  font-family: var(--dsw-font-family, inherit);
}

.glbview-head {
  flex: none;
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: calc(24px + var(--dsh-frame-top-clearance, 0px)) 24px 14px;
  box-sizing: border-box;
}

.glbview-headrow {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 12px 16px;
}

.glbview-titles {
  min-width: 0;
  flex: 1 1 260px;
}

.glbview-title {
  margin: 0;
  font-size: 20px;
  font-weight: 500;
  line-height: 28px;
}

.glbview-subtitle {
  margin: 4px 0 0;
  font-size: 13px;
  line-height: 20px;
  color: var(--dsw-alias-label-secondary);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.glbview-subtitle--mono {
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 12px;
}

.glbview-actions {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}

.glbview-button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  height: 32px;
  padding: 0 12px;
  box-sizing: border-box;
  border: 0.5px solid var(--dsw-alias-border-l2);
  border-radius: var(--dsw-radius-md);
  background: var(--dsw-alias-button-elevated-fill);
  color: var(--dsw-alias-label-primary);
  font: inherit;
  font-size: 13px;
  line-height: 1;
  white-space: nowrap;
  cursor: pointer;
  transition: background-color 120ms ease-out;
}

.glbview-button:hover {
  background: var(--dsw-alias-interactive-bg-hover);
}

.glbview-button:active {
  background: var(--dsw-alias-interactive-bg-active);
}

.glbview-button:disabled {
  opacity: 0.5;
  cursor: default;
}

.glbview-button:focus-visible,
.glbview-pickeritem:focus-visible,
.glbview-canvas:focus-visible {
  outline: var(--dsw-focus-ring-width, 2px) solid
    var(--dsw-focus-ring-color, var(--dsw-alias-state-business-primary));
  outline-offset: 1px;
}

.glbview-button--primary {
  border-color: transparent;
  background: var(--dsw-alias-button-primary-fill);
  color: var(--dsw-alias-label-on-color);
}

.glbview-button--primary:hover {
  background: var(--dsw-alias-button-primary-hover);
}

.glbview-button--primary:active {
  background: var(--dsw-alias-button-primary-hover);
}

.glbview-pathrow {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}

.glbview-input {
  flex: 1 1 320px;
  min-width: 180px;
  height: 32px;
  padding: 0 12px;
  box-sizing: border-box;
  border: 0.5px solid var(--dsw-alias-border-l4);
  border-radius: var(--dsw-radius-md);
  outline: none;
  background: var(--dsw-alias-bg-layer-3);
  color: var(--dsw-alias-label-primary);
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 12px;
}

.glbview-input:focus {
  border-color: var(--dsw-alias-state-business-primary);
  box-shadow: inset 0 0 0 0.5px var(--dsw-alias-state-business-primary);
}

.glbview-input::placeholder {
  color: var(--dsw-alias-label-tertiary);
}

.glbview-sr {
  position: absolute;
  width: 1px;
  height: 1px;
  margin: -1px;
  padding: 0;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
  border: 0;
}

.glbview-pickerwrap {
  position: relative;
  display: inline-flex;
}

.glbview-backdrop {
  position: fixed;
  inset: 0;
  z-index: 20;
  background: transparent;
}

.glbview-picker {
  position: absolute;
  top: calc(100% + 6px);
  right: 0;
  z-index: 30;
  display: flex;
  flex-direction: column;
  gap: 2px;
  width: min(420px, 72vw);
  max-height: 300px;
  overflow-y: auto;
  padding: 6px;
  box-sizing: border-box;
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: var(--dsw-radius-md);
  background: var(--dsw-alias-bg-layer-2);
}

.glbview-pickerhead {
  padding: 4px 8px 6px;
  font-size: 12px;
  line-height: 16px;
  color: var(--dsw-alias-label-tertiary);
}

.glbview-pickeritem {
  display: block;
  width: 100%;
  padding: 6px 8px;
  box-sizing: border-box;
  border: 0;
  border-radius: var(--dsw-radius-xs);
  background: transparent;
  color: var(--dsw-alias-label-primary);
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 12px;
  line-height: 18px;
  text-align: left;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  cursor: pointer;
}

.glbview-pickeritem:hover {
  background: var(--dsw-alias-interactive-bg-hover);
}

.glbview-stagenote {
  padding: 6px 8px;
  font-size: 12px;
  line-height: 18px;
  color: var(--dsw-alias-label-secondary);
}

.glbview-stagenote--error {
  color: var(--dsw-alias-state-error-primary);
}

.glbview-stage {
  position: relative;
  flex: 1;
  min-height: 240px;
  margin: 0 24px 24px;
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: var(--dsw-radius-md);
  overflow: hidden;
  background:
    radial-gradient(120% 90% at 50% 0%, var(--dsw-alias-bg-layer-2), var(--dsw-alias-bg-layer-1) 72%);
}

.glbview-canvas {
  position: absolute;
  inset: 0;
  display: block;
  width: 100%;
  height: 100%;
  outline: none;
  cursor: grab;
  touch-action: none;
}

.glbview-canvas:active {
  cursor: grabbing;
}

.glbview-hud {
  position: absolute;
  left: 12px;
  bottom: 12px;
  display: flex;
  flex-direction: column;
  gap: 2px;
  max-width: calc(100% - 24px);
  padding: 8px 10px;
  box-sizing: border-box;
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: var(--dsw-radius-sm);
  background: var(--dsw-alias-bg-layer-2);
  color: var(--dsw-alias-label-secondary);
  font-size: 12px;
  line-height: 18px;
  pointer-events: none;
}

.glbview-hudpath {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--dsw-alias-label-primary);
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
}

.glbview-hudnote {
  color: var(--dsw-alias-label-tertiary);
}

.glbview-state {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  padding: 24px;
  pointer-events: none;
}

.glbview-card {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  max-width: 420px;
  padding: 18px 22px;
  box-sizing: border-box;
  border: 1px solid var(--dsw-alias-border-l2);
  border-radius: var(--dsw-radius-md);
  background: var(--dsw-alias-bg-layer-2);
  text-align: center;
  pointer-events: auto;
}

.glbview-cardtitle {
  margin: 0;
  font-size: 14px;
  font-weight: 500;
  line-height: 22px;
  color: var(--dsw-alias-label-primary);
}

.glbview-cardbody {
  margin: 0;
  font-size: 13px;
  line-height: 20px;
  color: var(--dsw-alias-label-secondary);
  overflow-wrap: anywhere;
}

.glbview-spinner {
  width: 20px;
  height: 20px;
  border: 2px solid var(--dsw-alias-border-l3);
  border-top-color: var(--dsw-alias-state-business-primary);
  border-radius: 50%;
  animation: glbview-spin 900ms linear infinite;
}

@keyframes glbview-spin {
  to { transform: rotate(360deg); }
}

@media (prefers-reduced-motion: reduce) {
  .glbview-button {
    transition: none;
  }
  .glbview-spinner {
    animation: none;
  }
}

@media (max-width: 767px) {
  .glbview-head {
    padding-left: 16px;
    padding-right: 16px;
  }
  .glbview-stage {
    margin: 0 16px 16px;
  }
}
`;
