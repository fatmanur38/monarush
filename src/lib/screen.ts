import { useSyncExternalStore } from 'react';

// Browsers only allow fullscreen from a tap, so the first one on a phone
// opens it. iPhones without the API get it from the home screen icon.
type LegacyRoot = HTMLElement & { webkitRequestFullscreen?: () => void };
type LegacyDocument = Document & {
  webkitFullscreenElement?: Element | null;
  webkitFullscreenEnabled?: boolean;
  webkitExitFullscreen?: () => void;
};
type Lockable = ScreenOrientation & { lock?: (to: string) => Promise<void> };

const doc = document as LegacyDocument;
const coarse = matchMedia('(pointer: coarse)');
const installed = matchMedia('(display-mode: fullscreen), (display-mode: standalone)');

export const touchScreen = () => coarse.matches;
export function useTouchScreen() {
  return useSyncExternalStore((notify) => {
    coarse.addEventListener('change', notify);
    return () => coarse.removeEventListener('change', notify);
  }, touchScreen);
}

export const canFullscreen = !!(doc.fullscreenEnabled || doc.webkitFullscreenEnabled);
export const needsHomeScreen = () =>
  !canFullscreen &&
  coarse.matches &&
  !installed.matches &&
  !(navigator as { standalone?: boolean }).standalone;

const full = () => !!(doc.fullscreenElement || doc.webkitFullscreenElement);
const changes = ['fullscreenchange', 'webkitfullscreenchange'];
export function useFullscreen() {
  return useSyncExternalStore((notify) => {
    for (const type of changes) document.addEventListener(type, notify);
    return () => {
      for (const type of changes) document.removeEventListener(type, notify);
    };
  }, full);
}

async function enter() {
  const root = document.documentElement as LegacyRoot;
  try {
    if (root.requestFullscreen) await root.requestFullscreen({ navigationUI: 'hide' });
    else root.webkitRequestFullscreen?.();
    return true;
  } catch {
    return false; // the browser refused this tap
  }
}

export function toggleFullscreen() {
  if (!full()) return void enter();
  if (doc.exitFullscreen) void doc.exitFullscreen().catch(() => {});
  else doc.webkitExitFullscreen?.();
}

let driving = false;
function orient() {
  const orientation = screen.orientation as Lockable | undefined;
  if (!orientation?.lock || !coarse.matches) return;
  if (driving && full()) orientation.lock('landscape').catch(() => {});
  else if (!driving) orientation.unlock();
}

/** Hold the phone sideways while driving, where the browser supports it. */
export function driveLandscape() {
  driving = true;
  orient();
  return () => {
    driving = false;
    orient();
  };
}

export function fullscreenOnFirstTap() {
  if (!canFullscreen) return;
  let armed = true;
  for (const type of changes) document.addEventListener(type, orient);
  // Switching apps leaves fullscreen. Leaving it by hand is respected.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) armed = true;
  });
  document.addEventListener('click', (event) => {
    if (!armed || !coarse.matches || full() || installed.matches) return;
    const target = event.target as Element;
    // Text fields open the keyboard; the fullscreen button does its own work.
    if (target.closest?.('input, textarea, select, label, a, [data-fullscreen]')) return;
    armed = false;
    void enter().then((opened) => { armed = !opened; });
  }, true);
}
