import React, { useEffect, useRef, useState, useCallback } from 'react';
import {
  Play,
  Pause,
  RotateCcw,
  Plus,
  Trash2,
  Download,
  Music,
  Sparkles,
  Clock,
  FileJson,
  X,
  SlidersHorizontal,
  Maximize2,
} from 'lucide-react';
import {
  AspectRatio,
  CursorStyle,
  LineEffect,
  LyricLine,
  StudioConfig,
} from './types';
import { THEMES, getTheme } from './themes';
import { PRESETS } from './presets';
import {
  CameraState,
  createInitialCamera,
  getCanvasDimensions,
  renderFrame,
} from './renderer';

const DEFAULT_CONFIG: StudioConfig = {
  themeId: 'vscode-neon',
  aspectRatio: '9:16',
  cameraZoom: 1.95,
  cameraTilt: -3.6,
  glowIntensity: 1.2,
  showLineNumbers: true,
  vignette: true,
  autoZoomOut: true,
  totalDuration: 26,
  ideMode: true,
  ideFileName: 'inAnotherLife.ts',
  cursorStyle: 'beam',
  activeLineReflection: true,
};

function formatTime(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = (sec % 60).toFixed(1).padStart(4, '0');
  return `${String(m).padStart(2, '0')}:${s}`;
}

