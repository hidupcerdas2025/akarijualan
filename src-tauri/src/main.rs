#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

// main.rs
// Backend Tauri AkariuJualan v0.1.0: autopost TikTok (web PC) + Shopee
// Video (HP tercolok ADB), dua modul satu antrean. Terpisah dari
// AkariuPost (API resmi Meta). BELUM TERBUKTI LIVE: label TikTok dari
// alur live tool lama, alur Shopee berbasis UI hierarchy dan berhenti
// bila tampilan tidak dikenal. Mode approval bawaan HIDUP.

use serde::{Deserialize, Serialize};
use std::fs;
use std::process::Command;
use std::time::{SystemTime, UNIX_EPOCH};
use tauri::Manager;

#[cfg(windows)]
use std::os::windows::process::CommandExt;

#[cfg(windows)]
const CREATE_NO_WINDOW: u32 = 0x08000000;

fn hidden_command(program: &str) -> Command {
    let mut cmd = Command::new(program);
    #[cfg(windows)]
    {
        cmd.creation_flags(CREATE_NO_WINDOW);
    }
    cmd
}

// ====== SCRIPT DIEMBED LANGSUNG KE DALAM APLIKASI ======
const SCRIPT_QUEUE_LIB: &str = include_str!("../scripts/queue-lib.js");
const SCRIPT_TIKTOK_POSTER: &str = include_str!("../scripts/tiktok-poster.js");
const SCRIPT_SHOPEE_POSTER: &str = include_str!("../scripts/shopee-poster.js");
const SCRIPT_PACKAGE_JSON: &str = include_str!("../scripts/package.json");

// ====== STRUKTUR DATA ======

fn default_true() -> bool {
    true
}

#[derive(Serialize, Deserialize, Clone, Default)]
#[serde(default)]
struct Profile {
    id: String,
    name: String,
    tiktok_enabled: bool,
    shopee_enabled: bool,
    // Mode approval: berhenti sebelum tombol terakhir + screenshot,
    // menunggu persetujuan. Bawaan HIDUP, matikan hanya sesudah tes
    // approval bersih berkali-kali.
    #[serde(default = "default_true")]
    approval_mode: bool,
    approval_wait_minutes: u32,
    queue_folder: String,
    posted_folder: String,
    project_folder: String,
    node_exe_path: String,
    chrome_exe_path: String,
    adb_exe_path: String,
    tiktok_profile_dir: String,
    tiktok_times: Vec<String>,
    shopee_times: Vec<String>,
}

#[derive(Serialize, Deserialize, Clone, Default)]
struct ProfilesStore {
    profiles: Vec<Profile>,
    active_profile_id: String,
}

#[derive(Serialize, Clone)]
struct ProfileSummary {
    id: String,
    name: String,
}

#[derive(Serialize, Clone)]
struct PostedEntry {
    name: Option<String>,
    post_type: Option<String>,
    posted_at: Option<String>,
}

#[derive(Serialize)]
struct DashboardState {
    queue_tiktok: Vec<String>,
    queue_shopee: Vec<String>,
    posted_tiktok: Vec<PostedEntry>,
    posted_shopee: Vec<PostedEntry>,
}

fn new_profile_id() -> String {
    let millis = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis())
        .unwrap_or(0);
    format!("p{millis}")
}

fn default_profile(name: &str) -> Profile {
    let mut p = Profile::default();
    p.id = new_profile_id();
    p.name = name.to_string();
    p.tiktok_enabled = true;
    p.shopee_enabled = true;
    p.approval_mode = true;
    p.approval_wait_minutes = 15;
    p.tiktok_times = vec!["09:00".to_string()];
    p.shopee_times = vec!["10:00".to_string()];
    p
}

fn slugify(input: &str) -> String {
    let cleaned: String = input
        .trim()
        .chars()
        .map(|c| if c.is_ascii_alphanumeric() { c } else { '_' })
        .collect();
    if cleaned.is_empty() {
        "profil".to_string()
    } else {
        cleaned
    }
}

// ====================================================
// PENYIMPANAN profiles.json
// ====================================================

