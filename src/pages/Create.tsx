import { useEffect, useRef, useState } from 'react';
import { Film, Image as ImageIcon, Images, X } from 'lucide-react';
import { CATEGORIES, fail, me, publish, readImage, readVideo, type Draft } from '../lib/api';
import { useT, type Key } from '../lib/i18n';
import { toast } from '../lib/toast';
import { go } from '../lib/router';
import { IconBtn, Spinner } from '../components/ui';
import { reloadHome } from './Home';

const MAX_VIDEO = 50 * 1024 * 1024;
export function Create() {
  const t = useT(), input = useRef<HTMLInputElement>(null), [d, setD] = useState<Draft | null>(null), [urls, setUrls] = useState<string[]>([]), [err, setErr] = useState<Key | null>(null);
  const [caption, setCaption] = useState(''), [cat, setCat] = useState('show'), [reading, setReading] = useState(false), [prog, setProg] = useState<number | null>(null);
  useEffect(() => { const u = !d ? [] : d.kind === 'video' ? [URL.createObjectURL(d.file)] : d.photos.map(p => URL.createObjectURL(p.blob)); setUrls(u); return () => u.forEach(x => URL.revokeObjectURL(x)); }, [d]);
  const pick = (accept: string, multiple: boolean) => { const i = input.current!; i.accept = accept; i.multiple = multiple; i.value = ''; i.click(); };
  const chosen = async (files: File[]) => {
    if (!files.length) return; setErr(null); setReading(true);
    try {
      const vid = files.find(f => f.type.startsWith('video/') || /\.(mp4|mov|m4v|webm)$/i.test(f.name));
      if (vid) {
        if (vid.size > MAX_VIDEO) return setErr('tooBig');
        const v = await readVideo(vid); setD({ kind: 'video', file: vid, ...v });
      } else {
        const photos = []; for (const f of files.slice(0, 10)) photos.push(await readImage(f)); setD({ kind: 'photo', photos });
      }
    } catch (e) { console.error(e); setErr('badFile'); } finally { setReading(false); }
  };
  const send = async () => {
    if (!d || prog !== null) return; setProg(0.03);
    try { const id = await publish(d, caption.trim(), cat, setProg); toast(t('published')); reloadHome.set(n => n + 1); go('/post/' + id, true); }
    catch (e) { fail(e); setProg(null); }
  };
  return (
    <div className="page scroll"><header className="pagebar"><h1>{t('create')}</h1></header>
      <input ref={input} type="file" hidden data-testid="file" onChange={e => void chosen([...(e.target.files ?? [])])} />
      {err && <p className="error pad" role="alert">{t(err)}</p>}
      {reading ? <Spinner /> : !d ? <div className="picks">
        <button type="button" onClick={() => pick('video/mp4,video/quicktime,video/webm', false)}><Film size={30} /><span><strong>{t('uploadVideo')}</strong><small>{t('videoHint')}</small></span></button>
        <button type="button" onClick={() => pick('image/*', false)}><ImageIcon size={30} /><span><strong>{t('uploadPhoto')}</strong><small>{t('photoHint')}</small></span></button>
        <button type="button" onClick={() => pick('image/*', true)}><Images size={30} /><span><strong>{t('uploadPhotos')}</strong><small>{t('photosHint')}</small></span></button>
        <p className="muted">{t('createRules')}</p></div> :
        <form className="draft" onSubmit={e => { e.preventDefault(); void send(); }}>
          <div className="draft-media">
            {d.kind === 'video' ? urls[0] && <video src={urls[0]} controls playsInline muted /> : <div className={'draft-photos n' + Math.min(urls.length, 2)}>{urls.map((u, i) => <span key={u}><img src={u} alt="" />{urls.length > 1 && prog === null && <IconBtn icon={X} size={16} label={t('delete')} onClick={() => setD({ kind: 'photo', photos: d.photos.filter((_, k) => k !== i) })} />}</span>)}</div>}
            <button type="button" className="btn ghost small" disabled={prog !== null} onClick={() => setD(null)}>{t('changeMedia')}</button>
          </div>
          <div className="draft-form">
            <label className="field"><span>{t('caption')}</span><textarea value={caption} onChange={e => setCaption(e.target.value)} maxLength={1000} rows={5} placeholder={t('captionHint')} /></label>
            <fieldset className="chips"><legend>{t('category')}</legend>{CATEGORIES.map(c => <label key={c}><input type="radio" name="cat" checked={cat === c} onChange={() => setCat(c)} /><span>{t(`c_${c}` as Key)}</span></label>)}</fieldset>
            <button type="submit" className="btn solid big" disabled={prog !== null || !me.get()}>{prog === null ? t('publish') : t('publishing')}</button>
            {prog !== null && <progress value={prog} max={1} aria-label={t('publishing')} />}
          </div>
        </form>}
    </div>
  );
}
