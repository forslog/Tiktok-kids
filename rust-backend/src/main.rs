use axum::{
    extract::Json,
    http::StatusCode,
    response::IntoResponse,
    routing::{get, post},
    Router,
};
use lumiclip_core::{
    moderate_text, resolve_video_metadata, ModerationDecision, ResolvedVideoMetadata,
};
use serde::{Deserialize, Serialize};
use std::net::SocketAddr;
use tower_http::{
    cors::CorsLayer,
    services::{ServeDir, ServeFile},
};

#[derive(Deserialize)]
struct ResolveVideoRequest {
    url: String,
}

#[derive(Deserialize)]
struct ModerateTextRequest {
    text: String,
}

#[derive(Serialize)]
struct HealthResponse {
    ok: bool,
    engine: &'static str,
}

#[derive(Serialize)]
struct ErrorResponse {
    error: String,
}

async fn health_handler() -> Json<HealthResponse> {
    Json(HealthResponse {
        ok: true,
        engine: "rust-axum",
    })
}

async fn resolve_video_handler(Json(payload): Json<ResolveVideoRequest>) -> impl IntoResponse {
    match resolve_video_metadata(&payload.url).await {
        Ok(meta) => (StatusCode::OK, Json::<ResolvedVideoMetadata>(meta)).into_response(),
        Err(err) => (
            StatusCode::BAD_REQUEST,
            Json(ErrorResponse { error: err }),
        )
            .into_response(),
    }
}

async fn moderate_handler(Json(payload): Json<ModerateTextRequest>) -> Json<ModerationDecision> {
    Json(moderate_text(&payload.text))
}

#[tokio::main]
async fn main() {
    let dist_dir = std::env::var("LUMICLIP_DIST_DIR").unwrap_or_else(|_| "../dist".to_string());
    let index_file = format!("{dist_dir}/index.html");

    let spa_service = ServeDir::new(&dist_dir).not_found_service(ServeFile::new(index_file));

    let app = Router::new()
        .route("/api/health", get(health_handler))
        .route("/api/resolve-video", post(resolve_video_handler))
        .route("/api/moderate", post(moderate_handler))
        .fallback_service(spa_service)
        .layer(CorsLayer::permissive());

    let port: u16 = std::env::var("PORT")
        .ok()
        .and_then(|v| v.parse().ok())
        .unwrap_or(3000);
    let addr = SocketAddr::from(([0, 0, 0, 0], port));

    println!("LumiClip Rust/Axum server listening on http://{addr}");
    let listener = tokio::net::TcpListener::bind(addr)
        .await
        .expect("Failed to bind TCP port");
    axum::serve(listener, app).await.expect("Axum server error");
}
