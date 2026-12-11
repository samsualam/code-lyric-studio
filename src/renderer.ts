import { ColorTheme, LyricLine, StudioConfig } from './types';
import { tokenizeLine } from './tokenizer';

export interface CameraState {
  x: number;
  y: number;
  zoom: number;
  tilt: number;
  cursorX: number;
  cursorY: number;
  initialized: boolean;
}

export function createInitialCamera(): CameraState {
  return {
    x: 0,
    y: 0,
    zoom: 2.0,
    tilt: -3.2,
    cursorX: 0,
    cursorY: 0,
    initialized: false,
  };
}

export function getCanvasDimensions(aspectRatio: StudioConfig['aspectRatio']): {
  width: number;
  height: number;
} {
  switch (aspectRatio) {
    case '16:9':
      return { width: 1280, height: 720 };
    case '1:1':
      return { width: 1080, height: 1080 };
    case '9:16':
    default:
      return { width: 720, height: 1280 };
  }
}

const FONT_SIZE = 32;
const LINE_HEIGHT = 62;
const FONT_FAMILY = '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace';

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export function renderFrame(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  time: number,
  lines: LyricLine[],
  theme: ColorTheme,
  config: StudioConfig,
  cam: CameraState,
  dt: number = 1 / 60
) {
  ctx.save();

  // 1. Background
  ctx.fillStyle = theme.bg;
  ctx.fillRect(0, 0, width, height);

  ctx.font = `500 ${FONT_SIZE}px ${FONT_FAMILY}`;
  ctx.textBaseline = 'middle';
  const charWidth = ctx.measureText('M').width;

  // Compute typing progress for each line & locate active cursor
  let activeLineIdx = -1;
  let activeCharCount = 0;
  let activeLineProgress = 0;
  let lastLineEnd = 0;
  let maxLineChars = 14;

  const visibleCounts: number[] = lines.map((line, idx) => {
    if (line.text.length > maxLineChars) maxLineChars = line.text.length;
    if (line.end > lastLineEnd && line.text.trim().length > 0) {
      lastLineEnd = line.end;
    }

    if (time < line.start) return 0;
    if (time >= line.end) {
      if (line.text.length > 0) {
        activeLineIdx = idx;
        activeCharCount = line.text.length;
        activeLineProgress = 1;
      }
      return line.text.length;
    }

    const dur = Math.max(0.05, line.end - line.start);
    const p = clamp((time - line.start) / dur, 0, 1);
    const count = Math.max(1, Math.floor(p * line.text.length));
    activeLineIdx = idx;
    activeCharCount = count;
    activeLineProgress = p;
    return count;
  });

  if (activeLineIdx === -1 && lines.length > 0) {
    activeLineIdx = 0;
    activeCharCount = 0;
  }

  // Check if we are in an active "echo" moment
  let echoStrength = 0;
  let echoLineIdx = -1;
  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    if (l.effect === 'echo' && time >= l.end - 0.35) {
      let nextStart = l.end + 3.2;
      for (let j = i + 1; j < lines.length; j++) {
        if (lines[j].text.trim().length > 0) {
          nextStart = lines[j].start;
          break;
        }
      }
      if (time < nextStart) {
        const fadeIn = clamp((time - (l.end - 0.35)) / 0.7, 0, 1);
        const fadeOut = clamp((nextStart - time) / 0.55, 0, 1);
        echoStrength = Math.min(fadeIn, fadeOut);
        echoLineIdx = i;
      }
    }
  }

  const targetCursorX = activeCharCount * charWidth;
  const targetCursorY = activeLineIdx * LINE_HEIGHT;

  // Finale zoom-out
  const isZoomingOut =
    config.autoZoomOut && lines.length > 0 && time >= lastLineEnd + 0.3;

  const editorWidth = Math.max(maxLineChars * charWidth + 140, 740);
  const blockWidth = maxLineChars * charWidth + (config.showLineNumbers ? 80 : 30);
  const blockHeight =
    Math.max(1, lines.length) * LINE_HEIGHT + (config.ideMode ? 140 : 40);
  const fitZoom = clamp(
    Math.min((width * 0.85) / blockWidth, (height * 0.72) / blockHeight),
    0.5,
    1.5
  );

  let targetCamX = targetCursorX - charWidth * 1.4;
  let targetCamY = targetCursorY;
  let targetZoom = config.cameraZoom;
  let targetTilt = config.cameraTilt;

  if (echoStrength > 0.01) {
    targetCamX = lerp(
      targetCamX,
      (lines[echoLineIdx]?.text.length ?? 12) * charWidth * 0.45,
      echoStrength * 0.7
    );
    targetCamY = lerp(
      targetCamY,
      echoLineIdx * LINE_HEIGHT - LINE_HEIGHT * 0.4,
      echoStrength * 0.7
    );
    targetZoom = lerp(targetZoom, Math.max(1.15, config.cameraZoom * 0.68), echoStrength);
    targetTilt = lerp(targetTilt, config.cameraTilt * 1.45, echoStrength);
  }

  if (isZoomingOut) {
    targetCamX = (maxLineChars * charWidth) / 2 - (config.showLineNumbers ? 18 : 0);
    targetCamY =
      ((lines.length - 1) * LINE_HEIGHT) / 2 - (config.ideMode ? 40 : 0);
    targetZoom = fitZoom;
    targetTilt = config.cameraTilt * 0.28;
  }

  const smoothFactor = 1 - Math.exp(-7.8 * Math.min(dt, 0.1));
  const cursorTrailFactor = 1 - Math.exp(-24 * Math.min(dt, 0.1));

  if (!cam.initialized) {
    cam.x = targetCamX;
    cam.y = targetCamY;
    cam.zoom = targetZoom;
    cam.tilt = targetTilt;
    cam.cursorX = targetCursorX;
    cam.cursorY = targetCursorY;
    cam.initialized = true;
  } else {
    cam.x = lerp(cam.x, targetCamX, smoothFactor);
    cam.y = lerp(cam.y, targetCamY, smoothFactor);
    cam.zoom = lerp(cam.zoom, targetZoom, smoothFactor * 0.7);
    cam.tilt = lerp(cam.tilt, targetTilt, smoothFactor * 0.65);
    cam.cursorX = lerp(cam.cursorX, targetCursorX, cursorTrailFactor);
    cam.cursorY = lerp(cam.cursorY, targetCursorY, cursorTrailFactor);
  }

  // Subtle ambient radial light behind cursor
  const ambientGrad = ctx.createRadialGradient(
    width * 0.52,
    height * 0.5,
    10,
    width * 0.52,
    height * 0.5,
    Math.max(width, height) * 0.55
  );
  ambientGrad.addColorStop(
    0,
    config.ideMode
      ? `rgba(110, 140, 255, ${0.065 * config.glowIntensity})`
      : `rgba(255, 60, 75, ${0.06 * config.glowIntensity})`
  );
  ambientGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = ambientGrad;
  ctx.fillRect(0, 0, width, height);

  // 2. Apply Camera Transform
  ctx.save();
  ctx.translate(width / 2, height / 2);
  const tiltRad = (cam.tilt * Math.PI) / 180;
  ctx.rotate(tiltRad);
  ctx.transform(1, 0, Math.sin(tiltRad) * 0.2, 1, 0, 0);
  ctx.scale(cam.zoom, cam.zoom);
  ctx.translate(-cam.x, -cam.y);

  // 2.5 VS Code IDE Chrome (Tab Bar, Breadcrumbs, Active Line Highlight, Indent Guides)
  if (config.ideMode) {
    drawIdeChrome(
      ctx,
      editorWidth,
      lines.length,
      activeLineIdx,
      config.ideFileName,
      charWidth,
      theme
    );
  }

  // 3. Render 3D Echo Tunnel Stack
  if (echoStrength > 0.01 && echoLineIdx >= 0) {
    const echoCount = 12;
    const anchorX = lines[echoLineIdx].text.length * charWidth * 0.5;
    const anchorY = echoLineIdx * LINE_HEIGHT;

    for (let layer = echoCount; layer >= 1; layer--) {
      const ratio = layer / echoCount;
      const scale = 1 - ratio * 0.58;
      const liftY = -layer * 34 * (1 - ratio * 0.25) * echoStrength;
      const driftX = Math.sin(time * 1.4 + layer * 0.35) * 6 * echoStrength;
      const alpha = (1 - ratio) * 0.42 * echoStrength;

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(anchorX + driftX, anchorY + liftY);
      ctx.scale(scale, scale);
      ctx.translate(-anchorX, -anchorY);

      const startL = Math.max(0, echoLineIdx - 2);
      for (let li = startL; li <= echoLineIdx; li++) {
        const lText = lines[li].text;
        if (!lText) continue;
        drawTokenizedText(
          ctx,
          lText,
          lText.length,
          0,
          li * LINE_HEIGHT,
          charWidth,
          theme,
          0
        );
      }
      ctx.restore();
    }

    // Warm glowing orb in the center of the echo tunnel
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const orbX = anchorX;
    const orbY = anchorY - LINE_HEIGHT * 1.15;
    const pulse = 1 + Math.sin(time * 4.5) * 0.08;
    const orbRadius = 95 * pulse;

    const outerOrb = ctx.createRadialGradient(orbX, orbY, 4, orbX, orbY, orbRadius);
    outerOrb.addColorStop(0, `rgba(255, 220, 120, ${0.85 * echoStrength})`);
    outerOrb.addColorStop(0.28, `rgba(255, 150, 40, ${0.55 * echoStrength})`);
    outerOrb.addColorStop(0.65, `rgba(255, 90, 20, ${0.15 * echoStrength})`);
    outerOrb.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = outerOrb;
    ctx.beginPath();
    ctx.arc(orbX, orbY, orbRadius, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = `rgba(255, 235, 165, ${0.9 * echoStrength})`;
    ctx.beginPath();
    ctx.arc(orbX, orbY, 24 * pulse, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // 4. Render Code Lines
  for (let i = 0; i < lines.length; i++) {
    const count = visibleCounts[i];
    if (count <= 0) continue;

    const line = lines[i];
    const y = i * LINE_HEIGHT;
    const isActive = i === activeLineIdx;

    const distFromActive = Math.abs(i - activeLineIdx);
    const lineAlpha = isZoomingOut
      ? 1
      : isActive
      ? 1
      : clamp(1 - distFromActive * 0.13, 0.38, 0.9);

    ctx.save();
    ctx.globalAlpha = lineAlpha;

    // Green Git Diff Gutter Bar (IDE mode)
    if (config.ideMode && line.text.trim().length > 0) {
      ctx.fillStyle = isActive
        ? 'rgba(74, 222, 128, 0.8)'
        : 'rgba(74, 222, 128, 0.28)';
      ctx.fillRect(-16, y - LINE_HEIGHT * 0.42, 3, LINE_HEIGHT * 0.84);
    }

    // Line number (01, 02, ...)
    if (config.showLineNumbers && line.text.trim().length > 0) {
      ctx.save();
      ctx.font = `400 ${FONT_SIZE * 0.58}px ${FONT_FAMILY}`;
      ctx.fillStyle = isActive && config.ideMode ? '#cbd5e1' : theme.lineNum;
      ctx.textAlign = 'right';
      const numStr = String(i + 1).padStart(2, '0');
      ctx.fillText(numStr, config.ideMode ? -28 : -24, y + 1);
      ctx.restore();
    }

    // Glitch offset
    let gx = 0;
    let gy = 0;
    const isGlitching =
      line.effect === 'glitch' && time >= line.start && time <= line.end + 0.4;
    if (isGlitching) {
      const seed = Math.sin(time * 90 + i * 17);
      if (Math.abs(seed) > 0.65) {
        gx = seed * 5;
        gy = Math.cos(time * 120) * 1.5;
      }
      ctx.save();
      ctx.globalAlpha = 0.45;
      drawSingleColorText(ctx, line.text, count, gx - 3, y + gy, charWidth, '#ff004c');
      drawSingleColorText(ctx, line.text, count, gx + 3, y - gy, charWidth, '#00f0ff');
      ctx.restore();
    }

    // Main syntax-highlighted text
    drawTokenizedText(
      ctx,
      line.text,
      count,
      gx,
      y + gy,
      charWidth,
      theme,
      config.glowIntensity
    );

    // Red Squiggly Error Underline + Inline Diagnostic (effect === 'error')
    if (line.effect === 'error' && count >= 6) {
      const errStartIdx = Math.max(0, Math.min(count - 4, line.text.indexOf('.') >= 0 ? line.text.indexOf('.') + 1 : 2));
      const errEndIdx = Math.min(count, errStartIdx + 6);
      drawSquigglyUnderline(
        ctx,
        errStartIdx * charWidth,
        y + FONT_SIZE * 0.52,
        Math.max(charWidth * 2, (errEndIdx - errStartIdx) * charWidth),
        '#ff3b4e'
      );

      if (count >= line.text.length - 2) {
        ctx.save();
        ctx.font = `500 ${FONT_SIZE * 0.56}px ${FONT_FAMILY}`;
        ctx.fillStyle = 'rgba(255, 85, 100, 0.85)';
        ctx.shadowColor = 'rgba(255, 50, 70, 0.6)';
        ctx.shadowBlur = 10;
        ctx.fillText('  ! cost: everything', count * charWidth + 14, y);
        ctx.restore();
      }
    }

    // Mirror reflection effect OR subtle active line glass reflection
    if (line.effect === 'mirror' || (config.activeLineReflection && isActive)) {
      const reflAlpha = line.effect === 'mirror' ? 0.24 : 0.14;
      ctx.save();
      ctx.translate(0, y + LINE_HEIGHT * 0.66);
      ctx.scale(1, -0.72);
      ctx.globalAlpha = lineAlpha * reflAlpha;
      drawTokenizedText(ctx, line.text, count, 0, 0, charWidth, theme, 0.35);
      ctx.restore();
    }

    ctx.restore();
  }

  // 5. Render Cursor (Block or VS Code Glowing Beam)
  if (lines.length > 0 && time >= lines[0].start - 0.15) {
    const blink =
      time > lastLineEnd + 0.4 ? (Math.sin(time * 6) > -0.2 ? 1 : 0.15) : 1;

    ctx.save();
    ctx.globalAlpha = blink;

    if (config.cursorStyle === 'beam') {
      const beamW = 4;
      const beamH = FONT_SIZE * 1.28;

      // Subtle motion glow trail
      const dx = targetCursorX - cam.cursorX;
      const dy = targetCursorY - cam.cursorY;
      if (Math.abs(dx) > 2 && Math.abs(dy) < 4) {
        const trailX = Math.min(cam.cursorX, targetCursorX);
        const trailW = Math.abs(dx) + beamW;
        const trailGrad = ctx.createLinearGradient(
          cam.cursorX,
          targetCursorY,
          targetCursorX + beamW,
          targetCursorY
        );
        trailGrad.addColorStop(0, 'rgba(255, 220, 230, 0)');
        trailGrad.addColorStop(1, theme.cursorGlow);
        ctx.fillStyle = trailGrad;
        ctx.fillRect(trailX, targetCursorY - beamH / 2, trailW, beamH);
      }

      // Outer neon bloom
      ctx.shadowColor = theme.cursorGlow;
      ctx.shadowBlur = 22 * config.glowIntensity;
      ctx.fillStyle = theme.cursor;
      ctx.fillRect(targetCursorX + 1, targetCursorY - beamH / 2, beamW, beamH);

      // Pure white hot center
      ctx.shadowBlur = 0;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(targetCursorX + 2, targetCursorY - beamH / 2 + 1, 2, beamH - 2);
    } else {
      const cursorW = charWidth * 0.82;
      const cursorH = FONT_SIZE * 1.18;

      const dx = targetCursorX - cam.cursorX;
      const dy = targetCursorY - cam.cursorY;
      if (Math.abs(dx) > 1.5 && Math.abs(dy) < 4) {
        const trailX = Math.min(cam.cursorX, targetCursorX);
        const trailW = Math.abs(dx) + cursorW;
        const trailGrad = ctx.createLinearGradient(
          cam.cursorX,
          targetCursorY,
          targetCursorX + cursorW,
          targetCursorY
        );
        trailGrad.addColorStop(0, 'rgba(255, 34, 58, 0)');
        trailGrad.addColorStop(1, theme.cursorGlow);
        ctx.fillStyle = trailGrad;
        ctx.fillRect(trailX, targetCursorY - cursorH / 2, trailW, cursorH);
      }

      ctx.shadowColor = theme.cursorGlow;
      ctx.shadowBlur = 26 * config.glowIntensity;
      ctx.fillStyle = theme.cursor;
      ctx.fillRect(targetCursorX + 2, targetCursorY - cursorH / 2, cursorW, cursorH);

      ctx.shadowBlur = 0;
      ctx.fillStyle = 'rgba(255, 210, 215, 0.35)';
      ctx.fillRect(
        targetCursorX + 4,
        targetCursorY - cursorH / 2 + 2,
        cursorW - 4,
        cursorH - 4
      );
    }

    ctx.restore();
  }

  // 5.5 VS Code IntelliSense Autocomplete Popup (effect === 'autocomplete')
  if (
    activeLineIdx >= 0 &&
    lines[activeLineIdx]?.effect === 'autocomplete' &&
    activeLineProgress > 0.22 &&
    activeLineProgress < 0.88
  ) {
    drawAutocompletePopup(
      ctx,
      targetCursorX - charWidth * 2,
      targetCursorY + LINE_HEIGHT * 0.58,
      activeLineProgress
    );
  }

  ctx.restore(); // End camera transform

  // 6. Cinematic Vignette Overlay
  if (config.vignette) {
    const vig = ctx.createRadialGradient(
      width / 2,
      height / 2,
      Math.min(width, height) * 0.26,
      width / 2,
      height / 2,
      Math.max(width, height) * 0.72
    );
    vig.addColorStop(0, 'rgba(0, 0, 0, 0)');
    vig.addColorStop(0.75, 'rgba(0, 0, 0, 0.34)');
    vig.addColorStop(1, 'rgba(0, 0, 0, 0.88)');
    ctx.fillStyle = vig;
    ctx.fillRect(0, 0, width, height);
  }

  ctx.restore();
}

function drawIdeChrome(
  ctx: CanvasRenderingContext2D,
  editorWidth: number,
  lineCount: number,
  activeLineIdx: number,
  fileName: string,
  charWidth: number,
  theme: ColorTheme
) {
  ctx.save();

  const leftX = -76;
  const topY = -126;

  // Tab bar background
  ctx.fillStyle = 'rgba(18, 20, 28, 0.85)';
  ctx.fillRect(leftX, topY, editorWidth, 44);
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.06)';
  ctx.lineWidth = 1;
  ctx.strokeRect(leftX, topY, editorWidth, 44);

  // Active tab
  const tabW = Math.max(230, fileName.length * 13 + 74);
  ctx.fillStyle = 'rgba(28, 32, 46, 0.95)';
  ctx.fillRect(leftX, topY, tabW, 44);
  // Active tab top accent bar
  ctx.fillStyle = theme.func;
  ctx.fillRect(leftX, topY, tabW, 2.5);

  // TS badge inside active tab
  ctx.fillStyle = '#3178c6';
  ctx.fillRect(leftX + 16, topY + 13, 20, 18);
  ctx.font = `700 11px ${FONT_FAMILY}`;
  ctx.fillStyle = '#ffffff';
  ctx.fillText('TS', leftX + 19, topY + 23);

  // Active filename
  ctx.font = `500 17px ${FONT_FAMILY}`;
  ctx.fillStyle = '#e2e8f0';
  ctx.fillText(fileName, leftX + 46, topY + 23);

  // Unsaved dot
  ctx.fillStyle = '#facc15';
  ctx.beginPath();
  ctx.arc(leftX + tabW - 22, topY + 22, 4, 0, Math.PI * 2);
  ctx.fill();

  // Inactive second tab
  ctx.font = `400 16px ${FONT_FAMILY}`;
  ctx.fillStyle = 'rgba(148, 163, 184, 0.45)';
  ctx.fillText('memories.ts', leftX + tabW + 24, topY + 23);

  // Breadcrumb bar
  const crumbY = topY + 44;
  ctx.fillStyle = 'rgba(12, 14, 20, 0.72)';
  ctx.fillRect(leftX, crumbY, editorWidth, 34);
  ctx.font = `400 15px ${FONT_FAMILY}`;
  ctx.fillStyle = 'rgba(148, 163, 184, 0.55)';
  ctx.fillText(`src  >  ${fileName}  >`, leftX + 18, crumbY + 17);
  ctx.fillStyle = theme.keyword;
  ctx.fillText('fn regret', leftX + 18 + (fileName.length + 14) * 9.2, crumbY + 17);

  // Subtle vertical indent guide lines
  const totalH = Math.max(lineCount, 6) * LINE_HEIGHT;
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.05)';
  ctx.lineWidth = 1;
  for (let indent = 1; indent <= 2; indent++) {
    const gx = indent * 2 * charWidth;
    ctx.beginPath();
    ctx.moveTo(gx, -18);
    ctx.lineTo(gx, totalH);
    ctx.stroke();
  }

  // Active line highlight band
  if (activeLineIdx >= 0) {
    const ay = activeLineIdx * LINE_HEIGHT;
    ctx.fillStyle = 'rgba(130, 160, 255, 0.065)';
    ctx.fillRect(leftX, ay - LINE_HEIGHT * 0.46, editorWidth, LINE_HEIGHT * 0.92);
    ctx.strokeStyle = 'rgba(160, 185, 255, 0.12)';
    ctx.beginPath();
    ctx.moveTo(leftX, ay - LINE_HEIGHT * 0.46);
    ctx.lineTo(leftX + editorWidth, ay - LINE_HEIGHT * 0.46);
    ctx.moveTo(leftX, ay + LINE_HEIGHT * 0.46);
    ctx.lineTo(leftX + editorWidth, ay + LINE_HEIGHT * 0.46);
    ctx.stroke();
  }

  ctx.restore();
}

