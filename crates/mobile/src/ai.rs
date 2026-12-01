//! The one kind of network call the app makes: ask an AI model for coach
//! suggestions in a fixed JSON shape. Four providers:
//!
//! * Gemini — `generateContent` with `responseJsonSchema`
//! * Claude — Messages API, answer forced through a tool whose input is the schema
//! * OpenAI — Chat Completions with `response_format: json_schema`
//! * Compatible — any OpenAI-style server (OpenRouter, Mistral, Groq, Ollama,
//!   LM Studio…): Chat Completions with JSON mode and the schema in the prompt
//!
//! Blocking; Kotlin calls it off the main thread.

use crate::types::LbError;
use serde_json::{json, Value};
use std::time::Duration;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Provider {
    Gemini,
    Claude,
    OpenAi,
    Compatible,
}

impl Provider {
    pub const ALL: [Provider; 4] = [Provider::Gemini, Provider::Claude, Provider::OpenAi, Provider::Compatible];

    pub fn id(self) -> &'static str {
        match self {
            Provider::Gemini => "gemini",
            Provider::Claude => "claude",
            Provider::OpenAi => "openai",
            Provider::Compatible => "compatible",
        }
    }
    pub fn from_id(s: &str) -> Option<Provider> {
        Provider::ALL.into_iter().find(|p| p.id() == s)
    }
    pub fn name(self) -> &'static str {
        match self {
            Provider::Gemini => "Gemini",
            Provider::Claude => "Claude",
            Provider::OpenAi => "ChatGPT",
            Provider::Compatible => "your AI server",
        }
    }
    pub fn default_model(self) -> &'static str {
        match self {
            Provider::Gemini => "gemini-4-hydrogen",
            Provider::Claude => "claude-sonnet-5-5",
            Provider::OpenAi => "gpt-6.2-sol",
            Provider::Compatible => "",
        }
    }
    pub fn default_base(self) -> &'static str {
        match self {
            Provider::Gemini => "https://generativelanguage.googleapis.com/v1beta",
            Provider::Claude => "https://api.anthropic.com",
            Provider::OpenAi => "https://api.openai.com/v1",
            Provider::Compatible => "",
        }
    }
    /// A compatible server (e.g. Ollama on your PC) may not need a key.
    pub fn needs_key(self) -> bool {
        self != Provider::Compatible
    }
}

pub struct Request<'a> {
    pub provider: Provider,
    pub base: &'a str,
    pub key: &'a str,
    pub model: &'a str,
    pub system: &'a str,
    pub user: &'a str,
    pub schema: Value,
}

fn net(msg: impl Into<String>) -> LbError {
    LbError::Network { msg: msg.into() }
}

fn agent() -> ureq::Agent {
    ureq::Agent::config_builder()
        .timeout_global(Some(Duration::from_secs(90)))
        .http_status_as_error(false)
        .build()
        .into()
}

