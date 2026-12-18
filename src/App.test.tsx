import React from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { NimiShellElement } from '@nimiplatform/app-shell';
import { App } from './App';
import { attachPassiveNimiLifecycle } from './lib/nimi-adapter';
import { createSeedLibrary, LIBRARY_STORAGE_KEY } from './music/seed';

describe('Navidrome App Studio, AI Curator Drawer & Transient Disconnect Retention', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('renders Albums studio with all required data-testids and zero <nimi-model-pill> outside the AI drawer', () => {
    const { container } = render(<App initialLibrary={createSeedLibrary()} />);

    expect(screen.getByTestId('navi-nav-albums')).toBeInTheDocument();
    expect(screen.getByTestId('navi-nav-songs')).toBeInTheDocument();
    expect(screen.getByTestId('navi-nav-playlists')).toBeInTheDocument();
    expect(screen.getByTestId('navi-nav-eq')).toBeInTheDocument();
    expect(screen.getByTestId('navi-playlist-count')).toHaveTextContent('4');
    expect(screen.getByTestId('navi-play-btn')).toBeInTheDocument();
    expect(screen.getByTestId('navi-open-ai-btn')).toBeInTheDocument();

    // Starter albums and hi-res codec badges visible immediately without login wall
    expect(screen.getByText('Midnight Terminal')).toBeInTheDocument();
    expect(screen.getByText('Glass Harbor Sessions')).toBeInTheDocument();
    expect(screen.getByText('FLAC 24-bit/96kHz')).toBeInTheDocument();

    // Strict Nimi v2 non-intrusion: zero model pill before opening AI drawer
    expect(container.querySelector('nimi-model-pill')).toBeNull();
    expect(screen.queryByTestId('navi-ai-drawer')).toBeNull();
  });

  it('navigates across Songs, Playlists, and Studio EQ views and plays/pauses audio cleanly', async () => {
    render(<App initialLibrary={createSeedLibrary()} />);

    // Play/Pause toggle via navi-play-btn
    const playBtn = screen.getByTestId('navi-play-btn');
    expect(playBtn).toHaveAttribute('aria-label', 'Play track');
    fireEvent.click(playBtn);
    await waitFor(() => {
      expect(playBtn).toHaveAttribute('aria-label', 'Pause playback');
    });
    fireEvent.click(playBtn);
    expect(playBtn).toHaveAttribute('aria-label', 'Play track');

    // Songs Table view
    fireEvent.click(screen.getByTestId('navi-nav-songs'));
    expect(screen.getByText('Songs Library')).toBeInTheDocument();
    expect(screen.getByText('Chrome Telemetry')).toBeInTheDocument();

    // Playlists & Smart Playlists view
    fireEvent.click(screen.getByTestId('navi-nav-playlists'));
    expect(screen.getByText('Playlists & Smart Playlists')).toBeInTheDocument();
    expect(screen.getAllByText('Late Night Focus').length).toBeGreaterThan(0);

    // Studio EQ & Live FFT view
    fireEvent.click(screen.getByTestId('navi-nav-eq'));
    expect(screen.getByText('5-Band Parametric Equalizer')).toBeInTheDocument();
    expect(screen.getByText('60Hz')).toBeInTheDocument();
    expect(screen.getByText('14kHz')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Bass Boost' }));
    expect(screen.getByText('+6.0 dB')).toBeInTheDocument();
  });

  it('opens AI Curator drawer with <nimi-model-pill slot-id="dj_curator">, curates grounded playlist, and saves + queues it', async () => {
    const mockStreamTurn = vi.fn().mockImplementation(async ({ onDelta }) => {
      const payload = JSON.stringify({
        name: 'Rainy Midnight Code',
        curatorNotes:
          'Ambient 24-bit lo-fi and gentle felt piano sequenced under 100 BPM for deep coding.',
        trackIds: ['trk-01', 'trk-04', 'trk-02', 'trk-12', 'hallucinated-99'],
        recommendedEqPreset: 'late-night',
      });
      onDelta(payload, payload);
      return { status: 'completed' as const, text: payload };
    });

    render(<App initialLibrary={createSeedLibrary()} streamTurnFn={mockStreamTurn} />);

    fireEvent.click(screen.getByTestId('navi-open-ai-btn'));
    const drawer = screen.getByTestId('navi-ai-drawer');
    expect(drawer).toBeInTheDocument();

    const pill = drawer.querySelector('nimi-model-pill');
    expect(pill).not.toBeNull();
    expect(pill?.getAttribute('slot-id')).toBe('dj_curator');

    fireEvent.click(screen.getByTestId('navi-ai-sample-btn'));
    expect((screen.getByTestId('navi-ai-input') as HTMLTextAreaElement).value).toContain(
      'Rainy midnight coding session',
    );

    fireEvent.click(screen.getByTestId('navi-ai-generate-btn'));
    await waitFor(() => {
      expect(screen.getByTestId('navi-ai-save-playlist-btn')).toBeInTheDocument();
    });
    expect(screen.getByText('Rainy Midnight Code')).toBeInTheDocument();

    fireEvent.click(screen.getByTestId('navi-ai-save-playlist-btn'));
    expect(screen.getByTestId('navi-playlist-count')).toHaveTextContent('5');
  });

  it('displays navi-ai-error cleanly when runtime connection is required', async () => {
    const mockDisconnected = vi.fn().mockResolvedValue({
      status: 'connection-required' as const,
    });

    render(<App initialLibrary={createSeedLibrary()} streamTurnFn={mockDisconnected} />);

    fireEvent.click(screen.getByTestId('navi-open-ai-btn'));
    fireEvent.click(screen.getByTestId('navi-ai-sample-btn'));
    fireEvent.click(screen.getByTestId('navi-ai-generate-btn'));

    await waitFor(() => {
      expect(screen.getByTestId('navi-ai-error')).toBeInTheDocument();
    });
    expect(screen.getByTestId('navi-ai-error')).toHaveTextContent(/connect to nimi pc/i);
  });

  it('retains local library, playlists, queue, and storage on transient nimi:scope-change({ scope: null, retained: true })', () => {
    const fakeShell = document.createElement('nimi-shell') as unknown as NimiShellElement;
    document.body.appendChild(fakeShell);

    const onAbort = vi.fn();
    const onCleared = vi.fn();
    const detach = attachPassiveNimiLifecycle(
      { onAbortInFlightWork: onAbort, onAccountSessionCleared: onCleared },
      { shell: fakeShell },
    );

    render(<App initialLibrary={createSeedLibrary()} />);
    expect(screen.getByTestId('navi-playlist-count')).toHaveTextContent('4');

    fakeShell.dispatchEvent(
      new CustomEvent('nimi:scope-change', {
        detail: { scope: null, retained: true, reason: 'disconnected' },
      }),
    );

    // Must abort in-flight AI work only, NEVER treat as sign-out and NEVER wipe local library/playlists
    expect(onAbort).toHaveBeenCalledTimes(1);
    expect(onCleared).not.toHaveBeenCalled();
    expect(screen.getByTestId('navi-playlist-count')).toHaveTextContent('4');
    expect(screen.getByText('Midnight Terminal')).toBeInTheDocument();
    expect(window.localStorage.getItem(LIBRARY_STORAGE_KEY)).toContain('Rain on Platform 9');

    detach();
    fakeShell.remove();
  });
});
