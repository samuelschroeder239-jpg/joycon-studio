const statusEl = document.getElementById('status');
let device = null, pktNum = 0, stickX = 0, stickY = 0, calib = null, useTilt = false, waveTimer = null;
const rgbHex = (d, o) => '#' + [d[o], d[o+1], d[o+2]].map(x => x.toString(16).padStart(2, '0')).join('').toUpperCase();
const hexBytes = (h) => [parseInt(h.slice(1,3), 16), parseInt(h.slice(3,5), 16), parseInt(h.slice(5,7), 16)];

async function sendSubcmd(subcmd, payload, rumble = [0x00, 0x01, 0x40, 0x40, 0x00, 0x01, 0x40, 0x40]) {
  if (!device) return;
  const buf = new Uint8Array(48);
  buf[0] = (pktNum++) & 0x0F;
  buf.set(rumble, 1);
  buf[9] = subcmd; buf.set(payload, 10);
  await device.sendReport(0x01, buf);
}

// Secret Blue Home Button Ring (Subcommand 0x38)
window.setHomeLed = async (mode) => {
  if (mode === 'off') return sendSubcmd(0x38, [0x00, 0x00, 0x00]);
  if (mode === 'solid') return sendSubcmd(0x38, [0x01, 0xF0, 0x00]);
  if (mode === 'pulse') return sendSubcmd(0x38, [0x44, 0xF0, 0xF0, 0xF8, 0x80]);
  if (mode === 'strobe') return sendSubcmd(0x38, [0x11, 0xF0, 0xF0, 0xF2, 0x20]);
};

// HD Rumble Music Notes (Report 0x10)
function encodeFreq(hz) {
  const f = Math.round(32 * Math.log2(hz / 10));
  const hf = (f - 0x60) * 4;
  return [hf & 0xFF, 0x98 + ((hf >> 8) & 0xFF), 0x40, 0x40];
}

async function playTone(hz, ms) {
  if (!device) return;
  const r = encodeFreq(hz);
  const buf = new Uint8Array(9);
  buf[0] = (pktNum++) & 0x0F;
  buf.set([...r, ...r], 1);
  await device.sendReport(0x10, buf);
  await new Promise(res => setTimeout(res, ms));
}

window.stopRumble = async () => {
  if (!device) return;
  const buf = new Uint8Array(9);
  buf[0] = (pktNum++) & 0x0F;
  buf.set([0x00, 0x01, 0x40, 0x40, 0x00, 0x01, 0x40, 0x40], 1);
  await device.sendReport(0x10, buf);
};

window.playSong = async (type) => {
  const songs = {
    coin: [[988, 90], [1319, 320]],
    zelda: [[392, 110], [370, 110], [311, 110], [220, 110], [208, 110], [330, 110], [415, 110], [523, 280]],
    scale: [[262, 140], [294, 140], [330, 140], [349, 140], [392, 140], [440, 140], [494, 140], [523, 260]]
  };
  for (const [hz, ms] of songs[type]) await playTone(hz, ms);
  await stopRumble();
};

window.ledWave = () => {
  if (waveTimer) { clearInterval(waveTimer); waveTimer = null; return; }
  const seq = [1, 2, 4, 8, 4, 2]; let i = 0;
  waveTimer = setInterval(() => sendSubcmd(0x30, [seq[i++ % seq.length]]), 130);
};

window.toggleTilt = () => {
  useTilt = !useTilt;
  document.getElementById('tiltBtn').textContent = useTilt
    ? 'Control Mode: 🧭 Motion Tilt Steering (Click for Stick)'
    : 'Control Mode: 🕹️ Thumbstick (Click for Motion Tilt)';
};
document.getElementById('connectBtn').onclick = async () => {
  try {
    const devices = await navigator.hid.requestDevice({ filters: [{ vendorId: 0x057e }] });
    if (!devices.length) return;
    device = devices[0]; calib = null;
    if (!device.opened) await device.open();
    document.getElementById('editor').style.display = 'block';
    statusEl.textContent = 'Connected to ' + device.productName + '!';

    device.oninputreport = (e) => {
      const d = new Uint8Array(e.data.buffer);
      if (e.reportId === 0x21 && d[13] === 0x10 && d[14] === 0x50 && d[15] === 0x60) {
        bodyCol.value = rgbHex(d, 19); btnCol.value = rgbHex(d, 22);
        lGripCol.value = rgbHex(d, 25); rGripCol.value = rgbHex(d, 28);
      }
      if (e.reportId === 0x21 && d[13] === 0x11) statusEl.textContent = 'Colors saved! Re-pair controller to Switch.';

      if (e.reportId === 0x30 || e.reportId === 0x21) {
        if (useTilt && d.length >= 24) {
          // Read Accelerometer X/Y (bytes 12-15) for tilt steering
          const dv = new DataView(d.buffer);
          const ax = dv.getInt16(12, true) / 4096;
          const ay = dv.getInt16(14, true) / 4096;
          stickX = Math.max(-1, Math.min(1, ay * 1.4));
          stickY = Math.max(-1, Math.min(1, -ax * 1.4));
        } else {
          const isR = device.productId === 0x2007;
          const o = isR ? 8 : 5;
          const rx = d[o] | ((d[o+1] & 0x0F) << 8), ry = (d[o+1] >> 4) | (d[o+2] << 4);
          if (rx === 0 && ry === 0) return;
          if (!calib) calib = { cx: rx, cy: ry };
          stickX = Math.max(-1, Math.min(1, (rx - calib.cx) / 1200));
          stickY = Math.max(-1, Math.min(1, -(ry - calib.cy) / 1200));
        }
      }
    };

    await sendSubcmd(0x40, [0x01]); // Enable 6-Axis Motion Sensor (IMU)
    await new Promise(r => setTimeout(r, 100));
    await sendSubcmd(0x48, [0x01]); // Enable HD Rumble Vibration
    await new Promise(r => setTimeout(r, 100));
    await sendSubcmd(0x03, [0x30]); // Full 60Hz input + gyro report mode
    await new Promise(r => setTimeout(r, 100));
    await sendSubcmd(0x10, [0x50, 0x60, 0x00, 0x00, 0x0C]); // Read colors
  } catch (err) { statusEl.textContent = 'Error: ' + err.message; }
};

document.getElementById('writeBtn').onclick = async () => {
  if (!device) return;
  const cols = [...hexBytes(bodyCol.value), ...hexBytes(btnCol.value), ...hexBytes(lGripCol.value), ...hexBytes(rGripCol.value)];
  await sendSubcmd(0x11, [0x50, 0x60, 0x00, 0x00, 0x0C, ...cols]);
};
