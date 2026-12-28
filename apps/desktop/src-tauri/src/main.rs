#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

use base64::{engine::general_purpose::URL_SAFE_NO_PAD, Engine as _};
use rand::RngCore;
use std::sync::atomic::{AtomicU8, Ordering};
use std::sync::Mutex;
use std::time::Duration;
use tauri::webview::PageLoadEvent;
use tauri::{AppHandle, Manager, State, WebviewUrl, WebviewWindow, WebviewWindowBuilder};
use tauri_plugin_opener::OpenerExt;
use tauri_plugin_updater::UpdaterExt;
use url::Url;

const DEFAULT_APP_ORIGIN: &str = match option_env!("PULIKKAL_APP_ORIGIN") {
    Some(origin) => origin,
    None => "https://pulikkal-erp.pulikkalmotors-458.workers.dev",
};

const APP_VERSION: &str = env!("CARGO_PKG_VERSION");

// Start-up update step (D-118). The loader page waits for UPDATE_DONE before it opens the site.
const UPDATE_CHECKING: u8 = 0;
const UPDATE_INSTALLING: u8 = 1;
const UPDATE_DONE: u8 = 2;
static UPDATE_PHASE: AtomicU8 = AtomicU8::new(UPDATE_CHECKING);
const UPDATE_CHECK_TIMEOUT: Duration = Duration::from_secs(8);
const UPDATE_DOWNLOAD_TIMEOUT: Duration = Duration::from_secs(300);

struct HandoffState {
    active_port: Mutex<Option<u16>>,
}

fn app_origin() -> String {
    DEFAULT_APP_ORIGIN.trim_end_matches('/').to_string()
}

fn is_valid_slug(slug: &str) -> bool {
    let len = slug.len();
    (1..=30).contains(&len)
        && slug
            .bytes()
            .all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || b == b'-')
}

fn random_base64url(byte_len: usize) -> String {
    let mut bytes = vec![0u8; byte_len];
    rand::thread_rng().fill_bytes(&mut bytes);
    URL_SAFE_NO_PAD.encode(&bytes)
}

fn read_code_and_state(callback_url: &str) -> Option<(String, String)> {
    let parsed = Url::parse(callback_url).ok()?;
    let mut code: Option<String> = None;
    let mut state: Option<String> = None;
    for (k, v) in parsed.query_pairs() {
        if k == "code" {
            code = Some(v.into_owned());
        } else if k == "state" {
            state = Some(v.into_owned());
        }
    }
    match (code, state) {
        (Some(c), Some(s)) if !c.is_empty() && !s.is_empty() => Some((c, s)),
        _ => None,
    }
}

fn is_allowed_in_window(url: &Url, allowed_origin: &Url) -> bool {
    match url.scheme() {
        "tauri" | "about" | "blob" | "data" => true,
        "http" if matches!(url.host_str(), Some("tauri.localhost")) => true,
        "https" => {
            matches!(url.host_str(), Some("tauri.localhost"))
                || (url.scheme() == allowed_origin.scheme()
                    && url.host_str() == allowed_origin.host_str()
                    && url.port_or_known_default() == allowed_origin.port_or_known_default())
        }
        _ => false,
    }
}

fn is_allowed_external_url(url: &Url) -> bool {
    matches!(url.scheme(), "https" | "tel" | "mailto")
}

fn focus_main_window(app: &AppHandle) {
    if let Some(win) = app.get_webview_window("main") {
        let _ = win.unminimize();
        let _ = win.show();
        let _ = win.set_focus();
    }
}

/// Tells the page the current update step. Only the bundled loader defines the function;
/// on the hosted site this does nothing.
fn push_update_phase(win: &WebviewWindow) {
    let phase = UPDATE_PHASE.load(Ordering::SeqCst);
    let _ = win.eval(
        format!("window.__pulikkalUpdatePhase && window.__pulikkalUpdatePhase({phase});").as_str(),
    );
}

fn set_update_phase(app: &AppHandle, phase: u8) {
    UPDATE_PHASE.store(phase, Ordering::SeqCst);
    if let Some(win) = app.get_webview_window("main") {
        push_update_phase(&win);
    }
}

/// Checks once for a newer shell. If there is one: download, run the installer (passive mode,
/// set in tauri.conf.json) and restart. On Windows the plugin exits the app when the installer
/// starts, and the installer opens the app again.
async fn install_update_if_any(app: &AppHandle) -> tauri_plugin_updater::Result<()> {
    let updater = app
        .updater_builder()
        .timeout(UPDATE_CHECK_TIMEOUT)
        .build()?;
    if let Some(mut update) = updater.check().await? {
        set_update_phase(app, UPDATE_INSTALLING);
        update.timeout = Some(UPDATE_DOWNLOAD_TIMEOUT);
        update.download_and_install(|_, _| {}, || {}).await?;
        app.restart();
    }
    Ok(())
}

