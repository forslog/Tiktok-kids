use axum::{
    extract::Json,
    http::{header, HeaderValue, Method, StatusCode},
    response::IntoResponse,
    routing::{get, post},
    Router,
};
use lumiclip_core::{
    moderate_text, resolve_video_metadata, ModerationDecision, ResolvedVideoMetadata,
};
use serde::{Deserialize, Serialize};
use std::net::{IpAddr, SocketAddr};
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

fn resolve_bind_address(raw: Option<&str>) -> Result<IpAddr, std::net::AddrParseError> {
    raw.unwrap_or("127.0.0.1").parse()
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
        Err(err) => (StatusCode::BAD_REQUEST, Json(ErrorResponse { error: err })).into_response(),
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
        .layer(
            CorsLayer::new()
                .allow_origin([
                    HeaderValue::from_static("http://localhost:3000"),
                    HeaderValue::from_static("http://127.0.0.1:3000"),
                    HeaderValue::from_static("http://localhost:5173"),
                    HeaderValue::from_static("http://127.0.0.1:5173"),
                    HeaderValue::from_static("tauri://localhost"),
                    HeaderValue::from_static("https://tauri.localhost"),
                    HeaderValue::from_static("http://tauri.localhost"),
                    HeaderValue::from_static("https://localhost"),
                    HeaderValue::from_static("capacitor://localhost"),
                ])
                .allow_methods([Method::GET, Method::POST])
                .allow_headers([header::CONTENT_TYPE]),
        );

    let port: u16 = std::env::var("PORT")
        .ok()
        .and_then(|v| v.parse().ok())
        .unwrap_or(3000);
    let bind_ip = resolve_bind_address(std::env::var("BIND_ADDRESS").ok().as_deref())
        .expect("BIND_ADDRESS must be a valid IP address");
    let addr = SocketAddr::new(bind_ip, port);

    println!("LumiClip Rust/Axum server listening on http://{addr}");
    let listener = tokio::net::TcpListener::bind(addr)
        .await
        .expect("Failed to bind TCP port");
    axum::serve(listener, app).await.expect("Axum server error");
}


#[cfg(test)]
mod tests {
    use super::resolve_bind_address;
    use std::net::{IpAddr, Ipv4Addr};

    #[test]
    fn binds_to_loopback_by_default() {
        assert_eq!(
            resolve_bind_address(None).unwrap(),
            IpAddr::V4(Ipv4Addr::LOCALHOST)
        );
    }

    #[test]
    fn accepts_an_explicit_bind_address_and_rejects_invalid_values() {
        assert_eq!(
            resolve_bind_address(Some("0.0.0.0")).unwrap(),
            IpAddr::V4(Ipv4Addr::UNSPECIFIED)
        );
        assert!(resolve_bind_address(Some("not-an-ip")).is_err());
    }
}