fn profiles_file_path(app: &tauri::AppHandle) -> Result<std::path::PathBuf, String> {
    let dir = app
        .path()
        .app_data_dir()
        .map_err(|e| format!("Gagal menemukan folder data aplikasi: {e}"))?;
    if !dir.exists() {
        fs::create_dir_all(&dir).map_err(|e| format!("Gagal membuat folder data: {e}"))?;
    }
    Ok(dir.join("profiles.json"))
}

fn read_store(app: &tauri::AppHandle) -> Result<ProfilesStore, String> {
    let path = profiles_file_path(app)?;
    if !path.exists() {
        let default = default_profile("Profil 1");
        let store = ProfilesStore {
            active_profile_id: default.id.clone(),
            profiles: vec![default],
        };
        write_store(app, &store)?;
        return Ok(store);
    }
    let content = fs::read_to_string(&path).map_err(|e| format!("Gagal membaca profiles.json: {e}"))?;
    serde_json::from_str(&content).map_err(|e| format!("profiles.json rusak/tidak valid: {e}"))
}

fn write_store(app: &tauri::AppHandle, store: &ProfilesStore) -> Result<(), String> {
    let path = profiles_file_path(app)?;
    let content = serde_json::to_string_pretty(store)
        .map_err(|e| format!("Gagal mengubah profiles jadi JSON: {e}"))?;
    fs::write(&path, content).map_err(|e| format!("Gagal menyimpan profiles.json: {e}"))
}

#[tauri::command]
fn list_profiles(app: tauri::AppHandle) -> Result<Vec<ProfileSummary>, String> {
    let store = read_store(&app)?;
    Ok(store
        .profiles
        .iter()
        .map(|p| ProfileSummary { id: p.id.clone(), name: p.name.clone() })
        .collect())
}

#[tauri::command]
fn get_active_profile(app: tauri::AppHandle) -> Result<Profile, String> {
    let store = read_store(&app)?;
    if let Some(p) = store.profiles.iter().find(|p| p.id == store.active_profile_id) {
        return Ok(p.clone());
    }
    if let Some(p) = store.profiles.first() {
        return Ok(p.clone());
    }
    Err("Tidak ada profil sama sekali.".into())
}

#[tauri::command]
fn load_profile(app: tauri::AppHandle, id: String) -> Result<Profile, String> {
    let store = read_store(&app)?;
    store
        .profiles
        .iter()
        .find(|p| p.id == id)
        .cloned()
        .ok_or_else(|| format!("Profil dengan id {id} tidak ditemukan."))
}

#[tauri::command]
fn create_profile(app: tauri::AppHandle, name: String) -> Result<Profile, String> {
    let mut store = read_store(&app)?;
    let new_p = default_profile(if name.trim().is_empty() { "Profil Baru" } else { &name });
    store.profiles.push(new_p.clone());
    store.active_profile_id = new_p.id.clone();
    write_store(&app, &store)?;
    Ok(new_p)
}

#[tauri::command]
fn delete_profile(app: tauri::AppHandle, id: String) -> Result<Vec<ProfileSummary>, String> {
    let mut store = read_store(&app)?;
    if let Some(p) = store.profiles.iter().find(|p| p.id == id) {
        cleanup_tasks_for_profile(&p.name);
    }
    store.profiles.retain(|p| p.id != id);
    if store.active_profile_id == id {
        store.active_profile_id = store.profiles.first().map(|p| p.id.clone()).unwrap_or_default();
    }
    write_store(&app, &store)?;
    Ok(store
        .profiles
        .iter()
        .map(|p| ProfileSummary { id: p.id.clone(), name: p.name.clone() })
        .collect())
}

fn upsert_profile_in_store(app: &tauri::AppHandle, profile: &Profile) -> Result<(), String> {
    let mut store = read_store(app)?;
    if let Some(existing) = store.profiles.iter_mut().find(|p| p.id == profile.id) {
        *existing = profile.clone();
    } else {
        store.profiles.push(profile.clone());
    }
    store.active_profile_id = profile.id.clone();
    write_store(app, &store)
}

