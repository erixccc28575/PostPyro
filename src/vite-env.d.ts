/// <reference types="vite/client" />
declare const __APP_VERSION__: string;
interface Window { postpyro?: { onUpdate(cb: (v: string) => void): void; install(): void } }
