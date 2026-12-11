import { Capacitor } from '@capacitor/core';

const LOCAL_STORAGE_KEY = 'amt_reviewer_store_v1';

export function isElectronDesktop() {
  return Boolean(window.electronAPI && window.electronAPI.isDesktop);
}

export function isNativeMobile() {
  try {
    return Boolean(Capacitor && typeof Capacitor.isNativePlatform === 'function' && Capacitor.isNativePlatform());
  } catch {
    return false;
  }
}

export function isAndroidNative() {
  try {
    return isNativeMobile() && Capacitor.getPlatform() === 'android';
  } catch {
    return false;
  }
}

export async function loadPersistedData() {
  try {
    if (isElectronDesktop()) {
      const diskData = await window.electronAPI.loadStore();
      if (diskData && typeof diskData === 'object') {
        return diskData;
      }
    }
  } catch (err) {
    console.warn('Electron store load failed, falling back to localStorage:', err);
  }

  try {
    const raw = window.localStorage.getItem(LOCAL_STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch (err) {
    console.warn('localStorage load failed:', err);
    return null;
  }
}

export async function savePersistedData(payload) {
  try {
    window.localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(payload));
  } catch (err) {
    console.warn('localStorage save failed:', err);
  }

  if (isElectronDesktop()) {
    try {
      await window.electronAPI.saveStore(payload);
    } catch (err) {
      console.warn('Electron store save failed:', err);
    }
  }
}
