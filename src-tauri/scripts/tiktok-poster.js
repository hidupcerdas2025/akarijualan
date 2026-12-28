// tiktok-poster.js — modul TikTok AkariuJualan v0.1.0 (BELUM TERBUKTI LIVE
// sebagai script Node; label layarnya dari alur live TikTok Studio
// 15 Des 2026 yang dicatat di tool lama tiktok-affiliate-tool v0.2).
//
// Alur: Chrome profil persisten -> TikTok Studio upload -> file mp4 ->
// caption -> cek privasi Everyone -> (jadwal native bila diminta) ->
// mode approval berhenti sebelum Post/Schedule + screenshot, menunggu
// persetujuan dari aplikasi -> klik tombol akhir -> verifikasi di Posts.
//
// Aturan aman (sama seperti tool lama):
// - Hanya label teks yang terbukti; label tidak ketemu = berhenti +
//   screenshot, tidak menebak klik.
// - Job berproduk (ada nama_link.txt) DITOLAK: alur Add link belum
//   dibuktikan live. Jangan hapus penolakan ini sebelum terbukti.
// - Login manual oleh pemilik di profil Chrome ini; script tidak
//   menyimpan kata sandi.
const fs = require('fs');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '.env') });
const { Berhenti, makeLogger, sleep, acquireLock, scanQueue, readJob, moveToPosted, appendIndex, tungguApproval } = require('./queue-lib');

const PROJECT = __dirname;
const QUEUE_DIR = process.env.QUEUE_FOLDER_TIKTOK || '';
const POSTED_DIR = process.env.POSTED_FOLDER_TIKTOK || '';
const CHROME_EXE = process.env.CHROME_EXE_PATH || '';
const PROFILE_DIR = process.env.TIKTOK_PROFILE_DIR || path.join(PROJECT, 'chrome-profile-tiktok');
const APPROVAL = (process.env.APPROVAL_MODE || '1') !== '0';
const APPROVAL_WAIT_MINUTES = parseInt(process.env.APPROVAL_WAIT_MINUTES || '15', 10);
const FLAG_FILE = path.join(PROJECT, 'approval-tiktok.txt');
const UPLOAD_URL = 'https://www.tiktok.com/tiktokstudio/upload';
const POSTS_URL = 'https://www.tiktok.com/tiktokstudio/content';
const CAPTION_MAX = 4000;

const log = makeLogger(path.join(PROJECT, 'tiktok-poster.log'));

function argValue(name) {
  const i = process.argv.indexOf(name);
  return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : '';
}

async function shot(page, outDir, nama) {
  fs.mkdirSync(outDir, { recursive: true });
  const p = path.join(outDir, nama + '.png');
  try { await page.screenshot({ path: p }); log('Screenshot: ' + p); } catch (e) { /* abaikan */ }
  return p;
}

async function klikLabel(page, labels, outDir, langkah) {
  for (const label of labels) {
    const candidates = [
      page.getByRole('button', { name: label, exact: true }),
      page.getByText(label, { exact: true }),
    ];
    for (const loc of candidates) {
      try {
        if ((await loc.count()) > 0 && (await loc.first().isVisible())) {
          await loc.first().click();
          await sleep(1200);
          return label;
        }
      } catch (e) { /* coba kandidat berikutnya */ }
    }
  }
  await shot(page, outDir, 'gagal-' + langkah);
  throw new Berhenti(`Label ${JSON.stringify(labels)} tidak ketemu di langkah ${langkah}; screenshot disimpan, tidak ada klik tebakan.`);
}

async function isiCaption(page, caption, outDir) {
  const editor = page.locator("[contenteditable='true']").first();
  try {
    await editor.waitFor({ state: 'visible', timeout: 30000 });
  } catch (e) {
    await shot(page, outDir, 'gagal-caption');
    throw new Berhenti('Kotak caption tidak tampil; berhenti.');
  }
  await editor.click();
  await page.keyboard.press('Control+A');
  await page.keyboard.insertText(caption);
  await sleep(800);
}

