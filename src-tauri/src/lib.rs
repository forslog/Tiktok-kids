use lumiclip_core::{
    moderate_text, resolve_video_metadata, ModerationDecision, ResolvedVideoMetadata,
};

#[tauri::command]
async fn resolve_video_url(url: String) -> Result<ResolvedVideoMetadata, String> {
    resolve_video_metadata(&url).await
}

#[tauri::command]
fn moderate_comment(text: String) -> ModerationDecision {
    moderate_text(&text)
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .invoke_handler(tauri::generate_handler![resolve_video_url, moderate_comment])
        .run(tauri::generate_context!())
        .expect("error while running LumiClip Tauri application");
}
