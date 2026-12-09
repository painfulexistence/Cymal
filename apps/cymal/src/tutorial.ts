/** The first-visit puzzle (tutorial) is shown until the user presses Finish once. */
const TUTORIAL_KEY = 'cymal:tutorial-done';

export function isTutorialDone(): boolean {
  try {
    return window.localStorage.getItem(TUTORIAL_KEY) === '1';
  } catch {
    return false;
  }
}

export function markTutorialDone(): void {
  try {
    window.localStorage.setItem(TUTORIAL_KEY, '1');
  } catch {
    // Storage unavailable: the puzzle shows again next visit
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
