import { useEffect, useState } from 'react';
import { ArrowSquareOut, ClipboardText, Pause, Play, Plus } from '@phosphor-icons/react';
import { BottomSheet } from './ui/BottomSheet.jsx';
import { UsFeatureTray } from './UsNavigation.jsx';
import Premium3DIcon from './Premium3DIcon.jsx';
import { getSafeExternalSongUrl, getYoutubeThumbnailUrl, parseYoutubeVideoId } from '../utils/youtube.js';
import './soundtrack.css';

function SongNote({ title, track, owner, emptyText, playingTrack, onPlay, formatRelative }) {
  const videoId = parseYoutubeVideoId(track?.videoId || track?.url);
  const externalUrl = getSafeExternalSongUrl(track?.url);
  const hasTrack = Boolean(videoId || externalUrl);
  const playing = Boolean(videoId && playingTrack?.owner === owner && playingTrack?.videoId === videoId);
  const trackTitle = track?.title || (videoId ? 'Shared YouTube song' : 'Shared song');
  const PlayIcon = playing ? Pause : Play;

  return (
    <article className="soundtrack-note" data-owner={owner} aria-label={title}>
      <div className="soundtrack-track">
        <div className="soundtrack-cover">
          <Premium3DIcon name="soundtrack" size={34} />
          {videoId && <img src={getYoutubeThumbnailUrl(videoId)} alt="" loading="lazy"
            onError={(event) => { event.currentTarget.hidden = true; }} key={videoId} />}
        </div>
        <div className="soundtrack-track-copy">
          <h3>{title}</h3>
          <p className="soundtrack-track-title" data-empty={!hasTrack}>{hasTrack ? trackTitle : emptyText}</p>
          {hasTrack && track?.updatedAt && <small>Shared {formatRelative(track.updatedAt)}</small>}
        </div>
        {hasTrack && (
          <div className="soundtrack-controls">
            {videoId && (
              <button type="button" className="soundtrack-play" aria-label={playing ? 'Hide player' : `Play ${trackTitle}`}
                onClick={() => onPlay(playing ? null : { owner, videoId })}>
                <PlayIcon size={20} weight="fill" aria-hidden="true" />
              </button>
            )}
            {externalUrl && (
              <a className="tray-close" href={externalUrl} target="_blank" rel="noopener noreferrer"
                aria-label={videoId ? `Open ${trackTitle} in YouTube` : `Open ${trackTitle}`}>
                <ArrowSquareOut size={18} aria-hidden="true" />
              </a>
            )}
          </div>
        )}
      </div>
      {playing && (
        <iframe className="soundtrack-player"
          src={`https://www.youtube-nocookie.com/embed/${videoId}?autoplay=1&rel=0`}
          title={trackTitle} allow="accelerometer; autoplay; encrypted-media; gyroscope; picture-in-picture"
          allowFullScreen />
      )}
    </article>
  );
}

