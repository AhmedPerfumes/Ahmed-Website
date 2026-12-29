"use client";

import { useState, useEffect } from "react";
import { usePathname } from "@/i18n/routing";
import { parseUaeThemeDate, useUaeTheme } from "@/utils/uaeTheme";

const MAX_TIMEOUT_MS = 2147483647; // Max safe 32-bit signed int (~24.8 days)
export const DEFAULT_WINTER_THEME_END_DATE = "2027-01-31";

const HOMEPAGE_PATHS = new Set(["", "/", "/home-8"]);

/**
 * Reads the Winter theme schedule from NEXT_PUBLIC_WINTER_THEME_* env variables.
 * Active immediately on deploy (unless START_DATE is set in the future) and
 * expires automatically after January 31, 2027 (23:59:59+04:00) by default.
 */
export function getWinterThemeSchedule() {
  const rawEnabled = process.env.NEXT_PUBLIC_WINTER_THEME_ENABLED;
  const enabled =
    rawEnabled === undefined ||
    rawEnabled === null ||
    String(rawEnabled).trim() === ""
      ? true
      : !["false", "0", "no", "off"].includes(String(rawEnabled).trim().toLowerCase());

  const rawStart = process.env.NEXT_PUBLIC_WINTER_THEME_START_DATE;
  const startMs = rawStart ? parseUaeThemeDate(rawStart, false) : null;

  const rawEnd = process.env.NEXT_PUBLIC_WINTER_THEME_END_DATE;
  const endMs = parseUaeThemeDate(
    rawEnd && String(rawEnd).trim() ? rawEnd : DEFAULT_WINTER_THEME_END_DATE,
    true
  );

  return { enabled, startMs, endMs };
}

/**
 * Evaluates whether the Winter theme schedule is active at `nowMs`.
 * Fails safe to `false` (original design) if disabled or expired.
 */
export function isWinterThemeScheduleActive(nowMs = Date.now()) {
  const { enabled, startMs, endMs } = getWinterThemeSchedule();
  if (!enabled) return false;
  if (endMs === null) return false;
  if (startMs !== null && nowMs < startMs) return false;
  if (nowMs > endMs) return false;
  return true;
}

function getMsUntilNextTransition(nowMs = Date.now()) {
  const { enabled, startMs, endMs } = getWinterThemeSchedule();
  if (!enabled || endMs === null) return null;

  if (startMs !== null && nowMs < startMs) {
    return startMs - nowMs;
  }
  if (nowMs <= endMs) {
    return endMs - nowMs + 1;
  }
  return null;
}

const listeners = new Set();
let currentActiveState = isWinterThemeScheduleActive();
let timerId = null;
let windowListenersAttached = false;

function clearScheduledTimer() {
  if (timerId !== null) {
    clearTimeout(timerId);
    timerId = null;
  }
}

function syncAndSchedule() {
  clearScheduledTimer();
  const nextActive = isWinterThemeScheduleActive();
  if (nextActive !== currentActiveState) {
    currentActiveState = nextActive;
    listeners.forEach((fn) => fn(currentActiveState));
  }

  if (listeners.size === 0 || typeof window === "undefined") return;

  const msRemaining = getMsUntilNextTransition();
  if (msRemaining !== null && msRemaining > 0) {
    const delay = Math.min(msRemaining + 100, MAX_TIMEOUT_MS);
    timerId = setTimeout(syncAndSchedule, delay);
  }
}

function handleVisibilityOrFocus() {
  if (typeof document !== "undefined" && document.visibilityState === "hidden") {
    return;
  }
  syncAndSchedule();
}

function subscribeWinterTheme(listener) {
  listeners.add(listener);

  if (typeof window !== "undefined" && !windowListenersAttached) {
    window.addEventListener("visibilitychange", handleVisibilityOrFocus);
    window.addEventListener("focus", handleVisibilityOrFocus);
    windowListenersAttached = true;
  }

  syncAndSchedule();

  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) {
      clearScheduledTimer();
      if (typeof window !== "undefined" && windowListenersAttached) {
        window.removeEventListener("visibilitychange", handleVisibilityOrFocus);
        window.removeEventListener("focus", handleVisibilityOrFocus);
        windowListenersAttached = false;
      }
    }
  };
}

function useWinterSchedule() {
  const [active, setActive] = useState(() => isWinterThemeScheduleActive());

  useEffect(() => {
    setActive(isWinterThemeScheduleActive());
    return subscribeWinterTheme((nextState) => {
      setActive(nextState);
    });
  }, []);

  return active;
}

/**
 * Normalizes a pathname (with or without locale prefix) and checks
 * whether it points to the Homepage.
 */
export function isWinterHomepagePath(pathname) {
  if (!pathname || typeof pathname !== "string") return false;
  const cleaned = pathname.replace(/\/+$/, "") || "/";
  if (HOMEPAGE_PATHS.has(cleaned)) return true;
  const withoutLocale = cleaned.replace(/^\/(en|ar)(?=\/|$)/, "") || "/";
  return HOMEPAGE_PATHS.has(withoutLocale);
}

/**
 * Checks whether a pathname points to a product category listing page.
 */
function matchesWinterRoutePrefix(pathname, prefix) {
  if (!pathname || typeof pathname !== "string") return false;
  const cleaned = pathname.replace(/\/+$/, "") || "/";
  const withoutLocale = cleaned.replace(/^\/(en|ar)(?=\/|$)/, "") || "/";
  return withoutLocale === prefix || withoutLocale.startsWith(`${prefix}/`);
}

export function isWinterCategoryPath(pathname) {
  return matchesWinterRoutePrefix(pathname, "/product-category");
}

export function isWinterShopPath(pathname) {
  return matchesWinterRoutePrefix(pathname, "/shop");
}

export function isWinterSalePath(pathname) {
  return matchesWinterRoutePrefix(pathname, "/sale");
}

/**
 * Returns `true` when the active route is the Homepage, the Winter schedule
 * has not expired, and the UAE National Day theme override is not active.
 */
export function useWinterTheme() {
  const pathname = usePathname();
  const isUaeTheme = useUaeTheme();
  const isScheduled = useWinterSchedule();

  if (isUaeTheme || !isScheduled) return false;
  return isWinterHomepagePath(pathname);
}

/**
 * Returns `true` on Homepage, Category, Shop, and Sale pages while the Winter
 * schedule is active (and UAE theme is inactive).
 */
export function useWinterProductCardTheme() {
  const pathname = usePathname();
  const isUaeTheme = useUaeTheme();
  const isScheduled = useWinterSchedule();

  if (isUaeTheme || !isScheduled) return false;
  return (
    isWinterHomepagePath(pathname) ||
    isWinterCategoryPath(pathname) ||
    isWinterShopPath(pathname) ||
    isWinterSalePath(pathname)
  );
}
