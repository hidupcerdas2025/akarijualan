import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import { open } from "@tauri-apps/plugin-dialog";

const APP_VERSION = "0.1.0";

// ====================================================
// ISI TEKS MANUAL BOOK
// ====================================================
const MANUAL_BOOK_TEXT = `=========================================================
      BUKU PANDUAN PENGGUNA (USER MANUAL)
      AKARIUJUALAN v0.1.0 (TIKTOK WEB PC + SHOPEE VIDEO HP)
=========================================================

STATUS: BELUM TERBUKTI LIVE. Label layar TikTok diambil dari alur
live TikTok Studio 15 Des 2026 (tool lama), tetapi script Node ini
belum pernah jalan ujung ke ujung. Alur Shopee berbasis teks tombol
dari UI hierarchy HP dan juga belum terbukti. Tes pertama WAJIB:
akun kosong/cadangan, mode approval HIDUP, satu video tanpa produk.

DAFTAR ISI:
1. Cara kerja & batasnya
2. Persiapan PC, Chrome, dan HP
3. Folder antrean & penamaan file
4. Mode approval (pengaman utama)
5. Jadwal & tombol-tombol
6. Urutan tes pertama pulang kerja
7. Aturan aman & penanganan berhenti
8. Panduan membuat konten (untuk AI / pembuat konten)

---------------------------------------------------------
BAGIAN 1: CARA KERJA & BATASNYA
---------------------------------------------------------
AkariuJualan terpisah dari AkariuPost. AkariuPost memakai API resmi
Meta (Threads/IG/Facebook). AkariuJualan menggerakkan aplikasi asli:
- TikTok: Chrome di PC membuka TikTok Studio upload, mengisi file,
  caption, dan jadwal native bila diminta.
- Shopee: HP Android tercolok USB dikendalikan lewat ADB, aplikasi
  Shopee dibuka dan tombolnya disentuh mengikuti teks yang tampil
  di UI hierarchy, bukan koordinat buta.
Satu profil = satu antrean dengan dua subfolder modul. Satu jam
posting = satu konten per modul. Urutan tayang = date modified
file PALING TUA dulu.

BATAS v0.1.0 (jujur, belum terbukti):
- Produk/keranjang kuning BELUM bisa. Job dengan file nama_link.txt
  DITOLAK dengan pesan jelas, karena alur Add link TikTok dan tempel
  produk Shopee belum dibuktikan live. Posting tanpa produk dulu.
- TikTok hanya video mp4 (carousel tool lama belum dibawa).
- Caption Shopee belum bisa emoji/karakter non-ASCII (ketik ADB).
- Tampilan berubah = berhenti + screenshot, tidak menebak klik.

---------------------------------------------------------
BAGIAN 2: PERSIAPAN PC, CHROME, DAN HP
---------------------------------------------------------
PC:
1. Node.js terpasang (tombol Deteksi mengisi jalur node.exe).
2. Google Chrome terpasang (tombol Deteksi mengisi chrome.exe).
3. Folder Proyek khusus, misal C:\\AkariuJualan. Klik
   "⚡ Setup Otomatis" sekali: script, .env, subfolder antrean,
   dan npm install (playwright-core + dotenv) disiapkan.
4. Login TikTok manual sekali: klik "Buka Chrome Login TikTok",
   login di jendela itu (QR/kata sandi tangan sendiri), lalu TUTUP
   Chrome itu sebelum menjalankan poster. Profil Chrome ini khusus
   satu akun; jangan dipakai bergantian akun.

HP (Shopee):
1. HP Android tercolok kabel USB ke PC yang menjalankan aplikasi.
2. Nyalakan Developer Options + USB debugging, setujui izin
   "Allow USB debugging" di HP.
3. Aplikasi Shopee terpasang dan SUDAH login akun yang benar.
4. adb.exe tersedia (Android SDK Platform Tools), isi jalurnya,
   klik "Cek HP Tercolok" sampai statusnya terotorisasi.
5. Saat jadwal jalan: HP tercolok, layar menyala, tidak terkunci.
   Tool tidak membuka kunci layar dan tidak menyimpan kata sandi.

---------------------------------------------------------
BAGIAN 3: FOLDER ANTREAN & PENAMAAN FILE
---------------------------------------------------------
Folder Queue dan Posted yang dipilih adalah AKAR. Bahan masuk
subfolder modulnya (dibuat Setup Otomatis):
- queue/tiktok    dan posted/tiktok
- queue/shopee    dan posted/shopee
Bahan di akar queue tidak dibaca. Tiap profil foldernya sendiri;
dua profil jangan diarahkan ke folder yang sama.

Penamaan (nama dasar bebas, akhiran wajib):
- nama.mp4        video vertikal, misal 1080x1920
- nama.txt        caption persis seperti akan tampil (UTF-8,
                  hashtag di dalam caption)
- nama_link.txt   PENANDA PRODUK: saat ini job-nya DITOLAK
                  (alur produk belum terbukti). Jangan buat file
                  ini untuk tes tanpa produk.
Contoh paket: cukur01.mp4 + cukur01.txt masuk queue/tiktok.
Bahan yang sama boleh disalin ke queue/shopee dengan nama sama.

Caption TikTok maks 4.000 karakter. Caption Shopee v0.1.0 hanya
huruf ASCII (tanpa emoji). File lama yang baru disalin bisa
melompat ke depan antrean; mengedit caption membuat urutan mundur.

---------------------------------------------------------
BAGIAN 4: MODE APPROVAL (PENGAMAN UTAMA)
---------------------------------------------------------
Bawaan HIDUP. Script mengisi semuanya lalu BERHENTI sebelum tombol
terakhir (Post/Schedule TikTok, Posting Shopee), menyimpan
screenshot di folder proyek/hasil, dan menunggu persetujuan:
- Periksa layar Chrome/HP + screenshot hasil.
- Bila benar, klik tombol hijau "✅ Setujui" modul itu di aplikasi.
- Bila tidak disetujui dalam batas waktu (bawaan 15 menit), proses
  berhenti TANPA posting dan bahan tetap di antrean.
Matikan approval hanya sesudah tes approval bersih berkali-kali.
Jadwal harian dengan approval HIDUP akan berhenti dan batal sendiri
bila tidak ada yang menyetujui; itu memang pengamannya.

---------------------------------------------------------
BAGIAN 5: JADWAL & TOMBOL-TOMBOL
---------------------------------------------------------
- Jam posting terpisah per modul, format 24 jam (09:00, 19:30).
- Tombol ungu "▶ Aktifkan Jadwal" memasang Task Scheduler harian
  kedua modul aktif. Tugas berjalan sebagai pengguna yang login
  (bukan SYSTEM) agar jendela Chrome terlihat; PC harus login dan
  layar tidak terkunci pada jamnya. Mengganti jam saja belum
  memasang jadwal, klik Aktifkan lagi.
- Tombol merah "⏹ Matikan Jadwal" mencabut semua jadwal profil.
- "Jalankan TikTok Sekarang" / "Jalankan Shopee Sekarang" membuka
  jendela konsol berisi log; untuk tes pertama pakai tombol ini,
  bukan jadwal.
- Jadwal native TikTok (opsional): isi tanggal-jam di kolom jadwal
  native sebelum Jalankan TikTok Sekarang; script memasang Schedule
  di TikTok Studio. Kosongkan untuk posting langsung. Bentuk pemilih
  jadwal belum terbukti; bila beda, script berhenti + screenshot.
- Setup Otomatis diulang hanya bila update membawa script baru,
  folder diganti, atau jalur program diganti.

---------------------------------------------------------
BAGIAN 6: URUTAN TES PERTAMA PULANG KERJA
---------------------------------------------------------
1. Install aplikasi, isi Folder Proyek, Deteksi node/Chrome/adb,
   klik Setup Otomatis sampai npm install selesai.
2. Buka Chrome Login TikTok, login akun KOSONG/cadangan, tutup.
3. Masukkan satu video tes tanpa produk ke queue/tiktok
   (nama.mp4 + nama.txt), approval HIDUP, Jalankan TikTok Sekarang.
   Periksa screenshot hasil/02-siap; bila caption/privasi Everyone
   benar, klik Setujui TikTok. Verifikasi di TikTok Studio Posts
   dan bahan pindah ke posted/tiktok.
4. Colok HP, Cek HP Tercolok, masukkan video tes yang sama ke
   queue/shopee, Jalankan Shopee Sekarang dengan akun cadangan.
   Amati tiap langkah; bila berhenti, simpan screenshot + file .xml
   di folder hasil, itu bahan perbaikan label tombolnya.
5. Sesudah kedua modul terbukti approval, baru coba jadwal harian.
6. Produk/keranjang kuning dibuktikan belakangan sebagai tahap
   tersendiri, jangan dicampur tes pertama.

---------------------------------------------------------
BAGIAN 7: ATURAN AMAN & PENANGANAN BERHENTI
---------------------------------------------------------
- Ritme manusia: jeda antar-upload, jangan ngebut banyak akun.
  Otomasi layar lebih rawan dianggap tidak wajar daripada API.
- Berhenti total bila captcha, checkpoint, verifikasi, login ulang,
  atau tampilan berubah. Selesaikan manual; jangan jalankan ulang
  buta, apalagi sesudah klik tombol terakhir (risiko dobel).
- Bahan hanya pindah ke posted sesudah terverifikasi tayang.
  Bila verifikasi gagal, bahan tetap di antrean dan log menjelaskan.
- Satu profil Chrome = satu akun TikTok. Satu HP = satu akun Shopee
  pada satu waktu; ganti akun = login ulang manual.
- Log: tiktok-poster.log dan shopee-poster.log di folder proyek.
  Screenshot + hierarchy: folder proyek/hasil.

---------------------------------------------------------
BAGIAN 8: PANDUAN MEMBUAT KONTEN (UNTUK AI / PEMBUAT KONTEN)
---------------------------------------------------------
Bagian ini boleh disalin utuh ke AI lain pembuat bahan. Satu
konten = satu paket file nama dasar sama, masuk subfolder modul:
- TikTok  -> queue/tiktok : nama.mp4 + nama.txt
- Shopee  -> queue/shopee : nama.mp4 + nama.txt
Video vertikal 1080x1920. Caption UTF-8 persis tampil, hashtag di
dalam caption. TikTok maks 4.000 karakter. Shopee tanpa emoji
dulu. JANGAN buat nama_link.txt sampai alur produk terbukti.
Satu jam satu konten per modul, urutan date modified tertua.
`;

