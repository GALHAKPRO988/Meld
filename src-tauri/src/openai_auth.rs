use crate::error::{with_detail, Result};
use base64::engine::general_purpose::{STANDARD, URL_SAFE_NO_PAD};
use base64::Engine;
use ring::digest::{digest, SHA256};
use ring::rand::{SecureRandom, SystemRandom};
use ring::signature::{RsaPublicKeyComponents, RSA_PKCS1_2048_8192_SHA256};
use serde::{Deserialize, Serialize};
use serde_json::{json, Value};
use std::fs;
use std::io::{BufRead, BufReader, ErrorKind, Write};
use std::net::{TcpListener, TcpStream};
use std::path::PathBuf;
use std::sync::Mutex;
use std::time::{Duration, Instant, SystemTime, UNIX_EPOCH};
use tauri::{AppHandle, Manager, State};
use url::Url;

const AUTHORIZATION_ENDPOINT: &str = "https://auth.openai.com/api/accounts/authorize";
const TOKEN_ENDPOINT: &str = "https://auth.openai.com/api/accounts/oauth/token";
const RESOURCE: &str = "https://api.openai.com/v1";
const ISSUER: &str = "https://auth.openai.com";
const CALLBACK_PATH: &str = "/auth/callback";
const CALLBACK_PORTS: [u16; 2] = [1455, 1457];
const SCOPES: &str =
    "openid profile email offline_access resource.invoke chatgpt.tokens.use.direct";
const SIGN_IN_TIMEOUT: Duration = Duration::from_secs(5 * 60);
const INVALID_IDENTITY: &str = "OpenAI returned an invalid identity.";
const PLAN_UNAVAILABLE: &str = "OpenAI does not allow sharing this account's ChatGPT plan with Meld. An eligible Plus or Pro account is required.";

#[derive(Default)]
pub struct SignInLock(Mutex<()>);

#[derive(Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct Credentials {
    client_id: String,
    id_token: String,
    access_token: String,
    refresh_token: String,
    /// Unix time in seconds.
    expires_at: u64,
    email: Option<String>,
    name: Option<String>,
}

#[derive(Serialize)]
pub struct Status {
    connected: bool,
    email: Option<String>,
    name: Option<String>,
}

#[derive(Serialize)]
pub struct Model {
    id: String,
    label: String,
}

fn now() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map_or(0, |time| time.as_secs())
}

pub fn random_token(bytes: usize) -> Result<String> {
    let mut buffer = vec![0; bytes];
    SystemRandom::new()
        .fill(&mut buffer)
        .map_err(|_| "Secure storage is not available.")?;
    Ok(URL_SAFE_NO_PAD.encode(buffer))
}

// ---------- storage ----------

fn data_file(app: &AppHandle, name: &str) -> Result<PathBuf> {
    let directory = app.path().app_data_dir().map_err(|e| e.to_string())?;
    fs::create_dir_all(&directory).map_err(|e| e.to_string())?;
    Ok(directory.join(name))
}

fn read_file(app: &AppHandle, name: &str) -> Result<Option<String>> {
    match fs::read_to_string(data_file(app, name)?) {
        Ok(text) => Ok(Some(text.trim().to_owned())),
        Err(error) if error.kind() == ErrorKind::NotFound => Ok(None),
        Err(error) => Err(error.to_string()),
    }
}

/// Encrypts or decrypts with the Windows account key (DPAPI).
#[cfg(windows)]
fn protect(data: &[u8], encrypt: bool) -> Result<Vec<u8>> {
    use windows::Win32::Foundation::{LocalFree, HLOCAL};
    use windows::Win32::Security::Cryptography::{
        CryptProtectData, CryptUnprotectData, CRYPT_INTEGER_BLOB,
    };
    let input = CRYPT_INTEGER_BLOB {
        cbData: data.len() as u32,
        pbData: data.as_ptr() as *mut u8,
    };
    let mut output = CRYPT_INTEGER_BLOB::default();
    unsafe {
        if encrypt {
            CryptProtectData(&input, None, None, None, None, 0, &mut output)
        } else {
            CryptUnprotectData(&input, None, None, None, None, 0, &mut output)
        }
        .map_err(|e| with_detail("Secure storage is not available.", e))?;
        let bytes = std::slice::from_raw_parts(output.pbData, output.cbData as usize).to_vec();
        LocalFree(Some(HLOCAL(output.pbData.cast())));
        Ok(bytes)
    }
}