// Jadwal native TikTok (opsional, --schedule-at ISO). Bentuk pemilih
// tanggal/jam belum terbukti: hanya input date/time yang diterima,
// selain itu berhenti + screenshot seperti tool lama.
async function aturJadwal(page, when, outDir) {
  await klikLabel(page, ['Schedule'], outDir, 'schedule');
  try {
    const allow = page.getByRole('button', { name: 'Allow', exact: true });
    if ((await allow.count()) > 0 && (await allow.first().isVisible())) {
      await allow.first().click();
      await sleep(1000);
    }
  } catch (e) { /* dialog izin tidak selalu muncul */ }
  const tanggal = page.locator("input[type='date']");
  const jam = page.locator("input[type='time']");
  if ((await tanggal.count()) > 0 && (await jam.count()) > 0) {
    const pad = (n) => String(n).padStart(2, '0');
    await tanggal.first().fill(`${when.getFullYear()}-${pad(when.getMonth() + 1)}-${pad(when.getDate())}`);
    await jam.first().fill(`${pad(when.getHours())}:${pad(when.getMinutes())}`);
    await sleep(800);
    return;
  }
  await shot(page, outDir, 'gagal-jadwal');
  throw new Berhenti('Pemilih tanggal/jam jadwal tidak berbentuk input date/time; screenshot disimpan. Catat bentuk pemilihnya untuk diperbaiki.');
}

function lencanaJadwal(when) {
  // Format terbukti di Posts: "Dec 16, 8:00 AM (GMT+7) Jakarta"
  const bulan = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][when.getMonth()];
  let jam = when.getHours();
  const ampm = jam >= 12 ? 'PM' : 'AM';
  jam = jam % 12 || 12;
  const menit = String(when.getMinutes()).padStart(2, '0');
  return `${bulan} ${when.getDate()}, ${jam}:${menit} ${ampm}`;
}