export default function App() {
  const [lines, setLines] = useState<LyricLine[]>(PRESETS[0].lines);
  const [config, setConfig] = useState<StudioConfig>({
    ...DEFAULT_CONFIG,
    ...PRESETS[0].config,
  });
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [audioUrl, setAudioUrl] = useState<string | null>(
    PRESETS[0].audioSrc ?? null
  );
  const [audioName, setAudioName] = useState<string | null>(
    PRESETS[0].audioName ?? null
  );
  const [isExporting, setIsExporting] = useState(false);
  const [exportProgress, setExportProgress] = useState(0);
  const [studioOpen, setStudioOpen] = useState(false);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const audioDestRef = useRef<MediaStreamAudioDestinationNode | null>(null);
  const audioSourceConnectedRef = useRef(false);

  const cameraRef = useRef<CameraState>(createInitialCamera());
  const timeRef = useRef<number>(0);
  const playingRef = useRef<boolean>(false);
  const linesRef = useRef<LyricLine[]>(lines);
  const configRef = useRef<StudioConfig>(config);

  useEffect(() => {
    linesRef.current = lines;
  }, [lines]);

  useEffect(() => {
    configRef.current = config;
  }, [config]);

  useEffect(() => {
    playingRef.current = isPlaying;
  }, [isPlaying]);

  // Main animation loop
  useEffect(() => {
    let rafId = 0;
    let lastTs = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - lastTs) / 1000);
      lastTs = now;

      if (playingRef.current) {
        const audio = audioRef.current;
        if (audio && audioUrl && !audio.paused) {
          timeRef.current = audio.currentTime;
        } else {
          timeRef.current += dt;
        }

        if (timeRef.current >= configRef.current.totalDuration) {
          timeRef.current = configRef.current.totalDuration;
          playingRef.current = false;
          setIsPlaying(false);
          if (audioRef.current) {
            audioRef.current.pause();
          }
        }
        setCurrentTime(timeRef.current);
      }

      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) {
          const { width, height } = getCanvasDimensions(configRef.current.aspectRatio);
          if (canvas.width !== width || canvas.height !== height) {
            canvas.width = width;
            canvas.height = height;
          }
          const theme = getTheme(configRef.current.themeId);
          renderFrame(
            ctx,
            width,
            height,
            timeRef.current,
            linesRef.current,
            theme,
            configRef.current,
            cameraRef.current,
            dt
          );
        }
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [audioUrl]);

  const seekTo = useCallback((t: number) => {
    const clamped = Math.max(0, Math.min(configRef.current.totalDuration, t));
    timeRef.current = clamped;
    setCurrentTime(clamped);
    cameraRef.current.initialized = false;
    if (audioRef.current && audioUrl) {
      audioRef.current.currentTime = clamped;
    }
  }, [audioUrl]);

  const togglePlay = useCallback(async () => {
    if (isExporting) return;
    if (playingRef.current) {
      playingRef.current = false;
      setIsPlaying(false);
      audioRef.current?.pause();
    } else {
      if (timeRef.current >= configRef.current.totalDuration - 0.05) {
        seekTo(0);
      }
      playingRef.current = true;
      setIsPlaying(true);
      if (audioRef.current && audioUrl) {
        audioRef.current.currentTime = timeRef.current;
        try {
          if (audioCtxRef.current?.state === 'suspended') {
            await audioCtxRef.current.resume();
          }
          await audioRef.current.play();
        } catch {
          // Audio playback blocked or not ready
        }
      }
    }
  }, [audioUrl, isExporting, seekTo]);

  const handleRestart = useCallback(() => {
    if (isExporting) return;
    seekTo(0);
    if (!playingRef.current) {
      togglePlay();
    }
  }, [isExporting, seekTo, togglePlay]);

  const handleAudioUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (audioUrl && audioUrl.startsWith('blob:')) URL.revokeObjectURL(audioUrl);
    const url = URL.createObjectURL(file);
    setAudioUrl(url);
    setAudioName(file.name);
    seekTo(0);
  };

  const handleRemoveAudio = () => {
    if (audioRef.current) audioRef.current.pause();
    if (audioUrl && audioUrl.startsWith('blob:')) URL.revokeObjectURL(audioUrl);
    setAudioUrl(null);
    setAudioName(null);
  };

  const applyPreset = (presetId: string) => {
    const p = PRESETS.find((item) => item.id === presetId);
    if (!p) return;
    if (audioRef.current) audioRef.current.pause();
    playingRef.current = false;
    setIsPlaying(false);
    setLines(p.lines.map((l) => ({ ...l })));
    setConfig((prev) => ({ ...prev, ...p.config }));
    if (p.audioSrc) {
      setAudioUrl(p.audioSrc);
      setAudioName(p.audioName ?? p.audioSrc);
    }
    seekTo(0);
  };

  const updateLine = (id: string, patch: Partial<LyricLine>) => {
    setLines((prev) => prev.map((l) => (l.id === id ? { ...l, ...patch } : l)));
  };

  const addLine = () => {
    const last = lines[lines.length - 1];
    const start = last ? Number((last.end + 0.3).toFixed(1)) : 0.2;
    const end = Number((start + 2.2).toFixed(1));
    const newLine: LyricLine = {
      id: String(Date.now()),
      text: 'console.log("new lyric");',
      start,
      end,
      effect: 'none',
    };
    setLines((prev) => [...prev, newLine]);
    if (end + 2 > config.totalDuration) {
      setConfig((c) => ({ ...c, totalDuration: Math.ceil(end + 2.5) }));
    }
  };

  const deleteLine = (id: string) => {
    setLines((prev) => prev.filter((l) => l.id !== id));
  };

  const markLineTime = (id: string, field: 'start' | 'end') => {
    const t = Number(timeRef.current.toFixed(2));
    updateLine(id, { [field]: t });
  };

  const handleExportJson = () => {
    const payload = JSON.stringify({ config, lines }, null, 2);
    const blob = new Blob([payload], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'code-lyric-project.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportJson = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        if (Array.isArray(parsed.lines)) setLines(parsed.lines);
        if (parsed.config) setConfig((prev) => ({ ...prev, ...parsed.config }));
        seekTo(0);
      } catch {
        alert('Format JSON tidak valid.');
      }
    };
    reader.readAsText(file);
  };

  const handleExportVideo = async () => {
    const canvas = canvasRef.current;
    if (!canvas || isExporting) return;

    setIsExporting(true);
    setExportProgress(0);
    playingRef.current = false;
    setIsPlaying(false);

    // Reset to start
    timeRef.current = 0;
    setCurrentTime(0);
    cameraRef.current = createInitialCamera();

    const videoStream = canvas.captureStream(60);
    const tracks: MediaStreamTrack[] = [...videoStream.getVideoTracks()];

    // Attach audio track if uploaded
    const audioEl = audioRef.current;
    if (audioEl && audioUrl) {
      try {
        if (!audioCtxRef.current) {
          const ctx = new AudioContext();
          audioCtxRef.current = ctx;
          const dest = ctx.createMediaStreamDestination();
          audioDestRef.current = dest;
          const source = ctx.createMediaElementSource(audioEl);
          source.connect(dest);
          source.connect(ctx.destination);
          audioSourceConnectedRef.current = true;
        }
        if (audioCtxRef.current.state === 'suspended') {
          await audioCtxRef.current.resume();
        }
        if (audioDestRef.current) {
          tracks.push(...audioDestRef.current.stream.getAudioTracks());
        }
      } catch (err) {
        console.warn('Could not attach audio stream:', err);
      }
    }

    const combinedStream = new MediaStream(tracks);
    const preferredMime = MediaRecorder.isTypeSupported('video/webm;codecs=vp9,opus')
      ? 'video/webm;codecs=vp9,opus'
      : MediaRecorder.isTypeSupported('video/webm;codecs=vp8,opus')
      ? 'video/webm;codecs=vp8,opus'
      : 'video/webm';

    const recorder = new MediaRecorder(combinedStream, {
      mimeType: preferredMime,
      videoBitsPerSecond: 8_000_000,
    });

    const chunks: Blob[] = [];
    recorder.ondataavailable = (ev) => {
      if (ev.data.size > 0) chunks.push(ev.data);
    };

    recorder.onstop = () => {
      const blob = new Blob(chunks, { type: 'video/webm' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `code-lyric-${Date.now()}.webm`;
      a.click();
      URL.revokeObjectURL(url);
      setIsExporting(false);
      setExportProgress(0);
    };

    recorder.start(100);
    playingRef.current = true;
    setIsPlaying(true);

    if (audioEl && audioUrl) {
      audioEl.currentTime = 0;
      audioEl.play().catch(() => {});
    }

    // Monitor until totalDuration is reached
    const monitor = window.setInterval(() => {
      const pct = Math.min(
        100,
        Math.round((timeRef.current / configRef.current.totalDuration) * 100)
      );
      setExportProgress(pct);
      if (
        !playingRef.current ||
        timeRef.current >= configRef.current.totalDuration
      ) {
        window.clearInterval(monitor);
        if (audioEl) audioEl.pause();
        if (recorder.state !== 'inactive') {
          recorder.stop();
        }
      }
    }, 100);
  };

  const audioElement = (
    <audio
      ref={audioRef}
      src={audioUrl ?? undefined}
      crossOrigin="anonymous"
      onLoadedMetadata={(e) => {
        const dur = e.currentTarget.duration;
        if (Number.isFinite(dur) && dur > 1) {
          setConfig((c) => ({ ...c, totalDuration: Math.ceil(dur) }));
        }
      }}
    />
  );

  // Default: Pure Video Showcase Mode (only the video canvas)
  if (!studioOpen) {
    const isEnded = currentTime >= config.totalDuration - 0.08;
    return (
      <div className="showcase-shell" onClick={togglePlay}>
        {audioElement}
        <canvas ref={canvasRef} className="showcase-canvas" />

        {!isPlaying && (
          <button
            className="showcase-overlay-btn"
            aria-label={isEnded ? 'Putar ulang' : 'Putar video'}
            onClick={(e) => {
              e.stopPropagation();
              if (isEnded) handleRestart();
              else togglePlay();
            }}
          >
            {isEnded ? (
              <RotateCcw size={28} />
            ) : (
              <Play size={30} style={{ marginLeft: 3 }} />
            )}
          </button>
        )}

        <button
          className="showcase-edit-fab"
          onClick={(e) => {
            e.stopPropagation();
            setStudioOpen(true);
          }}
          title="Buka Editor Studio"
        >
          <SlidersHorizontal size={13} />
          Studio
        </button>
      </div>
    );
  }

  return (
    <div className="studio-shell">
      {/* Hidden audio element for synced playback & recording */}
      {audioElement}

      {/* Topbar */}
      <header className="topbar">
        <div className="brand">
          <span className="brand-dot" />
          <span>Code Lyric Studio</span>
        </div>

        <div className="topbar-actions">
          <button
            className="btn"
            onClick={() => setStudioOpen(false)}
            title="Tampilkan hanya video (Fullscreen Showcase)"
          >
            <Maximize2 size={14} />
            Mode Video
          </button>
          {isExporting && (
            <div className="export-banner">
              <span>Merekam video... {exportProgress}%</span>
            </div>
          )}

          <select
            className="select"
            style={{ width: 230 }}
            onChange={(e) => applyPreset(e.target.value)}
            defaultValue={PRESETS[0].id}
            disabled={isExporting}
          >
            {PRESETS.map((p) => (
              <option key={p.id} value={p.id}>
                Preset: {p.name}
              </option>
            ))}
          </select>

          <button className="btn" onClick={handleExportJson} title="Simpan proyek JSON">
            <FileJson size={14} />
            Save JSON
          </button>

          <label className="btn" title="Muat proyek JSON">
            Load JSON
            <input
              type="file"
              accept=".json"
              hidden
              onChange={handleImportJson}
            />
          </label>

          <button
            className="btn btn-primary"
            onClick={handleExportVideo}
            disabled={isExporting}
          >
            <Download size={14} />
            {isExporting ? `Exporting ${exportProgress}%` : 'Export Video'}
          </button>
        </div>
      </header>

      {/* Main 3-column Studio */}
      <div className="workspace">
        {/* Left: Audio & Lyric Lines Editor */}
        <aside className="panel">
          <div className="panel-header">
            <span>Lirik & Timing</span>
            <button className="btn btn-sm" onClick={addLine}>
              <Plus size={12} /> Tambah Baris
            </button>
          </div>

          <div className="panel-scroll">
            {/* Audio uploader */}
            <div className="audio-pill">
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
                <Music size={15} color="#ff2a3c" />
                <span className="audio-name">
                  {audioName ?? 'Upload lagu (.mp3 / .wav / .mp4)'}
                </span>
              </div>
              {audioName ? (
                <button
                  className="btn btn-icon btn-sm"
                  onClick={handleRemoveAudio}
                  title="Hapus audio"
                >
                  <X size={12} />
                </button>
              ) : (
                <label className="btn btn-sm">
                  Pilih Audio
                  <input
                    type="file"
                    accept="audio/*,video/mp4,video/webm"
                    hidden
                    onChange={handleAudioUpload}
                  />
                </label>
              )}
            </div>

            {/* Lines */}
            {lines.map((line, idx) => {
              const isActive =
                currentTime >= line.start && currentTime <= line.end + 0.15;
              return (
                <div
                  key={line.id}
                  className={`line-card ${isActive ? 'active' : ''}`}
                >
                  <div className="line-card-top">
                    <span className="line-num">
                      {String(idx + 1).padStart(2, '0')}
                    </span>
                    <input
                      className="input input-mono"
                      value={line.text}
                      placeholder='if ("I love you") {'
                      onChange={(e) =>
                        updateLine(line.id, { text: e.target.value })
                      }
                    />
                    <button
                      className="btn btn-icon btn-sm"
                      onClick={() => deleteLine(line.id)}
                      title="Hapus baris"
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>

                  <div className="line-card-meta">
                    <div className="mini-field">
                      <span>Mulai</span>
                      <input
                        type="number"
                        step="0.1"
                        className="input"
                        value={line.start}
                        onChange={(e) =>
                          updateLine(line.id, {
                            start: parseFloat(e.target.value) || 0,
                          })
                        }
                      />
                    </div>

                    <div className="mini-field">
                      <span>Selesai</span>
                      <input
                        type="number"
                        step="0.1"
                        className="input"
                        value={line.end}
                        onChange={(e) =>
                          updateLine(line.id, {
                            end: parseFloat(e.target.value) || 0,
                          })
                        }
                      />
                    </div>

                    <select
                      className="select"
                      style={{ padding: '4px 6px', fontSize: 11 }}
                      value={line.effect}
                      onChange={(e) =>
                        updateLine(line.id, {
                          effect: e.target.value as LineEffect,
                        })
                      }
                      title="Efek khusus baris ini"
                    >
                      <option value="none">Efek: Normal</option>
                      <option value="error">Efek: VS Error (~~~)</option>
                      <option value="autocomplete">Efek: Autocomplete</option>
                      <option value="mirror">Efek: Mirror</option>
                      <option value="echo">Efek: 3D Echo</option>
                      <option value="glitch">Efek: Glitch</option>
                    </select>

                    <button
                      className="btn btn-icon btn-sm"
                      onClick={() => markLineTime(line.id, 'start')}
                      title="Set waktu Mulai ke posisi playhead saat ini"
                    >
                      <Clock size={12} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </aside>

        {/* Center: Live Canvas Stage & Transport */}
        <main className="stage-area">
          <div className="canvas-frame">
            <canvas ref={canvasRef} />
          </div>

          <div className="transport">
            <input
              type="range"
              min={0}
              max={config.totalDuration}
              step={0.02}
              value={currentTime}
              disabled={isExporting}
              onChange={(e) => seekTo(parseFloat(e.target.value))}
            />

            <div className="transport-row">
              <div className="transport-buttons">
                <button
                  className="btn btn-primary"
                  onClick={togglePlay}
                  disabled={isExporting}
                >
                  {isPlaying ? <Pause size={14} /> : <Play size={14} />}
                  {isPlaying ? 'Pause' : 'Play'}
                </button>
                <button
                  className="btn"
                  onClick={handleRestart}
                  disabled={isExporting}
                >
                  <RotateCcw size={14} />
                  Ulangi
                </button>
              </div>

              <span className="timecode">
                {formatTime(currentTime)} / {formatTime(config.totalDuration)}
              </span>
            </div>
          </div>
        </main>

        {/* Right: Visual, Theme & Camera Controls */}
        <aside className="panel panel-right">
          <div className="panel-header">
            <span>Visual & Kamera 3D</span>
            <Sparkles size={13} />
          </div>

          <div className="panel-scroll">
            {/* Theme */}
            <div className="control-group">
              <div className="control-label">
                <span>Tema Warna</span>
              </div>
              <div className="theme-grid">
                {THEMES.map((t) => (
                  <button
                    key={t.id}
                    className={`theme-chip ${
                      config.themeId === t.id ? 'selected' : ''
                    }`}
                    onClick={() => setConfig((c) => ({ ...c, themeId: t.id }))}
                  >
                    <span
                      className="theme-swatch"
                      style={{
                        background: t.cursor,
                        boxShadow: `0 0 8px ${t.cursorGlow}`,
                      }}
                    />
                    <span>{t.name.split(' ')[0]}</span>
                  </button>
                ))}
              </div>
            </div>

            {/* Aspect Ratio */}
            <div className="control-group">
              <div className="control-label">
                <span>Rasio Video</span>
              </div>
              <div className="aspect-grid">
                {(['9:16', '16:9', '1:1'] as AspectRatio[]).map((ar) => (
                  <button
                    key={ar}
                    className={`btn btn-sm ${
                      config.aspectRatio === ar ? 'btn-primary' : ''
                    }`}
                    onClick={() =>
                      setConfig((c) => ({ ...c, aspectRatio: ar }))
                    }
                  >
                    {ar}
                  </button>
                ))}
              </div>
            </div>

            {/* Sliders */}
            <div className="control-group">
              <div className="control-label">
                <span>Zoom Kamera</span>
                <strong>{config.cameraZoom.toFixed(2)}x</strong>
              </div>
              <input
                type="range"
                min={1.1}
                max={3.0}
                step={0.05}
                value={config.cameraZoom}
                onChange={(e) =>
                  setConfig((c) => ({
                    ...c,
                    cameraZoom: parseFloat(e.target.value),
                  }))
                }
              />
            </div>

            <div className="control-group">
              <div className="control-label">
                <span>Kemiringan 3D (Tilt)</span>
                <strong>{config.cameraTilt.toFixed(1)}°</strong>
              </div>
              <input
                type="range"
                min={-10}
                max={10}
                step={0.2}
                value={config.cameraTilt}
                onChange={(e) =>
                  setConfig((c) => ({
                    ...c,
                    cameraTilt: parseFloat(e.target.value),
                  }))
                }
              />
            </div>

            <div className="control-group">
              <div className="control-label">
                <span>Intensitas Glow</span>
                <strong>{Math.round(config.glowIntensity * 100)}%</strong>
              </div>
              <input
                type="range"
                min={0}
                max={2}
                step={0.05}
                value={config.glowIntensity}
                onChange={(e) =>
                  setConfig((c) => ({
                    ...c,
                    glowIntensity: parseFloat(e.target.value),
                  }))
                }
              />
            </div>

            <div className="control-group">
              <div className="control-label">
                <span>Durasi Total</span>
                <strong>{config.totalDuration}s</strong>
              </div>
              <input
                type="range"
                min={5}
                max={180}
                step={1}
                value={config.totalDuration}
                onChange={(e) =>
                  setConfig((c) => ({
                    ...c,
                    totalDuration: parseInt(e.target.value, 10),
                  }))
                }
              />
            </div>

            {/* Toggles */}
            <div
              className="control-group"
              style={{ borderTop: '1px solid #262630', paddingTop: 10 }}
            >
              <label className="toggle-row">
                <span>Mode VS Code IDE (Tab & Bar)</span>
                <input
                  type="checkbox"
                  checked={config.ideMode}
                  onChange={(e) =>
                    setConfig((c) => ({ ...c, ideMode: e.target.checked }))
                  }
                />
              </label>

              {config.ideMode && (
                <div className="control-group" style={{ marginBottom: 4 }}>
                  <div className="control-label">
                    <span>Nama File Tab</span>
                  </div>
                  <input
                    className="input input-mono"
                    value={config.ideFileName}
                    onChange={(e) =>
                      setConfig((c) => ({ ...c, ideFileName: e.target.value }))
                    }
                  />
                </div>
              )}

              <div className="control-group" style={{ marginBottom: 4 }}>
                <div className="control-label">
                  <span>Bentuk Kursor</span>
                </div>
                <div className="theme-grid">
                  {(['beam', 'block'] as CursorStyle[]).map((style) => (
                    <button
                      key={style}
                      className={`btn btn-sm ${
                        config.cursorStyle === style ? 'btn-primary' : ''
                      }`}
                      onClick={() =>
                        setConfig((c) => ({ ...c, cursorStyle: style }))
                      }
                    >
                      {style === 'beam' ? 'Beam ( | )' : 'Block ( █ )'}
                    </button>
                  ))}
                </div>
              </div>

              <label className="toggle-row">
                <span>Pantulan Baris Aktif</span>
                <input
                  type="checkbox"
                  checked={config.activeLineReflection}
                  onChange={(e) =>
                    setConfig((c) => ({
                      ...c,
                      activeLineReflection: e.target.checked,
                    }))
                  }
                />
              </label>

              <label className="toggle-row">
                <span>Nomor Baris (01, 02...)</span>
                <input
                  type="checkbox"
                  checked={config.showLineNumbers}
                  onChange={(e) =>
                    setConfig((c) => ({
                      ...c,
                      showLineNumbers: e.target.checked,
                    }))
                  }
                />
              </label>

              <label className="toggle-row">
                <span>Vignette Sinematik</span>
                <input
                  type="checkbox"
                  checked={config.vignette}
                  onChange={(e) =>
                    setConfig((c) => ({ ...c, vignette: e.target.checked }))
                  }
                />
              </label>

              <label className="toggle-row">
                <span>Auto Zoom-Out di Akhir</span>
                <input
                  type="checkbox"
                  checked={config.autoZoomOut}
                  onChange={(e) =>
                    setConfig((c) => ({
                      ...c,
                      autoZoomOut: e.target.checked,
                    }))
                  }
                />
              </label>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
