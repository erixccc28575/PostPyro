import { useEffect, useRef, useState } from 'react';
import { Volume2, VolumeX } from 'lucide-react';
import { Show } from '../lib/fireworks';
import { setSetting, useSettings } from '../lib/settings';
import { useT } from '../lib/i18n';
import { IconBtn, Logo } from './ui';

const SEEN = 'postpyro-intro-seen';
export function Intro({ onDone }: { onDone: () => void }) {
  const t = useT(), s = useSettings(), cv = useRef<HTMLCanvasElement>(null), show = useRef<Show | null>(null);
  const [first] = useState(() => !localStorage.getItem(SEEN)), [sound, setSound] = useState(false), [leaving, setLeaving] = useState(false), [run, setRun] = useState(0);
  const calm = s.reduceMotion, ms = !s.fireworks ? 2200 : first || run ? 6800 : 5200;

  useEffect(() => {
    localStorage.setItem(SEEN, '1');
    if (s.fireworks) {
      show.current = new Show(cv.current!, { loop: false, at: calm ? [0.1, 1.1, 2.1, 3.1] : first ? [0.2, 0.8, 1.4, 2, 2.6, 3.2, 3.8, 4.2, 4.6] : [0.1, 0.6, 1.1, 1.8, 2.4, 3] });
      show.current.start();
    }
    return () => show.current?.stop();
  }, []); // eslint-disable-line
  useEffect(() => {
    const a = setTimeout(() => setLeaving(true), ms), b = setTimeout(onDone, ms + 450);
    return () => { clearTimeout(a); clearTimeout(b); };
  }, [run]); // eslint-disable-line

  const toggle = () => {
    if (sound) { setSetting('introSound', false); show.current?.stop(); onDone(); return; }
    setSetting('introSound', true); setSound(true); show.current?.enableSound(); show.current?.start(); setRun(r => r + 1); // replay so the sound matches the picture
  };
  return (
    <div className={`intro ${leaving ? 'leaving' : ''}`} style={{ '--at': first ? '1.6s' : '.9s' } as React.CSSProperties}>
      <canvas ref={cv} aria-hidden="true" />
      <div className="intro-logo" key={run}><Logo size={52} /></div>
      <div className="intro-bar">
        {s.fireworks && s.introSound ? <IconBtn icon={sound ? Volume2 : VolumeX} label={t(sound ? 'mute' : 'tapSound')} onClick={toggle} /> : <span />}
        <button type="button" className="btn ghost small" onClick={onDone}>{t('skip')}</button>
      </div>
    </div>
  );
}