#[cfg(not(windows))]
fn protect(_data: &[u8], _encrypt: bool) -> Result<Vec<u8>> {
    Err("Secure storage is not available.".into())
}

fn read_credentials(app: &AppHandle) -> Result<Option<Credentials>> {
    let Some(text) = read_file(app, "openai-chatgpt-auth.dat")? else {
        return Ok(None);
    };
    let encrypted = STANDARD.decode(text).map_err(|e| e.to_string())?;
    serde_json::from_slice(&protect(&encrypted, false)?)
        .map(Some)
        .map_err(|e| e.to_string())
}

fn write_credentials(app: &AppHandle, credentials: &Credentials) -> Result<()> {
    let plain = serde_json::to_vec(credentials).map_err(|e| e.to_string())?;
    let path = data_file(app, "openai-chatgpt-auth.dat")?;
    let temporary = path.with_extension("tmp");
    fs::write(&temporary, STANDARD.encode(protect(&plain, true)?)).map_err(|e| e.to_string())?;
    fs::rename(temporary, path).map_err(|e| e.to_string())
}

fn host_id(app: &AppHandle) -> Result<String> {
    if let Some(id) = read_file(app, "openai-host-id.txt")? {
        return Ok(id);
    }
    let mut b = [0u8; 16];
    SystemRandom::new()
        .fill(&mut b)
        .map_err(|_| "Secure storage is not available.")?;
    b[6] = (b[6] & 0x0f) | 0x40;
    b[8] = (b[8] & 0x3f) | 0x80;
    let hex: String = b.iter().map(|byte| format!("{byte:02x}")).collect();
    let id = format!(
        "urn:uuid:{}-{}-{}-{}-{}",
        &hex[..8],
        &hex[8..12],
        &hex[12..16],
        &hex[16..20],
        &hex[20..]
    );
    fs::write(data_file(app, "openai-host-id.txt")?, &id).map_err(|e| e.to_string())?;
    Ok(id)
}

// ---------- HTTP ----------

fn explain(detail: &str) -> &str {
    if detail
        .to_ascii_lowercase()
        .contains("required permission is unavailable")
    {
        PLAN_UNAVAILABLE
    } else {
        detail
    }
}

/// Runs a request and returns the JSON body, or `failure` with the server's reason.
fn send(
    result: std::result::Result<ureq::http::Response<ureq::Body>, ureq::Error>,
    failure: &str,
) -> Result<Value> {
    let mut response = result.map_err(|e| with_detail(failure, e))?;
    let status = response.status();
    let body: Value = response.body_mut().read_json().unwrap_or(Value::Null);
    if status.is_success() {
        return Ok(body);
    }
    let detail = [
        &body["error_description"],
        &body["detail"],
        &body["error"]["message"],
        &body["error"],
    ]
    .into_iter()
    .find_map(Value::as_str)
    .map_or_else(|| format!("HTTP {}", status.as_u16()), str::to_owned);
    Err(with_detail(failure, explain(&detail)))
}

fn agent() -> ureq::Agent {
    ureq::Agent::config_builder()
        .timeout_global(Some(Duration::from_secs(15)))
        .http_status_as_error(false)
        .build()
        .into()
}

fn exchange_token(form: &[(&str, &str)]) -> Result<Value> {
    send(
        agent().post(TOKEN_ENDPOINT).send_form(form.iter().copied()),
        "OpenAI could not complete the sign-in.",
    )
}

fn text(value: &Value, key: &str) -> Option<String> {
    value[key].as_str().map(str::to_owned)
}

// ---------- identity ----------

fn decode_part(part: &str) -> Result<Vec<u8>> {
    URL_SAFE_NO_PAD
        .decode(part)
        .map_err(|_| INVALID_IDENTITY.into())
}