/// Send one prompt; returns the model's JSON answer as text.
pub fn generate(r: &Request) -> Result<String, LbError> {
    let base = r.base.trim().trim_end_matches('/');
    let model = r.model.trim();
    let (url, headers, body): (String, Vec<(&str, String)>, Value) = match r.provider {
        Provider::Gemini => (
            format!("{base}/models/{model}:generateContent"),
            vec![("x-goog-api-key", r.key.trim().to_string())],
            json!({
                "systemInstruction": {"parts": [{"text": r.system}]},
                "contents": [{"role": "user", "parts": [{"text": r.user}]}],
                "generationConfig": {"temperature": 0.4, "responseMimeType": "application/json", "responseJsonSchema": r.schema},
            }),
        ),
        Provider::Claude => (
            format!("{base}/v1/messages"),
            vec![("x-api-key", r.key.trim().to_string()), ("anthropic-version", "2023-06-01".to_string())],
            json!({
                "model": model,
                "max_tokens": 2048,
                "system": r.system,
                "messages": [{"role": "user", "content": r.user}],
                "tools": [{"name": "coach_reply", "description": "Give the lifter your summary and suggestions.", "input_schema": r.schema}],
                "tool_choice": {"type": "tool", "name": "coach_reply"},
            }),
        ),
        Provider::OpenAi => (
            format!("{base}/chat/completions"),
            vec![("authorization", format!("Bearer {}", r.key.trim()))],
            json!({
                "model": model,
                "messages": [{"role": "system", "content": r.system}, {"role": "user", "content": r.user}],
                "response_format": {"type": "json_schema", "json_schema": {"name": "coach_reply", "schema": r.schema, "strict": false}},
            }),
        ),
        Provider::Compatible => {
            let mut h = vec![];
            if !r.key.trim().is_empty() {
                h.push(("authorization", format!("Bearer {}", r.key.trim())));
            }
            (
                format!("{base}/chat/completions"),
                h,
                json!({
                    "model": model,
                    "messages": [
                        {"role": "system", "content": format!("{}\n\nAnswer with one JSON object only, matching this JSON Schema:\n{}", r.system, r.schema)},
                        {"role": "user", "content": r.user},
                    ],
                    "response_format": {"type": "json_object"},
                }),
            )
        }
    };
    let mut req = agent().post(&url).header("content-type", "application/json");
    for (k, v) in &headers {
        req = req.header(*k, v);
    }
    let who = r.provider.name();
    let mut resp = req
        .send_json(&body)
        .map_err(|e| net(format!("Couldn't reach {who}. Are you online? ({e})")))?;
    let status = resp.status().as_u16();
    let text = resp
        .body_mut()
        .read_to_string()
        .map_err(|e| net(format!("{who}'s answer was cut off ({e})")))?;
    if status != 200 {
        return Err(net(http_error(r.provider, model, status, &text)));
    }
    let v: Value = serde_json::from_str(&text).map_err(|e| net(format!("Unexpected answer from {who} ({e})")))?;
    let out = extract(r.provider, &v)?;
    if out.trim().is_empty() {
        return Err(net(format!("{who} returned nothing. Try again.")));
    }
    Ok(out)
}

/// Where a connection went wrong.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Stage {
    /// Something missing or malformed in Settings.
    Config,
    /// The key was rejected.
    Auth,
    /// The model name isn't known or allowed.
    Model,
    /// Quota, rate limit or billing.
    Quota,
    /// The provider didn't accept the request shape.
    Format,
    /// Couldn't reach it, or it had a server problem.
    Network,
    Ok,
}

fn error_detail(body: &str) -> String {
    let v = serde_json::from_str::<Value>(body).unwrap_or(Value::Null);
    let d = v["error"]["message"]
        .as_str()
        .or_else(|| v["message"].as_str())
        .or_else(|| v["error"].as_str())
        .map(str::to_string)
        .unwrap_or_else(|| body.trim().to_string());
    d.split_whitespace().collect::<Vec<_>>().join(" ").chars().take(240).collect()
}

/// Turn an HTTP status + error text into a stage and a plain message.
pub fn classify(p: Provider, model: &str, status: u16, detail: &str) -> (Stage, String) {
    let who = p.name();
    let low = detail.to_lowercase();
    if (status == 400 && (low.contains("api key") || low.contains("api_key") || (low.contains("invalid_argument") && low.contains("key"))))
        || status == 401
        || status == 403
    {
        return (Stage::Auth, format!("{who} rejected the API key. Check the whole key was copied, with no spaces, and that it's enabled."));
    }
    if status == 404 || low.contains("not found") || low.contains("is not supported for generatecontent") || low.contains("does not exist") {
        return (Stage::Model, format!("{who} doesn't know or allow the model \"{model}\". Pick one from the list in Settings."));
    }
    if status == 429 || low.contains("resource_exhausted") || low.contains("quota") {
        return (Stage::Quota, format!("{who}'s quota or rate limit is used up (or this model needs billing enabled). Try again later or pick another model."));
    }
    if status == 400 {
        return (Stage::Format, format!("{who} didn't accept the request for \"{model}\"."));
    }
    if (500..=599).contains(&status) {
        return (Stage::Network, format!("{who} is having a temporary problem ({status}). Try again shortly."));
    }
    if status == 0 {
        return (Stage::Network, format!("Couldn't reach {who}. Check your internet connection or the server address."));
    }
    (Stage::Network, format!("{who} returned an error ({status})."))
}

fn http_error(p: Provider, model: &str, status: u16, body: &str) -> String {
    let detail = error_detail(body);
    let (_, msg) = classify(p, model, status, &detail);
    if detail.is_empty() { msg } else { format!("{msg} ({})", detail.chars().take(120).collect::<String>()) }
}

