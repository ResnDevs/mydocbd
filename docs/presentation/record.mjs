// Records the MyDocBD walkthrough: one Playwright video per scene, with an
// English + Bangla caption bar burned in, narration from macOS `say`, and
// a screenshot per step for the deck. Run from presentation/work (see README.md):
//   node ../../docs/presentation/record.mjs [sceneId ...]
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { chromium } from 'playwright';
import { scenes } from './storyboard.mjs';

const BASE = process.env.BASE ?? 'http://localhost:5175';
// A Chromium build matching the installed Playwright, or CHROMIUM=path to another.
const EXE = process.env.CHROMIUM || undefined;
// Narration: Kokoro neural TTS (hexgrad/Kokoro-82M), voice am_michael, run
// once for every line not yet synthesised. TTS_PY is a Python with `kokoro`;
// TTS_SCRIPT is tts.py. Spoken text gets a pronunciation pass first.
const VOICE = process.env.VOICE ?? 'am_michael';
const SPEED = process.env.SPEED ?? '0.95';
const W = 1440, H = 900;
const tokens = JSON.parse(fs.readFileSync('tokens.json', 'utf8'));
for (const d of ['audio', 'raw', 'clips', 'shots']) fs.mkdirSync(d, { recursive: true });

const SAY = [
  [/MyDocBD/g, 'My Doc B D'], [/NEWS2/g, 'News two'], [/BMDC/g, 'B M D C'], [/SSLCommerz/g, 'S S L Commerz'],
  [/bKash/g, 'bee Kash'], [/\bICU\b/g, 'I C U'], [/\bCCU\b/g, 'C C U'], [/\bHDU\b/g, 'H D U'], [/\bQR\b/g, 'Q R'],
  [/\bCT\b/g, 'C T'], [/\bMRI\b/g, 'M R I'], [/\bSMS\b/g, 'S M S'], [/\bAI\b/g, 'A I'], [/\bWHO\b/g, 'W H O'], [/\bAPI\b/g, 'A P I'],
];
const spoken = (t) => SAY.reduce((x, [re, to]) => x.replace(re, to), t);
const dur = (f) => Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f]).toString().trim());
const audioFile = (id) => `audio/${VOICE}-${id}.wav`;
function synthesiseAll(list) {
  const jobs = list.filter(([id]) => !fs.existsSync(audioFile(id)));
  if (!jobs.length) return;
  console.log(`synthesising ${jobs.length} narration lines with ${VOICE}`);
  execFileSync(process.env.TTS_PY ?? 'python3', [process.env.TTS_SCRIPT ?? 'tts.py', VOICE, SPEED], {
    input: jobs.map(([id, text]) => `${audioFile(id)}\t${spoken(text).replace(/\s+/g, ' ')}`).join('\n') + '\n',
    stdio: ['pipe', 'inherit', 'ignore'],
    maxBuffer: 1 << 26,
  });
}
function narrate(id) {
  const f = audioFile(id);
  return { file: f, seconds: dur(f) };
}

const CAPTION_CSS = `
#__cap{position:fixed;left:50%;bottom:22px;transform:translateX(-50%);max-width:min(1180px,calc(100vw - 32px));width:max-content;z-index:2147483647;
 background:rgba(17,24,58,.92);color:#fff;border-radius:14px;padding:12px 22px 13px;box-shadow:0 10px 30px rgba(0,0,0,.25);
 font:600 21px/1.35 -apple-system,'Helvetica Neue',Arial,sans-serif;text-align:center;pointer-events:none;transition:opacity .25s}
#__cap .bn{display:block;font:500 18px/1.45 'Kohinoor Bangla','Bangla Sangam MN','Noto Sans Bengali',sans-serif;color:#cfe0ff;margin-top:3px}
#__tag{position:fixed;top:80px;right:24px;z-index:2147483647;background:#11183a;color:#fff;border-radius:999px;padding:6px 14px;
 font:600 13px/1 -apple-system,Arial,sans-serif;opacity:.9;pointer-events:none}
#__cursor{position:fixed;width:22px;height:22px;border-radius:50%;background:rgba(239,68,68,.35);border:2px solid #ef4444;z-index:2147483647;
 pointer-events:none;transform:translate(-50%,-50%);transition:left .35s ease,top .35s ease;left:-50px;top:-50px}`;