#[tauri::command]
async fn start_handoff(
    app: AppHandle,
    handoff: State<'_, HandoffState>,
    slug: String,
) -> Result<String, String> {
    if !is_valid_slug(&slug) {
        return Err("Invalid branch or admin slug.".into());
    }

    if let Some(prev_port) = handoff
        .active_port
        .lock()
        .map_err(|e| e.to_string())?
        .take()
    {
        let _ = tauri_plugin_oauth::cancel(prev_port);
    }

    let state = random_base64url(32);
    let expected = state.clone();
    let app_handle = app.clone();
    let origin = app_origin();
    let finish_origin = origin.clone();

    let config = tauri_plugin_oauth::OauthConfig {
        ports: None,
        redirect_uri: None,
        response: Some(
            "<!doctype html><html><body style='font-family:system-ui;padding:32px;background:#111318;color:#fff'><h2>Signed in to Pulikkal Motor</h2><p>You can close this tab and return to the app.</p></body></html>".into(),
        ),
    };

    let port = tauri_plugin_oauth::start_with_config(config, move |callback_url| {
        if let Some((code, got_state)) = read_code_and_state(&callback_url) {
            if got_state == expected {
                if let Some(win) = app_handle.get_webview_window("main") {
                    if let Ok(mut finish_url) =
                        Url::parse(&format!("{finish_origin}/api/auth/desktop/finish"))
                    {
                        finish_url
                            .query_pairs_mut()
                            .append_pair("code", &code)
                            .append_pair("state", &got_state);
                        let _ = win.navigate(finish_url);
                        focus_main_window(&app_handle);
                    }
                }
            }
        }
    })
    .map_err(|e| e.to_string())?;

    *handoff.active_port.lock().map_err(|e| e.to_string())? = Some(port);

    let mut login_url = Url::parse(&format!("{origin}/desktop-login")).map_err(|e| e.to_string())?;
    login_url
        .query_pairs_mut()
        .append_pair("port", &port.to_string())
        .append_pair("state", &state)
        .append_pair("slug", &slug);

    app.opener()
        .open_url(login_url.as_str(), None::<&str>)
        .map_err(|e| e.to_string())?;

    Ok(state)
}

#[tauri::command]
async fn cancel_handoff(handoff: State<'_, HandoffState>) -> Result<(), String> {
    if let Some(port) = handoff
        .active_port
        .lock()
        .map_err(|e| e.to_string())?
        .take()
    {
        let _ = tauri_plugin_oauth::cancel(port);
    }
    Ok(())
}

#[tauri::command]
async fn open_external(app: AppHandle, url: String) -> Result<(), String> {
    let parsed = Url::parse(&url).map_err(|_| "Invalid URL.".to_string())?;
    if !is_allowed_external_url(&parsed) {
        return Err("Only https:, tel: and mailto: URLs can be opened externally.".into());
    }
    app.opener()
        .open_url(parsed.as_str(), None::<&str>)
        .map_err(|e| e.to_string())
}