fn verify_id_token(token: &str, keys: &Value, client_id: &str, nonce: &str) -> Result<Value> {
    let (signed, signature) = token.rsplit_once('.').ok_or(INVALID_IDENTITY)?;
    let (header, claims) = signed.split_once('.').ok_or(INVALID_IDENTITY)?;
    let header: Value =
        serde_json::from_slice(&decode_part(header)?).map_err(|_| INVALID_IDENTITY)?;
    if header["alg"] != "RS256" || !header["kid"].is_string() {
        return Err(INVALID_IDENTITY.into());
    }
    let key = keys["keys"]
        .as_array()
        .and_then(|keys| {
            keys.iter()
                .find(|k| k["kid"] == header["kid"] && k["kty"] == "RSA")
        })
        .ok_or("Could not verify the OpenAI credentials.")?;
    let part = |name: &str| decode_part(key[name].as_str().unwrap_or_default());
    RsaPublicKeyComponents {
        n: part("n")?,
        e: part("e")?,
    }
    .verify(
        &RSA_PKCS1_2048_8192_SHA256,
        signed.as_bytes(),
        &decode_part(signature)?,
    )
    .map_err(|_| "The OpenAI identity signature is not valid.")?;

    let claims: Value =
        serde_json::from_slice(&decode_part(claims)?).map_err(|_| INVALID_IDENTITY)?;
    let audience = match &claims["aud"] {
        Value::Array(list) => list.iter().any(|item| item == client_id),
        single => single == client_id,
    };
    let current = claims["exp"].as_f64().is_some_and(|exp| exp > now() as f64);
    if claims["iss"] != ISSUER || claims["nonce"] != nonce || !audience || !current {
        return Err("Could not validate the selected ChatGPT account.".into());
    }
    Ok(claims)
}

// ---------- browser callback ----------

fn respond(mut stream: TcpStream, status: &str, message: &str) {
    let escaped = message
        .replace('&', "&amp;")
        .replace('<', "&lt;")
        .replace('>', "&gt;");
    let body = format!("<!doctype html><meta charset=utf-8><p>{escaped}</p>");
    let _ = write!(
        stream,
        "HTTP/1.1 {status}\r\nContent-Type: text/html; charset=utf-8\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{body}",
        body.len()
    );
}

/// Waits for the OAuth redirect and returns the code and the issued client id, if any.
fn wait_for_callback(
    listener: &TcpListener,
    state: &str,
    needs_client_id: bool,
) -> Result<(String, Option<String>)> {
    const CLOSE: &str = "You can close this tab.";
    listener.set_nonblocking(true).map_err(|e| e.to_string())?;
    let deadline = Instant::now() + SIGN_IN_TIMEOUT;
    while Instant::now() < deadline {
        let stream = match listener.accept() {
            Ok((stream, _)) => stream,
            Err(error) if error.kind() == ErrorKind::WouldBlock => {
                std::thread::sleep(Duration::from_millis(150));
                continue;
            }
            Err(error) => return Err(error.to_string()),
        };
        let _ = stream.set_nonblocking(false);
        let _ = stream.set_read_timeout(Some(Duration::from_secs(5)));
        let mut line = String::new();
        if BufReader::new(std::io::Read::take(&stream, 16 * 1024))
            .read_line(&mut line)
            .is_err()
        {
            continue;
        }
        let mut words = line.split_whitespace();
        let (method, target) = (words.next().unwrap_or(""), words.next().unwrap_or("/"));
        let Ok(url) = Url::parse("http://127.0.0.1").and_then(|base| base.join(target)) else {
            continue;
        };
        if method != "GET" || url.path() != CALLBACK_PATH {
            respond(stream, "404 Not Found", "Not found.");
            continue;
        }
        let query = |name: &str| {
            url.query_pairs()
                .find(|(key, _)| key == name)
                .map(|(_, value)| value.into_owned())
        };
        if query("state").as_deref() != Some(state) {
            const MISMATCH: &str = "The sign-in response does not match the request.";
            respond(stream, "400 Bad Request", &format!("{MISMATCH} {CLOSE}"));
            return Err(MISMATCH.into());
        }
        let client_id = query("client_id");
        let error = query("error_description").or_else(|| query("error"));
        return match (error, query("code")) {
            (None, Some(code)) if client_id.is_some() || !needs_client_id => {
                respond(
                    stream,
                    "200 OK",
                    "ChatGPT is connected to Meld. You can return to the app.",
                );
                Ok((code, client_id))
            }
            (error, _) => {
                let error = error.unwrap_or_else(|| "no authorization code".into());
                let detail = explain(&error);
                respond(
                    stream,
                    "400 Bad Request",
                    &format!("Could not connect to ChatGPT: {detail} {CLOSE}"),
                );
                Err(with_detail("Could not connect to ChatGPT.", detail))
            }
        };
    }
    Err("The ChatGPT sign-in timed out.".into())
}

