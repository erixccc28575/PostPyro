import { createRoot } from 'react-dom/client';
import './styles';
import { App } from './App';
import { isNative } from './lib/config';
import { back, route } from './lib/router';

if (isNative) void import('@capacitor/app').then(({ App: Native }) => Native.addListener('backButton', () => {
  const d = [...document.querySelectorAll('dialog[open]')].at(-1);
  if (d) d.dispatchEvent(new Event('cancel', { cancelable: true })); // Android back closes the open sheet first
  else if (route.get() === '/') void Native.exitApp(); else back();
}));
createRoot(document.getElementById('root')!).render(<App />);
