import { describe, expect, it, vi } from 'vitest';
import {
  createNavidromeSessionLifecycle,
  type NavidromeBackendHandle,
  type NavidromeCompanionHandle,
} from '../../src-electron/session-lifecycle.js';

interface FakeBackend extends NavidromeBackendHandle {
  readonly id: number;
  readonly stopMock: ReturnType<typeof vi.fn>;
  readonly stopAsyncMock: ReturnType<typeof vi.fn>;
}

interface FakeCompanion extends NavidromeCompanionHandle {
  readonly backendId: number;
  readonly disposeMock: ReturnType<typeof vi.fn>;
}

function makeFakeFactory(stopAsyncFactory?: (id: number) => Promise<void>) {
  let nextId = 0;
  const backends: FakeBackend[] = [];
  const companions: FakeCompanion[] = [];

  const createBackend = (): FakeBackend => {
    const id = ++nextId;
    let stopped = false;
    const stopMock = vi.fn(() => {
      stopped = true;
    });
    const stopAsyncMock = vi.fn(async () => {
      stopped = true;
      if (stopAsyncFactory) {
        await stopAsyncFactory(id);
      }
    });
    const backend: FakeBackend = {
      id,
      stop: stopMock,
      stopAsync: stopAsyncMock,
      isStopped: () => stopped,
      stopMock,
      stopAsyncMock,
    };
    backends.push(backend);
    return backend;
  };

  const createCompanion = (backend: FakeBackend): FakeCompanion => {
    let disposed = false;
    const disposeMock = vi.fn(() => {
      disposed = true;
    });
    const companion: FakeCompanion = {
      backendId: backend.id,
      dispose: disposeMock,
      isDisposed: () => disposed,
      disposeMock,
    };
    companions.push(companion);
    return companion;
  };

  return { backends, companions, createBackend, createCompanion };
}

describe('Navidrome Electron session lifecycle (onSessionInvalidated)', () => {
  it('unconditionally stops backend, disposes companion, and resets renderer even when cause.retryable is true', async () => {
    const factory = makeFakeFactory();
    const onResetRenderer = vi.fn();

    const lifecycle = createNavidromeSessionLifecycle({
      createBackend: factory.createBackend,
      createCompanion: factory.createCompanion,
      onResetRenderer,
    });

    const first = await lifecycle.ensureBackend();
    expect(lifecycle.getActiveBackend()).toBe(first.backend);
    expect(lifecycle.getActiveCompanion()).toBe(first.companion);

    // Must NEVER retain backend, companion, or renderer on retryable invalidation.
    await lifecycle.onSessionInvalidated({
      reasonCode: 'runtime-transient-error',
      retryable: true,
    });

    expect(first.companion.disposeMock).toHaveBeenCalledTimes(1);
    expect(first.companion.isDisposed()).toBe(true);
    expect(first.backend.stopMock).toHaveBeenCalledTimes(1);
    expect(first.backend.stopAsyncMock).toHaveBeenCalledTimes(1);
    expect(first.backend.isStopped()).toBe(true);
    expect(lifecycle.getActiveBackend()).toBeUndefined();
    expect(lifecycle.getActiveCompanion()).toBeUndefined();
    expect(onResetRenderer).toHaveBeenCalledTimes(1);
  });

  it('unconditionally tears down on non-retryable invalidation and awaits teardown before starting a fresh backend', async () => {
    let resolveStop!: () => void;
    const stopGate = new Promise<void>((resolve) => {
      resolveStop = resolve;
    });

    const factory = makeFakeFactory((id) => (id === 1 ? stopGate : Promise.resolve()));
    const onResetRenderer = vi.fn();

    const lifecycle = createNavidromeSessionLifecycle({
      createBackend: factory.createBackend,
      createCompanion: factory.createCompanion,
      onResetRenderer,
    });

    const first = await lifecycle.ensureBackend();
    const invalidationPromise = lifecycle.onSessionInvalidated({
      reasonCode: 'session-invalid',
      retryable: false,
    });

    // Synchronously cleared immediately upon invalidation.
    expect(lifecycle.getActiveBackend()).toBeUndefined();
    expect(lifecycle.getActiveCompanion()).toBeUndefined();
    expect(first.backend.stopMock).toHaveBeenCalledTimes(1);
    expect(first.companion.disposeMock).toHaveBeenCalledTimes(1);

    // Calling ensureBackend while teardown is still draining must wait before spawning backend #2.
    const nextBackendPromise = lifecycle.ensureBackend();
    await Promise.resolve();
    expect(factory.backends).toHaveLength(1);

    resolveStop();
    await invalidationPromise;
    const second = await nextBackendPromise;

    expect(factory.backends).toHaveLength(2);
    expect(second.backend.id).toBe(2);
    expect(second.companion.backendId).toBe(2);
    expect(lifecycle.getActiveBackend()).toBe(second.backend);
    expect(lifecycle.getActiveCompanion()).toBe(second.companion);
  });

  it('supersedes an in-flight ensureBackend if a second invalidation arrives during teardown', async () => {
    let resolveStop!: () => void;
    const stopGate = new Promise<void>((resolve) => {
      resolveStop = resolve;
    });

    const factory = makeFakeFactory((id) => (id === 1 ? stopGate : Promise.resolve()));
    const lifecycle = createNavidromeSessionLifecycle({
      createBackend: factory.createBackend,
      createCompanion: factory.createCompanion,
      onResetRenderer: vi.fn(),
    });

    await lifecycle.ensureBackend();
    const firstInvalidation = lifecycle.onSessionInvalidated({
      reasonCode: 'transient',
      retryable: true,
    });

    const staleStartup = lifecycle.ensureBackend();
    const staleAssertion = expect(staleStartup).rejects.toThrow('superseded');
    const secondInvalidation = lifecycle.onSessionInvalidated({
      reasonCode: 'session-invalid',
      retryable: false,
    });

    resolveStop();
    await Promise.all([firstInvalidation, secondInvalidation, staleAssertion]);
    expect(factory.backends).toHaveLength(1);
    expect(lifecycle.getActiveBackend()).toBeUndefined();
  });

  it('stops backend cleanly on shutdown and rejects subsequent ensureBackend calls', async () => {
    const factory = makeFakeFactory();
    const lifecycle = createNavidromeSessionLifecycle({
      createBackend: factory.createBackend,
      createCompanion: factory.createCompanion,
      onResetRenderer: vi.fn(),
    });

    const started = await lifecycle.ensureBackend();
    await lifecycle.shutdown();

    expect(lifecycle.isQuitting()).toBe(true);
    expect(started.backend.stopMock).toHaveBeenCalledTimes(1);
    expect(started.companion.disposeMock).toHaveBeenCalledTimes(1);
    expect(lifecycle.getActiveBackend()).toBeUndefined();
    expect(lifecycle.getActiveCompanion()).toBeUndefined();
    await expect(lifecycle.ensureBackend()).rejects.toThrow('shutting down');
  });
});
