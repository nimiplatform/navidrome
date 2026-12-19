import { registerNimiShellElements } from '@nimiplatform/app-shell/runtime';

declare const __NIMI_APP_SHELL_BOOTSTRAP__: unknown;

export const NAVIDROME_APP_ID = 'io.github.nimiplatform.navidrome';

let initialized = false;

/**
 * Registers the native `<nimi-shell>` and `<nimi-model-pill>` custom elements once,
 * ensures `#nimi-shell-bootstrap` is present in `<head>`, and mounts a single empty
 * `<nimi-shell>` sibling of `#root` on `document.body`.
 *
 * Never opens Nimi Center automatically and never interrupts local music playback
 * or server operations when disconnected from Nimi PC.
 */
export function initNimiShellForNativeRenderer(): void {
  if (initialized || typeof document === 'undefined') {
    return;
  }
  initialized = true;

  if (
    !document.getElementById('nimi-shell-bootstrap')
    && typeof __NIMI_APP_SHELL_BOOTSTRAP__ !== 'undefined'
  ) {
    const script = document.createElement('script');
    script.type = 'application/json';
    script.id = 'nimi-shell-bootstrap';
    script.textContent = JSON.stringify(__NIMI_APP_SHELL_BOOTSTRAP__);
    document.head.appendChild(script);
  }

  registerNimiShellElements();

  if (!document.querySelector('nimi-shell') && document.body) {
    const shell = document.createElement('nimi-shell');
    shell.setAttribute('app-id', NAVIDROME_APP_ID);
    document.body.appendChild(shell);
  }
}
