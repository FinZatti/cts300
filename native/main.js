import { BleClient } from '@capacitor-community/bluetooth-le';
import { KeepAwake } from '@capacitor-community/keep-awake';
import { Filesystem } from '@capacitor/filesystem';
import { Preferences } from '@capacitor/preferences';
import { Share } from '@capacitor/share';
import { createBluetooth, createShare, createWakeLock, mirrorStorage } from './adapter.js';

const define = (name, value) => Object.defineProperty(navigator, name, { configurable: true, value });
define('bluetooth', createBluetooth(BleClient));
define('wakeLock', createWakeLock(KeepAwake));
define('canShare', () => true);
define('share', createShare(Filesystem, Share));

try { await mirrorStorage(Preferences, localStorage, 'cts300.'); }
catch (e) { console.error('Archivio nativo non disponibile', e); }

// La pagina parte solo ora, quando i dati sono già stati recuperati.
const script = document.createElement('script');
script.src = 'app.js';
document.body.append(script);
