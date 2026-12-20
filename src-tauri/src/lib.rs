mod after_effects;
mod files;

use std::time::Duration;

/// Posts one request to Color Hunt's palette feed and returns the raw JSON.
///
/// Runs natively so the request is not subject to the webview's cross-origin
/// rules. A short timeout keeps the library responsive when the site is
/// unreachable; the app then keeps using its built-in snapshot.
#[tauri::command]
async fn colorhunt_feed(body: String) -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let agent: ureq::Agent = ureq::Agent::config_builder()
            .timeout_global(Some(Duration::from_secs(10)))
            .build()
            .into();
        let mut response = agent
            .post("https://colorhunt.co/php/feed.php")
            .header(
                "Content-Type",
                "application/x-www-form-urlencoded; charset=UTF-8",
            )
            .header("X-Requested-With", "XMLHttpRequest")
            .send(body)
            .map_err(|e| format!("Color Hunt could not be reached: {e}"))?;
        response
            .body_mut()
            .read_to_string()
            .map_err(|e| format!("Color Hunt sent an unreadable answer: {e}"))
    })
    .await
    .map_err(|e| e.to_string())?
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .invoke_handler(tauri::generate_handler![
            files::write_file,
            files::temp_path,
            files::wait_for_file,
            after_effects::ae_locate,
            after_effects::ae_run_script,
            colorhunt_feed,
        ])
        .run(tauri::generate_context!())
        .expect("error while running APBC Irodori");
}