/// Gemini models to list first when they're available on a key.
const PREFERRED_GEMINI: [&str; 6] = [
    "gemini-4-hydrogen",
    "gemini-3.1-flash-lite",
    "gemini-2.5-flash",
    "gemini-2.5-flash-lite",
    "gemini-4-neon",
    "gemini-2.5-pro",
];

fn get(url: &str, headers: &[(&str, String)]) -> (u16, String) {
    let agent: ureq::Agent = ureq::Agent::config_builder()
        .timeout_global(Some(Duration::from_secs(20)))
        .http_status_as_error(false)
        .build()
        .into();
    let mut req = agent.get(url);
    for (k, v) in headers {
        req = req.header(*k, v);
    }
    match req.call() {
        Ok(mut r) => (r.status().as_u16(), r.body_mut().read_to_string().unwrap_or_default()),
        Err(e) => (0, e.to_string()),
    }
}

fn auth_headers(p: Provider, key: &str) -> Vec<(&'static str, String)> {
    let key = key.trim();
    match p {
        Provider::Gemini => vec![("x-goog-api-key", key.to_string())],
        Provider::Claude => vec![("x-api-key", key.to_string()), ("anthropic-version", "2023-06-01".to_string())],
        _ if key.is_empty() => vec![],
        _ => vec![("authorization", format!("Bearer {key}"))],
    }
}

/// Models this key can use (up to 15, the useful ones first).
/// Err((status, detail)) when the list itself was refused.
pub fn list_models(p: Provider, base: &str, key: &str) -> Result<Vec<String>, (u16, String)> {
    let base = base.trim().trim_end_matches('/');
    let url = match p {
        Provider::Gemini => format!("{base}/models?pageSize=100"),
        Provider::Claude => format!("{base}/v1/models?limit=100"),
        Provider::OpenAi | Provider::Compatible => format!("{base}/models"),
    };
    let (status, body) = get(&url, &auth_headers(p, key));
    if status != 200 {
        return Err((status, error_detail(&body)));
    }
    let v: Value = serde_json::from_str(&body).map_err(|e| (status, e.to_string()))?;
    let mut names: Vec<String> = match p {
        Provider::Gemini => v["models"]
            .as_array()
            .cloned()
            .unwrap_or_default()
            .iter()
            .filter(|m| {
                m["supportedGenerationMethods"]
                    .as_array()
                    .map(|a| a.iter().any(|x| x == "generateContent"))
                    .unwrap_or(true)
            })
            .filter_map(|m| m["name"].as_str().map(|n| n.trim_start_matches("models/").to_string()))
            .filter(|n| n.starts_with("gemini-") && !["embedding", "imagen", "tts"].iter().any(|x| n.contains(x)))
            .collect(),
        _ => v["data"]
            .as_array()
            .or_else(|| v["models"].as_array())
            .cloned()
            .unwrap_or_default()
            .iter()
            .filter_map(|m| m["id"].as_str().or_else(|| m["name"].as_str()).map(str::to_string))
            // OpenAI lists many non-chat models; keep the chat ones.
            .filter(|n| p != Provider::OpenAi || ((n.starts_with("gpt-") || n.starts_with('o')) && !["audio", "realtime", "tts", "transcribe", "image", "search", "embedding"].iter().any(|x| n.contains(x))))
            .collect(),
    };
    names.sort_by_key(|n| (PREFERRED_GEMINI.iter().position(|x| x == n).unwrap_or(usize::MAX), n.clone()));
    names.dedup();
    names.truncate(15);
    Ok(names)
}

pub struct TestOutcome {
    pub ok: bool,
    pub stage: Stage,
    pub status: Option<u16>,
    pub message: String,
    pub detail: Option<String>,
    pub latency_ms: Option<u32>,
    pub models: Vec<String>,
}

