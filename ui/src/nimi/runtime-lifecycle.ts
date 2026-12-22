import {
  getNimiShell,
  waitForNimiShell,
  type NimiAppScope,
  type NimiAppSessionSnapshot,
  type NimiShellElement,
} from '@nimiplatform/app-shell';

const activeCancelHandlers = new Set<() => void>();
const accountSessionClearedListeners = new Set<() => void>();

export function registerActiveNimiOperation(cancel: () => void): () => void {
  activeCancelHandlers.add(cancel);
  return () => {
    activeCancelHandlers.delete(cancel);
  };
}

export function abortAllActiveNimiOperations(): number {
  const handlers = [...activeCancelHandlers];
  activeCancelHandlers.clear();
  for (const cancel of handlers) {
    try {
      cancel();
    } catch {
      // Best-effort abort during disconnect, revocation, or sign-out.
    }
  }
  return handlers.length;
}

export function subscribeNimiAccountSessionCleared(listener: () => void): () => void {
  accountSessionClearedListeners.add(listener);
  return () => {
    accountSessionClearedListeners.delete(listener);
  };
}

function notifyAccountSessionCleared(): void {
  for (const listener of [...accountSessionClearedListeners]) {
    try {
      listener();
    } catch {
      // Keep teardown resilient across renderer subscribers.
    }
  }
}

export interface PassiveNimiLifecycleState {
  readonly connected: boolean;
  readonly viewKey: string | null;
  readonly revocationLatched: boolean;
  readonly status:
    | 'idle'
    | 'connected'
    | 'transient-disconnect'
    | 'signed-out'
    | 'revoked'
    | 'disconnected';
}

export interface PassiveNimiLifecycleCallbacks {
  readonly onScopeActive?: (scope: NimiAppScope) => void;
  readonly onScopeInactive?: () => void;
  readonly onAbortInFlightWork?: () => void;
  readonly onTransientDisconnect?: () => void;
  readonly onAccountSessionCleared?: () => void;
  readonly onLifecycleStateChange?: (state: PassiveNimiLifecycleState) => void;
  readonly shell?: NimiShellElement | null;
}

/** Subscribe without opening Nimi Center or replaying work on reconnect. */
export function attachPassiveNimiLifecycle(
  callbacks: PassiveNimiLifecycleCallbacks = {},
): () => void {
  const controller = new AbortController();
  const { signal } = controller;
  let previous: NimiAppSessionSnapshot | undefined;

  const update = (snapshot: NimiAppSessionSnapshot) => {
    const { identity, revoked, view, runtime } = snapshot;
    const scope = revoked ? null : view?.scope ?? null;
    const viewKey = revoked ? null : view?.viewKey ?? null;
    const beforeScope = previous?.view?.scope ?? null;
    const beforeKey = previous?.view?.viewKey ?? null;
    const signedOut = identity.status === 'signed-out';
    const changedIdentity = previous?.identity.status === 'signed-in'
      && identity.status === 'signed-in' && previous.identity.viewKey !== identity.viewKey;
    const manual = runtime.status === 'disconnected' && runtime.reason === 'manual-disconnect';
    const wasManual = previous?.runtime.status === 'disconnected' && previous.runtime.reason === 'manual-disconnect';
    if (previous && previous.revoked === revoked && previous.identity.status === identity.status
        && !changedIdentity && beforeScope === scope && beforeKey === viewKey && manual === wasManual) return;

    const newlyRevoked = revoked && !previous?.revoked;
    const signedOutNow = !revoked && signedOut && previous
      && (previous.identity.status !== 'signed-out' || previous.revoked);
    const replacedView = beforeKey !== null && viewKey !== null && beforeKey !== viewKey;
    const clear = newlyRevoked || signedOutNow || changedIdentity || replacedView || (manual && !wasManual && previous);
    const dropped = beforeScope !== null && scope !== beforeScope;
    previous = snapshot;
    if (dropped || clear) {
      abortAllActiveNimiOperations();
      callbacks.onAbortInFlightWork?.();
    }
    if (dropped) callbacks.onScopeInactive?.();
    if (clear) {
      notifyAccountSessionCleared();
      callbacks.onAccountSessionCleared?.();
    } else if (dropped && !scope) {
      callbacks.onTransientDisconnect?.();
    }
    if (scope && scope !== beforeScope) callbacks.onScopeActive?.(scope);
    const status = revoked ? 'revoked' : signedOut ? 'signed-out' : scope ? 'connected'
      : view ? 'transient-disconnect' : identity.status === 'checking' ? 'idle' : 'disconnected';
    callbacks.onLifecycleStateChange?.({ status, viewKey, connected: Boolean(scope), revocationLatched: revoked });
  };

  const bind = (shell: NimiShellElement) => {
    if (signal.aborted) return;
    const sync = () => update(shell.snapshot);
    shell.addEventListener('nimi:ready', sync, { signal });
    shell.addEventListener('nimi:state-change', sync, { signal });
    if (shell.snapshot) sync();
  };
  const shell = callbacks.shell ?? getNimiShell();
  if (shell) bind(shell);
  else if (typeof document !== 'undefined') {
    void waitForNimiShell({ signal, timeoutMs: 8_000 }).then(bind, () => undefined);
  }
  return () => controller.abort();
}
