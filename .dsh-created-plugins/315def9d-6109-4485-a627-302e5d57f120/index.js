/**
 * Host half of the GLB preview bundle.
 *
 * The page lives entirely in the browser half, so this half only has to make
 * the Loader row a valid plugin: it registers nothing on the Host, needs no
 * services, and holds no state. Unloading the row removes the browser entry
 * that carries the page and its sidebar launcher.
 */
export function apply() {}
