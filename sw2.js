const statusEl = document.getElementById('status'), swatches = document.getElementById('swatches');
const SVC_CTRL = '00c5af5d-1964-4e30-8f51-1956f96bd280', CHAR_ENABLE = '00c5af5d-1964-4e30-8f51-1956f96bd282';
const SVC_MAIN = 'ab7de9be-89fe-49ad-828f-118f09df7fd0', CHAR_CMD = '649d4ac9-8eb7-4e6c-af44-1ea54fe5f005';
const CHAR_RESP = 'c765a961-d9d8-4d36-a20a-5315b111836a', CHAR_INPUT = 'ab7de9be-89fe-49ad-828f-118f09df7fd2';

let cmdChar = null, stickX = 0, stickY = 0, calib = null, isR = false;
const rgbHex = (b, o) => '#' + Array.from(b.slice(o, o + 3)).map(x => x.toString(16).padStart(2, '0')).join('').toUpperCase();

window.setLed = async (m) => {
  if (cmdChar) await cmdChar.writeValueWithoutResponse(new Uint8Array([0x09,0x91,0x01,0x07,0x00,0x08,0x00,0x00,m,0,0,0,0,0,0,0]));
};

document.getElementById('connectBtn').onclick = async () => {
  try {
    swatches.innerHTML = ''; calib = null;
    const device = await navigator.bluetooth.requestDevice({ acceptAllDevices: true, optionalServices: [SVC_CTRL, SVC_MAIN] });
    isR = (device.name || '').includes('(R)');
    const server = await device.gatt.connect();
    const ctrlSvc = await server.getPrimaryService(SVC_CTRL);
    await (await ctrlSvc.getCharacteristic(CHAR_ENABLE)).writeValueWithResponse(new Uint8Array([0x01, 0x00]));

    const mainSvc = await server.getPrimaryService(SVC_MAIN);
    cmdChar = await mainSvc.getCharacteristic(CHAR_CMD);
    const respChar = await mainSvc.getCharacteristic(CHAR_RESP);
    const inputChar = await mainSvc.getCharacteristic(CHAR_INPUT);

    await respChar.startNotifications();
    respChar.addEventListener('characteristicvaluechanged', (e) => {
      const d = new Uint8Array(e.target.value.buffer);
      if (d[0] === 0x02 && d[3] === 0x04 && d.length >= 28) {
        [['Body', rgbHex(d,16)], ['Buttons', rgbHex(d,19)], ['Accent', rgbHex(d,22)]].forEach(([lbl, hex]) => {
          swatches.innerHTML += `<div style="flex:1;background:#1e293b;padding:10px;border-radius:10px;text-align:center;"><div style="height:44px;background:${hex};border-radius:6px;margin-bottom:6px;"></div><b>${lbl}</b><br><code>${hex}</code></div>`;
        });
        document.getElementById('controls').style.display = 'block';
        statusEl.textContent = 'Connected to ' + (device.name || 'Joy-Con 2') + '!';
      }
    });

    await inputChar.startNotifications();
    inputChar.addEventListener('characteristicvaluechanged', (e) => {
      const d = new Uint8Array(e.target.value.buffer);
      if (d.length < 16) return;
      const o = isR ? 13 : 10;
      const rx = d[o] | ((d[o+1] & 0x0F) << 8), ry = (d[o+1] >> 4) | (d[o+2] << 4);
      if (rx === 0 && ry === 0) return;
      if (!calib) calib = { cx: rx, cy: ry };
      stickX = Math.max(-1, Math.min(1, (rx - calib.cx) / 1350));
      stickY = Math.max(-1, Math.min(1, -(ry - calib.cy) / 1350));
    });

    await setLed(1);
    await new Promise(r => setTimeout(r, 150));
    await cmdChar.writeValueWithoutResponse(new Uint8Array([0x0c,0x91,0x01,0x02,0x00,0x04,0x00,0x00,0x27,0x00,0x00,0x00]));
    await new Promise(r => setTimeout(r, 150));
    await cmdChar.writeValueWithoutResponse(new Uint8Array([0x02,0x91,0x01,0x04,0x00,0x08,0x00,0x00,0x0C,0x7E,0x00,0x00,0x19,0x30,0x01,0x00]));
  } catch (err) { statusEl.textContent = 'Error: ' + err.message; }
};
