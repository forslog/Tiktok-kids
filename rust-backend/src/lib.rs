use regex::Regex;
use serde::{Deserialize, Serialize};
use std::sync::OnceLock;
use std::time::Duration;
use url::Url;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum PlatformId {
    Youtube,
    Tiktok,
    Instagram,
    Facebook,
    Snapchat,
}

impl PlatformId {
    pub fn display_name(self) -> &'static str {
        match self {
            PlatformId::Youtube => "YouTube",
            PlatformId::Tiktok => "TikTok",
            PlatformId::Instagram => "Instagram",
            PlatformId::Facebook => "Facebook",
            PlatformId::Snapchat => "Snapchat",
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum ContentNature {
    Educatif,
    Divertissant,
    Mixte,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct ParsedPlatformVideo {
    pub platform: PlatformId,
    pub video_id: String,
    pub canonical_url: String,
    pub embed_url: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ResolvedVideoMetadata {
    pub platform: PlatformId,
    pub video_id: String,
    pub canonical_url: String,
    pub embed_url: String,
    pub title: String,
    pub creator_name: String,
    pub thumbnail_url: String,
    pub suggested_nature: ContentNature,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct ModerationDecision {
    pub allowed: bool,
    pub reason: Option<String>,
    pub flagged_terms: Vec<String>,
}

fn matches_domain(hostname: &str, domain: &str) -> bool {
    let clean = hostname.trim().to_ascii_lowercase();
    let stripped = clean.strip_prefix("www.").unwrap_or(&clean);
    stripped == domain || stripped.ends_with(&format!(".{domain}"))
}

pub fn detect_platform_from_host(hostname: &str) -> Option<PlatformId> {
    if ["youtube.com", "youtu.be", "youtube-nocookie.com"]
        .iter()
        .any(|d| matches_domain(hostname, d))
    {
        return Some(PlatformId::Youtube);
    }
    if ["tiktok.com", "vm.tiktok.com"]
        .iter()
        .any(|d| matches_domain(hostname, d))
    {
        return Some(PlatformId::Tiktok);
    }
    if matches_domain(hostname, "instagram.com") {
        return Some(PlatformId::Instagram);
    }
    if ["facebook.com", "fb.watch"]
        .iter()
        .any(|d| matches_domain(hostname, d))
    {
        return Some(PlatformId::Facebook);
    }
    if matches_domain(hostname, "snapchat.com") {
        return Some(PlatformId::Snapchat);
    }
    None
}

fn sanitize_id(raw: &str) -> String {
    raw.chars()
        .filter(|c| c.is_ascii_alphanumeric() || *c == '_' || *c == '-')
        .collect()
}

pub fn parse_video_platform_url(raw_url: &str) -> Option<ParsedPlatformVideo> {
    let trimmed = raw_url.trim();
    if trimmed.is_empty() {
        return None;
    }

    let parsed = Url::parse(trimmed).ok()?;
    if (parsed.scheme() != "https" && parsed.scheme() != "http")
        || !parsed.username().is_empty()
        || parsed.password().is_some()
        || parsed.port().is_some()
    {
        return None;
    }

    let host = parsed.host_str()?;
    let platform = detect_platform_from_host(host)?;

    let segments: Vec<&str> = parsed
        .path_segments()
        .map(|s| s.filter(|seg| !seg.is_empty()).collect())
        .unwrap_or_default();

    match platform {
        PlatformId::Youtube => {
            let raw_id: String = if matches_domain(host, "youtu.be") {
                segments.first().copied().unwrap_or("").to_string()
            } else if matches!(segments.first().copied(), Some("shorts") | Some("embed")) {
                segments.get(1).copied().unwrap_or("").to_string()
            } else {
                parsed
                    .query_pairs()
                    .find(|(k, _)| k == "v")
                    .map(|(_, v)| v.into_owned())
                    .unwrap_or_default()
            };
            let clean_id = sanitize_id(&raw_id);
            if clean_id.is_empty() {
                return None;
            }
            Some(ParsedPlatformVideo {
                platform: PlatformId::Youtube,
                canonical_url: format!("https://www.youtube.com/watch?v={clean_id}"),
                embed_url: format!(
                    "https://www.youtube-nocookie.com/embed/{clean_id}?rel=0&modestbranding=1"
                ),
                video_id: clean_id,
            })
        }
        PlatformId::Tiktok => {
            let video_pos = segments.iter().position(|&s| s == "video");
            let raw_id = match video_pos {
                Some(idx) => segments.get(idx + 1).copied().unwrap_or(""),
                None => segments.first().copied().unwrap_or(""),
            };
            let clean_id = sanitize_id(raw_id);
            if clean_id.is_empty() {
                return None;
            }
            Some(ParsedPlatformVideo {
                platform: PlatformId::Tiktok,
                video_id: clean_id.clone(),
                canonical_url: parsed.to_string(),
                embed_url: format!("https://www.tiktok.com/embed/v2/{clean_id}"),
            })
        }
        PlatformId::Instagram => {
            let kind = segments.first().copied().unwrap_or("");
            if !matches!(kind, "reel" | "reels" | "p") {
                return None;
            }
            let shortcode = sanitize_id(segments.get(1).copied().unwrap_or(""));
            if shortcode.is_empty() {
                return None;
            }
            Some(ParsedPlatformVideo {
                platform: PlatformId::Instagram,
                video_id: shortcode.clone(),
                canonical_url: format!("https://www.instagram.com/reel/{shortcode}/"),
                embed_url: format!("https://www.instagram.com/reel/{shortcode}/embed"),
            })
        }
        PlatformId::Facebook => {
            let canonical_url = parsed.to_string();
            let id_candidate = segments
                .last()
                .map(|s| sanitize_id(s))
                .filter(|s| !s.is_empty())
                .unwrap_or_else(|| "fb-video".to_string());
            let encoded: String =
                url::form_urlencoded::byte_serialize(canonical_url.as_bytes()).collect();
            Some(ParsedPlatformVideo {
                platform: PlatformId::Facebook,
                video_id: id_candidate,
                canonical_url,
                embed_url: format!(
                    "https://www.facebook.com/plugins/video.php?href={encoded}&show_text=false"
                ),
            })
        }
        PlatformId::Snapchat => {
            let id_candidate = segments
                .last()
                .map(|s| sanitize_id(s))
                .filter(|s| !s.is_empty())?;
            let canonical_url = parsed.to_string();
            Some(ParsedPlatformVideo {
                platform: PlatformId::Snapchat,
                video_id: id_candidate.clone(),
                canonical_url,
                embed_url: format!("https://www.snapchat.com/spotlight/{id_candidate}/embed"),
            })
        }
    }
}

pub fn suggest_content_nature(category: &str, title: &str) -> ContentNature {
    let lower = title.to_lowercase();
    let edu_keywords = [
        "science",
        "math",
        "histoire",
        "physique",
        "chimie",
        "code",
        "robot",
        "tutoriel",
        "apprendre",
        "expéri",
        "experi",
        "archimède",
        "archimede",
        "planète",
        "planete",
    ];
    if category == "Sciences"
        || category == "Code & Robotique"
        || edu_keywords.iter().any(|k| lower.contains(k))
    {
        return ContentNature::Educatif;
    }
    if category == "Art & DIY" || category == "Cuisine" {
        return ContentNature::Mixte;
    }
    ContentNature::Divertissant
}

pub fn moderate_text(text: &str) -> ModerationDecision {
    let trimmed = text.trim();
    if trimmed.is_empty() {
        return ModerationDecision {
            allowed: false,
            reason: Some("Le message ne peut pas être vide.".to_string()),
            flagged_terms: vec!["vide".to_string()],
        };
    }

    static EMAIL_RE: OnceLock<Regex> = OnceLock::new();
    static PHONE_RE: OnceLock<Regex> = OnceLock::new();
    static URL_RE: OnceLock<Regex> = OnceLock::new();

    let email_re =
        EMAIL_RE.get_or_init(|| Regex::new(r"(?i)[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}").unwrap());
    let phone_re = PHONE_RE.get_or_init(|| Regex::new(r"(?:\+?\d[\s.-]?){8,14}").unwrap());
    if email_re.is_match(trimmed) || phone_re.is_match(trimmed) {
        return ModerationDecision {
            allowed: false,
            reason: Some(
                "Pour protéger les mineurs, le partage d’e-mail ou de téléphone est interdit."
                    .to_string(),
            ),
            flagged_terms: vec!["donnee-personnelle".to_string()],
        };
    }

    let url_re = URL_RE.get_or_init(|| Regex::new(r"(?i)(https?://|www\.|\.[a-z]{2,}/)").unwrap());
    if url_re.is_match(trimmed) {
        return ModerationDecision {
            allowed: false,
            reason: Some(
                "Les liens externes sont bloqués dans l’espace communautaire des moins de 18 ans."
                    .to_string(),
            ),
            flagged_terms: vec!["lien-externe".to_string()],
        };
    }

    let lower = trimmed.to_lowercase();
    let blocked_terms = [
        "haine", "violence", "insulte", "stupide", "idiot", "nul", "arme", "drogue", "alcool",
        "pari", "casino", "sang", "bagarre", "harcele", "snap", "whatsapp", "telegram", "adresse",
    ];
    let mut hits = Vec::new();
    for term in blocked_terms {
        if lower.contains(term) {
            hits.push(term.to_string());
        }
    }

    if !hits.is_empty() {
        return ModerationDecision {
            allowed: false,
            reason: Some("Contenu bloqué par la modération stricte moins de 18 ans.".to_string()),
            flagged_terms: hits,
        };
    }

    ModerationDecision {
        allowed: true,
        reason: None,
        flagged_terms: Vec::new(),
    }
}

#[derive(Deserialize)]
struct OEmbedPayload {
    title: Option<String>,
    author_name: Option<String>,
    thumbnail_url: Option<String>,
}

pub async fn resolve_video_metadata(raw_url: &str) -> Result<ResolvedVideoMetadata, String> {
    let parsed = parse_video_platform_url(raw_url).ok_or_else(|| {
        "Lien non pris en charge. Utilisez un lien valide YouTube, TikTok, Instagram, Facebook ou Snapchat.".to_string()
    })?;

    let mut title = format!(
        "Vidéo {} ({})",
        parsed.platform.display_name(),
        parsed.video_id.chars().take(10).collect::<String>()
    );
    let mut creator_name = parsed.platform.display_name().to_string();
    let mut thumbnail_url = match parsed.platform {
        PlatformId::Youtube => format!("https://i.ytimg.com/vi/{}/hqdefault.jpg", parsed.video_id),
        _ => String::new(),
    };

    if matches!(parsed.platform, PlatformId::Youtube | PlatformId::Tiktok) {
        if let Ok(client) = reqwest::Client::builder()
            .timeout(Duration::from_secs(4))
            .redirect(reqwest::redirect::Policy::none())
            .build()
        {
            let oembed_endpoint = match parsed.platform {
                PlatformId::Youtube => format!(
                    "https://www.youtube.com/oembed?url={}&format=json",
                    url::form_urlencoded::byte_serialize(parsed.canonical_url.as_bytes())
                        .collect::<String>()
                ),
                PlatformId::Tiktok => format!(
                    "https://www.tiktok.com/oembed?url={}",
                    url::form_urlencoded::byte_serialize(parsed.canonical_url.as_bytes())
                        .collect::<String>()
                ),
                _ => String::new(),
            };

            if !oembed_endpoint.is_empty() {
                if let Ok(resp) = client.get(&oembed_endpoint).send().await {
                    if resp.status().is_success() {
                        if let Ok(data) = resp.json::<OEmbedPayload>().await {
                            if let Some(t) = data
                                .title
                                .map(|s| s.trim().to_string())
                                .filter(|s| !s.is_empty())
                            {
                                title = t.chars().take(140).collect();
                            }
                            if let Some(a) = data
                                .author_name
                                .map(|s| s.trim().to_string())
                                .filter(|s| !s.is_empty())
                            {
                                creator_name = a.chars().take(60).collect();
                            }
                            if let Some(th) =
                                data.thumbnail_url.filter(|s| s.starts_with("https://"))
                            {
                                thumbnail_url = th.chars().take(500).collect();
                            }
                        }
                    }
                }
            }
        }
    }

    let suggested_nature = suggest_content_nature("Sciences", &title);

    Ok(ResolvedVideoMetadata {
        platform: parsed.platform,
        video_id: parsed.video_id,
        canonical_url: parsed.canonical_url,
        embed_url: parsed.embed_url,
        title,
        creator_name,
        thumbnail_url,
        suggested_nature,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn rejects_credentials_and_non_default_ports_in_platform_urls() {
        assert!(parse_video_platform_url(
            "https://user:password@www.youtube.com/watch?v=abc123"
        )
        .is_none());
        assert!(parse_video_platform_url(
            "https://www.tiktok.com:8443/@creator/video/123456"
        )
        .is_none());
        assert!(parse_video_platform_url(
            "https://www.youtube.com/watch?v=abc123"
        )
        .is_some());
    }

    #[test]
    fn parses_all_five_platforms() {
        let yt = parse_video_platform_url("https://www.youtube.com/watch?v=dQw4w9WgXcQ").unwrap();
        assert_eq!(yt.platform, PlatformId::Youtube);
        assert_eq!(yt.video_id, "dQw4w9WgXcQ");

        let ig = parse_video_platform_url("https://www.instagram.com/reel/C8xYz123AbC/").unwrap();
        assert_eq!(ig.platform, PlatformId::Instagram);
        assert_eq!(ig.video_id, "C8xYz123AbC");

        let tt = parse_video_platform_url("https://www.tiktok.com/@educ/video/7345678901234567890")
            .unwrap();
        assert_eq!(tt.platform, PlatformId::Tiktok);

        let fb = parse_video_platform_url("https://www.facebook.com/watch/?v=123456789").unwrap();
        assert_eq!(fb.platform, PlatformId::Facebook);

        let snap = parse_video_platform_url(
            "https://www.snapchat.com/spotlight/W7_EDlXWTBiXAEEniNoMPwAAY",
        )
        .unwrap();
        assert_eq!(snap.platform, PlatformId::Snapchat);
    }

    #[test]
    fn rejects_disallowed_hosts_and_protocols() {
        assert!(parse_video_platform_url("javascript:alert(1)").is_none());
        assert!(parse_video_platform_url("https://evil.example.com/watch?v=123").is_none());
    }

    #[test]
    fn moderates_youth_comments_strictly() {
        assert!(moderate_text("Super explication de sciences !").allowed);
        assert!(!moderate_text("Ecris moi sur test@example.com").allowed);
        assert!(!moderate_text("Regarde https://inconnu.org").allowed);
        assert!(!moderate_text("Ce cours est nul").allowed);
    }

    #[test]
    fn classifies_educational_vs_entertaining() {
        assert_eq!(
            suggest_content_nature("Sciences", "Expérience physique"),
            ContentNature::Educatif
        );
        assert_eq!(
            suggest_content_nature("Sport", "Figure de skate"),
            ContentNature::Divertissant
        );
    }
}
