import type { NimiElectronLocalAppMaintenanceFailure } from '@nimiplatform/kit/shell/electron/main';

export interface NavidromeBackendHandle {
  stop(): void;
  stopAsync(): Promise<void>;
  isStopped(): boolean;
}

export interface NavidromeCompanionHandle {
  dispose(): void;
  isDisposed(): boolean;
}

export interface NavidromeSessionLifecycleDeps<
  TBackend extends NavidromeBackendHandle,
  TCompanion extends NavidromeCompanionHandle,
> {
  readonly createBackend: () => TBackend;
  readonly createCompanion: (backend: TBackend) => TCompanion;
  readonly onResetRenderer: (afterTeardown: Promise<void>) => void;
  readonly onSessionReady?: () => void;
}

export interface NavidromeSessionLifecycle<
  TBackend extends NavidromeBackendHandle,
  TCompanion extends NavidromeCompanionHandle,
> {
  readonly ensureBackend: () => Promise<{ readonly backend: TBackend; readonly companion: TCompanion }>;
  readonly getActiveBackend: () => TBackend | undefined;
  readonly getActiveCompanion: () => TCompanion | undefined;
  readonly onSessionReady: () => void;
  readonly onSessionInvalidated: (cause?: NimiElectronLocalAppMaintenanceFailure) => Promise<void>;
  readonly stopBackendAndCompanion: () => Promise<void>;
  readonly shutdown: () => Promise<void>;
  readonly isQuitting: () => boolean;
}

/**
 * Coordinates the embedded Navidrome Go backend and OpenSubsonic library
 * companion with Nimi Electron's protected session lifecycle.
 *
 * `onSessionInvalidated` is strictly unconditional: it NEVER inspects
 * `cause.retryable` to retain the backend, integration companion, or renderer.
 */
export function createNavidromeSessionLifecycle<
  TBackend extends NavidromeBackendHandle,
  TCompanion extends NavidromeCompanionHandle,
>(
  deps: NavidromeSessionLifecycleDeps<TBackend, TCompanion>,
): NavidromeSessionLifecycle<TBackend, TCompanion> {
  let activeBackend: TBackend | undefined;
  let activeCompanion: TCompanion | undefined;
  let sessionEpoch = 0;
  let quitting = false;
  let ensureInflight: Promise<{ readonly backend: TBackend; readonly companion: TCompanion }> | undefined;
  const pendingShutdowns = new Set<Promise<void>>();

  const trackShutdown = (task: Promise<void>): Promise<void> => {
    const settled = task.then(
      () => undefined,
      () => undefined,
    );
    pendingShutdowns.add(settled);
    void settled.finally(() => {
      pendingShutdowns.delete(settled);
    });
    return Promise.allSettled([...pendingShutdowns]).then(() => undefined);
  };

  const stopBackendAndCompanion = (): Promise<void> => {
    sessionEpoch += 1;
    ensureInflight = undefined;

    const companion = activeCompanion;
    const backend = activeBackend;
    activeCompanion = undefined;
    activeBackend = undefined;

    companion?.dispose();
    backend?.stop();

    const drain = backend
      ? backend.stopAsync().catch(() => undefined)
      : Promise.resolve();
    return trackShutdown(drain);
  };

  const ensureBackend = async (): Promise<{ readonly backend: TBackend; readonly companion: TCompanion }> => {
    if (quitting) {
      throw new Error('Navidrome is shutting down.');
    }
    if (activeBackend && activeCompanion && !activeBackend.isStopped() && !activeCompanion.isDisposed()) {
      return { backend: activeBackend, companion: activeCompanion };
    }
    if (ensureInflight) {
      return ensureInflight;
    }

    const startEpoch = sessionEpoch;
    const task = (async () => {
      if (pendingShutdowns.size > 0) {
        await Promise.allSettled([...pendingShutdowns]);
      }
      if (quitting) {
        throw new Error('Navidrome is shutting down.');
      }
      if (startEpoch !== sessionEpoch) {
        throw new Error('Navidrome backend startup was superseded by session invalidation.');
      }
      if (activeBackend && activeCompanion && !activeBackend.isStopped() && !activeCompanion.isDisposed()) {
        return { backend: activeBackend, companion: activeCompanion };
      }
      const nextBackend = deps.createBackend();
      const nextCompanion = deps.createCompanion(nextBackend);
      if (quitting || startEpoch !== sessionEpoch) {
        nextCompanion.dispose();
        nextBackend.stop();
        void trackShutdown(nextBackend.stopAsync().catch(() => undefined));
        throw new Error(
          quitting
            ? 'Navidrome is shutting down.'
            : 'Navidrome backend startup was superseded by session invalidation.',
        );
      }
      activeBackend = nextBackend;
      activeCompanion = nextCompanion;
      return { backend: nextBackend, companion: nextCompanion };
    })();

    ensureInflight = task;
    const clearInflight = () => {
      if (ensureInflight === task) {
        ensureInflight = undefined;
      }
    };
    void task.then(clearInflight, clearInflight);
    return task;
  };

  const onSessionInvalidated = (_cause?: NimiElectronLocalAppMaintenanceFailure): Promise<void> => {
    // Strictly unconditional teardown: never retain backend, integration companion,
    // or account-scoped renderer on cause.retryable.
    const teardown = stopBackendAndCompanion();
    deps.onResetRenderer(teardown);
    return teardown;
  };

  const onSessionReady = (): void => {
    if (quitting) {
      return;
    }
    deps.onSessionReady?.();
  };

  const shutdown = async (): Promise<void> => {
    quitting = true;
    await stopBackendAndCompanion();
  };

  return {
    ensureBackend,
    getActiveBackend: () => (activeBackend && !activeBackend.isStopped() ? activeBackend : undefined),
    getActiveCompanion: () => (
      activeCompanion && !activeCompanion.isDisposed() && activeBackend && !activeBackend.isStopped()
        ? activeCompanion
        : undefined
    ),
    onSessionReady,
    onSessionInvalidated,
    stopBackendAndCompanion,
    shutdown,
    isQuitting: () => quitting,
  };
}
