use std::path::PathBuf;

use tauri::ipc::{InvokeBody, Request};

/// Decodes a percent-encoded UTF-8 string, as produced by `encodeURIComponent`.
fn percent_decode(input: &str) -> Result<String, String> {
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

/// Writes the raw request body to the path chosen in the save dialog.
///
/// The path arrives percent-encoded in the `x-path` header so that file
/// names in any script survive the trip through HTTP headers.
#[tauri::command]
fn write_file(request: Request<'_>) -> Result<(), String> {
    let encoded = request
        .headers()
        .get("x-path")
        .and_then(|v| v.to_str().ok())
        .ok_or_else(|| "missing destination path".to_string())?;
    let path = PathBuf::from(percent_decode(encoded)?);

    let InvokeBody::Raw(bytes) = request.body() else {
        return Err("expected binary file contents".into());
    };
    std::fs::write(&path, bytes).map_err(|e| format!("could not write {}: {e}", path.display()))
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .invoke_handler(tauri::generate_handler![write_file])
        .run(tauri::generate_context!())
        .expect("error while running APBC Irodori");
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
