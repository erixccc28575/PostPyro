import type { AudioCodec, VideoCodec } from 'mediabunny';
import type { Key } from './i18n';

export const MAX_VIDEO = 50 * 1024 * 1024;
/** `video/*` alone hides some of these in the Windows file dialog. */
export const VIDEO_ACCEPT = 'video/*,.mp4,.m4v,.mov,.webm,.mkv,.ts,.mts,.m2ts,.3gp';
const AUDIO = /\.(mp3|wav|flac|aac|m4a|ogg|oga|opus|wma|aiff?|amr|midi?)$/i;
export const isAudio = (f: File) => f.type.startsWith('audio/') || AUDIO.test(f.name);
export const isVideo = (f: File) => f.type.startsWith('video/') || /\.(mp4|m4v|mov|webm|mkv|ts|m[2t]ts|3gp|ogv|avi|wmv|flv|mpe?g|vob)$/i.test(f.name);

export class VideoError extends Error { constructor(public key: Key) { super(key); } }

/**
 * Returns a file that plays in every supported browser and fits the upload limit.
 * Ready files pass through; anything else is repacked or converted on this device.
 */
export async function prepareVideo(file: File, onProgress: (f: number) => void, signal: AbortSignal): Promise<File> {
  const mb = await import('mediabunny');
  const input = new mb.Input({ source: new mb.BlobSource(file), formats: mb.ALL_FORMATS });
  try {
    const small = file.size <= MAX_VIDEO, web = /\.(mp4|m4v|mov|webm)$/i.test(file.name) || /^video\/(mp4|quicktime|webm)$/.test(file.type);
    if (!(await input.canRead())) throw new VideoError(web ? 'badFile' : 'badFormat');
    const track = await input.getPrimaryVideoTrack();
    if (!track) throw new VideoError('notVideo');
    const from = await track.getCodec(), common = from === 'avc' || from === 'vp8' || from === 'vp9';
    if (small && web && common) return file;

    const repack = small && common; // only the container has to change
    if (!repack && !(await track.canDecode())) {
      if (small && web) return file; // leave the final word to the browser's own player
      throw new VideoError('badFormat');
    }
    const w = await track.getDisplayWidth(), h = await track.getDisplayHeight(), seconds = Math.max(0.1, await input.computeDuration());
    const room = (MAX_VIDEO * 0.9 * 8) / seconds - 128_000;
    if (!repack && room < 500_000) throw new VideoError('tooLong');
    const k = Math.min(1, (room > 3e6 ? 1920 : room > 1.2e6 ? 1280 : 854) / Math.max(w, h)), even = (n: number) => Math.max(2, Math.round((n * k) / 2) * 2);
    const size = { width: even(w), height: even(h) }, bitrate = Math.round(Math.min(room, Math.max(1e6, size.width * size.height * 2.9)));
    const codec: VideoCodec | null = repack ? from : await mb.getFirstEncodableVideoCodec(['avc', 'vp9', 'vp8'], size);
    if (!codec) throw new VideoError('badFormat');
    const mp4 = codec === 'avc', target = new mb.BufferTarget();
    const sound = await input.getPrimaryAudioTrack(), has = sound && (await sound.getCodec()), fits: AudioCodec[] = mp4 ? ['aac'] : ['opus', 'vorbis'];
    const audio = has && fits.includes(has) ? {} : { codec: (await mb.getFirstEncodableAudioCodec(mp4 ? ['aac', 'opus'] : ['opus'])) ?? undefined, bitrate: 128_000 };
    const job = await mb.Conversion.init({
      input, tracks: 'primary', showWarnings: false,
      output: new mb.Output({ format: mp4 ? new mb.Mp4OutputFormat({ fastStart: 'in-memory' }) : new mb.WebMOutputFormat(), target }),
      video: repack ? {} : { ...size, fit: 'contain', codec, bitrate, forceTranscode: true, allowTransformationMetadata: false }, audio, tags: {},
    });
    if (!job.isValid || !job.utilizedTracks.some(t => t.type === 'video')) throw new VideoError('badFormat');
    job.onProgress = onProgress;
    const stop = () => void job.cancel(); signal.addEventListener('abort', stop, { once: true });
    if (signal.aborted) stop();
    try { await job.execute(); } finally { signal.removeEventListener('abort', stop); }
    if (!target.buffer || target.buffer.byteLength > MAX_VIDEO) throw new VideoError('tooLong');
    return new File([target.buffer], mp4 ? 'video.mp4' : 'video.webm', { type: mp4 ? 'video/mp4' : 'video/webm' });
  } finally { input.dispose(); }
}
