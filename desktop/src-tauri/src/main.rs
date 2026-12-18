// Prevents additional console window on Windows in release builds
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use serde::Serialize;

#[derive(Serialize)]
struct DesktopRuntimeInfo {
    platform: &'static str,
    arch: &'static str,
    version: &'static str,
    hybrid_capable: bool,
}

#[tauri::command]
fn get_desktop_runtime() -> DesktopRuntimeInfo {
    DesktopRuntimeInfo {
        platform: std::env::consts::OS,
        arch: std::env::consts::ARCH,
        version: env!("CARGO_PKG_VERSION"),
        hybrid_capable: true,
    }
}

fn main() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![get_desktop_runtime])
        .run(tauri::generate_context!())
        .expect("error while running ServerPulse Tauri desktop application");
}
