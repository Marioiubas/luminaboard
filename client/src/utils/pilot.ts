/** The link of the trial, remembered by the browser the teacher opened it with, so that a lesson can be reported from its classroom. */
const KEY = 'lumina.pilot';
export const pilotLink = (): string | null => {
  try {
    return localStorage.getItem(KEY);
  } catch {
    return null;
  }
};
export const rememberPilot = (token: string | null): void => {
  try {
    if (token) localStorage.setItem(KEY, token);
    else localStorage.removeItem(KEY);
  } catch {
    /* a private window: the page of the trial still works */
  }
};
