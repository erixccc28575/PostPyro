// The publishable key is public by design; row level security protects the data.
export const SUPABASE_URL: string = import.meta.env.VITE_SUPABASE_URL || 'https://ssozwidlntwyjydcwzkd.supabase.co';
export const SUPABASE_KEY: string = import.meta.env.VITE_SUPABASE_KEY || 'sb_publishable_u0wljTaU8lEgkIjR8hxSkA_I-WvOMpW';
export const REPO = 'erixccc28575/PostPyro';
/** Public address of the web version; used for shared links and password reset in the installed apps. */
export const WEB_URL = 'https://erixccc28575.github.io/PostPyro/';
export const isElectron = navigator.userAgent.includes('Electron');
export const isNative = 'Capacitor' in window && !!(window as unknown as { Capacitor: { isNativePlatform(): boolean } }).Capacitor.isNativePlatform();
export const publicUrl = () => (isElectron || isNative ? WEB_URL : location.origin + location.pathname);