function drawSquigglyUnderline(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  color: string
) {
  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = 2.2;
  ctx.shadowColor = color;
  ctx.shadowBlur = 6;
  ctx.beginPath();
  const step = 6;
  const amp = 2.6;
  for (let px = 0; px <= width; px += step) {
    const py = y + ((px / step) % 2 === 0 ? -amp : amp);
    if (px === 0) ctx.moveTo(x + px, py);
    else ctx.lineTo(x + px, py);
  }
  ctx.stroke();
  ctx.restore();
}

function drawAutocompletePopup(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  progress: number
) {
  const items = [
    { label: '"girl"', detail: 'string' },
    { label: '"yours"', detail: 'always' },
    { label: '"here"', detail: 'string' },
  ];
  const selectedIdx = progress < 0.55 ? 1 : 0;
  const boxW = 240;
  const rowH = 30;
  const boxH = items.length * rowH + 10;

  ctx.save();
  ctx.fillStyle = 'rgba(20, 22, 30, 0.95)';
  ctx.strokeStyle = 'rgba(120, 140, 180, 0.28)';
  ctx.lineWidth = 1.2;
  ctx.shadowColor = 'rgba(0, 0, 0, 0.7)';
  ctx.shadowBlur = 18;
  ctx.fillRect(x, y, boxW, boxH);
  ctx.strokeRect(x, y, boxW, boxH);
  ctx.shadowBlur = 0;

  ctx.font = `500 16px ${FONT_FAMILY}`;
  items.forEach((item, idx) => {
    const ry = y + 5 + idx * rowH;
    if (idx === selectedIdx) {
      ctx.fillStyle = 'rgba(30, 105, 195, 0.72)';
      ctx.fillRect(x + 2, ry, boxW - 4, rowH);
    }
    ctx.fillStyle = idx === selectedIdx ? '#ffffff' : '#94a3b8';
    ctx.fillText(item.label, x + 14, ry + rowH / 2);

    ctx.font = `400 13px ${FONT_FAMILY}`;
    ctx.fillStyle = idx === selectedIdx ? '#bfdbfe' : '#64748b';
    ctx.fillText(item.detail, x + boxW - 68, ry + rowH / 2);
    ctx.font = `500 16px ${FONT_FAMILY}`;
  });
  ctx.restore();
}

