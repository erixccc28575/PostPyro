import { useEffect, useRef } from 'react';
import { Show } from '../lib/fireworks';
import { useSettings } from '../lib/settings';

/** Silent show behind the page. Fewer, slower bursts when motion is reduced. */
export function Fireworks({ gap = 0.9 }: { gap?: number }) {
  const cv = useRef<HTMLCanvasElement>(null), { fireworks, reduceMotion } = useSettings(), pause = reduceMotion ? 3 : gap;
  useEffect(() => { if (!fireworks) return; const s = new Show(cv.current!, { loop: true, maxY: 0.28, gap: pause }); s.start(); return () => s.stop(); }, [fireworks, pause]);
  return fireworks ? <canvas ref={cv} className="fw" aria-hidden="true" /> : null;
}