fn main() {
    let origin = app_origin();
    let allowed_origin =
        Url::parse(&origin).expect("PULIKKAL_APP_ORIGIN must be a valid https URL");
    let init_script = format!(
        "window.__PULIKKAL_APP_ORIGIN__ = {};",
        serde_json::Value::String(origin.clone())
    );

    tauri::Builder::default()
        .manage(HandoffState {
            active_port: Mutex::new(None),
        })
        // Single instance must be the first plugin registered (Tauri documentation).
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            focus_main_window(app);
        }))
        .plugin(tauri_plugin_oauth::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_window_state::Builder::default().build())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .invoke_handler(tauri::generate_handler![
            start_handoff,
            cancel_handoff,
            open_external
        ])
        .setup(move |app| {
            let guard_app = app.handle().clone();
            let guard_origin = allowed_origin.clone();
            let ua = format!("PulikkalDesktop/{APP_VERSION}");

            WebviewWindowBuilder::new(app, "main", WebviewUrl::App("index.html".into()))
                .title("Pulikkal Motor")
                .inner_size(1280.0, 800.0)
                .min_inner_size(1024.0, 700.0)
                .user_agent(&ua)
                .initialization_script(&init_script)
                .on_navigation(move |url| {
                    if is_allowed_in_window(url, &guard_origin) {
                        return true;
                    }
                    if is_allowed_external_url(url) {
                        let _ = guard_app.opener().open_url(url.as_str(), None::<&str>);
                    }
                    false
                })
                .on_page_load(|win, payload| {
                    if matches!(payload.event(), PageLoadEvent::Finished) {
                        push_update_phase(&win);
                    }
                })
                .build()?;

            // D-118: one update check at start, never while people work. No update, a failed
            // check or a failed download all end the same way: the loader opens the site.
            let update_app = app.handle().clone();
            tauri::async_runtime::spawn(async move {
                let _ = install_update_if_any(&update_app).await;
                set_update_phase(&update_app, UPDATE_DONE);
            });

            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running Pulikkal Motor desktop application");
}

#[cfg(test)]
mod tests {
    use super::*;

    fn url(s: &str) -> Url {
        Url::parse(s).unwrap()
    }

    #[test]
    fn read_code_and_state_needs_both_values() {
        assert_eq!(
            read_code_and_state("http://127.0.0.1:5000/?code=abc&state=xyz"),
            Some(("abc".into(), "xyz".into()))
        );
        assert_eq!(
            read_code_and_state("http://127.0.0.1:5000/?state=x%2Dy&other=1&code=a%20b"),
            Some(("a b".into(), "x-y".into()))
        );
        assert_eq!(read_code_and_state("http://127.0.0.1:5000/?code=abc"), None);
        assert_eq!(read_code_and_state("http://127.0.0.1:5000/?state=xyz"), None);
        assert_eq!(read_code_and_state("http://127.0.0.1:5000/?code=&state=xyz"), None);
        assert_eq!(read_code_and_state("http://127.0.0.1:5000/?code=abc&state="), None);
        assert_eq!(read_code_and_state("http://127.0.0.1:5000/"), None);
        assert_eq!(read_code_and_state("not a url"), None);
    }

    #[test]
    fn slug_is_lowercase_digits_hyphen_1_to_30() {
        assert!(is_valid_slug("admin"));
        assert!(is_valid_slug("branch-2"));
        assert!(is_valid_slug(&"a".repeat(30)));
        assert!(!is_valid_slug(""));
        assert!(!is_valid_slug(&"a".repeat(31)));
        assert!(!is_valid_slug("Admin"));
        assert!(!is_valid_slug("a b"));
        assert!(!is_valid_slug("a/b"));
        assert!(!is_valid_slug("a&state=x"));
        assert!(!is_valid_slug("കട"));
    }

    #[test]
    fn window_shows_only_the_loader_and_the_app_origin() {
        let origin = url("https://app.example.com");
        assert!(is_allowed_in_window(&url("https://app.example.com/b/main/login?x=1"), &origin));
        assert!(is_allowed_in_window(&url("https://app.example.com:443/"), &origin));
        assert!(is_allowed_in_window(&url("http://tauri.localhost/index.html"), &origin));
        assert!(is_allowed_in_window(&url("https://tauri.localhost/index.html"), &origin));
        assert!(is_allowed_in_window(&url("tauri://localhost/index.html"), &origin));
        assert!(is_allowed_in_window(&url("about:blank"), &origin));

        assert!(!is_allowed_in_window(&url("http://app.example.com/"), &origin));
        assert!(!is_allowed_in_window(&url("https://app.example.com:8443/"), &origin));
        assert!(!is_allowed_in_window(&url("https://evil.example.com/"), &origin));
        assert!(!is_allowed_in_window(&url("https://app.example.com.evil.com/"), &origin));
        assert!(!is_allowed_in_window(&url("https://app.example.com@evil.com/"), &origin));
        assert!(!is_allowed_in_window(&url("https://accounts.google.com/"), &origin));
        assert!(!is_allowed_in_window(&url("http://127.0.0.1:5000/"), &origin));
        assert!(!is_allowed_in_window(&url("file:///C:/Windows/win.ini"), &origin));
        assert!(!is_allowed_in_window(&url("javascript:alert(1)"), &origin));
    }

    #[test]
    fn external_links_are_https_tel_or_mailto() {
        assert!(is_allowed_external_url(&url("https://wa.me/919999999999")));
        assert!(is_allowed_external_url(&url("tel:+919999999999")));
        assert!(is_allowed_external_url(&url("mailto:office@example.com")));
        assert!(!is_allowed_external_url(&url("http://example.com/")));
        assert!(!is_allowed_external_url(&url("file:///C:/Windows/win.ini")));
        assert!(!is_allowed_external_url(&url("javascript:alert(1)")));
        assert!(!is_allowed_external_url(&url("ms-settings:privacy")));
    }
}
