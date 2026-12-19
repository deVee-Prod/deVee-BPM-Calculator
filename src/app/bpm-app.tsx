'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Hand,
  Loader2,
  RefreshCw,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { UnicornFrame } from './components/UnicornFrame';

type SegmentKey = 'full' | 'first30' | 'middle' | 'last30';

const SEGMENTS: { key: SegmentKey; label: string; short: string }[] = [
  { key: 'full', label: 'Full Track', short: 'Full' },
  { key: 'first30', label: 'First 30s', short: 'Intro' },
  { key: 'middle', label: 'Middle', short: 'Mid' },
  { key: 'last30', label: 'Last 30s', short: 'Outro' },
];

function computeDelayTimes(bpm: number) {
  const quarter = 60000 / bpm;
  return [
    { label: '1/2 Note', ms: quarter * 2 },
    { label: '1/4 Note', ms: quarter },
    { label: '1/8 Note', ms: quarter / 2 },
    { label: '1/16 Note', ms: quarter / 4 },
    { label: '1/8 Dotted', ms: (quarter / 2) * 1.5 },
    { label: '1/8 Triplet', ms: quarter / 3 },
  ];
}

export default function BPMCalculator() {
  const [fileName, setFileName] = useState<string | null>(null);
  const [audioBuffer, setAudioBuffer] = useState<AudioBuffer | null>(null);
  const [segment, setSegment] = useState<SegmentKey>('full');
  const [bpm, setBpm] = useState<number | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  // Tap Tempo state
  const tapsRef = useRef<number[]>([]);
  const [tapFlash, setTapFlash] = useState(false);

  // Web Audio Metronome click state
  const [metroOn, setMetroOn] = useState(false);
  const [metroBeat, setMetroBeat] = useState(0);
  const metroCtxRef = useRef<AudioContext | null>(null);
  const metroTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const stopMetronome = useCallback(() => {
    if (metroTimerRef.current) {
      clearInterval(metroTimerRef.current);
      metroTimerRef.current = null;
    }
    setMetroOn(false);
  }, []);

  const playClick = useCallback((accent: boolean) => {
    if (!metroCtxRef.current) {
      const AC =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      metroCtxRef.current = new AC();
    }
    const ctx = metroCtxRef.current;
    if (ctx.state === 'suspended') void ctx.resume();
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(accent ? 1320 : 880, now);
    gain.gain.setValueAtTime(accent ? 0.24 : 0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.05);
  }, []);

  useEffect(() => {
    if (!metroOn || !bpm) {
      if (metroTimerRef.current) clearInterval(metroTimerRef.current);
      return;
    }
    let beatIdx = 0;
    const intervalMs = Math.max(200, Math.round(60000 / bpm));
    playClick(true);
    setMetroBeat(0);
    metroTimerRef.current = setInterval(() => {
      beatIdx = (beatIdx + 1) % 4;
      setMetroBeat(beatIdx);
      playClick(beatIdx === 0);
    }, intervalMs);

    return () => {
      if (metroTimerRef.current) clearInterval(metroTimerRef.current);
    };
  }, [metroOn, bpm, playClick]);

  useEffect(() => {
    return () => {
      stopMetronome();
      metroCtxRef.current?.close().catch(() => {});
    };
  }, [stopMetronome]);

  const runAnalysis = useCallback(
    async (decoded: AudioBuffer, seg: SegmentKey) => {
      setIsAnalyzing(true);
      setErrorMsg(null);
      try {
        let startSec = 0;
        let endSec = decoded.duration;
        if (seg === 'first30') {
          endSec = Math.min(30, decoded.duration);
        } else if (seg === 'last30') {
          startSec = Math.max(0, decoded.duration - 30);
        } else if (seg === 'middle') {
          const mid = decoded.duration / 2;
          startSec = Math.max(0, mid - 15);
          endSec = Math.min(decoded.duration, mid + 15);
        }

        const segDur = Math.max(1, endSec - startSec);
        const sampleRate = 16000;
        const offlineCtx = new OfflineAudioContext(
          1,
          Math.ceil(segDur * sampleRate),
          sampleRate
        );
        const src = offlineCtx.createBufferSource();
        src.buffer = decoded;
        src.connect(offlineCtx.destination);
        src.start(0, startSec, segDur);
        const resampled = await offlineCtx.startRendering();

        const { analyze } = await import('web-audio-beat-detector');
        const detected = await analyze(resampled);

        let normalized = detected;
        while (normalized < 68) normalized *= 2;
        while (normalized > 168) normalized /= 2;

        setBpm(Math.round(normalized * 10) / 10);
      } catch (err) {
        console.error(err);
        setErrorMsg('Could not detect steady tempo — try another segment or use Tap Tempo.');
      } finally {
        setIsAnalyzing(false);
      }
    },
    []
  );

  const handleFile = useCallback(
    async (file: File) => {
      stopMetronome();
      setErrorMsg(null);
      setIsAnalyzing(true);
      setFileName(file.name);
      try {
        const AC =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext })
            .webkitAudioContext;
        const ctx = new AC();
        const arrayBuf = await file.arrayBuffer();
        const decoded = await ctx.decodeAudioData(arrayBuf.slice(0));
        await ctx.close();
        setAudioBuffer(decoded);
        await runAnalysis(decoded, segment);
      } catch (err) {
        console.error(err);
        setErrorMsg('Could not decode audio file. Try MP3, WAV, M4A, or OGG.');
        setIsAnalyzing(false);
      }
    },
    [runAnalysis, segment, stopMetronome]
  );

  const handleSegmentChange = (nextSeg: SegmentKey) => {
    setSegment(nextSeg);
    if (audioBuffer) {
      void runAnalysis(audioBuffer, nextSeg);
    }
  };

  const handleTap = useCallback(() => {
    const now = performance.now();
    const list = tapsRef.current;
    if (list.length > 0 && now - list[list.length - 1] > 2200) {
      tapsRef.current = [now];
    } else {
      list.push(now);
      if (list.length > 10) list.shift();
    }
    setTapFlash(true);
    setTimeout(() => setTapFlash(false), 110);

    if (tapsRef.current.length >= 2) {
      const diffs: number[] = [];
      for (let i = 1; i < tapsRef.current.length; i++) {
        diffs.push(tapsRef.current[i] - tapsRef.current[i - 1]);
      }
      const avgMs = diffs.reduce((a, b) => a + b, 0) / diffs.length;
      const calc = Math.round((60000 / avgMs) * 10) / 10;
      if (calc >= 35 && calc <= 260) {
        setBpm(calc);
        if (!fileName) setFileName('Tap Tempo');
      }
    }
  }, [fileName]);

  const copyValue = (key: string, text: string) => {
    navigator.clipboard
      ?.writeText(text)
      .then(() => {
        setCopiedKey(key);
        setTimeout(() => setCopiedKey(null), 1500);
      })
      .catch(() => {});
  };

  const isActive = bpm !== null || isAnalyzing;
  const displayBpm = bpm ? (Number.isInteger(bpm) ? bpm.toString() : bpm.toFixed(1)) : '--';
  const delayRows = bpm ? computeDelayTimes(bpm) : [];

  return (
    <div
      className="relative z-10 min-h-[100dvh] bg-black text-[#f4f4f6] flex flex-col"
      dir="ltr"
    >
      <input
        ref={fileInputRef}
        type="file"
        accept=".wav,.mp3,.aac,.m4a,.ogg,.flac,audio/*"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void handleFile(f);
          e.target.value = '';
        }}
        className="hidden"
        aria-label="Upload audio track"
      />

      <section
        aria-label="BPM Calculator Studio"
        className="h-[100dvh] min-h-[600px] w-full flex flex-col pt-[72px] px-3 pb-3 sm:px-5 sm:pb-5"
      >
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDraggingFile(true);
          }}
          onDragLeave={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget as Node)) {
              setIsDraggingFile(false);
            }
          }}
          onDrop={(e) => {
            e.preventDefault();
            setIsDraggingFile(false);
            const f = e.dataTransfer.files?.[0];
            if (f) void handleFile(f);
          }}
          className="relative flex-1 w-full rounded-[6px] bg-[#040407] overflow-hidden flex flex-col"
        >
          <UnicornFrame
            mode={isActive ? 'editor' : 'hero'}
            isDraggingFile={isDraggingFile}
          />

          {!isActive ? (
            /* ─────────────── UPLOAD / TAP HERO STATE ─────────────── */
            <div className="relative z-10 flex-1 flex flex-col items-center justify-center text-center px-6 sm:px-10">
              <div className="px-2.5 py-1 rounded-[4px] bg-[#040407]/80 border border-white/[0.11] text-[10px] sm:text-[11px] text-white/60 tracking-wide mb-5">
                <span className="text-pink-400 mr-1.5">•</span>
                Auto-BPM · Tap Tempo · DAW Delay Chart
              </div>

              <h1 className="text-[32px] sm:text-[52px] md:text-[58px] font-medium tracking-[-0.035em] leading-[1.05] text-white max-w-[680px]">
                <span className="hidden sm:inline">
                  Exact Song BPM
                  <br />
                  in One{' '}
                  <span className="font-editorial font-normal text-[58px] md:text-[66px] tracking-normal text-pink-50">
                    Drop
                  </span>
                </span>
                <span className="sm:hidden">
                  Exact BPM in
                  <br />
                  One{' '}
                  <span className="font-editorial font-normal text-[38px] tracking-normal text-pink-50">
                    Drop
                  </span>
                </span>
              </h1>

              <p className="mt-3.5 text-[12px] sm:text-[14px] text-white/45 max-w-[440px] leading-relaxed">
                Detect tempo automatically from any track, tap out beats live, and copy exact delay &amp; reverb ms times — instant in browser.
              </p>

              <div className="mt-7 flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="px-6 py-2.5 rounded-[5px] bg-[#ec4899] hover:bg-[#f472b6] active:bg-[#db2777] text-white text-[13px] font-medium tracking-[-0.01em] transition-colors cursor-pointer"
                >
                  Upload audio
                </button>
                <button
                  type="button"
                  onClick={handleTap}
                  className={`px-4 py-2.5 rounded-[5px] border text-[13px] font-medium transition-colors cursor-pointer flex items-center gap-1.5 ${
                    tapFlash
                      ? 'bg-pink-500/25 border-pink-400 text-pink-100'
                      : 'bg-[#0b0b0f]/90 hover:bg-white/[0.08] border-white/[0.12] text-white/80'
                  }`}
                >
                  <Hand className="w-3.5 h-3.5 text-pink-400" />
                  Tap Tempo
                </button>
              </div>

              <p className="mt-4 font-mono text-[10px] tracking-[0.14em] uppercase text-white/30">
                {isDraggingFile
                  ? 'Drop audio file to detect BPM'
                  : 'MP3 · WAV · M4A · FLAC · OGG — or tap tempo'}
              </p>

              {errorMsg && (
                <div className="mt-4 px-3 py-1.5 rounded-[4px] bg-red-500/10 border border-red-500/30 text-[11px] text-red-300">
                  {errorMsg}
                </div>
              )}
            </div>
          ) : isAnalyzing ? (
            <div className="relative z-10 flex-1 flex flex-col items-center justify-center text-center px-6">
              <Loader2 className="w-7 h-7 text-pink-400 animate-spin mb-4" />
              <div className="font-mono text-[11px] uppercase tracking-[0.2em] text-pink-200">
                Detecting Tempo…
              </div>
              {fileName && (
                <p className="mt-2 font-mono text-[10px] text-white/40 truncate max-w-xs">
                  {fileName}
                </p>
              )}
            </div>
          ) : (
            /* ─────────────── ACTIVE BPM STUDIO ─────────────── */
            <div className="relative z-10 flex flex-col flex-1 justify-between px-5 py-6 md:px-12 md:py-8 min-h-0 gap-3">
              {/* Top Utility Bar */}
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="px-2 py-1 rounded-[4px] bg-[#0b0b0f]/90 border border-white/[0.1] font-mono text-[10px] text-white/75 truncate max-w-[140px] sm:max-w-[240px]">
                    {fileName || 'Tempo Session'}
                  </span>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="px-2.5 py-1 rounded-[4px] bg-[#0b0b0f]/90 hover:bg-white/[0.09] border border-white/[0.1] text-[10px] sm:text-[11px] text-white/65 hover:text-white cursor-pointer flex items-center gap-1 whitespace-nowrap"
                  >
                    <RefreshCw className="w-3 h-3" />
                    <span className="hidden sm:inline">Upload</span>
                  </button>
                </div>

                <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setMetroOn((m) => !m)}
                    className={`px-2.5 py-1.5 rounded-[4px] border font-mono text-[10px] sm:text-[11px] transition-colors cursor-pointer flex items-center gap-1.5 whitespace-nowrap ${
                      metroOn
                        ? 'bg-pink-500/20 border-pink-400/50 text-pink-200'
                        : 'bg-[#0b0b0f]/90 border-white/[0.1] text-white/65 hover:text-white'
                    }`}
                  >
                    {metroOn ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
                    <span className="hidden sm:inline">{metroOn ? 'Click On' : 'Metronome'}</span>
                    <span className="sm:hidden">Click</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => bpm && copyValue('bpm', `${displayBpm} BPM`)}
                    className="px-3 sm:px-4 py-1.5 rounded-[5px] bg-[#ec4899] hover:bg-[#f472b6] text-white text-[11px] sm:text-[12px] font-medium cursor-pointer flex items-center gap-1.5 whitespace-nowrap"
                  >
                    {copiedKey === 'bpm' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    {copiedKey === 'bpm' ? 'Copied' : 'Copy BPM'}
                  </button>
                </div>
              </div>

              {/* Center Stage: Big BPM Readout + Half/Double + DAW Delay/Reverb Table */}
              <div className="flex-1 flex flex-col items-center justify-center min-h-0 max-w-2xl w-full mx-auto gap-4 sm:gap-6">
                <div className="flex flex-col items-center text-center">
                  {/* Metronome visual beat dots */}
                  <div className="flex items-center gap-1.5 mb-3">
                    {[0, 1, 2, 3].map((dot) => (
                      <span
                        key={dot}
                        className={`w-2 h-2 rounded-[2px] transition-colors ${
                          metroOn && metroBeat === dot
                            ? 'bg-[#ec4899]'
                            : 'bg-white/15'
                        }`}
                      />
                    ))}
                  </div>

                  <div className="flex items-baseline gap-2.5">
                    <span className="font-mono text-[64px] sm:text-[84px] font-semibold tracking-[-0.04em] leading-none text-white">
                      {displayBpm}
                    </span>
                    <span className="font-mono text-[16px] sm:text-[20px] text-pink-400 uppercase tracking-widest">
                      BPM
                    </span>
                  </div>

                  {/* Half / Double / Tap Row */}
                  <div className="mt-4 flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => bpm && setBpm(Math.max(40, Math.round((bpm / 2) * 10) / 10))}
                      className="px-3 py-1 rounded-[4px] bg-[#0b0b0f]/90 hover:bg-white/[0.09] border border-white/[0.1] font-mono text-[11px] text-white/75 cursor-pointer"
                    >
                      ÷2 Half ({bpm ? (bpm / 2).toFixed(0) : '—'})
                    </button>
                    <button
                      type="button"
                      onClick={() => bpm && setBpm(Math.min(260, Math.round(bpm * 2 * 10) / 10))}
                      className="px-3 py-1 rounded-[4px] bg-[#0b0b0f]/90 hover:bg-white/[0.09] border border-white/[0.1] font-mono text-[11px] text-white/75 cursor-pointer"
                    >
                      ×2 Double ({bpm ? (bpm * 2).toFixed(0) : '—'})
                    </button>
                    <button
                      type="button"
                      onClick={handleTap}
                      className={`px-3 py-1 rounded-[4px] border font-mono text-[11px] transition-colors cursor-pointer ${
                        tapFlash
                          ? 'bg-pink-500/30 border-pink-400 text-white'
                          : 'bg-pink-500/15 border-pink-400/35 text-pink-200 hover:bg-pink-500/25'
                      }`}
                    >
                      Tap
                    </button>
                  </div>
                </div>

                {/* Producer DAW Delay & Reverb Pre-Delay Time Table */}
                <div className="w-full rounded-[6px] bg-[#0b0b0f]/90 border border-white/[0.1] p-3.5 sm:p-4">
                  <div className="flex items-center justify-between mb-2.5">
                    <span className="font-mono text-[9px] uppercase tracking-[0.16em] text-white/40">
                      DAW Delay &amp; Reverb Pre-Delay Times · Click to copy
                    </span>
                    <span className="font-mono text-[9px] text-pink-400/80">ms</span>
                  </div>
                  <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5">
                    {delayRows.map((row) => {
                      const msText = `${row.ms.toFixed(1)} ms`;
                      return (
                        <button
                          key={row.label}
                          type="button"
                          onClick={() => copyValue(row.label, msText)}
                          className="p-2 rounded-[4px] bg-white/[0.03] hover:bg-pink-500/15 border border-white/[0.08] hover:border-pink-400/40 text-left transition-colors cursor-pointer"
                        >
                          <div className="font-mono text-[9px] text-white/45 truncate">
                            {row.label}
                          </div>
                          <div className="mt-1 font-mono text-[12px] font-semibold text-white">
                            {copiedKey === row.label ? 'Copied' : `${Math.round(row.ms)}ms`}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              {/* Bottom Segment Selector Dock */}
              <div className="w-full max-w-2xl mx-auto rounded-[6px] bg-[#0b0b0f]/95 border border-white/[0.11] p-2 flex items-center justify-between gap-2">
                <span className="hidden sm:inline font-mono text-[10px] uppercase tracking-wider text-white/40 pl-2">
                  Analyze Segment
                </span>
                <div className="grid grid-cols-4 gap-1 flex-1 sm:flex-initial">
                  {SEGMENTS.map((s) => (
                    <button
                      key={s.key}
                      type="button"
                      disabled={!audioBuffer}
                      onClick={() => handleSegmentChange(s.key)}
                      className={`px-2.5 py-1.5 rounded-[4px] font-mono text-[10px] transition-colors cursor-pointer disabled:opacity-35 ${
                        segment === s.key
                          ? 'bg-pink-500/20 text-pink-200 border border-pink-400/40'
                          : 'text-white/45 hover:text-white border border-transparent'
                      }`}
                    >
                      <span className="hidden sm:inline">{s.label}</span>
                      <span className="sm:hidden">{s.short}</span>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Discreet Below-the-Fold SEO Strip */}
      <footer className="w-full bg-black border-t border-white/[0.07] px-6 py-14 sm:px-10">
        <div className="max-w-5xl mx-auto space-y-10">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <div className="p-5 rounded-[6px] bg-[#060609] border border-white/[0.08]">
              <div className="font-mono text-[10px] uppercase tracking-[0.16em] text-pink-400/90 mb-2">
                01 · Instant Tempo Detection
              </div>
              <h2 className="text-[15px] font-medium text-white mb-1.5">
                Auto-BPM + Half/Double Time
              </h2>
              <p className="text-[12px] text-white/45 leading-relaxed">
                Analyze full tracks or specific 30-second sections in seconds, switch cleanly between half-time and double-time, and verify with the built-in metronome.
              </p>
            </div>
            <div className="p-5 rounded-[6px] bg-[#060609] border border-white/[0.08]">
              <div className="font-mono text-[10px] uppercase tracking-[0.16em] text-pink-400/90 mb-2">
                02 · Producer Delay Chart
              </div>
              <h2 className="text-[15px] font-medium text-white mb-1.5">
                Synced Milliseconds for DAWs
              </h2>
              <p className="text-[12px] text-white/45 leading-relaxed">
                Auto-calculates exact 1/4, 1/8, 1/16, dotted, and triplet millisecond values for vocal delays, reverb pre-delay, and sidechain release times.
              </p>
            </div>
            <div className="p-5 rounded-[6px] bg-[#060609] border border-white/[0.08]">
              <div className="font-mono text-[10px] uppercase tracking-[0.16em] text-pink-400/90 mb-2">
                03 · Private In-Browser
              </div>
              <h2 className="text-[15px] font-medium text-white mb-1.5">
                Zero Server Uploads
              </h2>
              <p className="text-[12px] text-white/45 leading-relaxed">
                Audio analysis runs 100% locally via Web Audio API so unreleased beats and demos never leave your computer or phone.
              </p>
            </div>
          </div>

          <div className="pt-6 border-t border-white/[0.07] flex flex-col sm:flex-row items-center justify-between gap-3 text-[11px] text-white/35">
            <span>BPM Calculator — Free Tempo, Tap BPM &amp; Delay Utility by deVee Studio</span>
            <a
              href="https://www.devee-music.com"
              target="_blank"
              rel="noopener noreferrer"
              className="font-mono text-[10px] uppercase tracking-[0.14em] text-white/50 hover:text-pink-400 transition-colors"
            >
              More Free Tools at devee-music.com →
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