async function main() {
  if (!QUEUE_DIR || !POSTED_DIR) throw new Berhenti('QUEUE_FOLDER_TIKTOK / POSTED_FOLDER_TIKTOK belum diisi di .env. Jalankan Setup Otomatis dari aplikasi.');
  try { if (fs.existsSync(FLAG_FILE)) fs.unlinkSync(FLAG_FILE); } catch (e) { /* abaikan */ }

  const jobs = scanQueue(QUEUE_DIR);
  if (jobs.length === 0) { log('Antrean TikTok kosong.'); return; }
  const job = readJob(jobs[0], 'TikTok');
  if (job.link) {
    throw new Berhenti(`Job "${job.base}" punya ${job.base}_link.txt (produk). DITOLAK: alur Add link TikTok belum dibuktikan live. Hapus file _link.txt untuk posting tanpa produk, atau tunggu alurnya terbukti.`);
  }
  if (job.caption.length > CAPTION_MAX) {
    throw new Berhenti(`Caption "${job.base}" ${job.caption.length} karakter, melebihi batas TikTok ${CAPTION_MAX}. Berhenti.`);
  }

  const scheduleAtRaw = argValue('--schedule-at');
  const when = scheduleAtRaw ? new Date(scheduleAtRaw) : null;
  if (scheduleAtRaw && isNaN(when.getTime())) throw new Berhenti(`--schedule-at tidak valid: ${scheduleAtRaw}`);

  const outDir = path.join(PROJECT, 'hasil', `tiktok-${job.base}-${Date.now()}`);
  log(`Mulai TikTok: ${job.base}.mp4${when ? ' jadwal native ' + when.toISOString() : ' posting langsung'} mode=${APPROVAL ? 'approval' : 'penuh'}`);

  let chromium;
  try {
    chromium = require('playwright-core').chromium;
  } catch (e) {
    throw new Berhenti('playwright-core belum terpasang di folder proyek. Jalankan Setup Otomatis dari aplikasi (npm install).');
  }

  const launchOpts = { headless: false, viewport: { width: 1366, height: 900 } };
  if (CHROME_EXE) launchOpts.executablePath = CHROME_EXE;
  else launchOpts.channel = 'chrome';

  const ctx = await chromium.launchPersistentContext(PROFILE_DIR, launchOpts);
  try {
    const page = ctx.pages()[0] || (await ctx.newPage());
    await page.goto(UPLOAD_URL, { waitUntil: 'domcontentloaded', timeout: 60000 });
    await sleep(3000);
    if (page.url().includes('login')) {
      await shot(page, outDir, 'gagal-login');
      throw new Berhenti('Profil Chrome belum login TikTok. Login manual sekali di profil ini (tombol Buka Chrome Login di aplikasi), lalu jalankan lagi.');
    }
    const bodyText = await page.evaluate(() => document.body.innerText || '');
    if (/captcha|verify you are human|verifikasi/i.test(bodyText)) {
      await shot(page, outDir, 'gagal-captcha');
      throw new Berhenti('Muncul captcha/verifikasi. Berhenti total, selesaikan manual.');
    }

    const fileInput = page.locator("input[type='file']").first();
    await fileInput.waitFor({ state: 'attached', timeout: 30000 }).catch(async () => {
      await shot(page, outDir, 'gagal-input-file');
      throw new Berhenti('Input file upload tidak ketemu; tampilan mungkin berubah. Screenshot disimpan.');
    });
    await fileInput.setInputFiles(job.videoPath);
    await sleep(6000);
    await shot(page, outDir, '01-file-masuk');

    await isiCaption(page, job.caption, outDir);

    const afterCaption = await page.evaluate(() => document.body.innerText || '');
    if (!afterCaption.includes('Everyone')) {
      await shot(page, outDir, 'gagal-privasi');
      throw new Berhenti("Privasi 'Everyone' tidak tampil; berhenti agar tidak terposting dengan privasi salah.");
    }

    if (when) await aturJadwal(page, when, outDir);
    await shot(page, outDir, '02-siap');

    if (APPROVAL) {
      const ok = await tungguApproval(FLAG_FILE, APPROVAL_WAIT_MINUTES, log);
      if (!ok) return;
    }

    await klikLabel(page, when ? ['Schedule', 'Post'] : ['Post'], outDir, 'tombol-akhir');
    await sleep(5000);
    await page.goto(POSTS_URL, { waitUntil: 'domcontentloaded', timeout: 60000 });
    await sleep(4000);
    await shot(page, outDir, '03-posts');
    const postsText = await page.evaluate(() => document.body.innerText || '');
    if (when && !postsText.includes(lencanaJadwal(when))) {
      throw new Berhenti(`Lencana '${lencanaJadwal(when)}' tidak ketemu di Posts; cek manual sebelum menjalankan ulang (hindari dobel). Bahan TIDAK dipindah.`);
    }
    if (!when && !postsText.includes(job.caption.slice(0, 30))) {
      log('Peringatan: potongan caption tidak ketemu di daftar Posts. Bahan tetap dipindah agar tidak dobel; cek manual di TikTok Studio.');
    }

    appendIndex(path.join(PROJECT, 'tiktok-posted-index.json'), {
      name: job.base,
      type: when ? 'terjadwal' : 'terposting',
      postedAt: new Date().toISOString(),
      scheduleAt: when ? when.toISOString() : null,
    });
    moveToPosted(job, POSTED_DIR, log);
    log(`Selesai TikTok: ${job.base} ${when ? 'terjadwal' : 'terposting'}.`);
  } catch (e) {
    try {
      const page = ctx.pages()[0];
      if (page) await shot(page, outDir, 'berhenti');
    } catch (err) { /* abaikan */ }
    throw e;
  } finally {
    await ctx.close().catch(() => {});
  }
}

const releaseLock = (() => {
  try { return acquireLock(path.join(PROJECT, 'tiktok-poster.lock'), log); }
  catch (e) { log('BERHENTI: ' + e.message); process.exit(2); }
})();

main()
  .then(() => { releaseLock(); })
  .catch((e) => {
    releaseLock();
    log('BERHENTI: ' + e.message);
    process.exit(2);
  });
