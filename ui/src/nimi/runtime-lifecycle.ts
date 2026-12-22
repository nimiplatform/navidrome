import {
  getNimiShell,
  waitForNimiShell,
  type NimiAppScope,
  type NimiAppSessionSnapshot,
  type NimiShellElement,
} from '@nimiplatform/app-shell';

/**
 * Canonical revocation reason codes emitted by `@nimiplatform/app-shell@0.27.0`.
 */
export const NIMI_REVOCATION_REASON_CODES: ReadonlySet<string> = new Set([
  'RUNTIME_CLIENT_SOURCE_PAUSED',
  'RUNTIME_CLIENT_NOT_ADMITTED',
  'SOURCE_NOT_ALLOWED',
  'RUNTIME_CLIENT_CONTEXT_INVALID',
  'PRIMARY_RUNTIME_BINDING_CHANGED',
  'RUNTIME_CLIENT_SOURCE_CHANGED',
]);

export function resolveNimiViewKey(input: {
  readonly eventViewKey?: string | null;
  readonly snapshot?: NimiAppSessionSnapshot | null;
  readonly scope?: Pick<NimiAppScope, 'viewKey'> | null;
}): string | null {
  const snapshotScope =
    input.snapshot?.runtime.status === 'connected'
      ? input.snapshot.runtime.scope
      : input.snapshot?.webView?.scope ?? null;
  const scope = input.scope ?? snapshotScope;
  return (
    input.eventViewKey
    ?? input.snapshot?.webView?.viewKey
    ?? scope?.viewKey
    ?? null
  );
}

export function isNimiSnapshotRevoked(
  snapshot: NimiAppSessionSnapshot | null | undefined,
): boolean {
  if (!snapshot) {
    return false;
  }
  if (snapshot.pendingRevocation) {
    return true;
  }
  const reasonCode = snapshot.issue?.reasonCode ?? '';
  return NIMI_REVOCATION_REASON_CODES.has(reasonCode);
}

export function isExplicitSignedOutSnapshot(
  snapshot: NimiAppSessionSnapshot | null | undefined,
): boolean {
  if (!snapshot || isNimiSnapshotRevoked(snapshot)) {
    return false;
  }
  if (snapshot.identity.status !== 'signed-out') {
    return false;
  }
  return (
    (snapshot.runtime.status === 'disconnected' || snapshot.runtime.status === 'unavailable')
    && snapshot.runtime.reason === 'signed-out'
  );
}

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

/**
 * Passively attaches `@nimiplatform/app-shell@0.27.0` lifecycle listeners to
 * the sibling `<nimi-shell>`.
 *
 * - Unified `viewKey` precedence: `ev.detail.viewKey ?? snapshot?.webView?.viewKey ?? scope?.viewKey ?? null`
 * - Revocation-first (`snapshot.pendingRevocation` + all 6 canonical revocation reason codes)
 * - Preserves active `revocationLatched` on non-explicit `identity.status === 'signed-out'`
 *   (same-tick unexpected sign-out where `runtime.reason !== 'signed-out'`)
 * - Clears `revocationLatched` ONLY on explicit `runtime.reason === 'signed-out'`
 *   (with `pendingRevocation === false` and no revocation `issue.reasonCode`) or a fresh
 *   non-revoked connected session
 * - Keeps Desktop `webView === null` consistent across `nimi:scope-change` and same-tick `nimi:state-change`
 * - Never calls `requireNimiRuntime` on startup and never disrupts local Navidrome playback.
 */
