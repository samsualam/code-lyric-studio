export type LineEffect =
  | 'none'
  | 'mirror'
  | 'echo'
  | 'glitch'
  | 'error'
  | 'autocomplete';

export type CursorStyle = 'block' | 'beam';

export interface LyricLine {
  id: string;
  text: string;
  start: number; // seconds
  end: number;   // seconds
  effect: LineEffect;
}

export interface ColorTheme {
  id: string;
  name: string;
  bg: string;
  cursor: string;
  cursorGlow: string;
  keyword: string;
  string: string;
  func: string;
  property: string;
  comment: string;
  operator: string;
  plain: string;
  lineNum: string;
  orbColor: string;
}

export type AspectRatio = '9:16' | '16:9' | '1:1';

export interface StudioConfig {
  themeId: string;
  aspectRatio: AspectRatio;
  cameraZoom: number;
  cameraTilt: number;
  glowIntensity: number;
  showLineNumbers: boolean;
  vignette: boolean;
  autoZoomOut: boolean;
  totalDuration: number;
  ideMode: boolean;
  ideFileName: string;
  cursorStyle: CursorStyle;
  activeLineReflection: boolean;
}
