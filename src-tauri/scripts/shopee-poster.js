// shopee-poster.js — modul Shopee Video AkariuJualan v0.1.0.
// BELUM TERBUKTI LIVE. Alur klik ditulis bertahap berbasis teks tombol
// dari UI hierarchy (uiautomator dump), BUKAN koordinat buta. Tampilan
// tidak dikenal / checkpoint / login ulang = berhenti + screenshot,
// tidak menebak klik. Tes pertama wajib akun kosong/cadangan, mode
// approval, HP tercolok USB debugging, layar menyala tidak terkunci.
//
// Urutan langkah yang dicoba:
// 1. Cek adb + perangkat tercolok (status "device").
// 2. Dorong video ke /sdcard/Movies/AkariuJualan + pindai media.
// 3. Buka aplikasi Shopee, baca UI hierarchy + screenshot.
// 4. Tab "Saya" -> "Shopee Video" -> tombol buat/upload.
// 5. Pilih video yang namanya cocok di galeri (berhenti bila tidak cocok).
// 6. Berikutnya -> isi caption -> approval berhenti sebelum tombol
//    posting terakhir + screenshot -> sesudah disetujui klik posting ->
//    verifikasi teks berhasil. Bahan hanya dipindah sesudah terverifikasi.
const fs = require('fs');
const path = require('path');
const { execFile, spawn } = require('child_process');
require('dotenv').config({ path: path.join(__dirname, '.env') });
const { Berhenti, makeLogger, sleep, acquireLock, scanQueue, readJob, moveToPosted, appendIndex, tungguApproval } = require('./queue-lib');

const PROJECT = __dirname;
const QUEUE_DIR = process.env.QUEUE_FOLDER_SHOPEE || '';
const POSTED_DIR = process.env.POSTED_FOLDER_SHOPEE || '';
const ADB = process.env.ADB_EXE_PATH || 'adb';
const SHOPEE_PACKAGE = process.env.SHOPEE_PACKAGE || 'com.shopee.id';
const APPROVAL = (process.env.APPROVAL_MODE || '1') !== '0';
const APPROVAL_WAIT_MINUTES = parseInt(process.env.APPROVAL_WAIT_MINUTES || '15', 10);
const FLAG_FILE = path.join(PROJECT, 'approval-shopee.txt');
const REMOTE_DIR = '/sdcard/Movies/AkariuJualan';

const log = makeLogger(path.join(PROJECT, 'shopee-poster.log'));

function adb(args, opts = {}) {
  return new Promise((resolve, reject) => {
    execFile(ADB, args, { timeout: opts.timeout || 60000, maxBuffer: 32 * 1024 * 1024 }, (err, stdout, stderr) => {
      if (err && !opts.allowFail) {
        reject(new Berhenti(`adb ${args.join(' ')} gagal: ${(stderr || err.message || '').trim()}`));
      } else {
        resolve({ stdout: stdout || '', stderr: stderr || '', code: err ? err.code : 0 });
      }
    });
  });
}

async function adbShell(cmd) {
  const r = await adb(['shell', cmd]);
  return r.stdout;
}

function screenshot(outDir, nama) {
  return new Promise((resolve) => {
    fs.mkdirSync(outDir, { recursive: true });
    const p = path.join(outDir, nama + '.png');
    const out = fs.createWriteStream(p);
    const proc = spawn(ADB, ['exec-out', 'screencap', '-p']);
    proc.stdout.pipe(out);
    proc.on('error', () => resolve(p));
    proc.on('close', () => { log('Screenshot HP: ' + p); resolve(p); });
  });
}

// --- UI hierarchy ---
function parseHierarchy(xml) {
  const nodes = [];
  const re = /<node\b([^>]*?)\/?>/g;
  let m;
  while ((m = re.exec(xml)) !== null) {
    const attrs = {};
    const are = /([\w-]+)="([^"]*)"/g;
    let a;
    while ((a = are.exec(m[1])) !== null) attrs[a[1]] = a[2];
    const bounds = /\[(\d+),(\d+)\]\[(\d+),(\d+)\]/.exec(attrs.bounds || '');
    nodes.push({
      text: attrs.text || '',
      desc: attrs['content-desc'] || '',
      id: attrs['resource-id'] || '',
      className: attrs.class || '',
      clickable: attrs.clickable === 'true',
      bounds: bounds ? bounds.slice(1).map(Number) : null,
    });
  }
  return nodes;
}

async function dumpUi(outDir, nama) {
  await adbShell('uiautomator dump /sdcard/akarijualan_dump.xml');
  const xml = await adbShell('cat /sdcard/akarijualan_dump.xml');
  if (outDir) {
    fs.mkdirSync(outDir, { recursive: true });
    fs.writeFileSync(path.join(outDir, nama + '.xml'), xml, 'utf8');
  }
  return parseHierarchy(xml);
}

