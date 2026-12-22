import { describe, expect, it, vi } from 'vitest';
import type {
  NimiAppScope,
  NimiAppSessionSnapshot,
  NimiShellElement,
} from '@nimiplatform/app-shell';
import {
  attachPassiveNimiLifecycle,
  registerActiveNimiOperation,
  type PassiveNimiLifecycleState,
} from './runtime-lifecycle.js';
import { attachNavidromeIntegrationProvider } from './library-provider.js';

class MockNimiShell extends EventTarget {
  snapshot: NimiAppSessionSnapshot;
  scope: NimiAppScope | null;

  constructor(initialSnapshot: NimiAppSessionSnapshot) {
    super();
    this.snapshot = initialSnapshot;
    this.scope = initialSnapshot.view?.scope ?? null;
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
    this.scope = next.view?.scope ?? null;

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
    webView: null,
    pendingRevocation: false,
    identity: makeSignedInIdentity('identity-1'),
    runtime: { status: 'connected', scope },
    busy: 'none',
    issue: null,
    revoked: false,
    view: { viewKey: scope.viewKey, scope },
  };
}

describe('Navidrome library access', () => {
  function connected(connection: string, account = 'identity-1'): NimiAppSessionSnapshot {
    const scope = { viewKey: connection, signal: new AbortController().signal } as NimiAppScope;
    return {
      identity: { status: 'signed-in', user: null, viewKey: account, signal: new AbortController().signal },
      runtime: { status: 'connected', scope }, issue: null, busy: 'none', pendingRevocation: false,
      revoked: false, view: { viewKey: connection, scope }, webView: null,
    };
  }

  it('reads a Desktop snapshot at mount and stops an interrupted Navidrome library operation without replay', () => {
    const initial = connected('connection-1');
    const shell = Object.assign(new EventTarget(), { snapshot: initial });
    const clear = vi.fn();
    const interrupted = vi.fn();
    const states: PassiveNimiLifecycleState[] = [];
    const binding = attachPassiveNimiLifecycle({
      shell: shell as unknown as NimiShellElement,
      onAccountSessionCleared: clear,
      onTransientDisconnect: interrupted,
      onLifecycleStateChange: next => states.push(next),
    });
    expect(states[states.length - 1]?.viewKey).toBe('connection-1');
    expect(clear).not.toHaveBeenCalled();
    const cancel = vi.fn();
    const unregister = registerActiveNimiOperation(cancel);
    const publish = (snapshot: NimiAppSessionSnapshot) => {
      shell.snapshot = snapshot;
      shell.dispatchEvent(new CustomEvent('nimi:state-change', { detail: { snapshot } }));
    };
    publish({ ...initial, runtime: { status: 'recovering' }, view: null });
    expect(cancel).toHaveBeenCalledTimes(1);
    expect(interrupted).toHaveBeenCalledTimes(1);
    expect(clear).not.toHaveBeenCalled();
    publish(connected('connection-2'));
    expect(states[states.length - 1]?.viewKey).toBe('connection-2');
    expect(cancel).toHaveBeenCalledTimes(1);
    expect(clear).not.toHaveBeenCalled();
    publish(connected('connection-3', 'other-account'));
    expect(clear).toHaveBeenCalledTimes(1);
    const revoked: NimiAppSessionSnapshot = {
      ...initial, identity: { status: 'signed-out' }, runtime: { status: 'disconnected' },
      view: null, revoked: true, issue: null,
    };
    publish(revoked);
    publish({ ...revoked, runtime: { status: 'disconnected', reason: 'signed-out' }, pendingRevocation: true });
    expect(states[states.length - 1]?.revocationLatched).toBe(true);
    expect(clear).toHaveBeenCalledTimes(2);
    publish({ ...revoked, revoked: false, runtime: { status: 'disconnected', reason: 'signed-out' } });
    expect(states[states.length - 1]?.revocationLatched).toBe(false);
    expect(clear).toHaveBeenCalledTimes(3);
    unregister();
    binding();
    publish(revoked);
    expect(clear).toHaveBeenCalledTimes(3);
  });

  it('handles a revoked first mount and uses the admitted key across a retained connection change', () => {
    const initial = connected('connection-a');
    const shell = Object.assign(new EventTarget(), {
      snapshot: { ...initial, revoked: true, view: null } as NimiAppSessionSnapshot,
    });
    const clear = vi.fn();
    const states: PassiveNimiLifecycleState[] = [];
    const binding = attachPassiveNimiLifecycle({
      shell: shell as unknown as NimiShellElement,
      onAccountSessionCleared: clear,
      onLifecycleStateChange: next => states.push(next),
    });
    expect(states[states.length - 1]?.revocationLatched).toBe(true);
    expect(clear).toHaveBeenCalledTimes(1);
    for (const candidate of [initial, null, connected('connection-b')]) {
      const view = { viewKey: 'workspace', scope: candidate?.view?.scope ?? null };
      shell.snapshot = {
        ...initial, runtime: candidate?.runtime ?? { status: 'recovering' }, view, webView: view,
      };
      shell.dispatchEvent(new Event('nimi:scope-change'));
      shell.dispatchEvent(new Event('nimi:state-change'));
      expect(states[states.length - 1]?.viewKey).toBe('workspace');
      expect(states[states.length - 1]?.revocationLatched).toBe(false);
    }
    expect(clear).toHaveBeenCalledTimes(1);
    binding();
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
      webView: null,
      pendingRevocation: false,
      identity: makeSignedInIdentity('identity-1'),
      runtime: { status: 'connected', scope: revokedScope },
      busy: 'none',
      issue: null,
      revoked: true,
      view: null,
    });

    const detach = attachNavidromeIntegrationProvider({
      shell: shell as unknown as NimiShellElement,
      executor: vi.fn().mockResolvedValue({}),
      readAuth: () => null,
    });

    try {
      await Promise.resolve();
      // Must NOT register while the Shell reports revoked access.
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
          webView: null,
          pendingRevocation: false,
          identity: { status: 'signed-out' },
          runtime: { status: 'disconnected' },
          busy: 'none',
          issue: null,
          revoked: true,
          view: null,
        },
        {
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