interface Profile {
  id: string;
  name: string;
  tiktok_enabled: boolean;
  shopee_enabled: boolean;
  approval_mode: boolean;
  approval_wait_minutes: number;
  queue_folder: string;
  posted_folder: string;
  project_folder: string;
  node_exe_path: string;
  chrome_exe_path: string;
  adb_exe_path: string;
  tiktok_profile_dir: string;
  tiktok_times: string[];
  shopee_times: string[];
}

interface ProfileSummary {
  id: string;
  name: string;
}

interface PostedEntry {
  name: string | null;
  post_type: string | null;
  posted_at: string | null;
}

interface DashboardState {
  queue_tiktok: string[];
  queue_shopee: string[];
  posted_tiktok: PostedEntry[];
  posted_shopee: PostedEntry[];
}

type Tab = "pengaturan" | "antrean" | "manual";

function nextSlots(times: string[], count: number): string[] {
  const slots: Date[] = [];
  const now = new Date();
  for (let day = 0; day < 14 && slots.length < count + times.length; day++) {
    for (const t of times) {
      const [h, m] = t.split(":").map(Number);
      if (isNaN(h) || isNaN(m)) continue;
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + day, h, m);
      if (d > now) slots.push(d);
    }
  }
  slots.sort((a, b) => a.getTime() - b.getTime());
  return slots
    .slice(0, count)
    .map((d) => d.toLocaleString("id-ID", { weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }));
}

