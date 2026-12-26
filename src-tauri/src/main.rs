#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod error;
mod memory;
mod old_data;
mod openai_auth;
mod updater;

use tauri::webview::{Color, NewWindowResponse};
use tauri::{Manager, WebviewUrl, WebviewWindowBuilder};
use tauri_plugin_notification::NotificationExt;

// The first flags are wry's defaults, which are lost as soon as custom arguments are set.
const BROWSER_ARGS: &str = "--disable-features=msWebOOUI,msPdfOOUI,msSmartScreenProtection,\
SpareRendererForSitePerProcess,Translate,OptimizationHints,MediaRouter,AutofillServerCommunication \
--enable-features=NetworkServiceInProcess2 \
--in-process-gpu --renderer-process-limit=1 --disable-background-networking \
--disable-component-update --disable-extensions --js-flags=--optimize-for-size";

#[tauri::command]
fn notify(app: tauri::AppHandle, title: String, body: String) -> error::Result<()> {
    app.notification()
        .builder()
        .title(title)
        .body(body)
        .show()
        .map_err(|e| error::with_detail("Could not show the notification.", e))
}

fn main() {
    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.unminimize();
                let _ = window.set_focus();
            }
        }))
        .plugin(tauri_plugin_http::init())
        .plugin(tauri_plugin_notification::init())
        .manage(openai_auth::SignInLock::default())
        .invoke_handler(tauri::generate_handler![
            notify,
            old_data::read_old_data,
            updater::install_latest,
            openai_auth::openai_sign_in,
            openai_auth::openai_status,
            openai_auth::openai_access_token,
            openai_auth::openai_list_models,
            openai_auth::openai_sign_out,
        ])
        .setup(|app| {
            let window = WebviewWindowBuilder::new(app, "main", WebviewUrl::default())
                .title("Meld")
                .inner_size(1280.0, 800.0)
                .min_inner_size(800.0, 600.0)
                .center()
                .maximized(true)
                .decorations(false)
                .background_color(Color(0x17, 0x17, 0x17, 0xff))
                .zoom_hotkeys_enabled(true)
                .additional_browser_args(BROWSER_ARGS)
                .on_new_window(|url, _features| {
                    if matches!(url.scheme(), "http" | "https" | "mailto") {
                        let _ = tauri_plugin_opener::open_url(url.as_str(), None::<&str>);
                    }
                    NewWindowResponse::Deny
                })
                .build()?;
            memory::manage(&window);
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("failed to start Meld");
}