async function overlay(page, en, bn, tag) {
  await page.evaluate(({ en, bn, tag, css }) => {
    if (!document.getElementById('__capstyle')) {
      const s = document.createElement('style'); s.id = '__capstyle'; s.textContent = css; document.head.appendChild(s);
    }
    let c = document.getElementById('__cap');
    if (!c) { c = document.createElement('div'); c.id = '__cap'; document.body.appendChild(c); }
    c.innerHTML = '';
    const e = document.createElement('span'); e.textContent = en; c.appendChild(e);
    if (bn) { const b = document.createElement('span'); b.className = 'bn'; b.textContent = bn; c.appendChild(b); }
    let t = document.getElementById('__tag');
    if (!t) { t = document.createElement('div'); t.id = '__tag'; document.body.appendChild(t); }
    t.textContent = tag;
  }, { en, bn, tag, css: CAPTION_CSS });
}
async function hideOverlay(page) {
  await page.evaluate(() => { for (const id of ['__cap', '__tag', '__cursor']) document.getElementById(id)?.remove(); }).catch(() => {});
}
async function pointAt(page, locator) {
  const box = await locator.boundingBox().catch(() => null);
  if (!box) return;
  await page.evaluate(({ x, y }) => {
    let c = document.getElementById('__cursor');
    if (!c) { c = document.createElement('div'); c.id = '__cursor'; document.body.appendChild(c); }
    c.style.left = `${x}px`; c.style.top = `${y}px`;
  }, { x: box.x + box.width / 2, y: box.y + box.height / 2 });
  await page.waitForTimeout(450);
}

async function act(page, a) {
  if (a.click) {
    const loc = page.getByRole(a.role ?? 'button', { name: a.click, exact: a.exact ?? false }).first();
    if (await loc.count()) { await loc.scrollIntoViewIfNeeded().catch(() => {}); await pointAt(page, loc); await loc.click().catch(() => {}); await page.waitForTimeout(a.wait ?? 900); }
    else console.log(`    (no "${a.click}")`);
  } else if (a.text) {
    const loc = page.getByText(a.text, { exact: false }).first();
    if (await loc.count()) { await loc.scrollIntoViewIfNeeded().catch(() => {}); await pointAt(page, loc); if (!a.look) await loc.click().catch(() => {}); await page.waitForTimeout(a.wait ?? 900); }
    else console.log(`    (no text "${a.text}")`);
  } else if (a.fill) {
    const loc = page.getByPlaceholder(a.fill).first();
    if (await loc.count()) { await pointAt(page, loc); await loc.click().catch(() => {}); await loc.pressSequentially(a.value, { delay: 70 }); await page.waitForTimeout(600); }
  } else if (a.scroll) {
    await page.mouse.wheel(0, a.scroll); await page.waitForTimeout(a.wait ?? 900);
  } else if (a.select) {
    const loc = page.locator('select').nth(a.index ?? 0);
    await loc.selectOption(a.select).catch(() => {}); await page.waitForTimeout(700);
  } else if (a.key) {
    await page.keyboard.press(a.key); await page.waitForTimeout(a.wait ?? 700);
  } else if (a.wait) {
    await page.waitForTimeout(a.wait);
  }
}

function titleCard(s, w = W, h = H) {
  return `<html><body style="margin:0;width:${w}px;height:${h}px;display:flex;align-items:center;justify-content:center;
  background:radial-gradient(circle at 30% 20%,#2b3a8c 0%,#11183a 60%,#0a0f26 100%);font-family:-apple-system,'Helvetica Neue',Arial">
  <div style="text-align:center;color:#fff;max-width:1100px">
   <div style="display:inline-block;padding:8px 18px;border-radius:999px;background:rgba(255,255,255,.12);font-size:18px;letter-spacing:.5px;margin-bottom:26px">${s.kicker ?? 'MyDocBD walkthrough'}</div>
   <div style="font-size:${w < 800 ? 36 : 64}px;font-weight:800;line-height:1.1">${s.title}</div>
   <div style="font:500 34px/1.5 'Kohinoor Bangla','Bangla Sangam MN',sans-serif;color:#cfe0ff;margin-top:14px">${s.titleBn ?? ''}</div>
   ${s.login ? `<div style="margin-top:34px;font-size:20px;color:#aab8e8">Demo login · ${s.login}</div>` : ''}
  </div></body></html>`;
}