// ====================================================
// SINKRONISASI .env (per profil)
// Antrean per modul: queue_folder/posted_folder adalah AKAR, folder
// efektif = <akar>\tiktok atau <akar>\shopee bila subfolder ada,
// selain itu akar itu sendiri (pola AkariuPost). Setup Otomatis
// membuat subfoldernya, jadi sesudah setup selalu subfolder modul.
// ====================================================

fn effective_module_folder(root: &str, module: &str) -> String {
    let root = root.trim().trim_end_matches('\\');
    if root.is_empty() {
        return String::new();
    }
    let sub = format!("{root}\\{module}");
    if std::path::Path::new(&sub).is_dir() {
        sub
    } else {
        root.to_string()
    }
}

fn sync_env_file(profile: &Profile) -> Result<(), String> {
    if profile.project_folder.trim().is_empty() {
        return Ok(());
    }
    let project = profile.project_folder.trim_end_matches('\\');
    let tiktok_profile_dir = if profile.tiktok_profile_dir.trim().is_empty() {
        format!("{project}\\chrome-profile-tiktok")
    } else {
        profile.tiktok_profile_dir.clone()
    };
    let content = format!(
        "QUEUE_FOLDER_TIKTOK={}\nPOSTED_FOLDER_TIKTOK={}\nQUEUE_FOLDER_SHOPEE={}\nPOSTED_FOLDER_SHOPEE={}\nAPPROVAL_MODE={}\nAPPROVAL_WAIT_MINUTES={}\nCHROME_EXE_PATH={}\nADB_EXE_PATH={}\nTIKTOK_PROFILE_DIR={}\nSHOPEE_PACKAGE=com.shopee.id\n",
        effective_module_folder(&profile.queue_folder, "tiktok"),
        effective_module_folder(&profile.posted_folder, "tiktok"),
        effective_module_folder(&profile.queue_folder, "shopee"),
        effective_module_folder(&profile.posted_folder, "shopee"),
        if profile.approval_mode { "1" } else { "0" },
        if profile.approval_wait_minutes == 0 { 15 } else { profile.approval_wait_minutes },
        profile.chrome_exe_path,
        profile.adb_exe_path,
        tiktok_profile_dir,
    );
    let env_path = format!("{project}\\.env");
    fs::write(&env_path, content).map_err(|e| format!("Gagal menulis .env: {e}"))
}

#[tauri::command]
fn save_profile(app: tauri::AppHandle, profile: Profile) -> Result<(), String> {
    upsert_profile_in_store(&app, &profile)?;
    sync_env_file(&profile)?;
    Ok(())
}

// ====================================================
// TASK SCHEDULER
// Berbeda dari AkariuPost (script API, jalan sebagai SYSTEM): modul
// ini menggerakkan Chrome/HP, jadi tugas berjalan sebagai pengguna
// yang login (tanpa /RU SYSTEM) agar jendelanya terlihat dan profil
// Chrome-nya sama. PC harus login dan layar tidak terkunci pada jamnya.
// ====================================================

const MAX_POSTER_SLOTS: u32 = 30;

fn task_name_tiktok(slug: &str, index: u32) -> String { format!("AkariuJualan_{slug}_TikTokPoster_{index}") }
fn task_name_shopee(slug: &str, index: u32) -> String { format!("AkariuJualan_{slug}_ShopeePoster_{index}") }

fn run_schtasks(args: &[&str]) -> String {
    let output = hidden_command("schtasks").args(args).output();
    match output {
        Ok(out) => {
            if out.status.success() {
                format!("OK: schtasks {}", args.join(" "))
            } else {
                let stderr = String::from_utf8_lossy(&out.stderr);
                format!("GAGAL: schtasks {} -> {}", args.join(" "), stderr.trim())
            }
        }
        Err(e) => format!("ERROR menjalankan schtasks: {e}"),
    }
}

fn delete_task_silent(name: &str) {
    let _ = hidden_command("schtasks").args(["/Delete", "/TN", name, "/F"]).output();
}