fn sign_in(app: &AppHandle) -> Result<Status> {
    // Unreadable credentials (another Windows account, corruption) must not block a new sign-in.
    let existing = read_credentials(app).ok().flatten();
    let client_id = match &existing {
        Some(credentials) => Some(credentials.client_id.clone()),
        None => read_file(app, "openai-chatgpt-client-id.txt")?.filter(|id| !id.is_empty()),
    };
    let (verifier, state, nonce) = (random_token(48)?, random_token(32)?, random_token(32)?);
    let challenge = URL_SAFE_NO_PAD.encode(digest(&SHA256, verifier.as_bytes()));

    let (listener, port) = CALLBACK_PORTS
        .iter()
        .find_map(|port| Some((TcpListener::bind(("127.0.0.1", *port)).ok()?, *port)))
        .ok_or("Could not open the local sign-in callback.")?;
    let redirect_uri = format!("http://127.0.0.1:{port}{CALLBACK_PATH}");

    let mut url = Url::parse(AUTHORIZATION_ENDPOINT).map_err(|e| e.to_string())?;
    {
        let mut query = url.query_pairs_mut();
        query
            .append_pair(
                "client_id",
                client_id.as_deref().unwrap_or("dynamic_agent_client"),
            )
            .append_pair("response_type", "code")
            .append_pair("redirect_uri", &redirect_uri)
            .append_pair("scope", SCOPES)
            .append_pair("resource", RESOURCE)
            .append_pair("state", &state)
            .append_pair("nonce", &nonce)
            .append_pair("code_challenge_method", "S256")
            .append_pair("code_challenge", &challenge)
            .append_pair("ext_agent_host_id", &host_id(app)?);
        if client_id.is_none() {
            query.append_pair("agent_name_hint", "Meld");
        } else if let Some(credentials) = &existing {
            query.append_pair("id_token_hint", &credentials.id_token);
            if let Some(email) = &credentials.email {
                query.append_pair("login_hint", email);
            }
        }
    }
    tauri_plugin_opener::open_url(url.as_str(), None::<&str>).map_err(|e| e.to_string())?;

    let (code, issued) = wait_for_callback(&listener, &state, client_id.is_none())?;
    drop(listener);
    let client_id = issued.or(client_id).ok_or(INVALID_IDENTITY)?;
    fs::write(data_file(app, "openai-chatgpt-client-id.txt")?, &client_id)
        .map_err(|e| e.to_string())?;

    let token = exchange_token(&[
        ("grant_type", "authorization_code"),
        ("client_id", &client_id),
        ("code", &code),
        ("code_verifier", &verifier),
        ("redirect_uri", &redirect_uri),
        ("resource", RESOURCE),
    ])?;
    let id_token = text(&token, "id_token").ok_or(INVALID_IDENTITY)?;
    let keys = send(
        agent()
            .get(format!("{ISSUER}/.well-known/jwks.json"))
            .call(),
        "Could not verify the OpenAI credentials.",
    )?;
    let identity = verify_id_token(&id_token, &keys, &client_id, &nonce)?;
    let scopes = token["scope"].as_str().unwrap_or_default();
    if !scopes
        .split_whitespace()
        .any(|scope| scope == "chatgpt.tokens.use.direct")
    {
        return Err("The account did not authorize Meld to use its ChatGPT plan.".into());
    }
    let credentials = Credentials {
        client_id,
        id_token,
        access_token: text(&token, "access_token").ok_or(INVALID_IDENTITY)?,
        refresh_token: text(&token, "refresh_token").unwrap_or_default(),
        expires_at: now() + token["expires_in"].as_u64().unwrap_or(3600),
        email: text(&identity, "email"),
        name: text(&identity, "name"),
    };
    write_credentials(app, &credentials)?;
    Ok(Status {
        connected: true,
        email: credentials.email,
        name: credentials.name,
    })
}

fn access_token(app: &AppHandle) -> Result<Option<String>> {
    let Some(mut credentials) = read_credentials(app)? else {
        return Ok(None);
    };
    if credentials.refresh_token.is_empty() {
        return Ok(None);
    }
    if credentials.expires_at <= now() + 60 {
        let token = exchange_token(&[
            ("grant_type", "refresh_token"),
            ("client_id", &credentials.client_id),
            ("refresh_token", &credentials.refresh_token),
            ("resource", RESOURCE),
        ])?;
        credentials.access_token = text(&token, "access_token").ok_or(INVALID_IDENTITY)?;
        credentials.expires_at = now() + token["expires_in"].as_u64().unwrap_or(3600);
        if let Some(refresh_token) = text(&token, "refresh_token") {
            credentials.refresh_token = refresh_token;
        }
        if let Some(id_token) = text(&token, "id_token") {
            credentials.id_token = id_token;
        }
        write_credentials(app, &credentials)?;
    }
    Ok(Some(credentials.access_token))
}

