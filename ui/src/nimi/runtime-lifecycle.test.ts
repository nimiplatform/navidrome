import { describe, expect, it, vi } from 'vitest';
import type {
  NimiAppScope,
  NimiAppSessionSnapshot,
  NimiShellElement,
} from '@nimiplatform/app-shell';
import {
  NIMI_REVOCATION_REASON_CODES,
  attachPassiveNimiLifecycle,
  isExplicitSignedOutSnapshot,
  isNimiSnapshotRevoked,
  registerActiveNimiOperation,
  resolveNimiViewKey,
  type PassiveNimiLifecycleState,
} from './runtime-lifecycle.js';
import { attachNavidromeIntegrationProvider } from './library-provider.js';

class MockNimiShell extends EventTarget {
  snapshot: NimiAppSessionSnapshot;
  scope: NimiAppScope | null;

  constructor(initialSnapshot: NimiAppSessionSnapshot) {
    super();
    this.snapshot = initialSnapshot;
    this.scope = initialSnapshot.runtime.status === 'connected'
      ? initialSnapshot.runtime.scope
      : initialSnapshot.webView?.scope ?? null;
  }

  emitSnapshot(
    next: NimiAppSessionSnapshot,
    options?: {
      readonly emitScopeChange?: {
        readonly scope: NimiAppScope | null;
        readonly viewKey: string | null;
        readonly retained: boolean;
        readonly reason: string;
      };
      readonly emitRevoked?: { readonly reasonCode?: string };
      readonly emitDisconnected?: { readonly manual: boolean; readonly retained: boolean };
    },
  ): void {
    this.snapshot = next;
    this.scope = next.runtime.status === 'connected'
      ? next.runtime.scope
      : next.webView?.scope ?? null;

    if (options?.emitRevoked) {
      this.dispatchEvent(new CustomEvent('nimi:revoked', { detail: options.emitRevoked }));
    }
    if (options?.emitDisconnected) {
      this.dispatchEvent(new CustomEvent('nimi:disconnected', { detail: options.emitDisconnected }));
    }
    if (options?.emitScopeChange) {
      this.dispatchEvent(new CustomEvent('nimi:scope-change', { detail: options.emitScopeChange }));
    }
    this.dispatchEvent(new CustomEvent('nimi:state-change', { detail: { snapshot: next } }));
  }
}

function makeScope(viewKey: string, extraClient?: Record<string, unknown>): NimiAppScope {
  const controller = new AbortController();
  return {
    client: (extraClient ?? {}) as never,
    features: {} as never,
    signal: controller.signal,
    viewKey,
  };
}

function makeSignedInIdentity(viewKey = 'identity-1'): NimiAppSessionSnapshot['identity'] {
  return {
    status: 'signed-in',
    user: { displayName: 'Alice', accountId: 'acct-1' },
    viewKey,
    signal: new AbortController().signal,
  };
}

function makeDesktopConnectedSnapshot(scope: NimiAppScope): NimiAppSessionSnapshot {
  return {
    identity: makeSignedInIdentity('identity-1'),
    runtime: { status: 'connected', scope },
    busy: 'none',
    issue: null,
    pendingRevocation: false,
    webView: null,
  };
}

function lastState(states: readonly PassiveNimiLifecycleState[]): PassiveNimiLifecycleState | undefined {
  return states.length > 0 ? states[states.length - 1] : undefined;
}

