/* Swole Mates — AI coach connections.
   One place that knows every provider's address, request shape and errors.
   The rest of the app calls aiAsk(prompt, asJson, cb) and aiListModels(provider, cb). */
'use strict';

// kind: which request format the provider speaks.
var PROVIDERS = {
  gemini:     { name: 'Google Gemini',    kind: 'gemini',    base: 'https://generativelanguage.googleapis.com/v1beta/', keyUrl: 'aistudio.google.com → Get API key', hint: 'AIza…', def: 'gemini-3.8-flash' },
  anthropic:  { name: 'Anthropic Claude', kind: 'anthropic', base: 'https://api.anthropic.com/v1/',   keyUrl: 'console.anthropic.com → API keys', hint: 'sk-ant-…' },
  openai:     { name: 'OpenAI ChatGPT',   kind: 'openai',    base: 'https://api.openai.com/v1/',      keyUrl: 'platform.openai.com/api-keys', hint: 'sk-…' },
  mistral:    { name: 'Mistral',          kind: 'openai',    base: 'https://api.mistral.ai/v1/',      keyUrl: 'console.mistral.ai → API keys', hint: '' },
  groq:       { name: 'Groq',             kind: 'openai',    base: 'https://api.groq.com/openai/v1/', keyUrl: 'console.groq.com/keys', hint: 'gsk_…' },
  deepseek:   { name: 'DeepSeek',         kind: 'openai',    base: 'https://api.deepseek.com/',       keyUrl: 'platform.deepseek.com → API keys', hint: 'sk-…' },
  xai:        { name: 'xAI Grok',         kind: 'openai',    base: 'https://api.x.ai/v1/',            keyUrl: 'console.x.ai → API keys', hint: 'xai-…' },
  openrouter: { name: 'OpenRouter (all)', kind: 'openai',    base: 'https://openrouter.ai/api/v1/',   keyUrl: 'openrouter.ai/keys', hint: 'sk-or-…' }
};
var AI_TIMEOUT = 60;   // seconds
var ai = { id: null, start: 0, stage: '', timer: null, gen: 0 };

/* ---------- settings helpers ---------- */
function aiCfg() {
  var st = S.settings;
  if (!st.ai) {
    // first run on this version: carry over the old Gemini-only settings
    st.ai = { provider: 'gemini', keys: {}, models: {}, lists: {} };
    if (st.key) st.ai.keys.gemini = st.key;
    if (st.model && !/^gemini-(1\.|2\.)/.test(st.model)) st.ai.models.gemini = st.model;
  }
  if (!PROVIDERS[st.ai.provider]) st.ai.provider = 'gemini';
  return st.ai;
}
function aiProvider() { return aiCfg().provider; }
function aiKey(p) { return aiCfg().keys[p || aiProvider()] || ''; }
function aiModel(p) { p = p || aiProvider(); var c = aiCfg(); return c.models[p] || PROVIDERS[p].def || ((c.lists[p] || {}).list || [])[0] || ''; }
function aiLabel() { return PROVIDERS[aiProvider()].name + ' · ' + (aiModel() || 'no model yet'); }

/* ---------- one HTTP call with timeout, progress and cancel ---------- */
function aiCancel() {
  ai.gen++;   // any late answer is ignored
  if (ai.id) { delete _http[ai.id]; ai.id = null; }
  clearTimeout(ai.timer);
}
function aiHttp(method, url, headers, body, cb, fresh) {
  if (fresh) ai.start = Date.now();
  ai.stage = 'Contacting ' + PROVIDERS[aiProvider()].name.split(' ')[0];
  var done = false, g = ai.gen;
  var finish = function (status, text) { if (done) return; done = true; clearTimeout(ai.timer); ai.id = null; if (g === ai.gen) cb(status, text); };
  clearTimeout(ai.timer);
  ai.timer = setTimeout(function () { if (ai.id) delete _http[ai.id]; finish(-1, ''); }, Math.max(5000, AI_TIMEOUT * 1000 - (Date.now() - ai.start)));
  ai.id = httpReq(method, url, headers, body, finish);
}
window.__nativeHttpStage = function (id, stage) {
  if (id !== ai.id) return;
  ai.stage = stage === 'sent' ? 'Waiting for the answer' : stage === 'answer' ? 'Reading the answer' : ai.stage;
  var el = document.getElementById('aiStage'); if (el) el.textContent = lang() === 'pt' ? trText(ai.stage) : ai.stage;
};

