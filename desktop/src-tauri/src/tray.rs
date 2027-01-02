//! System tray and "close means hide" behaviour.

use crate::daemon::DaemonState;
use tauri::menu::{Menu, MenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{App, Manager, Runtime};

const MENU_OPEN: &str = "open_main_window";
const MENU_THEME: &str = "toggle_theme";
const MENU_QUIT: &str = "quit";
const MAIN_WINDOW: &str = "main";

pub fn setup<R: Runtime>(app: &App<R>) -> tauri::Result<()> {
    let open = MenuItem::with_id(app, MENU_OPEN, "打开主窗口", true, None::<&str>)?;
    let theme = MenuItem::with_id(app, MENU_THEME, "切换深浅色", true, None::<&str>)?;
    let quit = MenuItem::with_id(app, MENU_QUIT, "退出", true, None::<&str>)?;
    let menu = Menu::with_items(app, &[&open, &theme, &quit])?;

    let tray = TrayIconBuilder::with_id("careerlens-main")
        .icon(icon_image())
        .tooltip("CareerLens")
        .menu(&menu)
        .show_menu_on_left_click(false)
        .on_menu_event(|app, event| match event.id().as_ref() {
            MENU_OPEN => show_main_window(app),
            MENU_THEME => toggle_theme(app),
            MENU_QUIT => {
                app.state::<DaemonState>().shutdown();
                app.exit(0);
            }
            _ => {}
        })
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } = event
            {
                show_main_window(&tray.app_handle());
            }
        })
        .build(app)?;

    // Keep ownership inside the app so the icon lives as long as the process.
    app.manage(tray);
    Ok(())
}

/// Theme sync script. It stores the *preference* under the same key the
/// frontend theme-provider reads (`careerlens:theme`) and fires the same
/// `careerlens:theme-change` event, so a toggle that lands before the page
/// finished loading is still honoured by THEME_INIT_SCRIPT on load.
const THEME_TOGGLE_SCRIPT: &str = "(() => { try { const k = 'careerlens:theme'; const cur = localStorage.getItem(k) === 'light' ? 'light' : 'dark'; const next = cur === 'dark' ? 'light' : 'dark'; localStorage.setItem(k, next); document.documentElement.dataset.theme = next; document.documentElement.style.colorScheme = next; window.dispatchEvent(new Event('careerlens:theme-change')); } catch (e) {} })();";

pub fn toggle_theme<R: Runtime>(app: &tauri::AppHandle<R>) {
    show_main_window(app);
    if let Some(window) = app.get_webview_window(MAIN_WINDOW) {
        if window.eval(THEME_TOGGLE_SCRIPT).is_ok() {
            return;
        }
        // The webview may not be loaded yet (fresh start or a source switch):
        // eval is dropped in that case, so retry briefly until it lands.
        let handle = app.clone();
        std::thread::spawn(move || {
            for _ in 0..5 {
                std::thread::sleep(std::time::Duration::from_millis(400));
                match handle.get_webview_window(MAIN_WINDOW) {
                    Some(window) => {
                        if window.eval(THEME_TOGGLE_SCRIPT).is_ok() {
                            return;
                        }
                    }
                    None => return,
                }
            }
        });
    }
}

pub fn show_main_window<R: Runtime>(app: &tauri::AppHandle<R>) {
    if let Some(window) = app.get_webview_window(MAIN_WINDOW) {
        let _ = window.unminimize();
        let _ = window.show();
        let _ = window.set_focus();
    }
}

fn icon_image() -> tauri::image::Image<'static> {
    let size = 32usize;
    let mut rgba = vec![0u8; size * size * 4];
    for y in 0..size {
        for x in 0..size {
            let dx = x as isize - 15;
            let dy = y as isize - 15;
            let distance = dx * dx + dy * dy;
            let color = if distance <= 200 && distance >= 50 {
                [240u8, 248u8, 255u8, 255u8]
            } else if distance < 50 {
                [196u8, 110u8, 42u8, 255u8]
            } else {
                [0u8, 0u8, 0u8, 0u8]
            };
            let offset = (y * size + x) * 4;
            rgba[offset..offset + 4].copy_from_slice(&color);
        }
    }
    let pixels: &'static [u8] = Box::leak(rgba.into_boxed_slice());
    tauri::image::Image::new(pixels, size as u32, size as u32)
}
