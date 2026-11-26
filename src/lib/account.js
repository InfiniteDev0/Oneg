"use client";

// Your settings, kept on this device until accounts are on Supabase:
//   notifications  muted or not, the count on the browser tab, health alerts
//   profile        the details doctors and hospitals see (name, phone, born, country)
// Settings opens from anywhere with the OPEN_SETTINGS event ({ detail: { section } }).

import { useSyncExternalStore } from "react";
import { createPreference } from "./preference";
import { DEMO_ACCOUNT } from "./demo-account";

export const OPEN_SETTINGS = "oneg:open-settings";
export const openSettings = (section) =>
  window.dispatchEvent(new CustomEvent(OPEN_SETTINGS, { detail: { section } }));

export const MUTED = createPreference("oneg:notifications-muted", ["on", "muted"], "on");
export const TAB_COUNT = createPreference("oneg:notifications-tab", ["on", "off"], "on");
export const ALERTS = createPreference("oneg:notifications-alerts", ["on", "off"], "on");

// a preference as a value that re-renders when it changes (the server sees the fallback)
export function usePref(pref) {
  return useSyncExternalStore(pref.subscribe, pref.get, () => pref.fallback);
}

// ---- the profile

const PROFILE_KEY = "oneg:profile";
const PROFILE_CHANGED = "oneg:profile-changed";
export const BLANK_PROFILE = { name: DEMO_ACCOUNT.name, phone: "", born: "", country: "KE" };

// the same object until it changes, as useSyncExternalStore needs
let cache = null;
let cacheRaw;
function readProfile() {
  let raw = null;
  try {
    raw = window.localStorage.getItem(PROFILE_KEY);
  } catch {
    // storage blocked: the blank one
  }
  if (raw === cacheRaw && cache) return cache;
  cacheRaw = raw;
  try {
    cache = { ...BLANK_PROFILE, ...(raw ? JSON.parse(raw) : {}) };
  } catch {
    cache = BLANK_PROFILE;
  }
  return cache;
}

export function saveProfile(profile) {
  try {
    window.localStorage.setItem(PROFILE_KEY, JSON.stringify(profile));
  } catch {
    return false;
  }
  window.dispatchEvent(new Event(PROFILE_CHANGED));
  return true;
}

function subscribeProfile(onChange) {
  window.addEventListener(PROFILE_CHANGED, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(PROFILE_CHANGED, onChange);
    window.removeEventListener("storage", onChange);
  };
}

export function useProfile() {
  return useSyncExternalStore(subscribeProfile, readProfile, () => BLANK_PROFILE);
}

// "Amina Hassan" → "AH"
export function initialsOf(name) {
  const parts = (name ?? "").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return DEMO_ACCOUNT.initials;
  return (parts[0][0] + (parts.length > 1 ? parts[parts.length - 1][0] : "")).toUpperCase();
}