/* ---------- errors in plain words ---------- */
function aiError(status, text) {
  var name = PROVIDERS[aiProvider()].name, msg = '';
  try { var j = JSON.parse(text); var e = j.error || j; msg = (typeof e === 'string' ? e : (e.message || '') + ' ' + (e.status || e.type || e.code || '')) || ''; } catch (x) { msg = String(text || '').slice(0, 200); }
  if (status === -1) return { kind: 'timeout', text: ai.stage.indexOf('Contacting') === 0 ? 'Couldn\'t reach ' + name + ' in ' + AI_TIMEOUT + ' s. Check your internet connection.' : name + ' took longer than ' + AI_TIMEOUT + ' s to answer. Try again, or ask something shorter.' };
  if (status === 0) return { kind: 'net', text: 'No connection to ' + name + '. Check Wi-Fi or mobile data and try again.' };
  if (status === 401 || /API[_ ]KEY[_ ]INVALID|API key not valid|invalid.{0,20}(api[_ ]?key|x-api-key|authentication)|incorrect api key|unauthorized/i.test(msg)) return { kind: 'key', text: name + ' says this API key isn\'t valid. Copy it again from ' + PROVIDERS[aiProvider()].keyUrl + '.' };
  if (status === 402 || /insufficient.{0,10}(credit|balance|quota)|billing|payment required/i.test(msg)) return { kind: 'money', text: 'Your ' + name + ' account has no credit left (' + status + '). Add credit or switch provider.' };
  if (status === 404 || /model.{0,40}(not found|does not exist|not supported|no longer|deprecated|retired|not available|limited to users)/i.test(msg)) return { kind: 'model', text: 'The model "' + aiModel() + '" isn\'t available for this key.' };
  if (status === 403) return { kind: 'perm', text: 'This key isn\'t allowed to use that model (403). Check the key\'s project or plan at ' + PROVIDERS[aiProvider()].keyUrl + '.' };
  if (status === 429) return { kind: 'quota', text: name + ' rate limit or free quota reached (429). Wait a minute and try again.' };
  if (status === 529 || status >= 500) return { kind: 'busy', text: name + ' is overloaded right now (' + status + '). Try again in a moment.' };
  if (/location is not supported|User location|unsupported_country|region/i.test(msg)) return { kind: 'region', text: name + ' isn\'t available in your region.' };
  return { kind: 'other', text: name + ' error ' + status + ': ' + msg.slice(0, 160) };
}