fn cleanup_tasks_for_profile(profile_name: &str) {
    let slug = slugify(profile_name);
    for i in 1..=MAX_POSTER_SLOTS {
        delete_task_silent(&task_name_tiktok(&slug, i));
        delete_task_silent(&task_name_shopee(&slug, i));
    }
}

fn build_tr_value(node_exe: &str, script_path: &str) -> String {
    format!("\"{node_exe}\" \"{script_path}\"")
}

#[tauri::command]
fn apply_schedule(app: tauri::AppHandle, profile: Profile) -> Result<Vec<String>, String> {
    upsert_profile_in_store(&app, &profile)?;
    sync_env_file(&profile)?;

    let slug = slugify(&profile.name);
    let mut log: Vec<String> = Vec::new();

    if !profile.tiktok_enabled && !profile.shopee_enabled {
        cleanup_tasks_for_profile(&profile.name);
        return Ok(vec![format!("[{}] Kedua modul nonaktif, semua jadwal dicabut.", profile.name)]);
    }
    if profile.node_exe_path.trim().is_empty() { return Err("Path node.exe belum diisi.".into()); }
    if profile.project_folder.trim().is_empty() { return Err("Folder proyek belum diisi.".into()); }

    let node_exe = &profile.node_exe_path;
    let project = profile.project_folder.trim_end_matches('\\');

    // ---------- TIKTOK ----------
    for i in 1..=MAX_POSTER_SLOTS {
        delete_task_silent(&task_name_tiktok(&slug, i));
    }
    if profile.tiktok_enabled {
        let script_path = format!("{project}\\tiktok-poster.js");
        let tr_value = build_tr_value(node_exe, &script_path);
        for (idx, time) in profile.tiktok_times.iter().enumerate() {
            if time.trim().is_empty() { continue; }
            let name = task_name_tiktok(&slug, (idx as u32) + 1);
            let result = run_schtasks(&[
                "/Create", "/SC", "DAILY", "/ST", time, "/TN", &name, "/TR", &tr_value, "/F",
            ]);
            log.push(format!("[{} - TikTok Poster @ {time}] {result}", profile.name));
        }
    } else {
        log.push(format!("[{} - TikTok] Modul nonaktif, jadwal TikTok dicabut.", profile.name));
    }

    // ---------- SHOPEE ----------
    for i in 1..=MAX_POSTER_SLOTS {
        delete_task_silent(&task_name_shopee(&slug, i));
    }
    if profile.shopee_enabled {
        let script_path = format!("{project}\\shopee-poster.js");
        let tr_value = build_tr_value(node_exe, &script_path);
        for (idx, time) in profile.shopee_times.iter().enumerate() {
            if time.trim().is_empty() { continue; }
            let name = task_name_shopee(&slug, (idx as u32) + 1);
            let result = run_schtasks(&[
                "/Create", "/SC", "DAILY", "/ST", time, "/TN", &name, "/TR", &tr_value, "/F",
            ]);
            log.push(format!("[{} - Shopee Poster @ {time}] {result}", profile.name));
        }
    } else {
        log.push(format!("[{} - Shopee] Modul nonaktif, jadwal Shopee dicabut.", profile.name));
    }

    if profile.approval_mode {
        log.push("Mode approval HIDUP: jadwal akan berhenti sebelum tombol terakhir dan menunggu persetujuan, lalu batal tanpa posting bila waktu habis. Matikan approval hanya sesudah tes bersih.".into());
    }
    Ok(log)
}

#[tauri::command]
fn disable_schedule(profile: Profile) -> Result<Vec<String>, String> {
    cleanup_tasks_for_profile(&profile.name);
    Ok(vec![format!("[{}] Semua jadwal AkariuJualan dicabut.", profile.name)])
}

// ====================================================
// SETUP OTOMATIS
// ====================================================

fn write_embedded_always(project: &str, filename: &str, content: &str) -> String {
    let path = format!("{project}\\{filename}");
    match fs::write(&path, content) {
        Ok(_) => format!("OK: {filename} ditulis/diupdate."),
        Err(e) => format!("GAGAL menulis {filename}: {e}"),
    }
}