export default function SoundtrackSheet({ sharedSong, open, onClose, ownTrack, partnerTrack, partnerName, onShare, formatRelative, haptic }) {
  const [pickerOpen, setPickerOpen] = useState(false);
  const [playingTrack, setPlayingTrack] = useState(null);
  const [urlDraft, setUrlDraft] = useState('');
  const [titleDraft, setTitleDraft] = useState('');
  const [saving, setSaving] = useState(false);
  const [pickerMessage, setPickerMessage] = useState('');
  const trackUrl = urlDraft.trim();
  const draftVideo = parseYoutubeVideoId(trackUrl);
  const shareUrl = /^https:\/\/music\.youtube\.com\//i.test(trackUrl) ? getSafeExternalSongUrl(trackUrl) : draftVideo ? `https://youtu.be/${draftVideo}`
    : /^https?:\/\//i.test(trackUrl) ? getSafeExternalSongUrl(trackUrl) : null;

  useEffect(() => {
    if (open) return;
    setPickerOpen(false);
    setPlayingTrack(null);
    setPickerMessage('');
  }, [open]);

  useEffect(() => {
    if (open && sharedSong) {
      setUrlDraft(sharedSong);
      setPickerOpen(true);
    }
  }, [open, sharedSong]);

  const pasteLink = async () => {
    try {
      const text = await navigator.clipboard?.readText();
      if (!text?.trim()) throw new Error('Clipboard is empty');
      setUrlDraft(text.trim());
      setPickerMessage('');
    } catch {
      setPickerMessage('Paste the link into the song link field.');
    }
  };

  const handleShare = async (event) => {
    event.preventDefault();
    if (saving || !trackUrl) return;
    if (!shareUrl) {
      setPickerMessage('Enter a valid song link.');
      return;
    }
    setSaving(true);
    setPickerMessage('');
    try {
      if (await onShare({ url: shareUrl, videoId: draftVideo || '', title: titleDraft.trim() })) {
        setUrlDraft('');
        setTitleDraft('');
        if (playingTrack?.owner === 'self') setPlayingTrack(null);
        setPickerOpen(false);
      }
    } catch {
      setPickerMessage('The song could not be shared. Try again.');
    } finally {
      setSaving(false);
    }
  };

  const playTrack = (track) => {
    haptic?.(8);
    setPlayingTrack(track);
  };

  return (
    <>
      <UsFeatureTray feature="soundtrack" open={open} onClose={onClose} className="soundtrack-sheet">
        <div className="soundtrack-content">
          <div className="soundtrack-notes">
            <SongNote title="Your song" owner="self" track={ownTrack} emptyText="You haven’t shared a song yet."
              formatRelative={formatRelative} playingTrack={playingTrack} onPlay={playTrack} />
            <SongNote title={`${partnerName}’s song`} owner="partner" track={partnerTrack} emptyText="Waiting for a song."
              formatRelative={formatRelative} playingTrack={playingTrack} onPlay={playTrack} />
          </div>
          <button type="button" className="soundtrack-primary" onClick={() => setPickerOpen(true)}>
            <Plus size={18} weight="bold" aria-hidden="true" /> {ownTrack ? 'Change your song' : 'Share your song'}
          </button>
        </div>
      </UsFeatureTray>

      <BottomSheet
        open={open && pickerOpen}
        title="Choose your song"
        description="Share a link with your partner."
        layer={132}
        className="song-picker-sheet"
        onClose={saving ? undefined : () => setPickerOpen(false)}
      >
        <form id="soundtrack-song-form" className="soundtrack-picker" onSubmit={handleShare}>
          <label htmlFor="soundtrack-url">Song link</label>
          <div className="song-picker-link">
            <input className="app-input" id="soundtrack-url" type="text" inputMode="url" autoComplete="off"
              value={urlDraft} placeholder="https://youtu.be/…" onChange={(event) => {
                setUrlDraft(event.target.value);
                setPickerMessage('');
              }} />
            <button type="button" className="tray-close" aria-label="Paste song link" onClick={pasteLink}>
              <ClipboardText size={19} aria-hidden="true" />
            </button>
          </div>
          <label htmlFor="soundtrack-title">Title or dedication <small>Optional</small></label>
          <input className="app-input" id="soundtrack-title" value={titleDraft} maxLength={80}
            placeholder="Name the track" onChange={(event) => setTitleDraft(event.target.value)} />
          {shareUrl && (
            <div className="song-picker-preview">
              {draftVideo
                ? <img key={draftVideo} src={getYoutubeThumbnailUrl(draftVideo)} alt="" onError={(event) => { event.currentTarget.hidden = true; }} />
                : <Premium3DIcon name="soundtrack" size={36} />}
              <span><strong>{titleDraft.trim() || 'Song preview'}</strong><small>{draftVideo ? 'YouTube' : new URL(shareUrl).hostname}</small></span>
            </div>
          )}
          {pickerMessage && <p className="song-picker-message" role="status">{pickerMessage}</p>}
          <button type="submit" className="soundtrack-primary" disabled={!trackUrl || saving}>
            {saving ? 'Sharing…' : 'Share song'}
          </button>
        </form>
      </BottomSheet>
    </>
  );
}
