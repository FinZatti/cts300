// Fa funzionare index.html dentro l'app iPhone senza modificarla: ricrea le funzioni
// del browser che la pagina usa (Web Bluetooth, schermo acceso, condivisione, salvataggio)
// appoggiandosi ai plugin nativi.

export function createBluetooth(BleClient) {
  let ready = null;
  const init = () => (ready ??= BleClient.initialize().catch(e => { ready = null; throw e; }));

  class Characteristic extends EventTarget {
    constructor(id, service, info) {
      super();
      Object.assign(this, { id, service, uuid: info.uuid, properties: info.properties, value: null });
    }
    async startNotifications() {
      await BleClient.startNotifications(this.id, this.service, this.uuid, value => {
        this.value = value;
        this.dispatchEvent(new Event('characteristicvaluechanged'));
      });
      return this;
    }
    writeValueWithResponse(data) { return BleClient.write(this.id, this.service, this.uuid, view(data)); }
    writeValueWithoutResponse(data) { return BleClient.writeWithoutResponse(this.id, this.service, this.uuid, view(data)); }
    writeValue(data) { return this.properties.write ? this.writeValueWithResponse(data) : this.writeValueWithoutResponse(data); }
  }
  const view = d => new DataView(d.buffer, d.byteOffset, d.byteLength);
  const same = (a, b) => a.toLowerCase() === b.toLowerCase();

  class Device extends EventTarget {
    constructor({ deviceId, name }) {
      super();
      this.id = deviceId; this.name = name;
      const device = this;
      this.gatt = {
        connected: false,
        async connect() {
          await BleClient.connect(deviceId, () => device.lost());
          this.connected = true;
          return this;
        },
        disconnect() {
          BleClient.disconnect(deviceId).catch(() => {});
          device.lost();
        },
        async getPrimaryService(uuid) {
          const service = (await BleClient.getServices(deviceId)).find(s => same(s.uuid, uuid));
          if (!service) throw new Error('Il dispositivo scelto non è un CTS-300 compatibile.');
          return {
            async getCharacteristic(charUuid) {
              const info = service.characteristics.find(c => same(c.uuid, charUuid));
              if (!info) throw new Error('Il dispositivo scelto non è un CTS-300 compatibile.');
              return new Characteristic(deviceId, service.uuid, info);
            },
          };
        },
      };
    }
    lost() {
      if (!this.gatt.connected) return;   // una sola notifica per disconnessione
      this.gatt.connected = false;
      this.dispatchEvent(new Event('gattserverdisconnected'));
    }
  }

  return {
    async requestDevice(options) {
      await init();
      const prefix = options.filters?.find(f => f.namePrefix)?.namePrefix;
      try {
        return new Device(await BleClient.requestDevice({ ...(prefix && { namePrefix: prefix }), optionalServices: options.optionalServices }));
      } catch (e) {
        if (/cancel|no device/i.test(e.message || '')) throw new DOMException('Nessun dispositivo scelto', 'NotFoundError');
        throw e;
      }
    },
  };
}

export function createWakeLock(KeepAwake) {
  return {
    async request() {
      await KeepAwake.keepAwake();
      return { release: () => KeepAwake.allowSleep() };
    },
  };
}

export function createShare(Filesystem, Share) {
  return async ({ files }) => {
    const [file] = files;
    // file.text() eliminerebbe il BOM che serve a Excel: si passa dai byte.
    const bytes = new Uint8Array(await file.arrayBuffer());
    let binary = '';
    for (const b of bytes) binary += String.fromCharCode(b);
    const { uri } = await Filesystem.writeFile({ path: file.name, data: btoa(binary), directory: 'CACHE' });
    try { await Share.share({ files: [uri] }); }
    catch (e) {
      if (/cancel/i.test(e.message || '')) throw new DOMException('Annullato', 'AbortError');
      throw e;
    }
  };
}

// iOS può svuotare localStorage quando manca spazio: ogni salvataggio va anche nell'archivio
// nativo, e all'avvio si recupera da lì ciò che manca.
export async function mirrorStorage(Preferences, storage, prefix) {
  const { keys } = await Preferences.keys();
  for (const key of keys.filter(k => k.startsWith(prefix))) {
    if (storage.getItem(key) === null) {
      const { value } = await Preferences.get({ key });
      if (value !== null) storage.setItem(key, value);
    }
  }
  const original = Storage.prototype.setItem;
  Storage.prototype.setItem = function (key, value) {
    if (this === storage && key.startsWith(prefix)) {
      Preferences.set({ key, value: String(value) }).catch(e => console.error('Copia nativa non riuscita', e));
    }
    original.call(this, key, value);
  };
}
