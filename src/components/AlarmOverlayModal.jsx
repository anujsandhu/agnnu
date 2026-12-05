import { AnimatePresence, motion } from 'framer-motion';
import { Alarm, CheckCircle, SpeakerHigh, StopCircle, Vibrate } from '@phosphor-icons/react';
import AvatarChip from './AvatarChip.jsx';

const MODE_LABELS = {
  both: { label: 'Vibrate & Ring', Icon: Alarm },
  vibrate: { label: 'Vibrate only', Icon: Vibrate },
  ring: { label: 'Ring only', Icon: SpeakerHigh }
};

export default function AlarmOverlayModal({
  alarm,
  senderProfile,
  onStop,
  onAcknowledge
}) {
  const meta = MODE_LABELS[alarm?.mode] || MODE_LABELS.both;
  const ModeIcon = meta.Icon;
  const senderName = senderProfile?.displayName || alarm?.fromName || 'Your partner';

  return (
    <AnimatePresence>
      {alarm && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-black/88 p-6 text-white"
        >
          <motion.div
            animate={{ scale: [1, 1.025, 1] }}
            transition={{ repeat: Infinity, duration: 1.5, ease: 'easeInOut' }}
            data-notification-id={alarm.id}
            className="w-full max-w-sm rounded-3xl border border-[#D98A99]/35 bg-[linear-gradient(160deg,#27151D_0%,#140B0F_100%)] p-6 text-center shadow-[0_24px_60px_rgba(10,4,7,0.72)]"
          >
            <div className="mb-4 flex flex-col items-center">
              <div className="relative mb-3">
                <motion.span
                  animate={{ scale: [1, 1.35], opacity: [0.55, 0] }}
                  transition={{ repeat: Infinity, duration: 1.4, ease: 'easeOut' }}
                  className="absolute inset-0 rounded-full bg-[#D98A99]"
                />
                <AvatarChip
                  src={senderProfile?.avatarUrl}
                  name={senderName}
                  size="h-20 w-20 relative z-10"
                  textSize="text-[28px]"
                  isPartner={alarm.from === 'anvesha'}
                />
              </div>

              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/12 px-3 py-1 text-[11px] font-semibold text-[#F6ECEF]">
                <ModeIcon className="h-3.5 w-3.5 text-[#D98A99]" weight="fill" />
                <span>{senderName} · {meta.label}</span>
              </span>
            </div>

            <p className="font-editorial m-0 mb-6 text-[23px] font-medium italic leading-snug text-[#F6F1EE] select-text">
              “{alarm.message || 'Check your phone now!'}”
            </p>

            <div className="space-y-2.5">
              <button
                type="button"
                onClick={onStop}
                className="flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-[#F6F1EE] text-[14px] font-bold text-[#180D11] shadow-lg active:scale-[0.97] cursor-pointer"
              >
                <StopCircle className="h-5 w-5" weight="fill" />
                <span>Stop alarm</span>
              </button>

              <button
                type="button"
                onClick={onAcknowledge}
                className="flex h-11 w-full items-center justify-center gap-1.5 rounded-2xl border border-white/20 bg-white/10 text-[12.5px] font-semibold text-[#F6F1EE] active:scale-[0.98] cursor-pointer"
              >
                <CheckCircle className="h-4 w-4 text-[#D98A99]" weight="fill" />
                <span>Stop &amp; reply “Coming ✓”</span>
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
