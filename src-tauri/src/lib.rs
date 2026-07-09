mod address;
mod block;
mod config;
mod miner;
mod rpc;

use std::sync::Mutex;
use tauri::menu::{Menu, MenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{Listener, Manager, State};

fn show_main_window(app: &tauri::AppHandle) {
    if let Some(win) = app.get_webview_window("main") {
        let _ = win.show();
        let _ = win.unminimize();
        let _ = win.set_focus();
    }
}

struct AppState {
    miner: Mutex<Option<miner::MinerHandle>>,
}

#[tauri::command]
fn get_settings() -> config::Settings {
    config::load()
}

#[tauri::command]
fn save_settings(settings: config::Settings) -> Result<(), String> {
    if !settings.address.is_empty() {
        address::address_to_script_pubkey(&settings.address)?;
    }
    config::save(&settings)
}

#[tauri::command]
fn validate_address(address: String) -> Result<(), String> {
    address::address_to_script_pubkey(&address).map(|_| ())
}

#[tauri::command]
fn start_mining(app: tauri::AppHandle, state: State<AppState>) -> Result<(), String> {
    let mut guard = state.miner.lock().unwrap();
    if let Some(handle) = guard.take() {
        handle
            .running
            .store(false, std::sync::atomic::Ordering::Relaxed);
    }
    let settings = config::load();
    let script = address::address_to_script_pubkey(&settings.address)?;
    // Zero-config default: the built-in relay. A custom rpc_url in
    // settings.json overrides it (with whatever credentials are set there).
    let node = if settings.rpc_url.is_empty() {
        Some(rpc::NodeConfig {
            url: rpc::DEFAULT_RELAY_URL.into(),
            user: rpc::DEFAULT_RELAY_USER.into(),
            pass: rpc::DEFAULT_RELAY_PASS.into(),
        })
    } else {
        Some(rpc::NodeConfig {
            url: settings.rpc_url.clone(),
            user: settings.rpc_user.clone(),
            pass: settings.rpc_pass.clone(),
        })
    };
    *guard = Some(miner::start(app, script, node, settings.throttle));
    Ok(())
}

#[tauri::command]
fn stop_mining(state: State<AppState>) {
    if let Some(handle) = state.miner.lock().unwrap().take() {
        handle
            .running
            .store(false, std::sync::atomic::Ordering::Relaxed);
    }
}

#[tauri::command]
fn set_throttle(state: State<AppState>, percent: u32) -> Result<(), String> {
    let mut settings = config::load();
    settings.throttle = percent.clamp(5, 50);
    config::save(&settings)?;
    if let Some(handle) = state.miner.lock().unwrap().as_ref() {
        handle
            .throttle
            .store(settings.throttle, std::sync::atomic::Ordering::Relaxed);
    }
    Ok(())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .manage(AppState {
            miner: Mutex::new(None),
        })
        .invoke_handler(tauri::generate_handler![
            get_settings,
            save_settings,
            validate_address,
            start_mining,
            stop_mining,
            set_throttle
        ])
        .setup(|app| {
            let show = MenuItem::with_id(app, "show", "Show Pendant", true, None::<&str>)?;
            let quit = MenuItem::with_id(app, "quit", "Quit", true, None::<&str>)?;
            let menu = Menu::with_items(app, &[&show, &quit])?;

            TrayIconBuilder::with_id("pendant-tray")
                .icon(app.default_window_icon().unwrap().clone())
                .menu(&menu)
                .show_menu_on_left_click(false)
                .title("⛏")
                .tooltip("Satoshi Pendant")
                .on_tray_icon_event(|tray, event| {
                    if let TrayIconEvent::Click {
                        button: MouseButton::Left,
                        button_state: MouseButtonState::Up,
                        ..
                    } = event
                    {
                        show_main_window(tray.app_handle());
                    }
                })
                .on_menu_event(|app, event| match event.id.as_ref() {
                    "show" => show_main_window(app),
                    "quit" => app.exit(0),
                    _ => {}
                })
                .build(app)?;

            // Mirror live hashrate into the tray title (visible on macOS).
            let app_handle = app.handle().clone();
            app.listen("hashrate", move |event| {
                if let Ok(v) = serde_json::from_str::<serde_json::Value>(event.payload()) {
                    if let Some(rate) = v["hashrate"].as_f64() {
                        if let Some(tray) = app_handle.tray_by_id("pendant-tray") {
                            let _ = tray.set_title(Some(format!("⛏ {}", format_rate(rate))));
                        }
                    }
                }
            });
            Ok(())
        })
        .build(tauri::generate_context!())
        .expect("error while running tauri application")
        .run(|app_handle, event| {
            // macOS: clicking the Dock icon after hiding the window fires
            // Reopen — bring the pendant back instead of doing nothing.
            #[cfg(target_os = "macos")]
            if let tauri::RunEvent::Reopen { .. } = event {
                show_main_window(app_handle);
            }
            #[cfg(not(target_os = "macos"))]
            let _ = (app_handle, event);
        });
}

fn format_rate(rate: f64) -> String {
    if rate >= 1e6 {
        format!("{:.1} MH/s", rate / 1e6)
    } else if rate >= 1e3 {
        format!("{:.0} kH/s", rate / 1e3)
    } else {
        format!("{rate:.0} H/s")
    }
}
