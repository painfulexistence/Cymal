/** Tutorial mode opens on each visit until the user presses Let's Code once. */
const TUTORIAL_KEY = 'cymal:tutorial-done';

export function isTutorialDone(): boolean {
  try {
    return window.localStorage.getItem(TUTORIAL_KEY) === '1';
  } catch {
    return false;
  }
}

/** Back to the tutorial (the top bar's Tutorial button): the tutorial shows again until Let's Code. */
export function resetTutorial(): void {
  try {
    window.localStorage.removeItem(TUTORIAL_KEY);
  } catch {
    // Storage unavailable: nothing was stored either
  }
}

export function markTutorialDone(): void {
  try {
    window.localStorage.setItem(TUTORIAL_KEY, '1');
  } catch {
    // Storage unavailable: the tutorial shows again next visit
  }
}

/** "Double tap to toggle UI" is shown once, after the tutorial (or on a later visit). */
const HUD_HINT_KEY = 'cymal:hud-hint-shown';

/** True the first time only: marks the hint as shown. */
export function takeHudHintIntro(): boolean {
  try {
    if (window.localStorage.getItem(HUD_HINT_KEY) === '1') return false;
    window.localStorage.setItem(HUD_HINT_KEY, '1');
    return true;
  } catch {
    return false;
  }
}
