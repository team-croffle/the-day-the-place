import {
  applyFontStep,
  applyStoredFontStep,
  currentFontStep,
  type FontStep,
} from '@/lib/fontScale';

export const VIEW_EVENT = 'dayplace-view';
export const OPEN_VIEW_EVENT = 'dayplace-open-view';

export function requestViewSettings(): void {
  window.dispatchEvent(new Event(OPEN_VIEW_EVENT));
}

const CONTRAST_KEY = 'dayplace-contrast';
const MOTION_KEY = 'dayplace-motion';

export const FONT_CHOICES = [
  { id: 'small', percent: 87.5 },
  { id: 'normal', percent: 100 },
  { id: 'large', percent: 112.5 },
  { id: 'xlarge', percent: 125 },
] as const satisfies readonly { id: string; percent: FontStep }[];

export type FontChoiceId = (typeof FONT_CHOICES)[number]['id'];

export function currentFontChoice(): FontChoiceId {
  const percent = currentFontStep();
  return FONT_CHOICES.find((choice) => choice.percent === percent)?.id ?? 'normal';
}

export function applyFontChoice(id: FontChoiceId): void {
  const choice = FONT_CHOICES.find((item) => item.id === id) ?? FONT_CHOICES[1];
  applyFontStep(choice.percent);
  announce();
}

export function contrastOn(): boolean {
  return document.documentElement.dataset.contrast === 'more';
}

export function applyContrast(on: boolean): void {
  document.documentElement.dataset.contrast = on ? 'more' : 'off';
  localStorage.setItem(CONTRAST_KEY, on ? 'more' : 'off');
  announce();
}

export function motionReduced(): boolean {
  return document.documentElement.dataset.motion === 'reduce';
}

export function applyMotionReduced(on: boolean): void {
  document.documentElement.dataset.motion = on ? 'reduce' : 'full';
  localStorage.setItem(MOTION_KEY, on ? 'reduce' : 'full');
  announce();
}

export function applyStoredView(): void {
  applyStoredFontStep();
  document.documentElement.dataset.contrast =
    localStorage.getItem(CONTRAST_KEY) === 'more' ? 'more' : 'off';
  document.documentElement.dataset.motion =
    localStorage.getItem(MOTION_KEY) === 'reduce' ? 'reduce' : 'full';
}

function announce(): void {
  window.dispatchEvent(new Event(VIEW_EVENT));
}
