import { useEffect, useMemo, useRef, useState } from 'react';
import {
  MusicNote,
  Pause,
  Play,
  Plus,
  Repeat,
  SkipBack,
  SkipForward,
  SpeakerHigh,
  SpeakerSlash,
  Trash
} from '@phosphor-icons/react';
import { StudyHeadphones3D } from './Icons3D.jsx';
import { CardArtwork } from './ui/CardArtwork.jsx';
import { getYoutubeThumbnailUrl, parseYoutubeVideoId } from '../utils/youtube.js';

function formatSecs(sec = 0) {
  const s = Math.max(0, Math.floor(Number(sec) || 0));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const rem = s % 60;
  if (hrs > 0) return `${hrs}:${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
  return `${mins}:${String(rem).padStart(2, '0')}`;
}

/**
 * Audio-only YouTube study music controller.
 * Keeps the YouTube iframe offscreen (1x1 hidden) with zero visible video
 * while providing Play/Pause, Next/Prev, Seek, Loop, Volume, and custom playlist tracks.
 */
export default function StudyMusicPlayer({
  tracks = [],
  onAddTrack,
  onDeleteTrack,
  isOnline = true,
  haptic
}) {
  const iframeRef = useRef(null);
  const [activeIndex, setActiveIndex] = useState(0);
  const [activated, setActivated] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [loopOne, setLoopOne] = useState(true);
  const [muted, setMuted] = useState(false);
  const [volume, setVolume] = useState(80);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [songInput, setSongInput] = useState('');
  const [titleInput, setTitleInput] = useState('');
  const [showAddForm, setShowAddForm] = useState(false);
  const [urlError, setUrlError] = useState('');

  const safeIndex = tracks.length > 0 ? Math.min(activeIndex, tracks.length - 1) : 0;
  const currentTrack = tracks[safeIndex] || null;

  const postCommand = (func, args = []) => {
    const win = iframeRef.current?.contentWindow;
    if (!win) return;
    try {
      win.postMessage(JSON.stringify({ event: 'command', func, args }), '*');
    } catch {
      // Ignore cross-origin transient error
    }
  };

  const embedSrc = useMemo(() => {
    if (!activated || !currentTrack?.videoId) return '';
    const params = new URLSearchParams({
      enablejsapi: '1',
      autoplay: '1',
      playsinline: '1',
      controls: '0',
      modestbranding: '1',
      rel: '0',
      fs: '0',
      disablekb: '1',
      iv_load_policy: '3'
    });
    if (loopOne) {
      params.set('loop', '1');
      params.set('playlist', currentTrack.videoId);
    }
    return `https://www.youtube.com/embed/${currentTrack.videoId}?${params.toString()}`;
  }, [activated, currentTrack?.videoId, loopOne]);

  useEffect(() => {
    const onMessage = (e) => {
      if (!e?.origin || !String(e.origin).includes('youtube')) return;
      let data = e.data;
      if (typeof data === 'string') {
        try {
          data = JSON.parse(data);
        } catch {
          return;
        }
      }
      if (!data || typeof data !== 'object') return;
      if (data.event === 'infoDelivery' && data.info) {
        if (typeof data.info.currentTime === 'number') {
          setCurrentTime(data.info.currentTime);
        }
        if (typeof data.info.duration === 'number' && data.info.duration > 0) {
          setDuration(data.info.duration);
        }
        if (typeof data.info.playerState === 'number') {
          if (data.info.playerState === 1) setPlaying(true);
          else if (data.info.playerState === 2) setPlaying(false);
          else if (data.info.playerState === 0) {
            if (loopOne) {
              postCommand('seekTo', [0, true]);
              postCommand('playVideo');
            } else if (tracks.length > 1) {
              setActiveIndex((idx) => (idx + 1) % tracks.length);
            } else {
              setPlaying(false);
            }
          }
        }
      }
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [loopOne, tracks.length]);

  const handleTogglePlay = () => {
    haptic?.(8);
    if (!currentTrack) return;
    if (!activated) {
      setActivated(true);
      setPlaying(true);
      return;
    }
    if (playing) {
      postCommand('pauseVideo');
      setPlaying(false);
    } else {
      postCommand('playVideo');
      setPlaying(true);
    }
  };

  const handleSelectTrack = (idx) => {
    haptic?.(6);
    setActiveIndex(idx);
    setCurrentTime(0);
    setDuration(0);
    setActivated(true);
    setPlaying(true);
  };

  const handlePrev = () => {
    if (tracks.length === 0) return;
    handleSelectTrack((safeIndex - 1 + tracks.length) % tracks.length);
  };

  const handleNext = () => {
    if (tracks.length === 0) return;
    handleSelectTrack((safeIndex + 1) % tracks.length);
  };

  const handleSeek = (val) => {
    const nextSec = Number(val) || 0;
    setCurrentTime(nextSec);
    if (activated) {
      postCommand('seekTo', [nextSec, true]);
    }
  };

  const handleVolumeChange = (val) => {
    const nextVol = Math.max(0, Math.min(100, Number(val) || 0));
    setVolume(nextVol);
    if (nextVol > 0 && muted) {
      setMuted(false);
      postCommand('unMute');
    }
    postCommand('setVolume', [nextVol]);
  };

  const handleToggleMute = () => {
    haptic?.(5);
    const next = !muted;
    setMuted(next);
    postCommand(next ? 'mute' : 'unMute');
  };

  const handleAddCustomTrack = (e) => {
    e.preventDefault();
    const vid = parseYoutubeVideoId(songInput);
    if (!vid) {
      setUrlError('Paste a valid YouTube song link or 11-character video ID.');
      return;
    }
    setUrlError('');
    haptic?.(8);
    const title = titleInput.trim() || 'Custom YouTube Study Song';
    onAddTrack?.({
      id: `trk-${Date.now()}`,
      title,
      artist: 'Custom YouTube Audio',
      videoId: vid,
      custom: true
    });
    setSongInput('');
    setTitleInput('');
    setShowAddForm(false);
    setActiveIndex(tracks.length);
    setActivated(true);
    setPlaying(true);
  };

  return (
    <div className="app-card-strong relative overflow-hidden p-4 sm:p-5">
      <CardArtwork src="/us-cards/whisper.webp" opacity={0.16} />
      <div className="relative z-10">
      {/* Hidden 1x1 YouTube Audio Engine (never displays video UI) */}
      {activated && embedSrc && (
        <iframe
          ref={iframeRef}
          key={`${currentTrack?.videoId}-${loopOne ? 'loop' : 'seq'}`}
          src={embedSrc}
          title="Study music audio player"
          allow="autoplay; encrypted-media"
          onLoad={() => {
            try {
              iframeRef.current?.contentWindow?.postMessage(
                JSON.stringify({ event: 'listening', id: 1, channel: 'widget' }),
                '*'
              );
              iframeRef.current?.contentWindow?.postMessage(
                JSON.stringify({ event: 'command', func: 'setVolume', args: [muted ? 0 : volume] }),
                '*'
              );
            } catch {
              // Ignore
            }
          }}
          className="pointer-events-none fixed -left-[9999px] top-0 h-px w-px opacity-[0.001]"
          aria-hidden="true"
          tabIndex={-1}
        />
      )}

      <div className="mb-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-3">
          <StudyHeadphones3D className="h-10 w-10 shrink-0" active={playing} />
          <div>
            <div className="text-[10px] font-semibold uppercase tracking-wider text-[var(--accent)]">
              Audio-only study player
            </div>
            <h3 className="m-0 text-[15px] font-semibold text-[var(--text-primary)]">
              YouTube Study Music
            </h3>
          </div>
        </div>

        <button
          type="button"
          onClick={() => {
            haptic?.(6);
            setShowAddForm((v) => !v);
            setUrlError('');
          }}
          className="inline-flex items-center gap-1 rounded-full border border-[var(--border-subtle)] bg-[var(--surface-well)] px-2.5 py-1 text-[11px] font-semibold text-[var(--accent)] cursor-pointer active:scale-95"
        >
          <Plus className="h-3.5 w-3.5" weight="bold" />
          <span>Add YouTube</span>
        </button>
      </div>

      {showAddForm && (
        <form onSubmit={handleAddCustomTrack} className="app-well mb-3 space-y-2 p-3">
          <input
            type="text"
            value={songInput}
            onChange={(e) => setSongInput(e.target.value)}
            placeholder="Paste YouTube link (youtu.be/... or youtube.com/watch?v=…)"
            className="app-input h-9.5 w-full px-3 text-[12px] focus:outline-none select-text"
          />
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={titleInput}
              onChange={(e) => setTitleInput(e.target.value)}
              placeholder="Song title (optional)"
              className="app-input h-9.5 min-w-0 flex-1 px-3 text-[12px] focus:outline-none select-text"
            />
            <button
              type="submit"
              className="h-9.5 shrink-0 rounded-xl bg-[var(--accent)] px-3.5 text-[12px] font-semibold text-[var(--accent-ink)] cursor-pointer active:scale-95"
            >
              Add song
            </button>
          </div>
          {urlError && <p className="m-0 text-[11px] text-[var(--status-danger)]">{urlError}</p>}
        </form>
      )}

      {/* Now Playing Audio Controller Card */}
      {currentTrack && (
        <div className="app-well p-3.5">
          <div className="flex items-center gap-3">
            <div className="relative h-12 w-12 shrink-0 overflow-hidden rounded-xl border border-[var(--border-subtle)] bg-[var(--surface-card)]">
              <img
                src={getYoutubeThumbnailUrl(currentTrack.videoId)}
                alt={currentTrack.title}
                className="h-full w-full object-cover"
              />
              {playing && (
                <div className="absolute inset-0 flex items-end justify-center gap-0.5 bg-black/45 p-1.5">
                  <span className="h-2.5 w-1 animate-pulse rounded-full bg-[var(--accent)]" />
                  <span className="h-4 w-1 animate-bounce rounded-full bg-[var(--accent)]" />
                  <span className="h-3 w-1 animate-pulse rounded-full bg-[var(--accent)]" />
                </div>
              )}
            </div>

            <div className="min-w-0 flex-1">
              <div className="truncate text-[13.5px] font-semibold text-[var(--text-primary)]">
                {currentTrack.title}
              </div>
              <div className="truncate text-[11px] text-[var(--text-muted)]">
                {currentTrack.artist} · {isOnline ? (playing ? 'Playing audio' : 'Ready (video hidden)') : 'Requires internet to stream'}
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                haptic?.(6);
                setLoopOne((v) => !v);
              }}
              title={loopOne ? 'Loop current track ON' : 'Loop current track OFF'}
              aria-label="Toggle loop"
              className={`inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border cursor-pointer ${
                loopOne
                  ? 'border-[var(--accent)] bg-[var(--accent-tint)] text-[var(--accent)]'
                  : 'border-[var(--border-subtle)] bg-[var(--surface-card)] text-[var(--text-muted)]'
              }`}
            >
              <Repeat className="h-3.5 w-3.5" weight="bold" />
            </button>
          </div>

          {/* Seek Bar */}
          <div className="mt-3">
            <input
              type="range"
              min={0}
              max={Math.max(1, Math.floor(duration || 100))}
              value={Math.min(Math.floor(currentTime), Math.floor(duration || 100))}
              onChange={(e) => handleSeek(e.target.value)}
              aria-label="Seek study song"
              className="h-1.5 w-full cursor-pointer accent-[var(--accent)]"
            />
            <div className="font-mono-num mt-0.5 flex justify-between text-[10px] text-[var(--text-muted)]">
              <span>{formatSecs(currentTime)}</span>
              <span>{duration > 0 ? formatSecs(duration) : 'Audio stream'}</span>
            </div>
          </div>

          {/* Playback Controls + Volume */}
          <div className="mt-2.5 flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handlePrev}
                aria-label="Previous study track"
                className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-[var(--border-subtle)] bg-[var(--surface-card)] text-[var(--text-primary)] active:scale-95 cursor-pointer"
              >
                <SkipBack className="h-4 w-4" weight="fill" />
              </button>

              <button
                type="button"
                onClick={handleTogglePlay}
                disabled={!isOnline}
                aria-label={playing ? 'Pause study music' : 'Play study music'}
                className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-[var(--accent)] text-[var(--accent-ink)] shadow-sm active:scale-95 cursor-pointer disabled:opacity-45"
              >
                {playing ? <Pause className="h-4.5 w-4.5" weight="fill" /> : <Play className="h-4.5 w-4.5" weight="fill" />}
              </button>

              <button
                type="button"
                onClick={handleNext}
                aria-label="Next study track"
                className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-[var(--border-subtle)] bg-[var(--surface-card)] text-[var(--text-primary)] active:scale-95 cursor-pointer"
              >
                <SkipForward className="h-4 w-4" weight="fill" />
              </button>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleToggleMute}
                aria-label={muted ? 'Unmute' : 'Mute'}
                className="inline-flex h-8 w-8 items-center justify-center rounded-full text-[var(--text-muted)] cursor-pointer"
              >
                {muted || volume === 0 ? <SpeakerSlash className="h-4 w-4" /> : <SpeakerHigh className="h-4 w-4" />}
              </button>
              <input
                type="range"
                min={0}
                max={100}
                value={muted ? 0 : volume}
                onChange={(e) => handleVolumeChange(e.target.value)}
                aria-label="Study music volume"
                className="h-1.5 w-20 cursor-pointer accent-[var(--accent)]"
              />
            </div>
          </div>
        </div>
      )}

      {/* Track Queue Pills */}
      <div className="no-scrollbar mt-2.5 flex items-center gap-1.5 overflow-x-auto pb-0.5">
        {tracks.map((track, idx) => {
          const active = idx === safeIndex;
          return (
            <div
              key={track.id}
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium ${
                active
                  ? 'border-[var(--accent)] bg-[var(--accent-tint)] text-[var(--accent)]'
                  : 'border-[var(--border-subtle)] bg-[var(--surface-well)] text-[var(--text-primary)]'
              }`}
            >
              <button
                type="button"
                onClick={() => handleSelectTrack(idx)}
                className="inline-flex items-center gap-1 cursor-pointer"
              >
                <MusicNote className="h-3 w-3 shrink-0" weight="fill" />
                <span className="max-w-[140px] truncate">{track.title}</span>
              </button>
              {track.custom && tracks.length > 1 && (
                <button
                  type="button"
                  onClick={() => onDeleteTrack?.(track.id)}
                  aria-label="Remove song"
                  className="text-[var(--text-muted)] hover:text-[var(--status-danger)] cursor-pointer"
                >
                  <Trash className="h-3 w-3" />
                </button>
              )}
            </div>
          );
        })}
      </div>
      </div>
    </div>
  );
}
