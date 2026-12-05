use std::collections::HashMap;
use std::fs;
use std::path::PathBuf;
use std::sync::Mutex;
use tauri::{Manager, State};

struct StorageState(Mutex<HashMap<String, String>>);

fn get_storage_file_path(app: &tauri::AppHandle) -> Result<PathBuf, String> {
    let dir = app.path().app_data_dir().map_err(|e| e.to_string())?;
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    Ok(dir.join("storage.json"))
}

fn save_storage_to_disk(app: &tauri::AppHandle, map: &HashMap<String, String>) -> Result<(), String> {
    let path = get_storage_file_path(app)?;
    let json = serde_json::to_string_pretty(map).map_err(|e| e.to_string())?;
    fs::write(path, json).map_err(|e| e.to_string())?;
    Ok(())
}

fn load_storage_from_disk(app: &tauri::AppHandle) -> HashMap<String, String> {
    if let Ok(path) = get_storage_file_path(app) {
        if path.exists() {
            if let Ok(content) = fs::read_to_string(path) {
                if let Ok(map) = serde_json::from_str(&content) {
                    return map;
                }
            }
        }
    }
    HashMap::new()
}

// ==========================================
// Native Storage Commands
// ==========================================

#[tauri::command]
fn storage_get(state: State<'_, StorageState>, key: String) -> Result<Option<String>, String> {
    let map = state.0.lock().map_err(|e| e.to_string())?;
    Ok(map.get(&key).cloned())
}

#[tauri::command]
fn storage_set(
    app: tauri::AppHandle,
    state: State<'_, StorageState>,
    key: String,
    value: String,
) -> Result<(), String> {
    let mut map = state.0.lock().map_err(|e| e.to_string())?;
    map.insert(key, value);
    save_storage_to_disk(&app, &map)?;
    Ok(())
}

#[tauri::command]
fn storage_remove(
    app: tauri::AppHandle,
    state: State<'_, StorageState>,
    key: String,
) -> Result<(), String> {
    let mut map = state.0.lock().map_err(|e| e.to_string())?;
    map.remove(&key);
    save_storage_to_disk(&app, &map)?;
    Ok(())
}

#[tauri::command]
fn storage_keys(state: State<'_, StorageState>) -> Result<Vec<String>, String> {
    let map = state.0.lock().map_err(|e| e.to_string())?;
    Ok(map.keys().cloned().collect())
}

#[tauri::command]
fn storage_clear(app: tauri::AppHandle, state: State<'_, StorageState>) -> Result<(), String> {
    let mut map = state.0.lock().map_err(|e| e.to_string())?;
    map.clear();
    save_storage_to_disk(&app, &map)?;
    Ok(())
}

// ==========================================
// Native File Operations Commands
// ==========================================

#[tauri::command]
fn read_text_file(path: String) -> Result<String, String> {
    fs::read_to_string(&path).map_err(|e| format!("Failed to read file at {}: {}", path, e))
}

#[tauri::command]
fn write_text_file(path: String, content: String) -> Result<(), String> {
    if let Some(parent) = std::path::Path::new(&path).parent() {
        fs::create_dir_all(parent).map_err(|e| format!("Failed to create directories: {}", e))?;
    }
    fs::write(&path, content).map_err(|e| format!("Failed to write file at {}: {}", path, e))
}

#[tauri::command]
fn read_binary_file(path: String) -> Result<Vec<u8>, String> {
    fs::read(&path).map_err(|e| format!("Failed to read binary file at {}: {}", path, e))
}

#[tauri::command]
fn write_binary_file(path: String, data: Vec<u8>) -> Result<(), String> {
    if let Some(parent) = std::path::Path::new(&path).parent() {
        fs::create_dir_all(parent).map_err(|e| format!("Failed to create directories: {}", e))?;
    }
    fs::write(&path, data).map_err(|e| format!("Failed to write binary file at {}: {}", path, e))
}

// ==========================================
// Core Algorithm Bridge Commands
// ==========================================

#[tauri::command]
fn normalize_text(input: String) -> String {
    karuvilab_core::text::normalize_line_endings(&input)
}

#[tauri::command]
fn get_core_version() -> String {
    karuvilab_core::VERSION.to_string()
}

#[tauri::command]
fn compute_diff(
    text_a: String,
    text_b: String,
    ignore_ws: Option<bool>,
) -> Vec<karuvilab_core::diff::DiffLine> {
    karuvilab_core::diff::compute_line_diff(&text_a, &text_b, ignore_ws.unwrap_or(false))
}

#[tauri::command]
fn compute_char_diff(a: String, b: String) -> karuvilab_core::diff::CharDiffResult {
    karuvilab_core::diff::compute_char_diff(&a, &b)
}

#[tauri::command]
fn text_sort_az(input: String) -> String {
    karuvilab_core::text::sort_lines_az(&input)
}

#[tauri::command]
fn text_sort_za(input: String) -> String {
    karuvilab_core::text::sort_lines_za(&input)
}

#[tauri::command]
fn text_sort_length(input: String) -> String {
    karuvilab_core::text::sort_lines_by_length(&input)
}

#[tauri::command]
fn text_reverse(input: String) -> String {
    karuvilab_core::text::reverse_lines(&input)
}

#[tauri::command]
fn text_trim(input: String) -> String {
    karuvilab_core::text::trim_lines(&input)
}

#[tauri::command]
fn text_dedupe(input: String) -> karuvilab_core::text::DedupeResult {
    karuvilab_core::text::dedupe_lines(&input)
}

#[tauri::command]
fn text_line_stats(input: String) -> karuvilab_core::text::LineStats {
    karuvilab_core::text::get_line_stats(&input)
}

// ==========================================
// Application Entrypoint
// ==========================================

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_log::Builder::default().build())
        .setup(|app| {
            let initial_storage = load_storage_from_disk(&app.handle().clone());
            app.manage(StorageState(Mutex::new(initial_storage)));
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            normalize_text,
            get_core_version,
            compute_diff,
            compute_char_diff,
            text_sort_az,
            text_sort_za,
            text_sort_length,
            text_reverse,
            text_trim,
            text_dedupe,
            text_line_stats,
            storage_get,
            storage_set,
            storage_remove,
            storage_keys,
            storage_clear,
            read_text_file,
            write_text_file,
            read_binary_file,
            write_binary_file
        ])
        .run(tauri::generate_context!())
        .expect("error while building tauri application");
}
