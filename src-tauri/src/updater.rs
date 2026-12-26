use crate::error::{with_detail, Result};
use ring::digest::{Context, SHA256};
use serde::Deserialize;
use std::fs::{self, File};
use std::io::{Read, Write};
use std::path::Path;
use std::process::Command;
use std::time::Duration;
use tauri::{AppHandle, Emitter};

const RELEASE_API: &str = "https://api.github.com/repos/GALHAKPRO988/Meld/releases/latest";
const RELEASE_DOWNLOAD_PREFIX: &str = "https://github.com/GALHAKPRO988/Meld/releases/download/";

#[derive(Deserialize)]
struct Release {
    tag_name: String,
    #[serde(default)]
    assets: Vec<Asset>,
}

#[derive(Deserialize)]
struct Asset {
    name: String,
    browser_download_url: String,
    digest: Option<String>,
    #[serde(default)]
    size: u64,
}

fn parse_version(value: &str) -> Option<[u64; 3]> {
    let mut parts = value
        .trim_start_matches(['v', 'V'])
        .split('.')
        .map(|part| part.parse().ok());
    let version = [parts.next()??, parts.next()??, parts.next()??];
    parts.next().is_none().then_some(version)
}

/// Returns the installer and its expected SHA-256 when the release is newer than `current`.
fn select_installer(release: Release, current: &str) -> Result<Option<(Asset, String)>> {
    let version = parse_version(&release.tag_name)
        .ok_or_else(|| with_detail("The release tag is not a valid version.", &release.tag_name))?;
    if Some(version) <= parse_version(current) {
        return Ok(None);
    }
    let name = format!(
        "Meld-Setup_v{}.{}.{}.exe",
        version[0], version[1], version[2]
    );
    let asset = release
        .assets
        .into_iter()
        .find(|asset| asset.name == name)
        .ok_or_else(|| {
            with_detail(
                "The release does not contain the Windows installer.",
                &release.tag_name,
            )
        })?;
    let hash = asset
        .digest
        .as_deref()
        .and_then(|digest| digest.strip_prefix("sha256:"))
        .filter(|hash| hash.len() == 64 && hash.bytes().all(|byte| byte.is_ascii_hexdigit()))
        .map(str::to_ascii_lowercase)
        .ok_or("The release does not include a valid SHA-256 for the Windows installer.")?;
    if !asset
        .browser_download_url
        .starts_with(RELEASE_DOWNLOAD_PREFIX)
    {
        return Err("The installer URL does not belong to the official Meld release.".into());
    }
    Ok(Some((asset, hash)))
}

fn download(asset: &Asset, hash: &str, target: &Path, progress: impl Fn(f64)) -> Result<()> {
    const FAILED: &str = "Could not download the Windows installer.";
    let response = ureq::get(&asset.browser_download_url)
        .header("User-Agent", "Meld-Updater")
        .call()
        .map_err(|e| with_detail(FAILED, e))?;
    let mut reader = response.into_body().into_reader();
    let mut file = File::create_new(target).map_err(|e| with_detail(FAILED, e))?;
    let mut digest = Context::new(&SHA256);
    let mut buffer = vec![0; 64 * 1024];
    let (mut downloaded, mut reported) = (0u64, 0u64);
    loop {
        let read = reader
            .read(&mut buffer)
            .map_err(|e| with_detail(FAILED, e))?;
        if read == 0 {
            break;
        }
        file.write_all(&buffer[..read])
            .map_err(|e| with_detail(FAILED, e))?;
        digest.update(&buffer[..read]);
        downloaded += read as u64;
        let percent = (downloaded * 100)
            .checked_div(asset.size)
            .unwrap_or(0)
            .min(99);
        if percent != reported {
            reported = percent;
            progress(percent as f64);
        }
    }
    let actual: String = digest
        .finish()
        .as_ref()
        .iter()
        .map(|byte| format!("{byte:02x}"))
        .collect();
    if actual != hash {
        return Err("The installer failed SHA-256 verification and will not be installed.".into());
    }
    progress(100.0);
    Ok(())
}

fn install(app: &AppHandle) -> Result<bool> {
    const CHECK_FAILED: &str = "Could not check for updates.";
    let release = ureq::get(RELEASE_API)
        .config()
        .timeout_global(Some(Duration::from_secs(20)))
        .build()
        .header("Accept", "application/vnd.github+json")
        .header("User-Agent", "Meld-Updater")
        .call()
        .map_err(|e| with_detail(CHECK_FAILED, e))?
        .body_mut()
        .read_json::<Release>()
        .map_err(|e| with_detail(CHECK_FAILED, e))?;
    let Some((asset, hash)) = select_installer(release, &app.package_info().version.to_string())?
    else {
        return Ok(false);
    };

    let directory = std::env::temp_dir().join(format!("meld-update-{}", std::process::id()));
    let result = (|| {
        const FAILED: &str = "Could not start the installer.";
        fs::create_dir_all(&directory).map_err(|e| with_detail(FAILED, e))?;
        let installer = directory.join(&asset.name);
        download(&asset, &hash, &installer, |percent| {
            let _ = app.emit("update-progress", percent);
        })?;
        let exe = std::env::current_exe().map_err(|e| with_detail(FAILED, e))?;
        let mut command = Command::new(&installer);
        command.args(["/S", "/UPDATE", "/R"]);
        #[cfg(windows)]
        {
            // NSIS requires /D last and unquoted, even when the path contains spaces.
            use std::os::windows::process::CommandExt;
            command.raw_arg(format!(
                "/D={}",
                exe.parent().unwrap_or(Path::new("")).display()
            ));
        }
        command.spawn().map_err(|e| with_detail(FAILED, e))?;
        Ok(true)
    })();
    if result.is_err() {
        let _ = fs::remove_dir_all(&directory);
    }
    result
}

#[tauri::command(async)]
pub fn install_latest(app: AppHandle) -> Result<bool> {
    let updated = install(&app)?;
    if updated {
        app.exit(0);
    }
    Ok(updated)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn release(tag: &str, name: &str, digest: &str, url: &str) -> Release {
        Release {
            tag_name: tag.into(),
            assets: vec![Asset {
                name: name.into(),
                browser_download_url: url.into(),
                digest: Some(digest.into()),
                size: 1,
            }],
        }
    }

    #[test]
    fn selects_only_newer_verified_official_installers() {
        let digest = format!("sha256:{}", "a".repeat(64));
        let url = format!("{RELEASE_DOWNLOAD_PREFIX}v1.10.0/Meld-Setup_v1.10.0.exe");
        let name = "Meld-Setup_v1.10.0.exe";
        let pick = |tag, name, digest: &str, url: &str, current| {
            select_installer(release(tag, name, digest, url), current)
        };

        assert!(pick("v1.10.0", name, &digest, &url, "1.9.0")
            .unwrap()
            .is_some());
        assert!(pick("v1.10.0", name, &digest, &url, "1.10.0")
            .unwrap()
            .is_none());
        assert!(pick("v1.10.0", name, &digest, &url, "2.0.0")
            .unwrap()
            .is_none());
        assert!(pick("nightly", name, &digest, &url, "1.9.0").is_err());
        assert!(pick("v1.10.0", "Meld.exe", &digest, &url, "1.9.0").is_err());
        assert!(pick("v1.10.0", name, "sha256:123", &url, "1.9.0").is_err());
        assert!(pick(
            "v1.10.0",
            name,
            &digest,
            "https://example.com/x.exe",
            "1.9.0"
        )
        .is_err());
    }
}
