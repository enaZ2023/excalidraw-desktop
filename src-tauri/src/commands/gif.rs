//! The browser often gives WebKit only a rasterized PNG. Recover the original
//! on explicit paste only. Never follow arbitrary HTML URLs or open file links in HTML.
#[cfg(target_os = "macos")]
mod mac {
    use base64::Engine;
    use objc2_app_kit::NSPasteboard;
    use objc2_foundation::NSString;
    use std::{io::Write, path::Path, process::Stdio};
    const LIMIT: usize = 10 * 1024 * 1024;

    fn gif(bytes: &[u8]) -> Option<String> {
        if bytes.len() > LIMIT || !(bytes.starts_with(b"GIF89a") || bytes.starts_with(b"GIF87a")) {
            return None;
        }
        Some(base64::engine::general_purpose::STANDARD.encode(bytes))
    }
    fn local(path: &Path) -> Option<String> {
        let info = path.metadata().ok()?;
        if !info.is_file() || info.len() > LIMIT as u64 {
            return None;
        }
        gif(&std::fs::read(path).ok()?)
    }
    fn conversation(url: &str) -> Option<&str> {
        let id = url.strip_prefix("https://chatgpt.com/c/")?;
        if id.len() != 36
            || !id.bytes().enumerate().all(|(i, b)| {
                if matches!(i, 8 | 13 | 18 | 23) {
                    b == b'-'
                } else {
                    b.is_ascii_hexdigit()
                }
            })
        {
            return None;
        }
        Some(url)
    }
    fn gemini_blob(html: &str) -> Option<&str> {
        const PREFIX: &str = "blob:https://gemini.google.com/";
        let start = html.find(PREFIX)?;
        let blob = html.get(start..start + PREFIX.len() + 36)?;
        for (i, b) in blob[PREFIX.len()..].bytes().enumerate() {
            if matches!(i, 8 | 13 | 18 | 23) {
                if b != b'-' {
                    return None;
                }
            } else if !b.is_ascii_hexdigit() {
                return None;
            }
        }
        Some(blob)
    }
    // Read the pasteboard on the main thread, release it before any browser work.
    pub fn read(preview: bool) -> (Option<String>, Option<String>) {
        let pb = NSPasteboard::generalPasteboard();
        if let Some(data) = pb.dataForType(&NSString::from_str("com.compuserve.gif")) {
            if data.length() <= LIMIT {
                if let Some(encoded) = gif(&data.to_vec()) {
                    return (Some(encoded), None);
                }
            }
        }
        let text = |k: &str| {
            pb.stringForType(&NSString::from_str(k))
                .map(|x| x.to_string())
        };
        if let Some(url) = text("public.file-url").and_then(|s| tauri::Url::parse(&s).ok()) {
            if url.scheme() == "file" && url.path().to_ascii_lowercase().ends_with(".gif") {
                if let Ok(path) = url.to_file_path() {
                    return (local(&path), None);
                }
            }
        }
        (
            None,
            text("public.html")
                .as_deref()
                .and_then(gemini_blob)
                .map(str::to_owned)
                .or_else(|| {
                    if preview {
                        text("org.chromium.source-url").filter(|s| conversation(s).is_some())
                    } else {
                        None
                    }
                }),
        )
    }

    pub fn resolve(blob: String) -> Option<String> {
        let cli = std::env::home_dir()?.join(".local/bin/ego-browser");
        if !cli.is_file() {
            return None;
        }
        let temp = tempfile::tempdir().ok()?;
        let path = temp.path().join("image.gif");
        let script = include_str!("gif-blob.mjs")
            .replace(r#""__BLOB__""#, &serde_json::to_string(&blob).ok()?)
            .replace(r#""__PATH__""#, &serde_json::to_string(&path).ok()?);
        let mut child = std::process::Command::new(cli)
            .arg("nodejs")
            .stdin(Stdio::piped())
            .stdout(Stdio::null())
            .stderr(Stdio::null())
            .spawn()
            .ok()?;
        child.stdin.take()?.write_all(script.as_bytes()).ok()?;
        for _ in 0..150 {
            if let Some(status) = child.try_wait().ok()? {
                if !status.success() {
                    return None;
                }
                if conversation(&blob).is_some() {
                    if path.metadata().ok()?.len() > 14_001_000 {
                        return None;
                    }
                    let images: Vec<String> =
                        serde_json::from_slice(&std::fs::read(&path).ok()?).ok()?;
                    return serde_json::to_string(&images).ok();
                }
                return local(&path);
            }
            std::thread::sleep(std::time::Duration::from_millis(100));
        }
        let _ = child.kill();
        let _ = child.wait();
        None
    }
    #[test]
    fn restrict_browser_sources() {
        assert!(
            conversation("https://chatgpt.com/c/12345678-1111-2222-3333-aabbccddeeff").is_some()
        );
        assert!(conversation("https://chatgpt.com/c/../../settings").is_none());
        assert!(
            conversation("https://example.org/c/12345678-1111-2222-3333-aabbccddeeff").is_none()
        );
        assert!(
            gemini_blob("blob:https://gemini.google.com/12345678-1111-2222-3333-aabbccddeeff")
                .is_some()
        );
        assert!(
            gemini_blob("blob:https://example.org/12345678-1111-2222-3333-aabbccddeeff").is_none()
        );
        assert!(gemini_blob("blob:https://gemini.google.com/not-a-uuid").is_none());
        assert!(gif(b"not a gif").is_none());
    }
}

#[tauri::command]
pub async fn clipboard_gif(window: tauri::WebviewWindow, preview: bool) -> Option<String> {
    #[cfg(target_os = "macos")]
    {
        if !window.is_focused().unwrap_or(false) {
            return None;
        }
        let (tx, rx) = tokio::sync::oneshot::channel();
        window
            .run_on_main_thread(move || {
                let _ = tx.send(mac::read(preview));
            })
            .ok()?;
        let (data, blob) = rx.await.ok()?;
        if let Some(url) = blob {
            return tauri::async_runtime::spawn_blocking(move || mac::resolve(url))
                .await
                .ok()
                .flatten();
        }
        data
    }
    #[cfg(not(target_os = "macos"))]
    {
        let _ = (window, preview);
        None
    }
}
