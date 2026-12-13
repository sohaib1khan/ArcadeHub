import type { UserPrefs } from "@arcadehub/shared";

/** Apply accessibility prefs to <html> so CSS variables and media queries can react. */
export function applyPrefsToDocument(prefs: UserPrefs | null): void {
  const root = document.documentElement;
  if (!prefs) {
    root.style.fontSize = "18px";
    root.dataset.highContrast = "false";
    root.dataset.reducedMotion = "false";
    root.dataset.colorblind = "off";
    root.dataset.largeTouch = "false";
    return;
  }

  root.style.fontSize = `${(18 * prefs.textScale) / 100}px`;
  root.dataset.highContrast = prefs.highContrast ? "true" : "false";
  root.dataset.reducedMotion = prefs.reducedMotion ? "true" : "false";
  root.dataset.colorblind = prefs.colorblindMode;
  root.dataset.largeTouch = prefs.largeTouchControls ? "true" : "false";
}
