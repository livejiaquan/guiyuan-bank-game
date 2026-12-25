// 錄遊戲真的送到喇叭的聲音（總線最後一點，立體聲），存成 wav 再量。給 tools/sfx/*.mjs 用。
// const { page, rec, close } = await openGame(url, { q: '&absurd=none' });  await rec(sec, async () => {...}) → { rate, L, R }；wav(file, clip)
import fs from 'node:fs';
import { chromium } from 'playwright-core';

const TAP = () => {
  const link = AudioNode.prototype.connect, code = `registerProcessor('rec', class extends AudioWorkletProcessor { constructor() { super(); this.on = false; this.port.onmessage = (e) => { this.on = e.data; }; } process([x]) { if (this.on) { const a = x[0] ?? new Float32Array(128); this.port.postMessage([a.slice(), (x[1] ?? a).slice()]); } return true; } })`;
  AudioNode.prototype.connect = function (to, ...rest) {
    if (to === this.context.destination && !(this.context instanceof OfflineAudioContext) && !window.__rec) {
      const ctx = this.context, R = window.__rec = { L: [], R: [], rate: ctx.sampleRate };
      R.ready = ctx.audioWorklet.addModule(URL.createObjectURL(new Blob([code], { type: 'text/javascript' }))).then(() => {
        const n = new AudioWorkletNode(ctx, 'rec', { numberOfOutputs: 0, channelCount: 2, channelCountMode: 'explicit' }); link.call(this, n);
        n.port.onmessage = (e) => { R.L.push(e.data[0]); R.R.push(e.data[1]); };
        R.start = () => { R.L = []; R.R = []; R.t0 = ctx.currentTime; n.port.postMessage(true); };
        R.stop = async () => { n.port.postMessage(false); await new Promise((r) => setTimeout(r, 60)); const pack = (l) => { const o = new Int16Array(l.length * 128); l.forEach((b, i) => { for (let k = 0; k < 128; k++) o[i * 128 + k] = Math.max(-1, Math.min(1, b[k] ?? 0)) * 32767; }); const u = new Uint8Array(o.buffer); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s); }; return { rate: R.rate, L: pack(R.L), R: pack(R.R) }; };
      });
    }
    return link.call(this, to, ...rest);
  };
};

export const launch = () => chromium.launch({ executablePath: process.env.CHROME ?? '/usr/bin/chromium-browser', args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--autoplay-policy=no-user-gesture-required'] });

// draw：要不要真的畫（只錄聲音就不用，省時間）
export async function openGame(url, { q = '', browser, vp = { width: 480, height: 270 }, draw = false, still = false } = {}) {
  const own = !browser; browser ??= await launch();
  const page = await (await browser.newContext({ viewport: vp })).newPage(); page.errs = [];
  page.on('pageerror', (e) => { if (!/Pointer Lock/.test(e.message)) page.errs.push(e.message); });
  await page.addInitScript(TAP);
  if (still) await page.addInitScript(() => { window.requestAnimationFrame = () => 0; });
  await page.goto(`${url}?shot=play&quality=low${q}`);
  await page.waitForFunction(() => { const m = window.__game?.shift?.react?.mayhem; return m?.weapons && m.world?.ready && window.__game.shift.pace; }, null, { timeout: 90000, polling: 200 });
  await page.evaluate(async (draw) => {
    const g = window.__game, a = g.audio; if (!draw) g.renderer.render = () => {};
    await a.unlock(); a.setListener(g.camera); await a.samplesReady; await window.__rec.ready;
    window.plays = []; const play = a.play.bind(a); a.play = (n, o = {}) => { window.plays.push({ t: a.ctx.currentTime, n, v: o.volume ?? 1, r: o.rate ?? 1, at: o.at ? [o.at.x, o.at.y, o.at.z] : null, ear: g.camera.position.toArray() }); return play(n, o); };
  }, draw);
  const rec = async (sec, fn) => {
    await page.evaluate(() => { window.plays.length = 0; window.__rec.start(); });
    const info = await fn?.(); if (sec) await page.waitForTimeout(sec * 1000);
    const r = await page.evaluate(async () => ({ ...(await window.__rec.stop()), plays: window.plays.map((p) => ({ ...p, t: +(p.t - window.__rec.t0).toFixed(3) })) }));
    const f = (s) => { const b = Buffer.from(s, 'base64'); return new Int16Array(b.buffer, b.byteOffset, b.length >> 1); };
    return { rate: r.rate, L: f(r.L), R: f(r.R), plays: r.plays, info };
  };
  return { page, rec, browser, close: () => own ? browser.close() : page.context().close() };
}

export function wav(file, { rate, L, R }) {
  const n = L.length, b = Buffer.alloc(44 + n * 4); b.write('RIFF', 0); b.writeUInt32LE(36 + n * 4, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(2, 22); b.writeUInt32LE(rate, 24); b.writeUInt32LE(rate * 4, 28); b.writeUInt16LE(4, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 4, 40);
  for (let i = 0; i < n; i++) { b.writeInt16LE(L[i], 44 + i * 4); b.writeInt16LE(R[i], 46 + i * 4); }
  fs.writeFileSync(file, b);
}