function nodeLabel(n) {
  return (n.text || n.desc || '').trim();
}

function findByText(nodes, candidates, opts = {}) {
  for (const cand of candidates) {
    const hit = nodes.find((n) => {
      const label = nodeLabel(n);
      if (!label || !n.bounds) return false;
      const cocok = opts.contains
        ? label.toLowerCase().includes(cand.toLowerCase())
        : label.toLowerCase() === cand.toLowerCase();
      return cocok && (!opts.clickableOnly || n.clickable);
    });
    if (hit) return hit;
  }
  return null;
}

async function tapNode(node, keterangan) {
  const [x1, y1, x2, y2] = node.bounds;
  const x = Math.round((x1 + x2) / 2);
  const y = Math.round((y1 + y2) / 2);
  log(`Sentuh "${nodeLabel(node) || node.id}" (${keterangan}) di ${x},${y}`);
  await adbShell(`input tap ${x} ${y}`);
  await sleep(2500);
}

const TEKS_BERBAHAYA = ['verifikasi', 'captcha', 'kode otp', 'masukkan kata sandi', 'login', 'masuk untuk', 'keamanan akun', 'akun dibatasi', 'checkpoint'];

async function cekLayarAman(nodes, outDir, langkah) {
  const semua = nodes.map(nodeLabel).join(' | ').toLowerCase();
  const bahaya = TEKS_BERBAHAYA.find((t) => semua.includes(t));
  if (bahaya) {
    await screenshot(outDir, 'berhenti-' + langkah);
    throw new Berhenti(`Layar menunjukkan "${bahaya}" di langkah ${langkah}. Berhenti total, selesaikan manual di HP. Tidak ada klik tebakan.`);
  }
}

async function langkahKlik(candidates, outDir, langkah, opts = {}) {
  const nodes = await dumpUi(outDir, langkah);
  await cekLayarAman(nodes, outDir, langkah);
  const node = findByText(nodes, candidates, opts);
  if (!node) {
    await screenshot(outDir, 'gagal-' + langkah);
    const terlihat = nodes.map(nodeLabel).filter(Boolean).slice(0, 40).join(' | ');
    throw new Berhenti(`Tombol ${JSON.stringify(candidates)} tidak ketemu di langkah ${langkah}. Teks terlihat: ${terlihat}. Screenshot + hierarchy disimpan, catat label aslinya untuk diperbaiki.`);
  }
  await tapNode(node, langkah);
  return nodes;
}