export function attachPassiveNimiLifecycle(
  callbacks: PassiveNimiLifecycleCallbacks = {},
): () => void {
  let disposed = false;
  let boundShell: NimiShellElement | null = null;
  let hadActiveSession = false;
  let activeScope: NimiAppScope | null = null;
  let state: PassiveNimiLifecycleState = {
    connected: false,
    viewKey: null,
    revocationLatched: false,
    status: 'idle',
  };

  const commitState = (next: PassiveNimiLifecycleState): void => {
    const changed =
      state.connected !== next.connected
      || state.viewKey !== next.viewKey
      || state.revocationLatched !== next.revocationLatched
      || state.status !== next.status;
    state = next;
    if (changed) {
      callbacks.onLifecycleStateChange?.(state);
    }
  };

  const deactivateScope = (): void => {
    if (activeScope !== null) {
      activeScope = null;
    }
    callbacks.onScopeInactive?.();
  };

  const abortInFlight = (): void => {
    abortAllActiveNimiOperations();
    callbacks.onAbortInFlightWork?.();
  };

  const clearAccountState = (): void => {
    notifyAccountSessionCleared();
    callbacks.onAccountSessionCleared?.();
  };

  const applyRevocation = (): void => {
    const shouldClear = !state.revocationLatched || hadActiveSession || state.connected;
    abortInFlight();
    deactivateScope();
    hadActiveSession = false;
    commitState({
      connected: false,
      viewKey: null,
      revocationLatched: true,
      status: 'revoked',
    });
    if (shouldClear) {
      clearAccountState();
    }
  };

  const applyExplicitSignedOut = (forceNotify: boolean): void => {
    const shouldClear =
      forceNotify || state.revocationLatched || hadActiveSession || state.connected;
    abortInFlight();
    deactivateScope();
    hadActiveSession = false;
    commitState({
      connected: false,
      viewKey: null,
      revocationLatched: false,
      status: 'signed-out',
    });
    if (shouldClear) {
      clearAccountState();
    }
  };

  const applyConnected = (scope: NimiAppScope, resolvedViewKey: string | null): void => {
    if (
      state.viewKey !== null
      && resolvedViewKey !== null
      && state.viewKey !== resolvedViewKey
    ) {
      abortInFlight();
      clearAccountState();
    }
    hadActiveSession = true;
    commitState({
      connected: true,
      viewKey: resolvedViewKey,
      revocationLatched: false,
      status: 'connected',
    });
    if (activeScope !== scope) {
      activeScope = scope;
      callbacks.onScopeActive?.(scope);
    }
  };

  const handleSnapshot = (
    snapshot: NimiAppSessionSnapshot | null | undefined,
    isInitialSync: boolean,
  ): void => {
    if (!snapshot) {
      return;
    }

    const snapshotScope =
      snapshot.runtime.status === 'connected'
        ? snapshot.runtime.scope
        : snapshot.webView?.scope ?? null;
    const resolvedViewKey = resolveNimiViewKey({
      snapshot,
      scope: snapshotScope,
    });

    // 1. Revocation-first ALWAYS takes precedence over signed-out or connected fields.
    if (isNimiSnapshotRevoked(snapshot)) {
      applyRevocation();
      return;
    }

    // 2. Signed-out handling: ONLY explicit `runtime.reason === 'signed-out'` clears an active
    //    revocation latch; non-explicit `identity.status === 'signed-out'` preserves `revocationLatched`.
    if (snapshot.identity.status === 'signed-out') {
      const explicitSignOutReason =
        (snapshot.runtime.status === 'disconnected' || snapshot.runtime.status === 'unavailable')
        && snapshot.runtime.reason === 'signed-out';
      if (!explicitSignOutReason) {
        if (state.revocationLatched) {
          if (state.connected || activeScope !== null) {
            abortInFlight();
            deactivateScope();
          }
          hadActiveSession = false;
          return;
        }
        if (hadActiveSession) {
          applyRevocation();
          return;
        }
        if (isInitialSync) {
          commitState({
            connected: false,
            viewKey: null,
            revocationLatched: false,
            status: 'signed-out',
          });
          return;
        }
        if (state.status === 'signed-out') {
          return;
        }
        applyExplicitSignedOut(false);
        return;
      }
      const alreadyCleanSignedOut =
        state.status === 'signed-out' && !state.revocationLatched && !hadActiveSession;
      if (alreadyCleanSignedOut) {
        return;
      }
      applyExplicitSignedOut(true);
      return;
    }

    // 3. Connected runtime (including Desktop where `snapshot.webView === null`).
    if (snapshot.runtime.status === 'connected' && snapshotScope && !snapshotScope.signal.aborted) {
      applyConnected(snapshotScope, resolvedViewKey);
      return;
    }

    // 4. Keep revocation latched until explicit signed-out or a fresh non-revoked connection.
    if (state.revocationLatched) {
      deactivateScope();
      return;
    }

    // 5. Retained transient outage (webView carries retained viewKey or Desktop runtime is recovering/connecting).
    const isDesktopRecovering =
      snapshot.identity.status === 'signed-in'
      && (snapshot.runtime.status === 'recovering' || snapshot.runtime.status === 'connecting');
    if (snapshot.webView?.viewKey || isDesktopRecovering) {
      const wasConnected = state.connected;
      const shouldNotifyTransient = wasConnected || state.status !== 'transient-disconnect';
      if (wasConnected || activeScope !== null) {
        abortInFlight();
        deactivateScope();
      }
      commitState({
        connected: false,
        viewKey: resolvedViewKey,
        revocationLatched: false,
        status: 'transient-disconnect',
      });
      if (!isInitialSync && shouldNotifyTransient) {
        callbacks.onTransientDisconnect?.();
      }
      return;
    }

    // 6. Desktop `webView === null` with non-connected runtime:
    //    check explicit manual-disconnect before leaving transient-disconnect.
    const manualDisconnect =
      snapshot.runtime.status === 'disconnected'
      && snapshot.runtime.reason === 'manual-disconnect';
    if (!manualDisconnect && state.status === 'transient-disconnect') {
      deactivateScope();
      return;
    }
    const shouldClear = manualDisconnect && (hadActiveSession || state.status !== 'disconnected');
    if (state.connected || activeScope !== null) {
      abortInFlight();
      deactivateScope();
    }
    hadActiveSession = false;
    commitState({
      connected: false,
      viewKey: null,
      revocationLatched: false,
      status: 'disconnected',
    });
    if (!isInitialSync && shouldClear) {
      clearAccountState();
    }
  };

  const onScopeChange = (event: Event): void => {
    const detail = (
      event as CustomEvent<{
        scope?: NimiAppScope | null;
        viewKey?: string | null;
        retained?: boolean;
        reason?: string;
      }>
    ).detail;
    const snapshot = boundShell?.snapshot ?? null;
    const resolvedViewKey = resolveNimiViewKey({
      eventViewKey: detail?.viewKey,
      snapshot,
      scope: detail?.scope ?? null,
    });

    // 1. Revocation-first
    if (detail?.reason === 'revoked' || isNimiSnapshotRevoked(snapshot)) {
      applyRevocation();
      return;
    }

    // 2. Signed-out: clearing an active revocation latch requires explicit `runtime.reason === 'signed-out'`.
    if (detail?.reason === 'signed-out') {
      if (state.revocationLatched) {
        if (!isExplicitSignedOutSnapshot(snapshot)) {
          abortInFlight();
          deactivateScope();
          hadActiveSession = false;
          return;
        }
        applyExplicitSignedOut(true);
        return;
      }
      if (snapshot && snapshot.identity.status === 'signed-out' && !isExplicitSignedOutSnapshot(snapshot) && hadActiveSession) {
        applyRevocation();
        return;
      }
      const alreadyCleanSignedOut =
        state.status === 'signed-out' && !state.revocationLatched && !hadActiveSession;
      if (!alreadyCleanSignedOut) {
        applyExplicitSignedOut(true);
      }
      return;
    }

    // 3. Connected scope
    if (detail?.scope && !detail.scope.signal.aborted && snapshot?.identity.status !== 'signed-out') {
      applyConnected(detail.scope, resolvedViewKey);
      return;
    }

    // 4. Disconnected (`scope === null` or aborted)
    abortInFlight();
    deactivateScope();
    if (state.revocationLatched) {
      return;
    }

    const snapshotIsRecovering =
      snapshot !== null
      && snapshot.identity.status === 'signed-in'
      && (snapshot.runtime.status === 'recovering' || snapshot.runtime.status === 'connecting');
    if (
      detail?.retained === true
      || detail?.reason === 'transient-disconnect'
      || (detail?.reason !== 'manual-disconnect' && snapshotIsRecovering)
    ) {
      commitState({
        connected: false,
        viewKey: resolvedViewKey,
        revocationLatched: false,
        status: 'transient-disconnect',
      });
      callbacks.onTransientDisconnect?.();
      return;
    }

    const isHardDisconnect =
      detail?.reason === 'manual-disconnect' || detail?.reason === 'session-changed';
    const shouldClear = isHardDisconnect && (hadActiveSession || state.status !== 'disconnected');
    hadActiveSession = false;
    commitState({
      connected: false,
      viewKey: null,
      revocationLatched: false,
      status: 'disconnected',
    });
    if (isHardDisconnect) {
      if (shouldClear) {
        clearAccountState();
      }
    } else {
      callbacks.onTransientDisconnect?.();
    }
  };

  const onStateChange = (event: Event): void => {
    const detail = (
      event as CustomEvent<{
        snapshot?: NimiAppSessionSnapshot | null;
      }>
    ).detail;
    handleSnapshot(detail?.snapshot ?? boundShell?.snapshot ?? null, false);
  };

  const onDisconnected = (event: Event): void => {
    const detail = (
      event as CustomEvent<{ retained?: boolean; manual?: boolean }>
    ).detail;
    abortInFlight();
    deactivateScope();
    if (state.revocationLatched) {
      return;
    }
    if (detail?.retained === false && detail?.manual === true) {
      const shouldClear = hadActiveSession || state.status !== 'disconnected';
      hadActiveSession = false;
      commitState({
        connected: false,
        viewKey: null,
        revocationLatched: false,
        status: 'disconnected',
      });
      if (shouldClear) {
        clearAccountState();
      }
    }
  };

  const onRevoked = (): void => {
    applyRevocation();
  };

  const bind = (shell: NimiShellElement): void => {
    if (disposed || boundShell === shell) return;
    boundShell = shell;
    shell.addEventListener('nimi:scope-change', onScopeChange);
    shell.addEventListener('nimi:state-change', onStateChange);
    shell.addEventListener('nimi:disconnected', onDisconnected);
    shell.addEventListener('nimi:revoked', onRevoked);
    if (shell.snapshot) {
      handleSnapshot(shell.snapshot, true);
    } else if (shell.scope && !shell.scope.signal.aborted) {
      applyConnected(shell.scope, resolveNimiViewKey({ scope: shell.scope }));
    }
  };

  const immediate = callbacks.shell ?? getNimiShell();
  if (immediate) {
    bind(immediate);
  } else if (typeof document !== 'undefined') {
    void waitForNimiShell({ timeoutMs: 15_000 })
      .then((shell) => bind(shell))
      .catch(() => undefined);
  }

  return () => {
    disposed = true;
    deactivateScope();
    if (boundShell) {
      boundShell.removeEventListener('nimi:scope-change', onScopeChange);
      boundShell.removeEventListener('nimi:state-change', onStateChange);
      boundShell.removeEventListener('nimi:disconnected', onDisconnected);
      boundShell.removeEventListener('nimi:revoked', onRevoked);
      boundShell = null;
    }
  };
}