#[tauri::command]
fn setup_project(app: tauri::AppHandle, profile: Profile) -> Result<Vec<String>, String> {
    if profile.project_folder.trim().is_empty() { return Err("Isi dulu Folder Proyek.".into()); }
    if profile.node_exe_path.trim().is_empty() { return Err("Isi dulu Path node.exe.".into()); }

    let project = profile.project_folder.trim_end_matches('\\').to_string();
    let mut log: Vec<String> = Vec::new();

    if !std::path::Path::new(&project).exists() {
        fs::create_dir_all(&project).map_err(|e| format!("Gagal membuat folder: {e}"))?;
        log.push(format!("OK: folder proyek dibuat di {project}"));
    }

    log.push(write_embedded_always(&project, "queue-lib.js", SCRIPT_QUEUE_LIB));
    log.push(write_embedded_always(&project, "tiktok-poster.js", SCRIPT_TIKTOK_POSTER));
    log.push(write_embedded_always(&project, "shopee-poster.js", SCRIPT_SHOPEE_POSTER));
    log.push(write_embedded_always(&project, "package.json", SCRIPT_PACKAGE_JSON));

    for sub in ["hasil", "chrome-profile-tiktok"] {
        let path = format!("{project}\\{sub}");
        if !std::path::Path::new(&path).exists() {
            fs::create_dir_all(&path).map_err(|e| format!("Gagal membuat {sub}: {e}"))?;
            log.push(format!("OK: folder {sub} dibuat."));
        }
    }

    let queue_path = if profile.queue_folder.trim().is_empty() { format!("{project}\\queue") } else { profile.queue_folder.clone() };
    let posted_path = if profile.posted_folder.trim().is_empty() { format!("{project}\\posted") } else { profile.posted_folder.clone() };

    for (label, path) in [("queue", &queue_path), ("posted", &posted_path)] {
        if !std::path::Path::new(path).exists() {
            fs::create_dir_all(path).map_err(|e| format!("Gagal membuat {label}: {e}"))?;
            log.push(format!("OK: folder {label} dibuat di {path}"));
        }
        for module in ["tiktok", "shopee"] {
            let sub = format!("{}\\{module}", path.trim_end_matches('\\'));
            if !std::path::Path::new(&sub).exists() {
                fs::create_dir_all(&sub).map_err(|e| format!("Gagal membuat {label}/{module}: {e}"))?;
                log.push(format!("OK: folder {label}/{module} dibuat."));
            }
        }
    }

    let mut updated_profile = profile.clone();
    if updated_profile.queue_folder.trim().is_empty() { updated_profile.queue_folder = queue_path; }
    if updated_profile.posted_folder.trim().is_empty() { updated_profile.posted_folder = posted_path; }

    upsert_profile_in_store(&app, &updated_profile)?;
    sync_env_file(&updated_profile)?;
    log.push("OK: .env ditulis.".into());

    let node_dir = std::path::Path::new(&profile.node_exe_path).parent().map(|p| p.to_string_lossy().to_string()).unwrap_or_default();
    let npm_path = format!("{node_dir}\\npm.cmd");
    log.push("Menjalankan npm install (playwright-core + dotenv)...".into());

    let npm_output = hidden_command(&npm_path).arg("install").current_dir(&project).output();
    match npm_output {
        Ok(out) => {
            if out.status.success() { log.push("OK: npm install selesai.".into()); }
            else { log.push(format!("GAGAL npm install -> {}", String::from_utf8_lossy(&out.stderr))); }
        }
        Err(e) => log.push(format!("ERROR npm install: {e}")),
    }

    Ok(log)
}

fn detect_in_path(program: &str) -> Result<String, String> {
    let output = hidden_command("where").arg(program).output().map_err(|e| format!("Error: {e}"))?;
    if !output.status.success() { return Err(format!("{program} tidak ditemukan di PATH.")); }
    let stdout = String::from_utf8_lossy(&output.stdout);
    Ok(stdout.lines().next().unwrap_or("").trim().to_string())
}

#[tauri::command]
fn detect_node_path() -> Result<String, String> {
    detect_in_path("node")
}