async function main() {
  if (!QUEUE_DIR || !POSTED_DIR) throw new Berhenti('QUEUE_FOLDER_SHOPEE / POSTED_FOLDER_SHOPEE belum diisi di .env. Jalankan Setup Otomatis dari aplikasi.');
  try { if (fs.existsSync(FLAG_FILE)) fs.unlinkSync(FLAG_FILE); } catch (e) { /* abaikan */ }

  const jobs = scanQueue(QUEUE_DIR);
  if (jobs.length === 0) { log('Antrean Shopee kosong.'); return; }
  const job = readJob(jobs[0], 'Shopee');
  if (job.link) {
    throw new Berhenti(`Job "${job.base}" punya ${job.base}_link.txt (produk). DITOLAK: tempel produk Shopee Video belum dibuktikan live. Hapus file _link.txt untuk upload tanpa produk.`);
  }
  if (/[^\x20-\x7E\n]/.test(job.caption)) {
    throw new Berhenti('Caption mengandung emoji/karakter non-ASCII yang belum bisa diketik andal lewat adb. Hapus dulu untuk tes v0.1.0, atau isi caption manual di layar approval.');
  }

  const outDir = path.join(PROJECT, 'hasil', `shopee-${job.base}-${Date.now()}`);
  log(`Mulai Shopee: ${job.base}.mp4 mode=${APPROVAL ? 'approval' : 'penuh'} (BELUM TERBUKTI LIVE)`);

  // 1. Perangkat
  const devices = await adb(['devices']);
  const baris = devices.stdout.split('\n').slice(1).map((s) => s.trim()).filter(Boolean);
  const siap = baris.filter((s) => /\tdevice$/.test(s));
  if (siap.length === 0) {
    const status = baris.join('; ') || 'tidak ada perangkat';
    throw new Berhenti(`HP belum tercolok/terotorisasi (${status}). Colok USB, nyalakan USB debugging, setujui izin di HP, lalu coba lagi.`);
  }
  if (siap.length > 1) throw new Berhenti('Lebih dari satu HP tercolok. Cabut yang lain agar tidak salah perangkat.');
  log('HP terdeteksi: ' + siap[0]);

  // Layar harus menyala dan tidak terkunci.
  const power = await adbShell('dumpsys power | grep -E "mWakefulness|Display Power"');
  if (/Asleep|OFF/i.test(power)) {
    throw new Berhenti('Layar HP mati/tidur. Nyalakan dan buka kunci layar dulu, tool tidak membuka kunci sendiri.');
  }

  // 2. Dorong video
  await adbShell(`mkdir -p ${REMOTE_DIR}`);
  const remoteFile = `${REMOTE_DIR}/${job.base}.mp4`;
  await adb(['push', job.videoPath, remoteFile], { timeout: 300000 });
  log('Video didorong ke HP: ' + remoteFile);
  await adbShell(`am broadcast -a android.intent.action.MEDIA_SCANNER_SCAN_FILE -d file://${remoteFile}`).catch(() => {});
  await sleep(2000);

  // 3. Buka Shopee
  await adbShell(`monkey -p ${SHOPEE_PACKAGE} -c android.intent.category.LAUNCHER 1`);
  await sleep(6000);
  await screenshot(outDir, '01-shopee-terbuka');
  let nodes = await dumpUi(outDir, '01-shopee-terbuka');
  await cekLayarAman(nodes, outDir, 'buka-shopee');

  // 4. Tab Saya -> Shopee Video -> buat/upload.
  // Bila sudah di halaman yang memuat "Shopee Video", langkah tab dilewati.
  if (!findByText(nodes, ['Shopee Video'], { contains: true })) {
    await langkahKlik(['Saya', 'Me', 'Akun', 'Profile'], outDir, 'tab-saya');
  }
  await langkahKlik(['Shopee Video'], outDir, 'menu-shopee-video', { contains: true });
  await langkahKlik(['Buat Video', 'Upload', 'Unggah', 'Posting', '+', 'Buat'], outDir, 'tombol-buat');

  // 5. Pilih video bernama cocok di galeri.
  nodes = await dumpUi(outDir, '02-galeri');
  await cekLayarAman(nodes, outDir, 'galeri');
  const videoNode = nodes.find((n) => n.bounds && nodeLabel(n).toLowerCase().includes(job.base.toLowerCase()));
  if (!videoNode) {
    await screenshot(outDir, 'gagal-pilih-video');
    throw new Berhenti(`Video "${job.base}" tidak ketemu namanya di galeri Shopee. Screenshot + hierarchy disimpan. Pilih manual untuk tes pertama dan catat labelnya; tool tidak menebak thumbnail.`);
  }
  await tapNode(videoNode, 'pilih-video');

  await langkahKlik(['Berikutnya', 'Lanjut', 'Next', 'Selesai'], outDir, 'berikutnya');
  await screenshot(outDir, '03-editor');
  nodes = await dumpUi(outDir, '03-editor');
  await cekLayarAman(nodes, outDir, 'editor');

  // 6. Caption: kotak EditText pertama yang terlihat.
  const edit = nodes.find((n) => n.bounds && /EditText/.test(n.className));
  if (!edit) {
    await screenshot(outDir, 'gagal-caption');
    throw new Berhenti('Kotak caption tidak ketemu di layar editor. Screenshot + hierarchy disimpan.');
  }
  await tapNode(edit, 'kotak-caption');
  const aman = job.caption.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/ /g, '%s').replace(/\n/g, '%s').replace(/#/g, '\\#').replace(/@/g, '\\@');
  await adbShell(`input text "${aman}"`);
  await sleep(1500);
  await adbShell('input keyevent 111'); // ESC menutup keyboard bila bisa
  await sleep(1000);
  await screenshot(outDir, '04-siap');

  if (APPROVAL) {
    const ok = await tungguApproval(FLAG_FILE, APPROVAL_WAIT_MINUTES, log);
    if (!ok) return;
  }

  await langkahKlik(['Posting', 'Post', 'Upload', 'Unggah', 'Terbitkan'], outDir, 'tombol-posting');
  await sleep(8000);
  await screenshot(outDir, '05-sesudah-posting');
  nodes = await dumpUi(outDir, '05-sesudah-posting');
  const semua = nodes.map(nodeLabel).join(' | ').toLowerCase();
  if (!/(berhasil|terposting|video anda|diposting|sukses)/.test(semua)) {
    throw new Berhenti('Teks berhasil tidak ketemu sesudah klik posting. Cek manual di HP sebelum menjalankan ulang (hindari dobel). Bahan TIDAK dipindah.');
  }

  appendIndex(path.join(PROJECT, 'shopee-posted-index.json'), {
    name: job.base,
    type: 'terposting',
    postedAt: new Date().toISOString(),
  });
  moveToPosted(job, POSTED_DIR, log);
  log(`Selesai Shopee: ${job.base} terposting terverifikasi.`);
}

const releaseLock = (() => {
  try { return acquireLock(path.join(PROJECT, 'shopee-poster.lock'), log); }
  catch (e) { log('BERHENTI: ' + e.message); process.exit(2); }
})();

main()
  .then(() => { releaseLock(); })
  .catch((e) => {
    releaseLock();
    log('BERHENTI: ' + e.message);
    process.exit(2);
  });