describe('Navidrome @nimiplatform/app-shell@0.27.0 passive runtime lifecycle', () => {
  it('applies unified viewKey precedence without comparing scope.viewKey vs webView.viewKey or identity.viewKey', () => {
    const scope = makeScope('connection-7');
    const webSnapshot: NimiAppSessionSnapshot = {
      identity: makeSignedInIdentity('identity-3'),
      runtime: { status: 'connected', scope },
      busy: 'none',
      issue: null,
      pendingRevocation: false,
      webView: { viewKey: 'web-3-7', scope },
    };

    expect(
      resolveNimiViewKey({ eventViewKey: 'web-event-9', snapshot: webSnapshot, scope }),
    ).toBe('web-event-9');
    expect(
      resolveNimiViewKey({ eventViewKey: null, snapshot: webSnapshot, scope }),
    ).toBe('web-3-7');

    const desktopSnapshot = makeDesktopConnectedSnapshot(scope);
    expect(
      resolveNimiViewKey({ eventViewKey: null, snapshot: desktopSnapshot, scope }),
    ).toBe('connection-7');
    expect(
      resolveNimiViewKey({
        eventViewKey: null,
        snapshot: {
          identity: makeSignedInIdentity('identity-3'),
          runtime: { status: 'disconnected' },
          busy: 'none',
          issue: null,
          pendingRevocation: false,
          webView: null,
        },
        scope: null,
      }),
    ).toBeNull();
  });

  it('recognizes pendingRevocation and all 6 canonical @nimiplatform/app-shell@0.27.0 REVOCATION_REASON_CODES', () => {
    expect(NIMI_REVOCATION_REASON_CODES.size).toBe(6);
    const expectedCodes = [
      'RUNTIME_CLIENT_SOURCE_PAUSED',
      'RUNTIME_CLIENT_NOT_ADMITTED',
      'SOURCE_NOT_ALLOWED',
      'RUNTIME_CLIENT_CONTEXT_INVALID',
      'PRIMARY_RUNTIME_BINDING_CHANGED',
      'RUNTIME_CLIENT_SOURCE_CHANGED',
    ];
    for (const code of expectedCodes) {
      expect(NIMI_REVOCATION_REASON_CODES.has(code)).toBe(true);
      const snapshot: NimiAppSessionSnapshot = {
        identity: { status: 'signed-out' },
        runtime: { status: 'disconnected', reason: 'signed-out' },
        busy: 'none',
        issue: { area: 'runtime', message: 'Revoked', reasonCode: code },
        pendingRevocation: false,
        webView: null,
      };
      expect(isNimiSnapshotRevoked(snapshot)).toBe(true);
      // Revocation-first: even with runtime.reason === 'signed-out', a revocation code blocks explicit signed-out.
      expect(isExplicitSignedOutSnapshot(snapshot)).toBe(false);
    }

    const pendingRevocationSnap: NimiAppSessionSnapshot = {
      identity: { status: 'signed-out' },
      runtime: { status: 'disconnected', reason: 'signed-out' },
      busy: 'none',
      issue: null,
      pendingRevocation: true,
      webView: null,
    };
    expect(isNimiSnapshotRevoked(pendingRevocationSnap)).toBe(true);
    expect(isExplicitSignedOutSnapshot(pendingRevocationSnap)).toBe(false);
  });

  it('preserves active revocationLatched on non-explicit same-tick identity signed-out and clears ONLY on explicit runtime.reason === signed-out', () => {
    const scope = makeScope('connection-1');
    const shell = new MockNimiShell(makeDesktopConnectedSnapshot(scope));
    const states: PassiveNimiLifecycleState[] = [];
    const onAccountSessionCleared = vi.fn();
    const cancelActiveAi = vi.fn();
    registerActiveNimiOperation(cancelActiveAi);

    const detach = attachPassiveNimiLifecycle({
      shell: shell as unknown as NimiShellElement,
      onLifecycleStateChange: (next) => states.push(next),
      onAccountSessionCleared,
    });

    try {
      expect(lastState(states)).toEqual({
        connected: true,
        viewKey: 'connection-1',
        revocationLatched: false,
        status: 'connected',
      });

      // Same-tick unexpected sign-out: nimi:revoked -> nimi:scope-change(revoked) -> nimi:state-change(identity: signed-out, runtime.reason: undefined)
      shell.emitSnapshot(
        {
          identity: { status: 'signed-out' },
          runtime: { status: 'disconnected' },
          busy: 'none',
          issue: null,
          pendingRevocation: false,
          webView: null,
        },
        {
          emitRevoked: { reasonCode: undefined },
          emitScopeChange: {
            scope: null,
            viewKey: null,
            retained: false,
            reason: 'revoked',
          },
        },
      );

      // Revocation MUST stay latched across same-tick non-explicit signed-out!
      expect(cancelActiveAi).toHaveBeenCalledTimes(1);
      expect(lastState(states)).toEqual({
        connected: false,
        viewKey: null,
        revocationLatched: true,
        status: 'revoked',
      });

      // Even a subsequent non-explicit signed-out nimi:scope-change / nimi:state-change MUST keep revocationLatched!
      shell.emitSnapshot(
        {
          identity: { status: 'signed-out' },
          runtime: { status: 'disconnected' },
          busy: 'none',
          issue: null,
          pendingRevocation: false,
          webView: null,
        },
        {
          emitScopeChange: {
            scope: null,
            viewKey: null,
            retained: false,
            reason: 'signed-out',
          },
        },
      );
      expect(lastState(states)).toEqual({
        connected: false,
        viewKey: null,
        revocationLatched: true,
        status: 'revoked',
      });

      // Explicit runtime.reason === 'signed-out' with pendingRevocation: true STILL preserves revocationLatched!
      shell.emitSnapshot({
        identity: { status: 'signed-out' },
        runtime: { status: 'disconnected', reason: 'signed-out' },
        busy: 'none',
        issue: null,
        pendingRevocation: true,
        webView: null,
      });
      expect(lastState(states)).toEqual({
        connected: false,
        viewKey: null,
        revocationLatched: true,
        status: 'revoked',
      });

      // Explicit runtime.reason === 'signed-out' with a revocation issue.reasonCode STILL preserves revocationLatched!
      shell.emitSnapshot({
        identity: { status: 'signed-out' },
        runtime: { status: 'disconnected', reason: 'signed-out' },
        busy: 'none',
        issue: {
          area: 'runtime',
          message: 'Paused',
          reasonCode: 'RUNTIME_CLIENT_SOURCE_PAUSED',
        },
        pendingRevocation: false,
        webView: null,
      });
      expect(lastState(states)).toEqual({
        connected: false,
        viewKey: null,
        revocationLatched: true,
        status: 'revoked',
      });

      // ONLY explicit runtime.reason === 'signed-out' with pendingRevocation === false and no revocation code clears revocationLatched!
      shell.emitSnapshot({
        identity: { status: 'signed-out' },
        runtime: { status: 'disconnected', reason: 'signed-out' },
        busy: 'none',
        issue: null,
        pendingRevocation: false,
        webView: null,
      });
      expect(lastState(states)).toEqual({
        connected: false,
        viewKey: null,
        revocationLatched: false,
        status: 'signed-out',
      });
      expect(onAccountSessionCleared).toHaveBeenCalledTimes(2);
    } finally {
      detach();
    }
  });

  it('keeps Desktop webView === null consistent across nimi:scope-change and same-tick nimi:state-change without spurious clears', () => {
    const scope1 = makeScope('connection-1');
    const shell = new MockNimiShell(makeDesktopConnectedSnapshot(scope1));
    const states: PassiveNimiLifecycleState[] = [];
    const onTransientDisconnect = vi.fn();
    const onAccountSessionCleared = vi.fn();

    const detach = attachPassiveNimiLifecycle({
      shell: shell as unknown as NimiShellElement,
      onLifecycleStateChange: (next) => states.push(next),
      onTransientDisconnect,
      onAccountSessionCleared,
    });

    try {
      expect(lastState(states)).toEqual({
        connected: true,
        viewKey: 'connection-1',
        revocationLatched: false,
        status: 'connected',
      });

      // Desktop transient disconnect: webView === null, runtime recovering, scope-change + same-tick state-change.
      shell.emitSnapshot(
        {
          identity: makeSignedInIdentity('identity-1'),
          runtime: { status: 'recovering' },
          busy: 'none',
          issue: null,
          pendingRevocation: false,
          webView: null,
        },
        {
          emitDisconnected: { manual: false, retained: false },
          emitScopeChange: {
            scope: null,
            viewKey: null,
            retained: false,
            reason: 'session-changed',
          },
        },
      );

      // Both nimi:scope-change and same-tick nimi:state-change agree on transient-disconnect & viewKey === null
      // with ZERO spurious account-session clear!
      expect(lastState(states)).toEqual({
        connected: false,
        viewKey: null,
        revocationLatched: false,
        status: 'transient-disconnect',
      });
      expect(onAccountSessionCleared).not.toHaveBeenCalled();
      expect(onTransientDisconnect).toHaveBeenCalledTimes(1);

      // Reconnecting on Desktop with new connection-2 produces a single clean connected transition without clearing drafts.
      const scope2 = makeScope('connection-2');
      shell.emitSnapshot(makeDesktopConnectedSnapshot(scope2), {
        emitScopeChange: {
          scope: scope2,
          viewKey: 'connection-2',
          retained: false,
          reason: 'connected',
        },
      });
      expect(lastState(states)).toEqual({
        connected: true,
        viewKey: 'connection-2',
        revocationLatched: false,
        status: 'connected',
      });
      expect(onAccountSessionCleared).not.toHaveBeenCalled();

      // Explicit manual disconnect on Desktop clears cleanly and stays consistent across scope-change + state-change.
      shell.emitSnapshot(
        {
          identity: makeSignedInIdentity('identity-1'),
          runtime: { status: 'disconnected', reason: 'manual-disconnect' },
          busy: 'none',
          issue: null,
          pendingRevocation: false,
          webView: null,
        },
        {
          emitScopeChange: {
            scope: null,
            viewKey: null,
            retained: false,
            reason: 'manual-disconnect',
          },
          emitDisconnected: { manual: true, retained: false },
        },
      );
      expect(lastState(states)).toEqual({
        connected: false,
        viewKey: null,
        revocationLatched: false,
        status: 'disconnected',
      });
      expect(onAccountSessionCleared).toHaveBeenCalledTimes(1);
    } finally {
      detach();
    }
  });

  it('stops and unregisters library.v1 provider on revocation and refuses registration while revoked', async () => {
    const pollResolvers: Array<(value: { calls: never[] }) => void> = [];
    const registerProvider = vi.fn().mockResolvedValue({ targetRef: 'target-nav-rev' });
    const pollProvider = vi.fn().mockImplementation(
      () => new Promise<{ calls: never[] }>((resolve) => {
        pollResolvers.push(resolve);
      }),
    );
    const completeProvider = vi.fn().mockResolvedValue(undefined);
    const unregisterProvider = vi.fn().mockResolvedValue(undefined);

    const fakeLocalProviderClient = {
      auth: {},
      integration: {
        registerProvider,
        pollProvider,
        completeProvider,
        unregisterProvider,
      },
    };

    const revokedScope = makeScope('connection-rev-0', fakeLocalProviderClient);
    const shell = new MockNimiShell({
      identity: makeSignedInIdentity('identity-1'),
      runtime: { status: 'connected', scope: revokedScope },
      busy: 'none',
      issue: {
        area: 'runtime',
        message: 'Source not allowed',
        reasonCode: 'SOURCE_NOT_ALLOWED',
      },
      pendingRevocation: false,
      webView: null,
    });

    const detach = attachNavidromeIntegrationProvider({
      shell: shell as unknown as NimiShellElement,
      executor: vi.fn().mockResolvedValue({}),
      readAuth: () => null,
    });

    try {
      await Promise.resolve();
      // Must NOT register while snapshot carries a revocation reason code.
      expect(registerProvider).not.toHaveBeenCalled();

      // Fresh non-revoked connection registers cleanly.
      const freshScope = makeScope('connection-2', fakeLocalProviderClient);
      shell.emitSnapshot(makeDesktopConnectedSnapshot(freshScope), {
        emitScopeChange: {
          scope: freshScope,
          viewKey: 'connection-2',
          retained: false,
          reason: 'connected',
        },
      });
      await new Promise((resolve) => setTimeout(resolve, 20));
      expect(registerProvider).toHaveBeenCalledTimes(1);

      // Revocation aborts the active provider loop and unregisters the target.
      shell.emitSnapshot(
        {
          identity: { status: 'signed-out' },
          runtime: { status: 'disconnected' },
          busy: 'none',
          issue: {
            area: 'runtime',
            message: 'Primary runtime binding changed',
            reasonCode: 'PRIMARY_RUNTIME_BINDING_CHANGED',
          },
          pendingRevocation: false,
          webView: null,
        },
        {
          emitRevoked: { reasonCode: 'PRIMARY_RUNTIME_BINDING_CHANGED' },
          emitScopeChange: {
            scope: null,
            viewKey: null,
            retained: false,
            reason: 'revoked',
          },
        },
      );
      for (const resolvePoll of pollResolvers.splice(0)) {
        resolvePoll({ calls: [] });
      }
      await new Promise((resolve) => setTimeout(resolve, 20));
      expect(unregisterProvider).toHaveBeenCalledWith({ targetRef: 'target-nav-rev' });
    } finally {
      detach();
    }
  });
});
