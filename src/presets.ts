import { LyricLine, StudioConfig } from './types';

export interface Preset {
  id: string;
  name: string;
  description: string;
  audioSrc?: string;
  audioName?: string;
  lines: LyricLine[];
  config: Partial<StudioConfig>;
}

export const PRESETS: Preset[] = [
  {
    id: 'in-another-life-vscode',
    name: 'In Another Life (VS Code IDE Style)',
    description: 'Gaya VS Code neon lengkap dengan tab bar, red error squiggly, autocomplete & beam cursor.',
    audioSrc: './in-another-life.mp4',
    audioName: 'In Another Life.mp4',
    config: {
      themeId: 'vscode-neon',
      cameraZoom: 1.95,
      cameraTilt: -3.6,
      glowIntensity: 1.2,
      totalDuration: 26,
      ideMode: true,
      ideFileName: 'inAnotherLife.ts',
      cursorStyle: 'beam',
      activeLineReflection: true,
    },
    lines: [
      { id: '1', text: 'async function regret(you) {', start: 0.0, end: 0.15, effect: 'none' },
      { id: '2', text: '  i.shouldveTold(you,', start: 0.2, end: 1.8, effect: 'none' },
      { id: '3', text: '    whatYou.meantTo("me"));', start: 1.9, end: 4.3, effect: 'none' },
      { id: '4', text: '  // whoa...', start: 4.6, end: 6.4, effect: 'none' },
      { id: '5', text: '  cause.nowI.pay("the price");', start: 6.8, end: 10.5, effect: 'error' },
      { id: '6', text: '  if (inAnother("life")) {', start: 11.0, end: 14.3, effect: 'none' },
      { id: '7', text: '    iWouldBe(your("girl"));', start: 14.6, end: 17.9, effect: 'autocomplete' },
      { id: '8', text: '    weKeep.allOur("promises");', start: 18.2, end: 21.0, effect: 'none' },
      { id: '9', text: '    return usAgainst("the world");', start: 21.2, end: 24.3, effect: 'none' },
      { id: '10', text: '  }', start: 24.4, end: 24.6, effect: 'none' },
    ],
  },
  {
    id: 'about-you-1975',
    name: 'About You — The 1975 (Dengan Audio)',
    description: 'Lagu About You dengan gaya Crimson Noir minimalis (upload audio sendiri).',
    config: {
      themeId: 'crimson-noir',
      cameraZoom: 2.0,
      cameraTilt: -3.2,
      glowIntensity: 1.1,
      totalDuration: 30,
      ideMode: false,
      cursorStyle: 'block',
      activeLineReflection: false,
    },
    lines: [
      { id: '1', text: 'const place = "somewhere I go";', start: 0.2, end: 2.6, effect: 'none' },
      { id: '2', text: 'if (I.needTo(remember.yourFace)) {', start: 2.7, end: 7.4, effect: 'mirror' },
      { id: '3', text: '  doYouThink("I have forgotten?");', start: 10.4, end: 14.4, effect: 'none' },
      { id: '4', text: '  doYouThink("I have forgotten?");', start: 15.6, end: 19.6, effect: 'echo' },
      { id: '5', text: '  doYouThink("I have forgotten?");', start: 21.0, end: 25.0, effect: 'glitch' },
      { id: '6', text: '}', start: 25.2, end: 25.5, effect: 'none' },
      { id: '7', text: 'return about(you);', start: 26.2, end: 28.6, effect: 'none' },
    ],
  },
  {
    id: 'promise-viral',
    name: 'If "I love you" === promise (Viral Style)',
    description: 'Gaya persis video contoh pertama lengkap dengan efek mirror & 3D echo.',
    config: {
      themeId: 'crimson-noir',
      cameraZoom: 2.05,
      cameraTilt: -3.2,
      glowIntensity: 1.05,
      totalDuration: 27,
      ideMode: false,
      cursorStyle: 'block',
      activeLineReflection: false,
    },
    lines: [
      { id: '1', text: 'if ("I love you" === promise) {', start: 0.2, end: 3.4, effect: 'none' },
      { id: '2', text: '  wouldYou.break(it);', start: 3.6, end: 6.1, effect: 'none' },
      { id: '3', text: '}', start: 6.2, end: 6.5, effect: 'none' },
      { id: '4', text: 'if (you.areHonest) {', start: 6.7, end: 8.6, effect: 'none' },
      { id: '5', text: '  tell(mirror, what.youKnow);', start: 8.8, end: 11.4, effect: 'mirror' },
      { id: '6', text: '}', start: 11.5, end: 11.8, effect: 'none' },
      { id: '7', text: "// she's heard before", start: 12.0, end: 14.5, effect: 'echo' },
      { id: '8', text: '', start: 17.4, end: 17.5, effect: 'none' },
      { id: '9', text: 'I.dontWannaBe(you, "anymore");', start: 17.8, end: 25.0, effect: 'none' },
    ],
  },
];
