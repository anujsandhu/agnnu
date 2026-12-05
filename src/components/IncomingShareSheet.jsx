import { useEffect, useState } from 'react';
import { Capacitor, registerPlugin } from '@capacitor/core';
import { BottomSheet } from './ui/BottomSheet.jsx';

const IncomingShare = registerPlugin('IncomingShare');

export function IncomingShareSheet({ onChoose }) {
  const [item, setItem] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (Capacitor.getPlatform() !== 'android') return;
    const read = async () => {
      try {
        const { text = '', bytes, type } = await IncomingShare.take();
        if (!text.trim() && !bytes) return;
        const file = bytes ? new Blob([Uint8Array.from(atob(bytes), c => c.charCodeAt(0))], { type }) : null;
        const song = text.match(/https?:\/\/(?:(?:music\.|www\.|m\.)?youtube\.com|youtu\.be)\/[^\s]+/i)?.[0];
        setError('');
        setItem({ text: text.trim(), song, file });
      } catch (err) {
        setError(err.message || 'Could not open this share.');
      }
    };
    window.addEventListener('agnnu:incoming-share', read);
    void read();
    return () => window.removeEventListener('agnnu:incoming-share', read);
  }, []);

  const choose = (tab, target) => {
    onChoose(tab, { target, share: item, at: Date.now() });
    setItem(null);
  };

  return <BottomSheet open={Boolean(item || error)} title="Share to Agnnu" layer={150}
    onClose={() => { setItem(null); setError(''); }}>
    <div className="grid gap-2 p-4">
      {error && <p role="alert">{error}</p>}
      {item && <>
        <p className="line-clamp-3 break-words">{item.text || 'Shared photo'}</p>
        <button className="app-input p-3" onClick={() => choose('couple', 'chat')}>Chat</button>
        <button className="app-input p-3" onClick={() => item.file ? choose('checkin', 'daily') : choose('couple', 'reflection')}>
          {item.file ? 'Today’s photo' : 'Daily Moments answer'}
        </button>
        {item.song && <button className="app-input p-3" onClick={() => choose('couple', 'soundtrack')}>Soundtrack</button>}
      </>}
    </div>
  </BottomSheet>;
}
