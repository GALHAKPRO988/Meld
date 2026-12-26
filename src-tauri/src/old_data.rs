//! Reads the data of Meld 1.5.0 and earlier.
//!
//! Those versions were Electron apps that served themselves at `http://127.0.0.1:<port>`, and a
//! browser only shows stored data to the address that saved it. So a copy of the old profile is
//! opened in a hidden window at that same address, and a small page sends the data back.
//! The original folder is only read.

use std::{
    fs,
    io::{BufRead, BufReader, ErrorKind, Read, Write},
    net::{TcpListener, TcpStream},
    path::{Path, PathBuf},
    time::{Duration, Instant},
};

use tauri::{ipc::Response, AppHandle, Manager, WebviewUrl, WebviewWindowBuilder};

use crate::{
    error::{with_detail, Result},
    openai_auth::random_token,
};

const FAILED: &str = "Could not bring your data from the previous version. Close it and open Meld again. Your old data is still safe.";
const PAGE: &str = include_str!("old_data.html");
const DEFAULT_PORT: u16 = 23099;
const TIMEOUT: Duration = Duration::from_secs(60);

/// Returns the old data as JSON, or nothing when there was no previous version.
#[tauri::command]
pub async fn read_old_data(app: AppHandle) -> Result<Response> {
    tauri::async_runtime::spawn_blocking(move || read(&app))
        .await
        .map_err(|e| with_detail(FAILED, e))?
        .map(Response::new)
        .map_err(|e| with_detail(FAILED, e))
}

fn read(app: &AppHandle) -> Result<Vec<u8>> {
    let Some(old) = std::env::var_os("APPDATA").map(|dir| PathBuf::from(dir).join("meld")) else {
        return Ok(Vec::new());
    };
    let port = port(&old);
    let database = format!("http_127.0.0.1_{port}.indexeddb.leveldb");
    if !old.join("IndexedDB").join(database).is_dir() {
        return Ok(Vec::new());
    }
    // The old version keeps this port while it runs, so its files are not copied half-written.
    let listener = TcpListener::bind(("127.0.0.1", port)).map_err(|e| e.to_string())?;

    let copy = app
        .path()
        .app_local_data_dir()
        .map_err(|e| e.to_string())?
        .join("old-data");
    let _ = fs::remove_dir_all(&copy);
    let result = (|| {
        for name in ["IndexedDB", "Local Storage"] {
            copy_dir(
                &old.join(name),
                &copy.join("EBWebView").join("Default").join(name),
            )
            .map_err(|e| e.to_string())?;
        }
        let path = format!("/{}", random_token(32)?);
        let url = format!("http://127.0.0.1:{port}{path}")
            .parse()
            .map_err(|e: url::ParseError| e.to_string())?;
        let window = WebviewWindowBuilder::new(app, "old-data", WebviewUrl::External(url))
            .visible(false)
            .skip_taskbar(true)
            .data_directory(copy.clone())
            .additional_browser_args(crate::BROWSER_ARGS)
            .build()
            .map_err(|e| e.to_string())?;
        let data = receive(&listener, &path);
        let _ = window.destroy();
        data
    })();
    // The browser needs a moment to let go of the files.
    std::thread::spawn(move || {
        for _ in 0..20 {
            if fs::remove_dir_all(&copy).is_ok() || !copy.exists() {
                break;
            }
            std::thread::sleep(Duration::from_secs(1));
        }
    });
    result
}

fn port(old: &Path) -> u16 {
    fs::read(old.join("server-port.json"))
        .ok()
        .and_then(|text| serde_json::from_slice::<serde_json::Value>(&text).ok())
        .and_then(|config| config["port"].as_u64())
        .and_then(|port| port.try_into().ok())
        .unwrap_or(DEFAULT_PORT)
}

fn copy_dir(from: &Path, to: &Path) -> std::io::Result<()> {
    fs::create_dir_all(to)?;
    for entry in fs::read_dir(from)? {
        let entry = entry?;
        let target = to.join(entry.file_name());
        if entry.file_type()?.is_dir() {
            copy_dir(&entry.path(), &target)?;
        } else if entry.file_name() != "LOCK" {
            fs::copy(entry.path(), target)?;
        }
    }
    Ok(())
}

/// Serves the page at the secret `path` and waits for the data it posts there.
fn receive(listener: &TcpListener, path: &str) -> Result<Vec<u8>> {
    listener.set_nonblocking(true).map_err(|e| e.to_string())?;
    let deadline = Instant::now() + TIMEOUT;
    while Instant::now() < deadline {
        let stream = match listener.accept() {
            Ok((stream, _)) => stream,
            Err(error) if error.kind() == ErrorKind::WouldBlock => {
                std::thread::sleep(Duration::from_millis(20));
                continue;
            }
            Err(error) => return Err(error.to_string()),
        };
        let _ = stream.set_nonblocking(false);
        // Browsers open spare connections that never send anything.
        let _ = stream.set_read_timeout(Some(Duration::from_secs(5)));
        if let Some(data) = answer(stream, path) {
            return Ok(data);
        }
    }
    Err("timeout".into())
}

fn answer(mut stream: TcpStream, path: &str) -> Option<Vec<u8>> {
    let mut reader = BufReader::new(stream.try_clone().ok()?);
    let mut head = Vec::new();
    let mut lines = reader.by_ref().take(64 * 1024);
    while !head.ends_with(b"\r\n\r\n") {
        if lines.read_until(b'\n', &mut head).ok()? == 0 {
            return None;
        }
    }
    let head = String::from_utf8_lossy(&head).to_ascii_lowercase();
    let mut words = head.split_whitespace();
    let (method, target) = (words.next()?, words.next()?);
    if target != path.to_ascii_lowercase() {
        respond(&mut stream, "404 Not Found", "");
        return None;
    }
    if method == "get" {
        respond(&mut stream, "200 OK", PAGE);
        return None;
    }
    let length: usize = head
        .lines()
        .find_map(|line| line.strip_prefix("content-length:"))?
        .trim()
        .parse()
        .ok()?;
    let mut body = Vec::new();
    reader.take(length as u64).read_to_end(&mut body).ok()?;
    if method != "post" || body.len() != length {
        return None;
    }
    respond(&mut stream, "200 OK", "");
    Some(body)
}

fn respond(stream: &mut TcpStream, status: &str, body: &str) {
    let _ = write!(
        stream,
        "HTTP/1.1 {status}\r\nContent-Type: text/html; charset=utf-8\r\nCache-Control: no-store\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{body}",
        body.len()
    );
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_the_secret_address_can_send_data() {
        let listener = TcpListener::bind("127.0.0.1:0").unwrap();
        let address = listener.local_addr().unwrap();
        let client = std::thread::spawn(move || {
            let send = |request: &str| {
                let mut stream = TcpStream::connect(address).unwrap();
                stream.write_all(request.as_bytes()).unwrap();
                let mut answer = String::new();
                stream.read_to_string(&mut answer).unwrap();
                answer
            };
            let wrong = send("POST /other HTTP/1.1\r\nContent-Length: 0\r\n\r\n");
            let page = send("GET /secret HTTP/1.1\r\n\r\n");
            let right = send("POST /secret HTTP/1.1\r\nContent-Length: 4\r\n\r\ndata");
            (wrong, page, right)
        });
        assert_eq!(receive(&listener, "/secret").unwrap(), b"data");
        let (wrong, page, right) = client.join().unwrap();
        assert!(wrong.starts_with("HTTP/1.1 404"));
        assert!(page.contains("indexedDB"));
        assert!(right.starts_with("HTTP/1.1 200"));
    }
}
