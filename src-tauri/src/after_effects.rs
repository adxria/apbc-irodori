//! Finds After Effects and runs ExtendScript in it.
//!
//! `AfterFX.exe -r <script>` hands the script to the running instance, or
//! starts After Effects first when it is closed.

use std::path::{Path, PathBuf};
use std::process::Command;

use serde::Serialize;

use crate::files::scratch_dir;

#[derive(Serialize)]
pub struct Installation {
    pub path: String,
    pub name: String,
}

/// Ranks an install folder name: a higher year wins, betas rank lowest.
fn rank(folder: &str) -> (u32, bool) {
    let year = folder
        .split(|c: char| !c.is_ascii_digit())
        .filter_map(|s| s.parse::<u32>().ok())
        .filter(|y| *y >= 2015)
        .max()
        .unwrap_or(0);
    (year, !folder.contains("Beta"))
}

fn find_installs(root: &Path) -> Vec<(String, PathBuf)> {
    let Ok(entries) = std::fs::read_dir(root) else {
        return Vec::new();
    };
    entries
        .flatten()
        .filter_map(|e| {
            let name = e.file_name().to_string_lossy().into_owned();
            if !name.starts_with("Adobe After Effects") {
                return None;
            }
            let exe = e.path().join("Support Files").join("AfterFX.exe");
            exe.is_file().then_some((name, exe))
        })
        .collect()
}

fn locate(custom: Option<String>) -> Option<Installation> {
    if let Some(path) = custom.filter(|p| Path::new(p).is_file()) {
        return Some(Installation {
            name: "After Effects".into(),
            path,
        });
    }
    let mut roots = Vec::new();
    for var in ["ProgramW6432", "ProgramFiles"] {
        if let Ok(dir) = std::env::var(var) {
            roots.push(PathBuf::from(dir).join("Adobe"));
        }
    }
    roots.push(PathBuf::from(r"C:\Program Files\Adobe"));
    let mut found: Vec<(String, PathBuf)> = roots.iter().flat_map(|r| find_installs(r)).collect();
    found.sort_by_key(|(name, _)| rank(name));
    found.pop().map(|(name, exe)| Installation {
        name: name.trim_start_matches("Adobe ").to_string(),
        path: exe.to_string_lossy().into_owned(),
    })
}

/// Returns the newest After Effects installation, or the custom executable
/// when one is set and exists.
#[tauri::command]
pub fn ae_locate(custom: Option<String>) -> Option<Installation> {
    locate(custom)
}

/// Saves `script` to the scratch folder and asks After Effects to run it.
#[tauri::command]
pub fn ae_run_script(script: String, custom: Option<String>) -> Result<(), String> {
    let install = locate(custom).ok_or_else(|| "After Effects was not found".to_string())?;
    let file = scratch_dir()?.join("send.jsx");
    // A byte order mark makes ExtendScript read the file as UTF-8.
    let mut bytes = vec![0xEF, 0xBB, 0xBF];
    bytes.extend_from_slice(script.as_bytes());
    std::fs::write(&file, bytes).map_err(|e| e.to_string())?;
    Command::new(&install.path)
        .arg("-r")
        .arg(&file)
        .spawn()
        .map_err(|e| format!("After Effects could not be started: {e}"))?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::rank;

    #[test]
    fn prefers_newest_release() {
        let mut v = [
            "Adobe After Effects 2024",
            "Adobe After Effects (Beta)",
            "Adobe After Effects 2026",
            "Adobe After Effects CC 2019",
        ];
        v.sort_by_key(|n| rank(n));
        assert_eq!(v.last(), Some(&"Adobe After Effects 2026"));
    }
}