/// Check a provider end to end: list models, then one tiny request.
pub fn test(p: Provider, base: &str, key: &str, model: &str) -> TestOutcome {
    let fail = |stage, status: u16, message: String, detail: String, models: Vec<String>| TestOutcome {
        ok: false,
        stage,
        status: (status != 0).then_some(status),
        message,
        detail: (!detail.is_empty()).then_some(detail),
        latency_ms: None,
        models,
    };
    let base = base.trim().trim_end_matches('/');
    let model = model.trim();
    let started = std::time::Instant::now();
    // 1. The model list: proves the key works and shows what you can pick.
    let models = match list_models(p, base, key) {
        Ok(m) => m,
        Err((status, detail)) => {
            let (stage, msg) = classify(p, model, status, &detail);
            // A server without a model list (some compatible ones) is fine;
            // a rejected key or no connection is not.
            if stage == Stage::Auth || status == 0 || p != Provider::Compatible {
                return fail(stage, status, msg, detail, vec![]);
            }
            vec![]
        }
    };
    // 2. A tiny real request with the chosen model.
    let url;
    let body;
    match p {
        Provider::Gemini => {
            url = format!("{base}/models/{model}:generateContent");
            body = json!({
                "contents": [{"role": "user", "parts": [{"text": "Reply with JSON: {\"ok\":true}"}]}],
                "generationConfig": {"responseMimeType": "application/json"},
            });
        }
        Provider::Claude => {
            url = format!("{base}/v1/messages");
            body = json!({"model": model, "max_tokens": 16, "messages": [{"role": "user", "content": "Reply with ok."}]});
        }
        Provider::OpenAi | Provider::Compatible => {
            url = format!("{base}/chat/completions");
            body = json!({"model": model, "messages": [{"role": "user", "content": "Reply with ok."}]});
        }
    }
    let mut req = agent().post(&url).header("content-type", "application/json");
    for (k, v) in auth_headers(p, key) {
        req = req.header(k, &v);
    }
    let (status, text) = match req.send_json(&body) {
        Ok(mut r) => (r.status().as_u16(), r.body_mut().read_to_string().unwrap_or_default()),
        Err(e) => (0, e.to_string()),
    };
    if status != 200 {
        let detail = error_detail(&text);
        let (stage, msg) = classify(p, model, status, &detail);
        return fail(stage, status, msg, detail, models);
    }
    let got = serde_json::from_str::<Value>(&text).ok().and_then(|v| extract(p, &v).ok()).unwrap_or_default();
    if got.trim().is_empty() {
        return fail(Stage::Format, status, format!("{} answered, but with nothing in it.", p.name()), String::new(), models);
    }
    let ms = started.elapsed().as_millis().min(u32::MAX as u128) as u32;
    TestOutcome {
        ok: true,
        stage: Stage::Ok,
        status: Some(200),
        message: format!("Connected to {} ({model}) in {ms} ms.", p.name()),
        detail: None,
        latency_ms: Some(ms),
        models,
    }
}

/// Pull the JSON text out of each provider's response shape.
fn extract(p: Provider, v: &Value) -> Result<String, LbError> {
    let who = p.name();
    match p {
        Provider::Gemini => {
            if let Some(reason) = v["promptFeedback"]["blockReason"].as_str() {
                return Err(net(format!("Gemini declined to answer ({reason}).")));
            }
            let parts = v["candidates"][0]["content"]["parts"].as_array().cloned().unwrap_or_default();
            Ok(parts
                .iter()
                .filter(|p| !p["thought"].as_bool().unwrap_or(false))
                .filter_map(|p| p["text"].as_str())
                .collect())
        }
        Provider::Claude => {
            let blocks = v["content"].as_array().cloned().unwrap_or_default();
            if let Some(input) = blocks.iter().find(|b| b["type"] == "tool_use").map(|b| b["input"].clone()) {
                return Ok(input.to_string());
            }
            // No tool call (e.g. refused): fall back to any text.
            let text: String = blocks.iter().filter_map(|b| b["text"].as_str()).collect();
            if text.trim().is_empty() {
                Err(net(format!("{who} didn't answer in the coach format ({}).", v["stop_reason"].as_str().unwrap_or("no reason"))))
            } else {
                Ok(text)
            }
        }
        Provider::OpenAi | Provider::Compatible => {
            let m = &v["choices"][0]["message"];
            if let Some(r) = m["refusal"].as_str().filter(|r| !r.is_empty()) {
                return Err(net(format!("{who} declined: {r}")));
            }
            Ok(match &m["content"] {
                Value::String(s) => s.clone(),
                // Some servers return content parts.
                Value::Array(a) => a.iter().filter_map(|x| x["text"].as_str()).collect(),
                _ => String::new(),
            })
        }
    }
}