export default function App() {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [profiles, setProfiles] = useState<ProfileSummary[]>([]);
  const [dashboard, setDashboard] = useState<DashboardState | null>(null);
  const [tab, setTab] = useState<Tab>("pengaturan");
  const [log, setLog] = useState<string>("");
  const [busy, setBusy] = useState(false);
  const [scheduleAt, setScheduleAt] = useState("");
  const [theme, setTheme] = useState<string>(() => localStorage.getItem("akarijualan-theme") || "dark");

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem("akarijualan-theme", theme);
  }, [theme]);

  async function refreshDashboard(id: string) {
    try {
      const d = await invoke<DashboardState>("get_dashboard_data", { profileId: id });
      setDashboard(d);
    } catch (e) {
      setLog(String(e));
    }
  }

  useEffect(() => {
    (async () => {
      try {
        const list = await invoke<ProfileSummary[]>("list_profiles");
        setProfiles(list);
        const active = await invoke<Profile>("get_active_profile");
        setProfile(active);
        await refreshDashboard(active.id);
      } catch (e) {
        setLog("Gagal memuat profil: " + String(e));
      }
    })();
  }, []);

  function update(patch: Partial<Profile>) {
    setProfile((p) => (p ? { ...p, ...patch } : p));
  }

  async function run(label: string, fn: () => Promise<string | string[]>) {
    setBusy(true);
    try {
      const result = await fn();
      setLog(Array.isArray(result) ? result.join("\n") : result);
      if (profile) await refreshDashboard(profile.id);
    } catch (e) {
      setLog(label + " gagal: " + String(e));
    } finally {
      setBusy(false);
    }
  }

  async function pickFolder(field: keyof Profile) {
    const selected = await open({ directory: true, multiple: false });
    if (typeof selected === "string") update({ [field]: selected } as Partial<Profile>);
  }

  async function pickFile(field: keyof Profile) {
    const selected = await open({ directory: false, multiple: false });
    if (typeof selected === "string") update({ [field]: selected } as Partial<Profile>);
  }

  async function switchProfile(id: string) {
    const p = await invoke<Profile>("load_profile", { id });
    setProfile(p);
    await refreshDashboard(p.id);
  }

  if (!profile) {
    return (
      <div className="container">
        <h1>AkariuJualan</h1>
        <p className="subtitle">Memuat profil...</p>
        {log && <div className="log-box">{log}</div>}
      </div>
    );
  }

  const tiktokSlots = nextSlots(profile.tiktok_times, dashboard?.queue_tiktok.length || 0);
  const shopeeSlots = nextSlots(profile.shopee_times, dashboard?.queue_shopee.length || 0);

  function timesEditor(field: "tiktok_times" | "shopee_times") {
    const times = profile![field];
    return (
      <div>
        <span className="field-label">Jam posting (24 jam, satu jam satu konten)</span>
        <div className="times-row">
          {times.map((t, i) => (
            <span className="time-chip" key={i}>
              <input
                type="time"
                value={t}
                onChange={(e) => {
                  const next = [...times];
                  next[i] = e.target.value;
                  update({ [field]: next } as Partial<Profile>);
                }}
              />
              <button onClick={() => update({ [field]: times.filter((_, j) => j !== i) } as Partial<Profile>)}>✕</button>
            </span>
          ))}
          <button onClick={() => update({ [field]: [...times, "19:00"] } as Partial<Profile>)}>+ Jam</button>
        </div>
      </div>
    );
  }

  function queuePanel(title: string, cls: string, queue: string[], slots: string[], posted: PostedEntry[]) {
    return (
      <div className={`dashboard-panel ${cls}`}>
        <h2>{title}</h2>
        <div className="muted">
          Antrean berikutnya: {queue.length > 0 ? queue[0] : "(kosong)"} · total {queue.length} konten
        </div>
        {queue.length > 0 && (
          <ol className="queue-list">
            {queue.map((name, i) => (
              <li key={name + i}>
                {name} <span className="muted">— proyeksi {slots[i] || "-"}</span>
              </li>
            ))}
          </ol>
        )}
        <div className="muted" style={{ marginTop: 12 }}>
          Terakhir tayang:{" "}
          {posted.length > 0
            ? `${posted[posted.length - 1].name || "-"} (${posted[posted.length - 1].post_type || "-"}, ${posted[posted.length - 1].posted_at || "-"})`
            : "belum ada"}
        </div>
      </div>
    );
  }

  return (
    <div className="container">
      <div className="header-row">
        <h1>AkariuJualan v{APP_VERSION}</h1>
        <button onClick={() => setTheme(theme === "dark" ? "light" : "dark")}>
          {theme === "dark" ? "☀️ Terang" : "🌙 Gelap"}
        </button>
      </div>
      <p className="subtitle">
        Autopost TikTok (web PC) + Shopee Video (HP tercolok), dua modul satu antrean. Status v0.1.0:{" "}
        <strong>belum terbukti live</strong> — tes pertama akun kosong, mode approval hidup.
      </p>

      <div className="tabs">
        <button className={`tab-btn ${tab === "pengaturan" ? "active" : ""}`} onClick={() => setTab("pengaturan")}>
          ⚙️ Pengaturan
        </button>
        <button className={`tab-btn ${tab === "antrean" ? "active" : ""}`} onClick={() => { setTab("antrean"); refreshDashboard(profile.id); }}>
          📅 Antrean
        </button>
        <button className={`tab-btn ${tab === "manual" ? "active" : ""}`} onClick={() => setTab("manual")}>
          📖 Manual Book
        </button>
      </div>

      {tab === "pengaturan" && (
        <>
          <section>
            <h2>Profil</h2>
            <div className="row">
              <select value={profile.id} onChange={(e) => switchProfile(e.target.value)} style={{ flex: 1 }}>
                {profiles.map((p) => (
                  <option key={p.id} value={p.id}>{p.name}</option>
                ))}
              </select>
              <button disabled={busy} onClick={() => run("Buat profil", async () => {
                const p = await invoke<Profile>("create_profile", { name: "Profil " + (profiles.length + 1) });
                setProfiles(await invoke<ProfileSummary[]>("list_profiles"));
                setProfile(p);
                return "Profil baru dibuat: " + p.name;
              })}>+ Profil</button>
              <button disabled={busy || profiles.length <= 1} onClick={() => run("Hapus profil", async () => {
                const list = await invoke<ProfileSummary[]>("delete_profile", { id: profile.id });
                setProfiles(list);
                const active = await invoke<Profile>("get_active_profile");
                setProfile(active);
                return "Profil dihapus, jadwalnya dicabut.";
              })}>Hapus</button>
            </div>
            <span className="field-label">Nama profil</span>
            <input type="text" value={profile.name} onChange={(e) => update({ name: e.target.value })} />
            <label className="check-row">
              <input type="checkbox" checked={profile.approval_mode} onChange={(e) => update({ approval_mode: e.target.checked })} />
              <span>
                <strong>Mode approval (bawaan hidup)</strong> — berhenti sebelum tombol terakhir + screenshot, menunggu tombol
                Setujui. Matikan hanya sesudah tes approval bersih berkali-kali.
              </span>
            </label>
            <span className="field-label">Batas tunggu approval (menit)</span>
            <input
              type="number" min={1} max={120} value={profile.approval_wait_minutes}
              onChange={(e) => update({ approval_wait_minutes: Number(e.target.value) || 15 })}
              style={{ maxWidth: 160 }}
            />
          </section>

          <section>
            <h2>Folder &amp; Program</h2>
            <span className="field-label">Folder Queue (akar, bahan masuk subfolder tiktok/ dan shopee/)</span>
            <div className="row">
              <input type="text" value={profile.queue_folder} onChange={(e) => update({ queue_folder: e.target.value })} />
              <button onClick={() => pickFolder("queue_folder")}>Pilih</button>
            </div>
            <span className="field-label">Folder Posted (akar arsip sukses tayang)</span>
            <div className="row">
              <input type="text" value={profile.posted_folder} onChange={(e) => update({ posted_folder: e.target.value })} />
              <button onClick={() => pickFolder("posted_folder")}>Pilih</button>
            </div>
            <span className="field-label">Folder Proyek (script, .env, log, hasil screenshot)</span>
            <div className="row">
              <input type="text" value={profile.project_folder} onChange={(e) => update({ project_folder: e.target.value })} placeholder="C:\AkariuJualan" />
              <button onClick={() => pickFolder("project_folder")}>Pilih</button>
            </div>
            <span className="field-label">Path node.exe</span>
            <div className="row">
              <input type="text" value={profile.node_exe_path} onChange={(e) => update({ node_exe_path: e.target.value })} />
              <button onClick={() => run("Deteksi node", async () => {
                const p = await invoke<string>("detect_node_path");
                update({ node_exe_path: p });
                return "node.exe: " + p;
              })}>Deteksi</button>
              <button onClick={() => pickFile("node_exe_path")}>Pilih</button>
            </div>
            <span className="field-label">Path chrome.exe</span>
            <div className="row">
              <input type="text" value={profile.chrome_exe_path} onChange={(e) => update({ chrome_exe_path: e.target.value })} />
              <button onClick={() => run("Deteksi Chrome", async () => {
                const p = await invoke<string>("detect_chrome_path");
                update({ chrome_exe_path: p });
                return "chrome.exe: " + p;
              })}>Deteksi</button>
              <button onClick={() => pickFile("chrome_exe_path")}>Pilih</button>
            </div>
            <span className="field-label">Path adb.exe (Android SDK Platform Tools)</span>
            <div className="row">
              <input type="text" value={profile.adb_exe_path} onChange={(e) => update({ adb_exe_path: e.target.value })} />
              <button onClick={() => run("Deteksi adb", async () => {
                const p = await invoke<string>("detect_adb_path");
                update({ adb_exe_path: p });
                return "adb.exe: " + p;
              })}>Deteksi</button>
              <button onClick={() => pickFile("adb_exe_path")}>Pilih</button>
            </div>
            <div className="row" style={{ marginTop: 16 }}>
              <button disabled={busy} onClick={() => run("Setup Otomatis", () => invoke<string[]>("setup_project", { profile }))}>
                ⚡ Setup Otomatis
              </button>
              <button disabled={busy} onClick={() => run("Simpan profil", async () => {
                await invoke("save_profile", { profile });
                return "Profil disimpan, .env disinkronkan.";
              })}>💾 Simpan Profil</button>
            </div>
            <span className="hint">Setup Otomatis menulis script + .env, membuat subfolder tiktok/shopee, dan npm install. Ulangi hanya bila update membawa script baru atau folder diganti.</span>
          </section>

          <section className="platform-tiktok">
            <h2>🎵 Modul TikTok (web PC)</h2>
            <label className="check-row">
              <input type="checkbox" checked={profile.tiktok_enabled} onChange={(e) => update({ tiktok_enabled: e.target.checked })} />
              <span>Modul TikTok aktif</span>
            </label>
            <span className="field-label">Folder profil Chrome TikTok (kosong = folder proyek\chrome-profile-tiktok)</span>
            <div className="row">
              <input type="text" value={profile.tiktok_profile_dir} onChange={(e) => update({ tiktok_profile_dir: e.target.value })} />
              <button onClick={() => pickFolder("tiktok_profile_dir")}>Pilih</button>
            </div>
            {timesEditor("tiktok_times")}
            <span className="field-label">Jadwal native TikTok untuk jalan manual (opsional, kosong = posting langsung)</span>
            <input type="datetime-local" value={scheduleAt} onChange={(e) => setScheduleAt(e.target.value)} style={{ maxWidth: 280 }} />
            <div className="row" style={{ marginTop: 14 }}>
              <button disabled={busy} onClick={() => run("Buka Chrome login", () => invoke<string>("open_tiktok_login", { profile }))}>
                🔐 Buka Chrome Login TikTok
              </button>
              <button disabled={busy} onClick={() => run("Jalankan TikTok", () =>
                invoke<string>("run_poster_now", { profile, module: "tiktok", scheduleAt: scheduleAt || null }))}>
                ▶ Jalankan TikTok Sekarang
              </button>
              <button className="btn-approve" disabled={busy} onClick={() => run("Setujui TikTok", () =>
                invoke<string>("approve_pending", { profile, module: "tiktok" }))}>
                ✅ Setujui TikTok
              </button>
            </div>
            <span className="hint">Login manual sekali di profil Chrome itu, lalu tutup Chrome sebelum poster jalan. Job dengan nama_link.txt ditolak: Add link belum terbukti.</span>
          </section>

          <section className="platform-shopee">
            <h2>🛍️ Modul Shopee Video (HP tercolok ADB)</h2>
            <label className="check-row">
              <input type="checkbox" checked={profile.shopee_enabled} onChange={(e) => update({ shopee_enabled: e.target.checked })} />
              <span>Modul Shopee aktif</span>
            </label>
            {timesEditor("shopee_times")}
            <div className="row" style={{ marginTop: 14 }}>
              <button disabled={busy} onClick={() => run("Cek HP", () => invoke<string>("check_adb_device", { profile }))}>
                📱 Cek HP Tercolok
              </button>
              <button disabled={busy} onClick={() => run("Jalankan Shopee", () =>
                invoke<string>("run_poster_now", { profile, module: "shopee", scheduleAt: null }))}>
                ▶ Jalankan Shopee Sekarang
              </button>
              <button className="btn-approve" disabled={busy} onClick={() => run("Setujui Shopee", () =>
                invoke<string>("approve_pending", { profile, module: "shopee" }))}>
                ✅ Setujui Shopee
              </button>
            </div>
            <span className="hint">HP tercolok USB debugging, aplikasi Shopee sudah login, layar menyala tidak terkunci. Alur klik berbasis teks tombol UI hierarchy, belum terbukti live.</span>
          </section>

          <section>
            <h2>Jadwal Harian</h2>
            <div className="row">
              <button className="btn-primary" disabled={busy} onClick={() => run("Aktifkan jadwal", () => invoke<string[]>("apply_schedule", { profile }))}>
                ▶ Aktifkan Jadwal (Simpan &amp; Terapkan)
              </button>
              <button className="btn-danger" disabled={busy} onClick={() => run("Matikan jadwal", () => invoke<string[]>("disable_schedule", { profile }))}>
                ⏹ Matikan Jadwal
              </button>
            </div>
            <span className="hint">Jadwal berjalan sebagai pengguna yang login; PC harus login dan layar tidak terkunci pada jamnya. Dengan approval hidup, jadwal berhenti dan batal sendiri bila tidak disetujui.</span>
          </section>
        </>
      )}

      {tab === "antrean" && dashboard && (
        <>
          <div className="dashboard-grid">
            {queuePanel("🎵 Antrean TikTok", "platform-tiktok", dashboard.queue_tiktok, tiktokSlots, dashboard.posted_tiktok)}
            {queuePanel("🛍️ Antrean Shopee", "platform-shopee", dashboard.queue_shopee, shopeeSlots, dashboard.posted_shopee)}
          </div>
          <p className="muted" style={{ marginTop: 14 }}>
            Urutan date modified tertua dulu, satu jam satu konten per modul. Proyeksi jam mengikuti jam posting profil;
            jadwal baru terpasang sesudah tombol Aktifkan Jadwal diklik.
          </p>
          <button disabled={busy} onClick={() => refreshDashboard(profile.id)}>🔄 Muat Ulang Antrean</button>
        </>
      )}

      {tab === "manual" && (
        <section>
          <h2>📖 Manual Book AkariuJualan v{APP_VERSION}</h2>
          <div className="manual-text">{MANUAL_BOOK_TEXT}</div>
        </section>
      )}

      {log && (
        <section>
          <h2>Log</h2>
          <div className="log-box">{log}</div>
        </section>
      )}
    </div>
  );
}
