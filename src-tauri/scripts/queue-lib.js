// queue-lib.js — logika antrean bersama AkariuJualan (TikTok + Shopee).
// Penamaan bahan: nama.mp4 + nama.txt (caption) [+ nama_link.txt].
// Urutan: date modified tertua dulu, satu kali jalan satu konten.
const fs = require('fs');
const path = require('path');

class Berhenti extends Error {}

function stamp() {
  return new Date().toISOString();
}

function makeLogger(logFile) {
  return function log(msg) {
    const line = `[${stamp()}] ${msg}`;
    console.log(line);
    try { fs.appendFileSync(logFile, line + '\n', 'utf8'); } catch (e) { /* log gagal bukan alasan berhenti */ }
  };
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

// Kunci anti-dobel per modul. Kunci basi (>2 jam) dianggap sisa proses mati.
function acquireLock(lockFile, log) {
  if (fs.existsSync(lockFile)) {
    const ageMs = Date.now() - fs.statSync(lockFile).mtimeMs;
    if (ageMs < 2 * 60 * 60 * 1000) {
      throw new Berhenti(`Proses lain masih berjalan (kunci ${path.basename(lockFile)}). Berhenti agar tidak dobel.`);
    }
    log('Kunci basi ditemukan, diambil alih.');
  }
  fs.writeFileSync(lockFile, String(process.pid), 'utf8');
  return () => { try { fs.unlinkSync(lockFile); } catch (e) { /* abaikan */ } };
}

// Daftar job dari folder antrean platform, terurut date modified tertua.
function scanQueue(queueDir) {
  if (!queueDir || !fs.existsSync(queueDir)) return [];
  const jobs = [];
  for (const name of fs.readdirSync(queueDir)) {
    if (!/\.mp4$/i.test(name)) continue;
    const base = name.replace(/\.mp4$/i, '');
    const videoPath = path.join(queueDir, name);
    const captionPath = path.join(queueDir, base + '.txt');
    const linkPath = path.join(queueDir, base + '_link.txt');
    let earliest = fs.statSync(videoPath).mtimeMs;
    for (const p of [captionPath, linkPath]) {
      if (fs.existsSync(p)) earliest = Math.min(earliest, fs.statSync(p).mtimeMs);
    }
    jobs.push({ base, videoPath, captionPath, linkPath, earliest });
  }
  jobs.sort((a, b) => a.earliest - b.earliest || a.base.localeCompare(b.base));
  return jobs;
}

function readJob(job, platformLabel) {
  if (!fs.existsSync(job.captionPath)) {
    throw new Berhenti(`Caption ${job.base}.txt tidak ada di antrean ${platformLabel}. Berhenti, perbaiki dulu.`);
  }
  const caption = fs.readFileSync(job.captionPath, 'utf8').trim();
  if (!caption) throw new Berhenti(`Caption ${job.base}.txt kosong. Berhenti.`);
  const link = fs.existsSync(job.linkPath)
    ? fs.readFileSync(job.linkPath, 'utf8').trim()
    : '';
  return { ...job, caption, link };
}

function moveToPosted(job, postedDir, log) {
  fs.mkdirSync(postedDir, { recursive: true });
  for (const p of [job.videoPath, job.captionPath, job.linkPath]) {
    if (fs.existsSync(p)) {
      const dest = path.join(postedDir, path.basename(p));
      fs.renameSync(p, dest);
      log(`Dipindah ke posted: ${path.basename(p)}`);
    }
  }
}

function appendIndex(indexFile, entry) {
  let arr = [];
  if (fs.existsSync(indexFile)) {
    try { arr = JSON.parse(fs.readFileSync(indexFile, 'utf8')); } catch (e) { arr = []; }
  }
  arr.push(entry);
  fs.writeFileSync(indexFile, JSON.stringify(arr, null, 2), 'utf8');
}

// Mode approval: berhenti sebelum tombol terakhir, tunggu file bendera
// persetujuan dibuat (tombol "Setujui" di aplikasi) sampai batas waktu.
// Mengembalikan true bila disetujui, false bila waktu habis (tidak posting).
async function tungguApproval(flagFile, waitMinutes, log) {
  // Bendera lama dibersihkan di awal jalan oleh script pemanggil, bukan di
  // sini, agar persetujuan yang diklik lebih awal tidak ikut terhapus.
  log(`MODE APPROVAL: berhenti sebelum tombol terakhir. Periksa screenshot, lalu klik tombol Setujui di aplikasi (atau buat file ${flagFile}) dalam ${waitMinutes} menit untuk melanjutkan. Lewat dari itu proses berhenti tanpa posting.`);
  const deadline = Date.now() + waitMinutes * 60 * 1000;
  while (Date.now() < deadline) {
    if (fs.existsSync(flagFile)) {
      try { fs.unlinkSync(flagFile); } catch (e) { /* abaikan */ }
      log('Persetujuan diterima, melanjutkan ke tombol terakhir.');
      return true;
    }
    await sleep(3000);
  }
  log('Waktu approval habis, berhenti TANPA posting. Bahan tetap di antrean.');
  return false;
}

module.exports = { Berhenti, makeLogger, sleep, acquireLock, scanQueue, readJob, moveToPosted, appendIndex, tungguApproval };