// ---------- commands ----------

#[tauri::command(async)]
pub fn openai_sign_in(app: AppHandle, lock: State<'_, SignInLock>) -> Result<Status> {
    let _guard = lock
        .0
        .try_lock()
        .map_err(|_| "A ChatGPT sign-in is already in progress.")?;
    sign_in(&app)
}

#[tauri::command(async)]
pub fn openai_status(app: AppHandle) -> Result<Status> {
    let credentials = read_credentials(&app)?;
    Ok(Status {
        connected: credentials.is_some(),
        email: credentials.as_ref().and_then(|c| c.email.clone()),
        name: credentials.and_then(|c| c.name),
    })
}

#[tauri::command(async)]
pub fn openai_access_token(app: AppHandle) -> Result<Option<String>> {
    access_token(&app)
}

#[tauri::command(async)]
pub fn openai_list_models(app: AppHandle) -> Result<Vec<Model>> {
    let Some(token) = access_token(&app)? else {
        return Ok(Vec::new());
    };
    let payload = send(
        agent()
            .get(format!("{RESOURCE}/models"))
            .header("Authorization", format!("Bearer {token}"))
            .call(),
        "Could not load the ChatGPT models.",
    )?;
    Ok(payload["models"]
        .as_array()
        .into_iter()
        .flatten()
        .filter(|model| model["visibility"] == "list")
        .filter_map(|model| {
            let id = text(model, "slug")?;
            let label = text(model, "display_name").unwrap_or_else(|| id.clone());
            Some(Model { id, label })
        })
        .collect())
}

#[tauri::command(async)]
pub fn openai_sign_out(app: AppHandle) -> Result<Value> {
    match fs::remove_file(data_file(&app, "openai-chatgpt-auth.dat")?) {
        Err(error) if error.kind() != ErrorKind::NotFound => Err(error.to_string()),
        _ => Ok(json!({ "connected": false })),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[cfg(windows)]
    #[test]
    fn credentials_round_trip_encrypted() {
        let secret = b"token";
        let encrypted = protect(secret, true).unwrap();
        assert!(!encrypted.windows(secret.len()).any(|part| part == secret));
        assert_eq!(protect(&encrypted, false).unwrap(), secret);
    }

    fn callback(query: &str, needs_client_id: bool) -> (Result<(String, Option<String>)>, String) {
        let listener = TcpListener::bind("127.0.0.1:0").unwrap();
        let address = listener.local_addr().unwrap();
        let request = format!("GET {CALLBACK_PATH}?{query} HTTP/1.1\r\n\r\n");
        let client = std::thread::spawn(move || {
            let mut stream = TcpStream::connect(address).unwrap();
            stream.write_all(request.as_bytes()).unwrap();
            let mut answer = String::new();
            let _ = std::io::Read::read_to_string(&mut stream, &mut answer);
            answer
        });
        let result = wait_for_callback(&listener, "good", needs_client_id);
        (result, client.join().unwrap())
    }

    #[test]
    fn callback_requires_matching_state_and_escapes_errors() {
        assert_eq!(
            callback("state=good&code=abc&client_id=me", true).0,
            Ok(("abc".into(), Some("me".into())))
        );
        assert!(callback("state=bad&code=abc&client_id=me", true).0.is_err());
        assert!(callback("state=good&code=abc", true).0.is_err());
        let (result, page) = callback("state=good&error=%3Cscript%3E", false);
        assert!(result.is_err() && page.contains("&lt;script&gt;") && !page.contains("<script>"));
    }

    #[test]
    fn rejects_malformed_or_unsigned_identities() {
        let keys = json!({ "keys": [] });
        assert!(verify_id_token("nonsense", &keys, "me", "n").is_err());
        let part = |value: Value| URL_SAFE_NO_PAD.encode(value.to_string());
        let unsigned = format!("{}.{}.", part(json!({ "alg": "none" })), part(json!({})));
        assert!(verify_id_token(&unsigned, &keys, "me", "n").is_err());
    }
}