function drawTokenizedText(
  ctx: CanvasRenderingContext2D,
  text: string,
  visibleCount: number,
  x: number,
  y: number,
  charWidth: number,
  theme: ColorTheme,
  glowIntensity: number
) {
  const styled = tokenizeLine(text, theme);
  const limit = Math.min(visibleCount, styled.length);

  for (let i = 0; i < limit; i++) {
    const sc = styled[i];
    if (sc.char === ' ') continue;

    ctx.fillStyle = sc.color;
    if (glowIntensity > 0) {
      ctx.shadowColor = sc.color;
      ctx.shadowBlur =
        (sc.type === 'keyword' || sc.type === 'string' || sc.type === 'comment'
          ? 14
          : 9) * glowIntensity;
    } else {
      ctx.shadowBlur = 0;
    }
    ctx.fillText(sc.char, x + i * charWidth, y);
  }
  ctx.shadowBlur = 0;
}

function drawSingleColorText(
  ctx: CanvasRenderingContext2D,
  text: string,
  visibleCount: number,
  x: number,
  y: number,
  charWidth: number,
  color: string
) {
  ctx.fillStyle = color;
  ctx.shadowBlur = 0;
  for (let i = 0; i < Math.min(visibleCount, text.length); i++) {
    if (text[i] === ' ') continue;
    ctx.fillText(text[i], x + i * charWidth, y);
  }
}
