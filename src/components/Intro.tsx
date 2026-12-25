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
  const ms = s.reduceMotion ? 1100 : first || run ? 5400 : 2300;

  useEffect(() => {
    localStorage.setItem(SEEN, '1');
    if (!s.reduceMotion) {
      show.current = new Show(cv.current!, { loop: false, at: first ? [0.2, 0.7, 1.1, 1.7, 2.3, 2.6, 3.1, 3.4] : [0, 0.25, 0.6] });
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
    <div className={`intro ${leaving ? 'leaving' : ''}`} style={{ '--at': first ? '1.5s' : '.35s' } as React.CSSProperties}>
      <canvas ref={cv} aria-hidden="true" />
      <div className="intro-logo" key={run}><Logo size={52} /></div>
      <div className="intro-bar">
        {!s.reduceMotion && s.introSound ? <IconBtn icon={sound ? Volume2 : VolumeX} label={t(sound ? 'mute' : 'tapSound')} onClick={toggle} /> : <span />}
        <button type="button" className="btn ghost small" onClick={onDone}>{t('skip')}</button>
      </div>
    </div>
  );
}
