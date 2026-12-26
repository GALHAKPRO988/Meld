use std::{
    thread,
    time::{Duration, Instant},
};

use tauri::WebviewWindow;

const CHECK_EVERY: Duration = Duration::from_secs(5);
const IDLE_AFTER: Duration = Duration::from_secs(15);
const TRIM_EVERY: Duration = Duration::from_secs(60);

/// Keeps the memory of the app low.
///
/// Every minute, and as soon as nobody is using the window, the pages that are not needed leave
/// the RAM. While idle, WebView2 also drops its caches. The interface keeps running all the time,
/// so reminders and sync are not affected.
pub fn manage(window: &WebviewWindow) {
    let window = window.clone();
    thread::spawn(move || {
        let mut was_idle = false;
        let mut last_trim = Instant::now();
        loop {
            thread::sleep(CHECK_EVERY);
            let Ok(focused) = window.is_focused() else {
                return;
            };
            let idle = !focused || time_since_input() >= IDLE_AFTER;
            let trim = (idle && !was_idle) || last_trim.elapsed() >= TRIM_EVERY;
            if idle != was_idle || trim {
                let _ = window.with_webview(move |webview| {
                    let _ = release(&webview.controller(), idle, trim);
                });
            }
            was_idle = idle;
            if trim {
                last_trim = Instant::now();
            }
        }
    });
}

fn time_since_input() -> Duration {
    use windows::Win32::System::SystemInformation::GetTickCount;
    use windows::Win32::UI::Input::KeyboardAndMouse::{GetLastInputInfo, LASTINPUTINFO};

    let mut info = LASTINPUTINFO {
        cbSize: size_of::<LASTINPUTINFO>() as u32,
        dwTime: 0,
    };
    unsafe {
        if !GetLastInputInfo(&mut info).as_bool() {
            return Duration::ZERO;
        }
        Duration::from_millis(GetTickCount().wrapping_sub(info.dwTime).into())
    }
}

fn release(
    controller: &webview2_com::Microsoft::Web::WebView2::Win32::ICoreWebView2Controller,
    idle: bool,
    trim: bool,
) -> windows::core::Result<()> {
    use webview2_com::Microsoft::Web::WebView2::Win32::{
        ICoreWebView2Environment8, ICoreWebView2_19, COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_LOW,
        COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_NORMAL,
    };
    use windows::core::Interface;

    unsafe {
        let core = controller.CoreWebView2()?.cast::<ICoreWebView2_19>()?;
        core.SetMemoryUsageTargetLevel(if idle {
            COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_LOW
        } else {
            COREWEBVIEW2_MEMORY_USAGE_TARGET_LEVEL_NORMAL
        })?;
        if trim {
            let processes = core
                .Environment()?
                .cast::<ICoreWebView2Environment8>()?
                .GetProcessInfos()?;
            let mut count = 0;
            processes.Count(&mut count)?;
            trim_process(std::process::id());
            for index in 0..count {
                let mut id = 0;
                processes.GetValueAtIndex(index)?.ProcessId(&mut id)?;
                trim_process(id as u32);
            }
        }
    }
    Ok(())
}

/// Removes from RAM the pages a process is not using. They come back when they are needed.
unsafe fn trim_process(process_id: u32) {
    use windows::Win32::Foundation::CloseHandle;
    use windows::Win32::System::ProcessStatus::EmptyWorkingSet;
    use windows::Win32::System::Threading::{
        OpenProcess, PROCESS_QUERY_LIMITED_INFORMATION, PROCESS_SET_QUOTA,
    };

    if let Ok(process) = OpenProcess(
        PROCESS_QUERY_LIMITED_INFORMATION | PROCESS_SET_QUOTA,
        false,
        process_id,
    ) {
        let _ = EmptyWorkingSet(process);
        let _ = CloseHandle(process);
    }
}