/* ---------- model lists ---------- */
function aiHeaders(p, json) {
  var k = aiKey(p), h = json ? { 'Content-Type': 'application/json' } : {};
  if (PROVIDERS[p].kind === 'gemini') h['x-goog-api-key'] = k;
  else if (PROVIDERS[p].kind === 'anthropic') { h['x-api-key'] = k; h['anthropic-version'] = '2023-06-01'; h['anthropic-dangerous-direct-browser-access'] = 'true'; }
  else { h['Authorization'] = 'Bearer ' + k; if (p === 'openrouter') { h['HTTP-Referer'] = 'https://liftbuddy.app'; h['X-Title'] = 'Swole Mates'; } }
  return h;
}
var SKIP_MODEL = /embed|tts|whisper|transcrib|audio|realtime|speech|image|dall-e|vision-preview|moderation|guard|ocr|search|computer-use|live|aqa|imagen|veo|lyria|rerank|babbage|davinci|instruct|-codex/i;
function aiListModels(p, cb) {
  var P = PROVIDERS[p];
  if (!aiKey(p) && p !== 'openrouter') { cb('Add your ' + P.name + ' API key first.'); return; }
  var url = P.kind === 'gemini' ? P.base + 'models?pageSize=1000' : P.base + 'models' + (P.kind === 'anthropic' ? '?limit=1000' : '');
  aiHttp('GET', url, aiHeaders(p, false), '', function (status, text) {
    if (status !== 200) { cb(aiError(status, text).text); return; }
    var list = [];
    try {
      var j = JSON.parse(text);
      if (P.kind === 'gemini') {
        list = (j.models || []).filter(function (m) { return (m.supportedGenerationMethods || []).indexOf('generateContent') >= 0 && /gemini/.test(m.name) && !SKIP_MODEL.test(m.name); })
          .map(function (m) { return m.name.replace(/^models\//, ''); });
        var ver = function (n) { var v = /gemini-([\d.]+)/.exec(n); return v ? parseFloat(v[1]) : 0; };
        list.sort(function (a, b) { return ver(b) - ver(a) || (/flash/.test(b) - /flash/.test(a)) || a.length - b.length || a.localeCompare(b); });
      } else {
        var data = j.data || j.models || [];
        data = data.filter(function (m) {
          var id = m.id || ''; if (SKIP_MODEL.test(id)) return false;
          if (m.capabilities && m.capabilities.completion_chat === false) return false;   // Mistral
          if (p === 'openai') return /^(gpt-|o\d|chatgpt-)/.test(id);
          return true;
        });
        data.sort(function (a, b) { return (b.created || Date.parse(b.created_at || 0) / 1000 || 0) - (a.created || Date.parse(a.created_at || 0) / 1000 || 0) || String(a.id).localeCompare(String(b.id)); });
        list = data.map(function (m) { return m.id; }).filter(function (v, i, a) { return v && a.indexOf(v) === i; });
      }
    } catch (e) { cb('Couldn\'t read the model list from ' + P.name + '.'); return; }
    if (!list.length) { cb(P.name + ' returned no chat models for this key.'); return; }
    aiCfg().lists[p] = { at: Date.now(), list: list.slice(0, 400) };
    if (!aiCfg().models[p] || list.indexOf(aiCfg().models[p]) < 0) aiCfg().models[p] = list[0];
    save(); cb(null, list);
  }, true);
}

/* ---------- ask ---------- */
function aiExtract(p, text) {
  var j = JSON.parse(text), k = PROVIDERS[p].kind;
  if (k === 'gemini') { var parts = j.candidates && j.candidates[0] && j.candidates[0].content && j.candidates[0].content.parts; return parts ? parts.map(function (x) { return x.text || ''; }).join('') : null; }
  if (k === 'anthropic') return (j.content || []).filter(function (c) { return c.type === 'text'; }).map(function (c) { return c.text; }).join('') || null;
  var m = j.choices && j.choices[0] && j.choices[0].message; if (!m) return null;
  return typeof m.content === 'string' ? m.content : (m.content || []).map(function (c) { return c.text || ''; }).join('');
}
function aiRequest(p, prompt, asJson, opt) {
  var P = PROVIDERS[p], model = aiModel(p);
  if (P.kind === 'gemini') {
    var gc = { temperature: asJson ? 0.4 : 0.2, maxOutputTokens: opt.big ? 16384 : asJson ? 4096 : 512 };
    if (asJson) gc.responseMimeType = 'application/json';
    if (!opt.plain) gc.thinkingConfig = { thinkingLevel: 'low' };   // 3.x Flash defaults to MEDIUM: slow on phones
    return { url: P.base + 'models/' + encodeURIComponent(model) + ':generateContent', body: { contents: [{ role: 'user', parts: [{ text: prompt }] }], generationConfig: gc } };
  }
  if (P.kind === 'anthropic') {
    return { url: P.base + 'messages', body: { model: model, max_tokens: opt.big ? 8192 : asJson ? 2048 : 64, messages: [{ role: 'user', content: prompt + (asJson ? '\nReply with the JSON object only, no other text.' : '') }] } };
  }
  var b = { model: model, messages: [{ role: 'user', content: prompt }] };
  if (asJson && !opt.plain) b.response_format = { type: 'json_object' };
  if (!opt.plain && p === 'openai' && /^(o\d|gpt-5)/.test(model)) b.reasoning_effort = 'low';   // fast answers on reasoning models
  return { url: P.base + 'chat/completions', body: b };
}
/* cb(err, text). Retries once without optional extras, and once with another model if the chosen one is gone. */
function aiAsk(prompt, asJson, cb, opt) {
  opt = opt || {};
  var p = aiProvider(), P = PROVIDERS[p];
  if (!aiKey(p)) { cb('Add your ' + P.name + ' API key in Settings first.'); return; }
  if (!aiModel(p)) {   // no model picked yet: fetch the list and use the newest
    var g0 = ai.gen;
    aiListModels(p, function (err) { if (g0 !== ai.gen) return; if (err) cb(err); else aiAsk(prompt, asJson, cb, opt); });
    return;
  }
  if (!opt.langDone) { prompt += aiLangNote(); opt.langDone = true; }
  var g = ai.gen, req = aiRequest(p, prompt, asJson, opt);
  aiHttp('POST', req.url, aiHeaders(p, true), JSON.stringify(req.body), function (status, text) {
    if (g !== ai.gen) return;
    if (status === 200) {
      var out = null; try { out = aiExtract(p, text); } catch (e) {}
      cb(out ? null : P.name + ' sent an empty answer (it may have been blocked). Try rephrasing.', out);
      return;
    }
    var er = aiError(status, text);
    // optional extras (thinking level, JSON mode, reasoning effort) rejected: retry plain
    if (status === 400 && !opt.plain && /thinking|response_format|json_object|reasoning|unsupported|not supported/i.test(text || '')) { aiAsk(prompt, asJson, cb, { plain: true, retried: opt.retried, big: opt.big, langDone: true }); return; }
    if (er.kind === 'model' && !opt.retried) {
      var bad = aiModel(p);
      aiListModels(p, function (err, list) {
        if (g !== ai.gen) return;
        var next = !err && list.filter(function (m) { return m !== bad; })[0];
        if (next) { aiCfg().models[p] = next; save(); aiAsk(prompt, asJson, cb, { retried: true, plain: opt.plain, big: opt.big, langDone: true }); }
        else cb(er.text + ' Pick another model in Settings.');
      });
      return;
    }
    cb(er.text);
  }, !opt.retried && !opt.plain);
}

/* ---------- small UI pieces ---------- */
function aiBusy(cancelAct) {
  var secs = ai.start ? Math.floor((Date.now() - ai.start) / 1000) : 0;
  return '<div class="status row" role="status" aria-live="polite"><span class="spin" aria-hidden="true"></span><span class="grow"><b id="aiStage">' + esc(ai.stage || 'Contacting') + '</b>… <span class="num" id="aiT">' + secs + ' s</span></span><button class="btn2 sm" data-act="' + cancelAct + '">Cancel</button></div>';
}
setInterval(function () { var t = document.getElementById('aiT'); if (t && ai.start) t.textContent = Math.floor((Date.now() - ai.start) / 1000) + ' s'; }, 1000);
function storeKeyInputs() {
  var k = ((document.getElementById('keyIn') || {}).value || '').replace(/[\s"'`]/g, '');
  if (k) { aiCfg().keys[aiProvider()] = k; delete aiCfg().lists[aiProvider()]; }
}
