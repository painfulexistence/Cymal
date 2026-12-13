export type VisualPresetId =
  | 'none'
  | 'donut'
  | 'time-travel'
  | 'hillshade'
  | 'love-exposure';

export interface VisualPresetOption {
  id: VisualPresetId;
  label: string;
}

export const VISUAL_PRESETS: VisualPresetOption[] = [
  { id: 'none', label: 'Off' },
  { id: 'donut', label: 'Donut' },
  { id: 'time-travel', label: 'Time Travel' },
  { id: 'hillshade', label: 'Hillshade' },
  { id: 'love-exposure', label: 'Love Exposure' },
];

export interface StarterTrack {
  id: string;
  title: string;
  bpm: number;
  defaultVisual: VisualPresetId;
  code: string;
}
