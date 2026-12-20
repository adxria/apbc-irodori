use std::path::PathBuf;
use std::time::{Duration, Instant};

use tauri::ipc::{InvokeBody, Request, Response};

/// Decodes a percent-encoded UTF-8 string, as produced by `encodeURIComponent`.
pub fn percent_decode(input: &str) -> Result<String, String> {
    let bytes = input.as_bytes();
    let mut out = Vec::with_capacity(bytes.len());
    let mut i = 0;
    while i < bytes.len() {
        if bytes[i] == b'%' {
            let hex = input
                .get(i + 1..i + 3)
                .ok_or_else(|| "malformed path encoding".to_string())?;
            let byte =
                u8::from_str_radix(hex, 16).map_err(|_| "malformed path encoding".to_string())?;
            out.push(byte);
            i += 3;
        } else {
            out.push(bytes[i]);
            i += 1;
        }
    }
    String::from_utf8(out).map_err(|_| "path is not valid UTF-8".to_string())
}

/// Writes the raw request body to the path given in the `x-path` header.
///
/// The path is percent-encoded so names in any script survive the trip
/// through HTTP headers.
#[tauri::command]
pub fn write_file(request: Request<'_>) -> Result<(), String> {
    let encoded = request
        .headers()
        .get("x-path")
        .and_then(|v| v.to_str().ok())
        .ok_or_else(|| "missing destination path".to_string())?;
    let path = PathBuf::from(percent_decode(encoded)?);
    let InvokeBody::Raw(bytes) = request.body() else {
        return Err("expected binary file contents".into());
    };
    if let Some(parent) = path.parent() {
        std::fs::create_dir_all(parent).map_err(|e| e.to_string())?;
    }
    std::fs::write(&path, bytes).map_err(|e| format!("could not write {}: {e}", path.display()))
}

/// The app's scratch folder for files exchanged with After Effects.
pub fn scratch_dir() -> Result<PathBuf, String> {
    let dir = std::env::temp_dir().join("APBC Irodori");
    std::fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    Ok(dir)
}

/// Returns a path for `name` inside the scratch folder. Only plain file names
/// are accepted.
#[tauri::command]
pub fn temp_path(name: String) -> Result<String, String> {
    if name.is_empty() || name.contains(['/', '\\', ':']) || name.contains("..") {
        return Err("invalid file name".into());
    }
    Ok(scratch_dir()?.join(name).to_string_lossy().into_owned())
}

/// Waits until a file inside the scratch folder exists and has stopped
/// growing, then returns its bytes and deletes it.
#[tauri::command]
pub async fn wait_for_file(path: String, timeout_ms: u64) -> Result<Response, String> {
    let path = PathBuf::from(path);
    let scratch = scratch_dir()?;
    if path.parent() != Some(scratch.as_path()) {
        return Err("only files in the scratch folder can be read".into());
    }
    tauri::async_runtime::spawn_blocking(move || {
        let start = Instant::now();
        let mut last_len = None;
        loop {
            if let Ok(meta) = std::fs::metadata(&path) {
                let len = meta.len();
                if len > 0 && last_len == Some(len) {
                    let bytes = std::fs::read(&path).map_err(|e| e.to_string())?;
                    let _ = std::fs::remove_file(&path);
                    return Ok(Response::new(bytes));
                }
                last_len = Some(len);
            }
            if start.elapsed() > Duration::from_millis(timeout_ms) {
                return Err("timeout".into());
            }
            std::thread::sleep(Duration::from_millis(150));
        }
    })
    .await
    .map_err(|e| e.to_string())?
}

#[cfg(test)]
mod tests {
    use super::percent_decode;

    #[test]
    fn decodes_unicode_paths() {
        assert_eq!(
            percent_decode("C%3A%5CUsers%5C%D0%90%D0%BD%D1%8F%5Cframe.png").unwrap(),
            "C:\\Users\\Аня\\frame.png"
        );
    }

    #[test]
    fn rejects_truncated_escapes() {
        assert!(percent_decode("abc%2").is_err());
    }
}