#[tauri::command]
fn detect_adb_path() -> Result<String, String> {
    detect_in_path("adb")
}

#[tauri::command]
fn detect_chrome_path() -> Result<String, String> {
    for candidate in [
        "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
        "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
    ] {
        if std::path::Path::new(candidate).exists() {
            return Ok(candidate.to_string());
        }
    }
    detect_in_path("chrome")
}

// ====================================================
// JALANKAN SEKARANG + APPROVAL + LOGIN TIKTOK
// Poster dijalankan di jendela konsol terlihat agar log dan layar
// approval bisa diperiksa. Persetujuan lewat file bendera yang
// ditunggu script (tombol Setujui di aplikasi membuat file itu).
// ====================================================

#[tauri::command]
fn run_poster_now(profile: Profile, module: String, schedule_at: Option<String>) -> Result<String, String> {
    if profile.node_exe_path.trim().is_empty() { return Err("Path node.exe belum diisi.".into()); }
    if profile.project_folder.trim().is_empty() { return Err("Folder proyek belum diisi.".into()); }
    let script = match module.as_str() {
        "tiktok" => "tiktok-poster.js",
        "shopee" => "shopee-poster.js",
        _ => return Err(format!("Modul tidak dikenal: {module}")),
    };
    sync_env_file(&profile)?;
    let project = profile.project_folder.trim_end_matches('\\');
    let mut cmd = Command::new("cmd");
    cmd.arg("/K")
        .arg(&profile.node_exe_path)
        .arg(format!("{project}\\{script}"));
    if module == "tiktok" {
        if let Some(s) = schedule_at {
            if !s.trim().is_empty() {
                cmd.arg("--schedule-at").arg(s.trim());
            }
        }
    }
    cmd.current_dir(project);
    cmd.spawn().map_err(|e| format!("Gagal menjalankan poster: {e}"))?;
    Ok(format!("Poster {module} dijalankan di jendela konsol. Periksa log + screenshot hasil sebelum menyetujui."))
}

#[tauri::command]
fn approve_pending(profile: Profile, module: String) -> Result<String, String> {
    if profile.project_folder.trim().is_empty() { return Err("Folder proyek belum diisi.".into()); }
    let flag = match module.as_str() {
        "tiktok" => "approval-tiktok.txt",
        "shopee" => "approval-shopee.txt",
        _ => return Err(format!("Modul tidak dikenal: {module}")),
    };
    let path = format!("{}\\{flag}", profile.project_folder.trim_end_matches('\\'));
    fs::write(&path, "setuju").map_err(|e| format!("Gagal menulis bendera persetujuan: {e}"))?;
    Ok(format!("Persetujuan {module} dikirim. Script melanjutkan ke tombol terakhir bila sedang menunggu."))
}

// Buka Chrome profil TikTok untuk login manual sekali oleh pemilik.
#[tauri::command]
fn open_tiktok_login(profile: Profile) -> Result<String, String> {
    if profile.project_folder.trim().is_empty() { return Err("Folder proyek belum diisi.".into()); }
    let project = profile.project_folder.trim_end_matches('\\');
    let profile_dir = if profile.tiktok_profile_dir.trim().is_empty() {
        format!("{project}\\chrome-profile-tiktok")
    } else {
        profile.tiktok_profile_dir.clone()
    };
    let chrome = if profile.chrome_exe_path.trim().is_empty() {
        detect_chrome_path()?
    } else {
        profile.chrome_exe_path.clone()
    };
    Command::new(&chrome)
        .arg(format!("--user-data-dir={profile_dir}"))
        .arg("https://www.tiktok.com/tiktokstudio/upload")
        .spawn()
        .map_err(|e| format!("Gagal membuka Chrome: {e}"))?;
    Ok("Chrome profil TikTok dibuka. Login manual di sana, lalu tutup Chrome sebelum menjalankan poster.".into())
}