async function recordScene(browser, s) {
  const vw = s.mobile ? 430 : W, vh = s.mobile ? 900 : H;
  const ctx = await browser.newContext({ viewport: { width: vw, height: vh }, deviceScaleFactor: 1, timezoneId: 'Asia/Dhaka', locale: 'en-GB', recordVideo: { dir: 'raw', size: { width: vw, height: vh } }, ...(s.mobile ? { isMobile: true, hasTouch: true, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1' } : {}) });
  const t = s.who && tokens[s.who];
  if (t) await ctx.addInitScript((x) => { localStorage.setItem('cc_session', JSON.stringify(x)); localStorage.setItem('cc_token', x.accessToken); localStorage.setItem('cc_doctor_tour_done', '1'); }, { accessToken: t.accessToken, user: t.user });
  const page = await ctx.newPage();
  const t0 = Date.now();
  const cues = [];
  // Title card with the scene's opening narration.
  const intro = narrate(`${s.id}-00`);
  await page.setContent(titleCard(s, vw, vh));
  cues.push({ at: (Date.now() - t0) / 1000 + 0.3, file: intro.file });
  await page.waitForTimeout(intro.seconds * 1000 + 900);

  let n = 0;
  for (const st of s.steps) {
    n += 1;
    const id = `${s.id}-${String(n).padStart(2, '0')}`;
    const v = narrate(id);
    if (st.path) {
      await page.goto(BASE + st.path, { waitUntil: 'networkidle' }).catch(() => {});
      // A stopped dev server films as Chrome's error page; stop rather than record it.
      if (/ERR_CONNECTION_REFUSED|can.t be reached/.test(await page.evaluate(() => document.body?.innerText ?? '').catch(() => ''))) throw new Error(`${BASE}${st.path} did not load: is web-demo running?`);
      await page.waitForTimeout(st.settle ?? 900);
    }
    for (const a of st.before ?? []) await act(page, a);
    await hideOverlay(page);
    await page.screenshot({ path: `shots/${id}.png` });
    await overlay(page, st.en, st.bn, s.tag);
    const start = (Date.now() - t0) / 1000 + 0.2;
    cues.push({ at: start, file: v.file });
    const began = Date.now();
    for (const a of st.during ?? []) await act(page, a);
    const left = v.seconds * 1000 + 700 - (Date.now() - began);
    if (left > 0) await page.waitForTimeout(left);
    console.log(`  ${id} ${st.path ?? ''} ${v.seconds.toFixed(1)}s`);
  }
  await page.waitForTimeout(600);
  const video = page.video();
  await ctx.close();
  const raw = await video.path();
  fs.renameSync(raw, `raw/${s.id}.webm`);
  // Narration placed at its cue times, mixed under the picture.
  const args = ['-y', '-i', `raw/${s.id}.webm`];
  cues.forEach((c) => args.push('-i', c.file));
  const filters = cues.map((c, i) => `[${i + 1}:a]aresample=48000,adelay=${Math.round(c.at * 1000)}|${Math.round(c.at * 1000)}[a${i}]`);
  filters.push(`${cues.map((_, i) => `[a${i}]`).join('')}amix=inputs=${cues.length}:normalize=0[aout]`);
  if (s.mobile) filters.unshift(`[0:v]scale=-2:${H},pad=${W}:${H}:(ow-iw)/2:0:color=0x11183a[v]`);
  args.push('-filter_complex', filters.join(';'), '-map', s.mobile ? '[v]' : '0:v', '-map', '[aout]', '-c:v', 'libx264', '-preset', 'medium', '-crf', '20', '-pix_fmt', 'yuv420p', '-r', '30', '-c:a', 'aac', '-b:a', '160k', '-ar', '48000', '-ac', '2', '-shortest', `clips/${s.id}.mp4`);
  execFileSync('ffmpeg', args, { stdio: ['ignore', 'ignore', 'pipe'] });
  console.log(`scene ${s.id} -> clips/${s.id}.mp4 (${dur(`clips/${s.id}.mp4`).toFixed(0)}s)`);
}

const only = process.argv.slice(2);
synthesiseAll(scenes.filter((s) => !only.length || only.includes(s.id)).flatMap((s) => [[`${s.id}-00`, s.say], ...s.steps.map((st, i) => [`${s.id}-${String(i + 1).padStart(2, '0')}`, st.say])]));
const browser = await chromium.launch({ executablePath: EXE });
for (const s of scenes) {
  if (only.length && !only.includes(s.id)) continue;
  console.log(`scene ${s.id}: ${s.title}`);
  await recordScene(browser, s);
}
await browser.close();
