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
            Provider::Gemini => "gemini-3.8-flash",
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

fn http_error(p: Provider, model: &str, status: u16, body: &str) -> String {
    let who = p.name();
    let v = serde_json::from_str::<Value>(body).unwrap_or(Value::Null);
    let detail = v["error"]["message"].as_str().or_else(|| v["error"].as_str()).unwrap_or("").to_string();
    let low = detail.to_lowercase();
    match status {
        400 if low.contains("api key") || low.contains("api_key") => format!("{who} rejected the API key. Check it in Settings."),
        401 | 403 => format!("{who} rejected the API key. Check it in Settings."),
        404 => format!("{who} doesn't know the model \"{model}\". Change it in Settings."),
        429 => format!("{who}'s quota or rate limit is used up for now. Try again in a minute."),
        500..=599 => format!("{who} is having trouble right now. Try again shortly."),
        _ => format!("{who} said no ({status}): {}", detail.chars().take(160).collect::<String>()),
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