// Cek HP tercolok lewat adb devices (tanpa mengubah apa pun di HP).
#[tauri::command]
fn check_adb_device(profile: Profile) -> Result<String, String> {
    let adb = if profile.adb_exe_path.trim().is_empty() { "adb".to_string() } else { profile.adb_exe_path.clone() };
    let output = hidden_command(&adb).arg("devices").output()
        .map_err(|e| format!("Gagal menjalankan adb ({adb}): {e}. Isi jalur adb.exe yang benar."))?;
    let stdout = String::from_utf8_lossy(&output.stdout);
    let devices: Vec<&str> = stdout.lines().skip(1).map(|s| s.trim()).filter(|s| !s.is_empty()).collect();
    if devices.iter().any(|d| d.ends_with("\tdevice")) {
        Ok(format!("HP tercolok dan terotorisasi: {}", devices.join("; ")))
    } else if devices.is_empty() {
        Ok("Belum ada HP terdeteksi. Colok USB dan nyalakan USB debugging.".into())
    } else {
        Ok(format!("HP terdeteksi tapi belum siap ({}). Setujui izin USB debugging di HP bila statusnya unauthorized.", devices.join("; ")))
    }
}

// ====================================================
// DASHBOARD ANTREAN
// ====================================================

fn scan_queue_folder(queue_effective: &str) -> Vec<String> {
    let mut items: Vec<(String, SystemTime)> = Vec::new();
    if queue_effective.is_empty() {
        return Vec::new();
    }
    if let Ok(entries) = fs::read_dir(queue_effective) {
        for entry in entries.flatten() {
            if let Ok(meta) = entry.metadata() {
                if meta.is_file() {
                    let filename = entry.file_name().to_string_lossy().to_string();
                    if filename.to_lowercase().ends_with(".mp4") {
                        let base = filename[..filename.len() - 4].to_string();
                        let file_time = meta.modified().unwrap_or_else(|_| SystemTime::now());
                        items.push((base, file_time));
                    }
                }
            }
        }
    }
    items.sort_by(|a, b| a.1.cmp(&b.1).then_with(|| a.0.cmp(&b.0)));
    items.into_iter().map(|(n, _)| n).collect()
}

fn read_posted_entries(project: &str, index_filename: &str) -> Vec<PostedEntry> {
    let posted_file = format!("{project}\\{index_filename}");
    if let Ok(content) = fs::read_to_string(&posted_file) {
        if let Ok(parsed) = serde_json::from_str::<Vec<serde_json::Value>>(&content) {
            return parsed
                .iter()
                .map(|e| PostedEntry {
                    name: e.get("name").and_then(|v| v.as_str()).map(|s| s.to_string()),
                    post_type: e.get("type").and_then(|v| v.as_str()).map(|s| s.to_string()),
                    posted_at: e.get("postedAt").and_then(|v| v.as_str()).map(|s| s.to_string()),
                })
                .collect();
        }
    }
    Vec::new()
}

#[tauri::command]
fn get_dashboard_data(app: tauri::AppHandle, profile_id: String) -> Result<DashboardState, String> {
    let store = read_store(&app)?;
    let profile = store.profiles.iter().find(|p| p.id == profile_id).ok_or("Profil tidak ditemukan")?;
    let project = profile.project_folder.trim_end_matches('\\');
    Ok(DashboardState {
        queue_tiktok: scan_queue_folder(&effective_module_folder(&profile.queue_folder, "tiktok")),
        queue_shopee: scan_queue_folder(&effective_module_folder(&profile.queue_folder, "shopee")),
        posted_tiktok: if project.is_empty() { Vec::new() } else { read_posted_entries(project, "tiktok-posted-index.json") },
        posted_shopee: if project.is_empty() { Vec::new() } else { read_posted_entries(project, "shopee-posted-index.json") },
    })
}

fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .invoke_handler(tauri::generate_handler![
            list_profiles,
            get_active_profile,
            load_profile,
            create_profile,
            delete_profile,
            save_profile,
            apply_schedule,
            disable_schedule,
            setup_project,
            detect_node_path,
            detect_adb_path,
            detect_chrome_path,
            run_poster_now,
            approve_pending,
            open_tiktok_login,
            check_adb_device,
            get_dashboard_data
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
