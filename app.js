/* ==================================================================
 * HomeCook AI — one file, no build step, no backend.
 * Photo / text / dictation in → recipes out.
 * Weekly plan → days, calories, costs and a consolidated grocery list.
 * ================================================================== */

import { t, applyStaticI18n } from './i18n.js';

const $ = (sel, root) => (root || document).querySelector(sel);
const $$ = (sel, root) => Array.from((root || document).querySelectorAll(sel));
const LS_KEY = 'homecook-ai';
const DEFAULT_CFG = { baseUrl:'', apiKey:'', model:'', temperature:0.6 };

const DIETS = {
  'any':'anything', 'vegetarian':'vegetarian', 'vegan':'vegan', 'pescatarian':'pescatarian',
  'high-protein':'high protein', 'low-carb':'low carb', 'gluten-free':'gluten free', 'dairy-free':'dairy free'
};

const S = {
  cfg: Object.assign({}, DEFAULT_CFG),
  theme:'light',
  tab:'cook',
  photo:'',
  ingredients:'',
  avoid:'',
  serves:2,
  time:30,
  diet:'any',
  planIn:{ days:7, adults:2, children:0, meals:3, kcal:'', budget:'', cur:'$', diet:'any', pantry:'', avoid:'' },
  cook:null,
  week:null,
  checks:{},
  busy:''
};

/**
 * HTML-escape a value for safe interpolation into markup.
 * * @param {*} s - value to escape (null/undefined become empty string)
 * * @returns {string} escaped HTML-safe string
 */
function esc(s){
  return String(s == null ? '' : s).replace(/[&<>"']/g, c => (
    { '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' }[c]
  ));
}

/* ------------------------------------------------------------------
 * Locale / region → currency (pure client-side, no lookup table of
 * currencies — the symbol itself comes from Intl.NumberFormat).
 * ------------------------------------------------------------------ */
const REGION_CCY = {
  US:'USD',GB:'GBP',IM:'GBP',JE:'GBP',GG:'GBP',
  AT:'EUR',BE:'EUR',CY:'EUR',EE:'EUR',FI:'EUR',FR:'EUR',DE:'EUR',GR:'EUR',IE:'EUR',IT:'EUR',LV:'EUR',LT:'EUR',LU:'EUR',MT:'EUR',NL:'EUR',PT:'EUR',SK:'EUR',SI:'EUR',ES:'EUR',HR:'EUR',
  AD:'EUR',MC:'EUR',ME:'EUR',SM:'EUR',VA:'EUR',XK:'EUR',
  CH:'CHF',LI:'CHF',NO:'NOK',SE:'SEK',DK:'DKK',IS:'ISK',PL:'PLN',CZ:'CZK',HU:'HUF',RO:'RON',BG:'BGN',TR:'TRY',UA:'UAH',RU:'RUB',BY:'RUB',MD:'MDL',RS:'RSD',BA:'BAM',MK:'MKD',AL:'ALL',
  IN:'INR',PK:'PKR',BD:'BDT',LK:'LKR',NP:'NPR',MM:'MMK',KH:'KHR',LA:'LAK',VN:'VND',TH:'THB',MY:'MYR',SG:'SGD',ID:'IDR',PH:'PHP',TW:'TWD',HK:'HKD',MO:'MOP',CN:'CNY',JP:'JPY',KR:'KRW',MN:'MNT',KZ:'KZT',UZ:'UZS',GE:'GEL',AM:'AMD',AZ:'AZN',KG:'KGS',TJ:'TJS',TM:'TMT',AF:'AFN',IR:'IRR',IQ:'IQD',IL:'ILS',JO:'JOD',LB:'LBP',SY:'SYP',YE:'YER',SA:'SAR',AE:'AED',QA:'QAR',KW:'KWD',BH:'BHD',OM:'OMR',PS:'ILS',
  AU:'AUD',NZ:'NZD',FJ:'FJD',PG:'PGK',SB:'SBD',VU:'VUV',NC:'XPF',PF:'XPF',WF:'XPF',WS:'WST',TO:'TOP',KI:'AUD',NR:'AUD',TV:'AUD',CK:'NZD',NU:'NZD',TK:'NZD',
  CA:'CAD',MX:'MXN',GT:'GTQ',BZ:'BZD',SV:'USD',HN:'HNL',NI:'NIO',CR:'CRC',PA:'PAB',CU:'CUP',DO:'DOP',HT:'HTG',JM:'JMD',TT:'TTD',BB:'BBD',BS:'BSD',GY:'GYD',SR:'SRD',GF:'EUR',MQ:'EUR',GP:'EUR',BL:'EUR',MF:'EUR',PM:'EUR',AW:'AWG',CW:'ANG',SX:'ANG',BM:'BMD',KY:'KYD',VG:'USD',VI:'USD',PR:'USD',GU:'USD',AS:'USD',MP:'USD',AI:'USD',MS:'USD',TC:'USD',VG2:'USD',
  BR:'BRL',AR:'ARS',CL:'CLP',CO:'COP',PE:'PEN',UY:'UYU',PY:'PYG',BO:'BOB',VE:'VES',EC:'USD',GY:'GYD',FK:'FKP',GS:'GBP',SH:'SHP',IO:'USD',
  ZA:'ZAR',NA:'NAD',BW:'BWP',ZW:'ZWL',ZM:'ZMW',MW:'MWK',MZ:'MZN',AO:'AOA',CD:'CDF',CG:'XAF',CM:'XAF',GA:'XAF',GQ:'XAF',TD:'XAF',CF:'XAF',DJ:'DJF',ER:'ERN',ET:'ETB',KE:'KES',SO:'SOS',SS:'SSP',SD:'SDG',TZ:'TZS',UG:'UGX',RW:'RWF',BI:'BIF',MG:'MGA',MU:'MUR',SC:'SCR',KM:'KMF',YT:'EUR',RE:'EUR',TF:'EUR',
  EG:'EGP',MA:'MAD',DZ:'DZD',TN:'TND',LY:'LYD',EH:'MAD'
};
// Kosovo (XK) and Palestine (PS) have no ISO 4217 currency — mapped to EUR/ILS
// pragmatically; the symbol shown comes from Intl anyway, so this only picks
// which currency's formatting rules apply.

// Region → ISO currency → localized symbol via Intl (no hardcoded symbols).
/**
 * Guess the user's currency symbol from the browser locale.
 * * Region → ISO currency via REGION_CCY, then the localized symbol via
 * * Intl.NumberFormat — no hardcoded symbol table.
 * * @returns {string} currency symbol (e.g. '$', '€', '¥')
 */
function guessCurrency(){
  try {
    const tag = Intl.NumberFormat().resolvedOptions().locale || 'en-US';
    // Bare locales like "en" carry no region — default to USD rather than fail.
    const region = (new Intl.Locale(tag).region || 'US');
    const code = REGION_CCY[region] || 'USD';
    const parts = new Intl.NumberFormat(tag, { style:'currency', currency:code }).formatToParts(0);
    const sym = parts.find(p => p.type === 'currency');
    return sym ? sym.value : '$';
  } catch(e) { return '$'; }
}

// Browser timezone + locale-aware "today" for plan context.
/**
 * Browser timezone + locale-aware "today" for plan context.
 * * @returns {object} {tz, locale, date} — date formatted in the user's locale
 */
function localNow(){
  const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || '';
  const loc = Intl.NumberFormat().resolvedOptions().locale || 'en-US';
  const now = new Date();
  // Empty tz means "use the runtime default" — passing undefined avoids UTC.
  const date = new Intl.DateTimeFormat(loc, { weekday:'long', year:'numeric', month:'long', day:'numeric', timeZone:tz || undefined }).format(now);
  return { tz:tz, locale:loc, date:date };
}

// Total people in the household (adults + children, minimum 1).
/**
 * Total people in the household (adults + children, minimum 1).
 * * @returns {number}
 */
function household(){
  const a = Number(S.planIn.adults) || 0;
  const c = Number(S.planIn.children) || 0;
  return Math.max(1, a + c);
}

/* ------------------------------------------------------------------
 * Persistence
 * ------------------------------------------------------------------ */
/**
 * Persist the whole app state to localStorage.
 * * Side effect: writes LS_KEY; silently ignores quota/serialization errors —
 * * the photo dataURL alone can be a few hundred KB.
 */
function save(){
  try {
    localStorage.setItem(LS_KEY, JSON.stringify({
      cfg:S.cfg, theme:S.theme, tab:S.tab, photo:S.photo, ingredients:S.ingredients,
      avoid:S.avoid, serves:S.serves, time:S.time, diet:S.diet, planIn:S.planIn,
      cook:S.cook, week:S.week, checks:S.checks
    }));
  } catch(err) { /* quota — the app still works for this session */ }
}
// Re-validate everything on the way in: stored JSON can be stale, hand-edited,
// or written by an older version with a different shape.
/**
 * Restore state from localStorage, re-validating every field.
 * * Migrates the old single "people" count to adults and re-detects currency.
 */
function load(){
  let raw = null;
  try { raw = localStorage.getItem(LS_KEY); } catch(err) { return; }
  if(!raw) return;
  let d;
  try { d = JSON.parse(raw); } catch(err) { return; }
  if(!d || typeof d !== 'object') return;
  S.cfg = Object.assign({}, DEFAULT_CFG, d.cfg || {});
  S.theme = d.theme === 'dark' ? 'dark' : 'light';
  S.tab = d.tab === 'plan' ? 'plan' : 'cook';
  S.photo = typeof d.photo === 'string' ? d.photo : '';
  S.ingredients = typeof d.ingredients === 'string' ? d.ingredients : '';
  S.avoid = typeof d.avoid === 'string' ? d.avoid : '';
  S.serves = Number(d.serves) || 2;
  S.time = Number(d.time) || 30;
  S.diet = DIETS[d.diet] ? d.diet : 'any';
  const p = d.planIn && typeof d.planIn === 'object' ? d.planIn : {};
  // Migrate the old single "people" count: it becomes the adult count.
  const adults = Number(p.adults) || Number(p.people) || 2;
  S.planIn = {
    days: [3,5,7].indexOf(Number(p.days)) >= 0 ? Number(p.days) : 7,
    adults: Math.min(20, Math.max(1, adults)),
    children: Math.min(20, Math.max(0, Number(p.children) || 0)),
    meals: Number(p.meals) === 2 ? 2 : 3,
    kcal: p.kcal == null ? '' : String(p.kcal),
    budget: p.budget == null ? '' : String(p.budget),
    // Currency is auto-detected from the browser locale — the picker is gone.
    cur: guessCurrency(),
    diet: DIETS[p.diet] ? p.diet : 'any',
    pantry: typeof p.pantry === 'string' ? p.pantry : '',
    avoid: typeof p.avoid === 'string' ? p.avoid : ''
  };
  S.cook = d.cook && typeof d.cook === 'object' ? d.cook : null;
  S.week = d.week && typeof d.week === 'object' ? d.week : null;
  S.checks = d.checks && typeof d.checks === 'object' ? d.checks : {};
}

/* ------------------------------------------------------------------
 * Endpoint + chat
 * ------------------------------------------------------------------ */
// Accepts a bare host, a /v1 base, or a full .../chat/completions URL —
// users paste whatever their provider's docs show them.
/**
 * Normalize a user-pasted base URL into a .../chat/completions endpoint.
 * * Accepts bare host, /v1 base, or full path; returns '' for empty input.
 * * @param {string} raw - configured baseUrl
 * * @returns {string} absolute completions URL
 */
function resolveEndpoint(raw){
  let u = String(raw || '').trim().replace(/\s+/g, '');
  if(!u) return '';
  u = u.replace(/\/+$/, '');
  if(/\/chat\/completions$/i.test(u)) return u;
  if(/\/v\d+[a-z0-9]*$/i.test(u)) return u + '/chat/completions';
  return u + '/v1/chat/completions';
}
/**
 * Build request headers: JSON content type plus Bearer auth when a key is set.
 * * @param {object} cfg - settings record
 * * @returns {object} headers map
 */
function authHeaders(cfg){
  const h = { 'Content-Type':'application/json' };
  if(cfg.apiKey && cfg.apiKey.trim()) h.Authorization = 'Bearer ' + cfg.apiKey.trim();
  return h;
}
/**
 * Whether an endpoint and model are both configured.
 * * @returns {boolean}
 */
function aiReady(){ return !!(S.cfg.baseUrl && S.cfg.model); }
/**
 * Map an error to a user-facing message; TypeError means CORS/network failure.
 * * @param {*} err
 * * @returns {string} localized message
 */
function describeError(err){
  if(err instanceof TypeError) return t('err.cors');
  return (err && err.message) || t('err.generic');
}

/**
 * POST a chat completion to the configured endpoint.
 * * @param {Array} messages - OpenAI-style message list (text or multimodal parts)
 * * @param {object} [opts] - {cfg, maxTokens}
 * * @returns {Promise<string>} assistant message content
 * * @throws {Error} localized errors for no endpoint/model, HTTP failure, bad JSON, empty reply
 */
async function chat(messages, opts){
  opts = opts || {};
  const cfg = opts.cfg || S.cfg;
  const url = resolveEndpoint(cfg.baseUrl);
  if(!url) throw new Error(t('err.noEndpoint'));
  if(!cfg.model) throw new Error(t('err.noModel'));

  const body = {
    model: cfg.model,
    messages,
    temperature: Number(cfg.temperature),
    max_tokens: opts.maxTokens || 1600,
    stream: false
  };

  let res;
  try {
    res = await fetch(url, { method:'POST', headers:authHeaders(cfg), body:JSON.stringify(body) });
  } catch(err) {
    throw new Error(describeError(err));
  }

  if(!res.ok){
    let detail = '';
    try {
      const txt = await res.text();
      try {
        const j = JSON.parse(txt);
        detail = (j && j.error && (j.error.message || j.error)) || j.message || '';
      } catch(e) { detail = txt; }
    } catch(e) { /* error response had no readable body */ }
    throw new Error(t('err.reqFail', { status:res.status }) + (detail ? ': ' + String(detail).slice(0, 240) : ''));
  }

  let data;
  try { data = await res.json(); }
  catch(e) { throw new Error(t('err.notJson')); }

  const msg = data && data.choices && data.choices[0] && data.choices[0].message;
  let content = msg ? msg.content : '';
  // Some endpoints return content as an array of parts rather than a string.
  if(Array.isArray(content)) content = content.map(c => (c && (c.text || c.content)) || '').join('');
  content = String(content || '');
  if(!content.trim()) throw new Error(t('err.empty'));
  return content;
}

// Models wrap JSON in fences and preamble — strip those, then take the
// outermost { ... } span instead of trusting the whole reply.
/**
 * Extract a JSON object from a model reply, tolerating markdown fences
 * * and surrounding prose by slicing the outermost { ... } span.
 * * @param {string} text - raw model output
 * * @returns {object} parsed JSON
 * * @throws {Error} when no object braces are present
 */
function parseJson(text){
  let s = String(text || '').trim();
  s = s.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/i, '');
  const a = s.indexOf('{');
  const b = s.lastIndexOf('}');
  if(a < 0 || b <= a) throw new Error('no json object');
  return JSON.parse(s.slice(a, b + 1));
}

// Ask for JSON, and give the model one clean retry if it wrapped the answer
// in prose or fences. Endpoints vary wildly here, so this is the cheap fix.
/**
 * chat() + parseJson() with one retry that appends a JSON-only instruction
 * * when the first reply is unparseable — endpoints vary wildly here.
 * * @param {Array} messages
 * * @param {object} [opts]
 * * @returns {Promise<object>} parsed JSON
 * * @throws {Error} localized error when both attempts fail
 */
async function askJson(messages, opts){
  let err = null;
  for(let attempt = 0; attempt < 2; attempt++){
    const msgs = attempt === 0 ? messages : messages.concat([{
      role:'user',
      content:'Important: reply with ONLY a valid JSON object. No prose before or after it, no markdown code fences, no trailing commas.'
    }]);
    const out = await chat(msgs, opts);
    try { return parseJson(out); }
    catch(e) { err = e; }
  }
  throw new Error(t('err.noJsonOut'));
}

/* ------------------------------------------------------------------
 * Photo input
 * ------------------------------------------------------------------ */
// Cap at 1100px / JPEG 0.82 — the result is a dataURL persisted in
// localStorage, so every KB counts against the ~5 MB quota (shared with the
// cook/week JSON blobs).
/**
 * Downscale an image file to a JPEG dataURL (max px on the long side).
 * * The cap keeps the persisted dataURL small enough for localStorage.
 * * @param {File} file - image file
 * * @param {number} [max=1100] - max dimension in px
 * * @returns {Promise<string>} data:image/jpeg URL
 * * @throws {Error} localized errors for non-image/unreadable input
 */
function resizeImage(file, max){
  max = max || 1100;
  return new Promise((resolve, reject) => {
    if(!file || !/^image\//.test(file.type)) { reject(new Error(t('err.notImage'))); return; }
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(url);
      const scale = Math.min(1, max / Math.max(img.width, img.height));
      const w = Math.max(1, Math.round(img.width * scale));
      const h = Math.max(1, Math.round(img.height * scale));
      const c = document.createElement('canvas');
      c.width = w; c.height = h;
      const ctx = c.getContext('2d');
      ctx.drawImage(img, 0, 0, w, h);
      try { resolve(c.toDataURL('image/jpeg', 0.82)); }
      catch(e) { reject(new Error(t('err.imgRead'))); }
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error(t('err.imgOpen'))); };
    img.src = url;
  });
}

/**
 * Resize a picked photo into S.photo and re-render.
 * * @param {File} file
 */
async function handleFile(file){
  if(!file) return;
  try {
    S.photo = await resizeImage(file);
    renderPhoto();
    save();
  } catch(err) {
    toast(err.message || t('err.imgUse'));
  }
}

/**
 * Toggle the empty/filled photo states and set the preview src.
 */
function renderPhoto(){
  const has = !!S.photo;
  $('#shotEmpty').hidden = has;
  $('#shotFull').hidden = !has;
  if(has) $('#shotImg').src = S.photo;
  else $('#shotImg').removeAttribute('src');
}

/* ------------------------------------------------------------------
 * Ingredients
 * ------------------------------------------------------------------ */
/**
 * Parse the ingredients textarea into a trimmed item list.
 * * Splits on commas, newlines and semicolons.
 * * @returns {string[]}
 */
function ingList(){
  return $('#ingredients').value.split(/[,\n;]+/).map(s => s.trim()).filter(Boolean);
}
/**
 * Write an item list back into the textarea and persist.
 * * @param {string[]} list
 */
function setIngList(list){
  $('#ingredients').value = list.join(', ');
  save();
}

/* ------------------------------------------------------------------
 * Prompts
 * ------------------------------------------------------------------ */
const COOK_SYSTEM = 'You are HomeCook AI, a resourceful home cook and recipe developer. You suggest food a real person can cook tonight with cheap, widely available extras. Be concrete: real quantities, real times, no filler, no invented techniques.';

/**
 * Build the system+user messages for recipe generation, including
 * * the attached photo as a multimodal image part when present.
 * * @returns {Array} OpenAI-style messages
 */
function cookMessages(){
  const list = ingList();
  const lines = [];
  lines.push('WHAT I HAVE: ' + (list.length ? list.join(', ') : '(nothing typed)'));
  if(S.photo) lines.push('A photo of my fridge / leftovers / pantry is attached. Identify the food you can actually see in it and cook from those ingredients.');
  lines.push('SERVINGS: ' + S.serves + ' people.');
  lines.push('TIME LIMIT: every recipe must be doable in ' + S.time + ' minutes or less.');
  lines.push('DIET: ' + (DIETS[S.diet] || 'anything') + '.');
  if(S.avoid.trim()) lines.push('MUST AVOID (allergies and dislikes): ' + S.avoid.trim() + '. This is a hard constraint.');
  lines.push('');
  lines.push('Give 4 recipes that mostly use what I have. At most 3 missing ingredients per recipe, and only cheap supermarket basics.');
  lines.push('Reply with JSON only, exactly this shape:');
  lines.push('{"seen":["food items you identified"],"dishes":[{"name":"","blurb":"one sentence on why this works tonight","time":"25 min","serves":' + S.serves + ',"ingredients":[{"item":"1 cup rice","have":true}],"steps":["","",""],"tip":"one optional upgrade"}],"useUp":"one sentence on what this clears out"}');
  lines.push('Rules: "have" is true only for ingredients I listed or that are clearly in the photo. Steps must be short, ordered and complete. No preamble, no markdown.');
  return [
    { role:'system', content:COOK_SYSTEM },
    { role:'user', content:putPhoto(lines.join('\n')) }
  ];
}

/**
 * Build the system+user messages for weekly meal planning: household,
 * * budget, calories, diet, pantry — plus locale/timezone context.
 * * @returns {Array} OpenAI-style messages
 */
function planMessages(){
  const p = S.planIn;
  const lines = [];
  const now = localNow();
  lines.push('TODAY: ' + now.date + (now.tz ? ' (' + now.tz + ')' : '') + '. Plan days forward from today.');
  lines.push('LOCALE: ' + now.locale + '. Currency symbol: ' + p.cur + '.');
  lines.push('PLAN LENGTH: ' + p.days + ' days.');
  const hh = household();
  const parts = [];
  if(p.adults) parts.push(p.adults + (p.adults === 1 ? ' adult' : ' adults'));
  if(p.children) parts.push(p.children + (p.children === 1 ? ' child' : ' children'));
  lines.push('HOUSEHOLD: ' + (parts.length ? parts.join(', ') : '1 person') + ' (' + hh + ' total).');
  lines.push('MEALS PER DAY: ' + (p.meals === 2 ? 'lunch and dinner' : 'breakfast, lunch and dinner') + '.');
  if(p.kcal) lines.push('CALORIE TARGET: about ' + p.kcal + ' kcal per person per day.');
  if(p.budget) lines.push('WEEKLY BUDGET: about ' + p.cur + p.budget + ' for the whole household, all groceries included.');
  lines.push('DIET: ' + (DIETS[p.diet] || 'anything') + '.');
  if(p.avoid && p.avoid.trim()) lines.push('MUST AVOID (allergies and dislikes): ' + p.avoid.trim() + '. This is a hard constraint.');
  if(p.pantry && p.pantry.trim()) lines.push('USE UP WHAT I ALREADY HAVE: ' + p.pantry.trim() + '.');
  lines.push('');
  lines.push('Design an easy, realistic week: repeat base ingredients instead of buying one-off items, plan leftovers into the next day, keep weeknight cooking short.');
  lines.push('Reply with JSON only, exactly this shape:');
  lines.push('{"summary":"two sentences on the shape of the week","days":[{"day":"Monday","meals":[{"slot":"Dinner","name":"","kcal":520,"cost":2.4}],"kcal":1980,"cost":6.8}],"groceries":[{"aisle":"Produce","items":[{"item":"Onions","qty":"3","cost":1.2}]}],"totals":{"kcalPerDay":1980,"cost":47.5},"notes":["one batch-cooking tip","one swap"]}');
  lines.push('Rules: "kcal" and "cost" per meal are for ONE person. "cost" is the estimated price of that portion in ' + p.cur + '. Groceries list only what the plan needs, consolidated with whole-week quantities, grouped by supermarket aisle. "cost" per grocery item is the price of that whole quantity. Keep totals within the budget and calories within about 10% of the target. No preamble, no markdown.');
  return [
    { role:'system', content:'You are HomeCook AI, a practical meal planner and budget cook. You plan weeks people can actually shop for and cook after work. Estimates must be honest, not optimistic.' },
    { role:'user', content:lines.join('\n') }
  ];
}

// A photo, when present, rides along as an image part on the last user turn.
/**
 * Return the user content for cookMessages(): plain text, or a
 *  * multimodal parts array carrying the photo dataURL.
 *  * @param {string} text
 *  * @returns {string|Array}
 */
function putPhoto(text){
  if(!S.photo) return text;
  return [
    { type:'text', text },
    { type:'image_url', image_url:{ url:S.photo } }
  ];
}

/* ------------------------------------------------------------------
 * Cook results
 * ------------------------------------------------------------------ */
// Models drift between "item":"..." strings and {item,have} objects — accept both.
/**
 * Normalize a model ingredient entry to {item, have}.
 * * Accepts bare strings (treated as already-owned) or objects.
 * * @param {*} x
 * * @returns {object}
 */
function asIngredient(x){
  if(typeof x === 'string') return { item:x, have:true };
  return { item:String((x && (x.item || x.name)) || ''), have: !(x && x.have === false) };
}
// Steps arrive as strings or {text|step} objects depending on the model.
/**
 * Normalize model steps (strings or {text|step} objects) to a string array.
 * * @param {*} x
 * * @returns {string[]}
 */
function asSteps(x){
  if(!Array.isArray(x)) return [];
  return x.map(s => typeof s === 'string' ? s : (s && (s.text || s.step)) || '').filter(Boolean);
}
// Tolerate "about $12.50" style strings — strip to a float, 0 when absent.
/**
 * Coerce a model number to a float, tolerating "about $12.50" strings.
 * * @param {*} x
 * * @returns {number} 0 when unparseable
 */
function num(x){
  const n = typeof x === 'number' ? x : parseFloat(String(x == null ? '' : x).replace(/[^0-9.\-]/g, ''));
  return isFinite(n) ? n : 0;
}
// Symbol prefix, no currency code — matches how the prompt asks the model
// to estimate. Whole units at triple digits: cents there are false precision.
/**
 * Format an estimated cost as "symbol + amount" — whole units at
 *  * triple digits since cents there are false precision.
 *  * @param {*} n - amount
 *  * @param {string} [cur] - currency symbol, defaults to planIn.cur
 *  * @returns {string} e.g. '$12.50', '$120', or '' for zero
 */
function money(n, cur){
  const v = num(n);
  if(!v) return '';
  const c = cur || S.planIn.cur || '$';
  return c + (v >= 100 ? Math.round(v) : v.toFixed(2));
}

/**
 * Render recipe results: seen-ingredients chips, per-dish cards with
 *  * have/buy ingredient tags, steps, tips, and the use-up note.
 *  * @param {object} data - parsed AI JSON
 *  * @throws {Error} when no usable dishes are returned
 */
function renderCook(data){
  const dishes = Array.isArray(data && data.dishes) ? data.dishes.filter(d => d && d.name).slice(0, 6) : [];
  if(!dishes.length) throw new Error(t('cook.none'));

  const seen = Array.isArray(data.seen) ? data.seen.filter(Boolean).slice(0, 12) : [];
  let html = '';
  html += '<div class="outHead">';
  html += '<h2>' + t('cook.head', { n:dishes.length }) + '</h2>';
  html += '<p>' + (S.photo ? t('cook.fromPhoto') : t('cook.fromList')) + (ingList().length ? ' ' + t('cook.andTyped') : '') + ' · ' + t('cook.servesLine', { serves:esc(S.serves), time:esc(S.time) }) + '</p>';
  if(seen.length){
    html += '<div class="seen">' + seen.map(s => '<span>' + esc(s) + '</span>').join('') + '</div>';
  }
  html += '</div>';

  html += '<p class="legend"><span><i style="background:var(--good)"></i>' + t('cook.legendHave') + '</span><span><i style="border:1px dashed var(--line-2)"></i>' + t('cook.legendBuy') + '</span></p>';

  dishes.forEach(d => {
    const ings = (Array.isArray(d.ingredients) ? d.ingredients : []).map(asIngredient).filter(i => i.item);
    const steps = asSteps(d.steps);
    html += '<article class="dish">';
    html += '<div class="dishHead"><h3>' + esc(d.name) + '</h3><div class="dishMeta">';
    if(d.time) html += '<span>' + esc(d.time) + '</span>';
    html += '<span>' + t('cook.serves', { n:esc(d.serves || S.serves) }) + '</span></div></div>';
    if(d.blurb) html += '<p class="blurb">' + esc(d.blurb) + '</p>';
    if(ings.length){
      html += '<div class="ingList">' + ings.map(i =>
        '<span class="ing ' + (i.have ? 'yes' : 'no') + '">' + esc(i.item) + '</span>'
      ).join('') + '</div>';
    }
    if(steps.length){
      html += '<ol class="steps">' + steps.map(s => '<li>' + esc(s) + '</li>').join('') + '</ol>';
    }
    if(d.tip) html += '<p class="tip"><b>' + t('cook.upgrade') + '</b> ' + esc(d.tip) + '</p>';
    html += '</article>';
  });

  if(data.useUp) html += '<p class="useUp">' + esc(data.useUp) + '</p>';

  const out = $('#cookOut');
  out.innerHTML = html;
  out.hidden = false;
}

/* ------------------------------------------------------------------
 * Plan results
 * ------------------------------------------------------------------ */
/**
 * Render the weekly plan: totals row, per-day meal rows, grocery
 *  * list grouped by aisle with persisted checkboxes, notes.
 *  * @param {object} data - parsed AI JSON
 *  * @throws {Error} when neither days nor groceries are returned
 */
function renderPlan(data){
  const days = Array.isArray(data && data.days) ? data.days.filter(d => d && (d.day || d.meals)) : [];
  const aisles = Array.isArray(data && data.groceries) ? data.groceries.filter(a => a && (a.aisle || a.items)) : [];
  if(!days.length && !aisles.length) throw new Error(t('plan.empty'));

  // Recompute from the line items when the model omits or botches totals —
  // the grocery list is the part we can actually cross-check.
  const totals = (data && data.totals) || {};
  const cur = S.planIn.cur || '$';

  let html = '<div class="outHead">';
  html += '<h2>' + t('plan.head', { n:days.length }) + '</h2>';
  if(data.summary) html += '<p>' + esc(data.summary) + '</p>';
  html += '<div class="totals">';
  const kcalDay = num(totals.kcalPerDay) || (days.length ? Math.round(days.reduce((s, d) => s + num(d.kcal), 0) / days.length) : 0);
  const weekCost = num(totals.cost) || aisles.reduce((s, a) => s + (Array.isArray(a.items) ? a.items.reduce((t, i) => t + num(i.cost), 0) : 0), 0);
  html += '<div class="total"><small>' + t('plan.kcalDay') + '</small><b>' + (kcalDay ? Math.round(kcalDay).toLocaleString() : '—') + '</b></div>';
  html += '<div class="total"><small>' + t('plan.weekCost') + '</small><b>' + (weekCost ? esc(money(weekCost, cur)) : '—') + '</b></div>';
  html += '<div class="total"><small>' + t('plan.perPerson') + '</small><b>' + (weekCost && days.length ? esc(money(weekCost / (household() * days.length * S.planIn.meals), cur)) : '—') + '</b></div>';
  html += '</div></div>';

  days.forEach(d => {
    const meals = Array.isArray(d.meals) ? d.meals : [];
    const dayCost = num(d.cost) || meals.reduce((s, m) => s + num(m.cost), 0);
    html += '<article class="day">';
    html += '<div class="dayHead"><h3>' + esc(d.day || t('plan.day')) + '</h3><span>' +
      (num(d.kcal) ? Math.round(num(d.kcal)).toLocaleString() + ' kcal · ' : '') +
      (dayCost ? esc(money(dayCost, cur)) : '') + '</span></div>';
    meals.forEach(m => {
      html += '<div class="dayRow">';
      html += '<span class="slot">' + esc(m.slot || t('plan.meal')) + '</span>';
      html += '<span>' + esc(m.name || '') + '</span>';
      html += '<span class="kcal">' + (num(m.kcal) ? Math.round(num(m.kcal)) + ' kcal' : '') +
        (num(m.cost) ? ' · ' + esc(money(m.cost, cur)) : '') + '</span>';
      html += '</div>';
    });
    html += '</article>';
  });

  if(aisles.length){
    html += '<section class="card"><h2 style="font-size:18px;margin:0 0 4px">' + t('plan.grocery') + '</h2>';
    html += '<p class="hintLine" style="margin:0">' + t('plan.groceryHint') + '</p>';
    aisles.forEach(a => {
      const items = (Array.isArray(a.items) ? a.items : []).filter(i => i && (i.item || i.name));
      if(!items.length) return;
      html += '<div class="aisle"><h4>' + esc(a.aisle || t('plan.other')) + '</h4>';
      items.forEach(i => {
        const name = String(i.item || i.name || '');
        // aisle||name is the checkbox identity — stable across re-renders as
        // long as the model returns the same aisle+item pair for a given plan.
        const key = (a.aisle || '') + '||' + name;
        const on = !!S.checks[key];
        html += '<label class="gItem' + (on ? ' done' : '') + '">' +
          '<input type="checkbox" data-key="' + esc(key) + '"' + (on ? ' checked' : '') + '>' +
          '<span class="gq">' + esc(i.qty || '') + '</span>' +
          '<span class="gn">' + esc(name) + '</span>' +
          '<span class="gc">' + esc(num(i.cost) ? money(i.cost, cur) : '') + '</span>' +
          '</label>';
      });
      html += '</div>';
    });
    html += '<div class="planFoot"><span>' + t('plan.estTotal') + '</span><b>' + (weekCost ? esc(money(weekCost, cur)) : '—') + '</b></div>';
    html += '<div class="planFoot" style="border-top:0;padding-top:8px;margin-top:0">' +
      '<button class="btn ghost tiny" id="copyGroceries" type="button">' + t('plan.copyList') + '</button>' +
      '<button class="btn ghost tiny" id="clearChecks" type="button">' + t('plan.untickAll') + '</button></div>';
    html += '</section>';
  }

  const notes = Array.isArray(data.notes) ? data.notes.filter(Boolean) : [];
  if(notes.length){
    html += '<section class="card"><h2 style="font-size:18px;margin:0 0 6px">' + t('plan.notes') + '</h2><ul class="notes">' +
      notes.map(n => '<li>' + esc(n) + '</li>').join('') + '</ul></section>';
  }

  const out = $('#planOut');
  out.innerHTML = html;
  out.hidden = false;
  syncChecks();
}

/**
 * Re-apply S.checks tick state onto freshly rendered grocery checkboxes.
 */
function syncChecks(){
  $$('#planOut .gItem input').forEach(box => {
    box.checked = !!S.checks[box.dataset.key];
    const row = box.closest('.gItem');
    if(row) row.classList.toggle('done', box.checked);
  });
}

/**
 * Build a plain-text grocery list for clipboard copying, grouped by
 *  * aisle with quantities, costs and the estimated total.
 *  * @returns {string}
 */
function groceryText(){
  const data = S.week;
  if(!data || !Array.isArray(data.groceries)) return '';
  const cur = S.planIn.cur || '$';
  const lines = [];
  data.groceries.forEach(a => {
    const items = (Array.isArray(a.items) ? a.items : []).filter(i => i && (i.item || i.name));
    if(!items.length) return;
    lines.push((a.aisle || t('plan.other')).toUpperCase());
    items.forEach(i => {
      lines.push('- ' + [i.qty, i.item || i.name].filter(Boolean).join(' ') + (num(i.cost) ? ' (' + money(i.cost, cur) + ')' : ''));
    });
    lines.push('');
  });
  const totals = (data.totals && data.totals.cost) || 0;
  if(num(totals)) lines.push(t('plan.estTotal') + ': ' + money(totals, cur));
  return lines.join('\n').trim();
}

/* ------------------------------------------------------------------
 * Web Speech ASR — on-device Whisper via transformers.js
 * ------------------------------------------------------------------ */
const ASR = {
  MODELS: ['onnx-community/whisper-base', 'onnx-community/whisper-small'],
  // Pinned: the pipeline API shifted between minor versions.
  TRANSFORMERS_URL: 'https://esm.sh/@huggingface/transformers@4.3.2',
  SR: 16000,
  transformers: null,
  transcriber: null,
  promise: null,
  status: 'idle',      // idle | loading | ready | transcribing | error
  progress: 0,
  chunks: [],
  recorder: null,
  stream: null,
  timer: 0,
  startedAt: 0,
  // Auto-stop cap — ingredient lists are short; past this it's a stuck key or walk-away.
  MAX_MS: 25000
};

/**
 * Reflect ASR state (idle/loading/ready/recording/transcribing) onto
 *  * the mic button and its status note.
 */
function asrPaint(){
  const btn = $('#micBtn');
  const note = $('#micNote');
  if(!btn || !note) return;
  const rec = !!ASR.recorder;
  btn.classList.toggle('rec', rec);
  btn.classList.toggle('loading', ASR.status === 'loading' && !rec);
  btn.setAttribute('aria-pressed', rec ? 'true' : 'false');
  const label = rec ? t('asr.stop') : ASR.status === 'loading' ? t('asr.loadingModel') : t('asr.dictate');
  btn.title = label;
  btn.setAttribute('aria-label', label);

  let msg = '';
  if(rec){
    msg = t('asr.listening', { s:Math.floor((Date.now() - ASR.startedAt) / 1000) });
  } else if(ASR.status === 'loading'){
    msg = t('asr.downloading', { p:(ASR.progress || 0) });
  } else if(ASR.status === 'transcribing'){
    msg = t('asr.transcribing');
  } else if(ASR.status === 'ready'){
    msg = t('asr.ready');
  } else if(ASR.status === 'error'){
    msg = t('asr.modelErr');
  } else {
    msg = t('asr.idle');
  }
  note.hidden = false;
  note.className = 'hintLine' + (ASR.status === 'error' ? ' bad' : '');
  note.textContent = msg;
}

/**
 * Choose the Whisper runtime device: WebGPU when an adapter exists,
 *  * else wasm.
 *  * @returns {Promise<string>} 'webgpu' | 'wasm'
 */
async function pickDevice(){
  try {
    if(navigator.gpu){
      const adapter = await navigator.gpu.requestAdapter();
      if(adapter) return 'webgpu';
    }
  } catch(e) { /* WebGPU probe failed or unsupported — fall back to wasm */ }
  return 'wasm';
}

/**
 * Load the Whisper transcription pipeline once, memoized via ASR.promise.
 *  * Tries model+device combos in fallback order (WebGPU fp16 → wasm q8 →
 *  * smaller model). Returns false on failure; ASR.status tracks progress.
 *  * @returns {Promise<boolean>} whether a transcriber is ready
 */
function ensureModel(){
  if(ASR.transcriber) return Promise.resolve(true);
  if(ASR.promise) return ASR.promise;

  ASR.promise = (async () => {
    ASR.status = 'loading';
    ASR.progress = 0;
    asrPaint();
    try {
      if(!ASR.transformers) ASR.transformers = await import(ASR.TRANSFORMERS_URL);
      const { pipeline } = ASR.transformers;
      const device = await pickDevice();
      const onProgress = p => {
        if(p && p.status === 'progress' && typeof p.progress === 'number'){
          ASR.progress = Math.max(1, Math.min(99, Math.round(p.progress)));
          asrPaint();
        }
      };
      // Fallback chain: preferred model+device → same model on wasm →
      // smaller model. fp16 on WebGPU is fastest; q8 keeps wasm memory sane.
      const plan = [
        { model:ASR.MODELS[0], device, dtype: device === 'webgpu' ? 'fp16' : 'q8' },
        { model:ASR.MODELS[0], device:'wasm', dtype:'q8' },
        { model:ASR.MODELS[1], device:'wasm', dtype:'q8' }
      ];
      let lastErr = null;
      for(const p of plan){
        try {
          ASR.transcriber = await pipeline('automatic-speech-recognition', p.model, {
            device: p.device, dtype: p.dtype, progress_callback: onProgress
          });
          ASR.status = 'ready';
          ASR.progress = 100;
          asrPaint();
          return true;
        } catch(err) {
          lastErr = err;
        }
      }
      throw lastErr || new Error('speech model unavailable');
    } catch(err) {
      console.warn('homecook: speech model failed to load', err);
      ASR.status = 'error';
      ASR.promise = null;
      asrPaint();
      return false;
    }
  })();
  return ASR.promise;
}

// Prefer OfflineAudioContext for decoding — it needs no live output stream
// and works even when a real AudioContext is suspended by autoplay policy.
/**
 * Decode an audio blob to an AudioBuffer.
 *  * Prefers OfflineAudioContext — no output stream needed, works while a real
 *  * AudioContext is suspended by autoplay policy.
 *  * @param {Blob} blob
 *  * @returns {Promise<AudioBuffer>}
 */
async function decodeToBuffer(blob){
  const bytes = await blob.arrayBuffer();
  try {
    const offline = new OfflineAudioContext(1, 1, 44100);
    return await offline.decodeAudioData(bytes);
  } catch(e) {
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    try { return await ctx.decodeAudioData(bytes); }
    finally { ctx.close().catch(() => {}); }
  }
}

// Offline render doubles as a resampler: 16 kHz mono is what Whisper wants.
/**
 * Resample an AudioBuffer to 16 kHz mono Float32Array for Whisper.
 *  * OfflineAudioContext doubles as the resampler.
 *  * @param {AudioBuffer} buffer
 *  * @returns {Promise<Float32Array>} channel 0 PCM
 */
async function resample16k(buffer){
  const frames = Math.max(1, Math.ceil(buffer.duration * ASR.SR));
  const offline = new OfflineAudioContext(1, frames, ASR.SR);
  const source = offline.createBufferSource();
  source.buffer = buffer;
  source.connect(offline.destination);
  source.start();
  const rendered = await offline.startRendering();
  return rendered.getChannelData(0);
}

/**
 * Full dictation pipeline: decode → resample → Whisper → trimmed text.
 *  * No language hint — Whisper auto-detects the speaker's language.
 *  * @param {Blob} blob - recorded audio
 *  * @returns {Promise<string>} transcription (may be empty)
 */
async function transcribeBlob(blob){
  const buffer = await decodeToBuffer(blob);
  if(!buffer || !buffer.length) throw new Error('empty audio');
  const pcm = await resample16k(buffer);
  // No language hint — dictation is usually the user's own language, so
  // Whisper auto-detects. 30 s windows with 5 s stride keep long takes stable.
  const out = await ASR.transcriber(pcm, {
    chunk_length_s:30, stride_length_s:5, task:'transcribe'
  });
  return String((out && out.text) || '').trim();
}

// Opus-first: best quality/size on Chrome/Firefox; mp4 covers Safari.
/**
 * First MediaRecorder mime type the browser supports, Opus preferred
 *  * for quality/size on Chrome/Firefox, mp4 for Safari.
 *  * @returns {string}
 */
function pickMime(){
  const candidates = [
    'audio/webm;codecs=opus', 'audio/webm',
    'audio/mp4;codecs=mp4a.40.2', 'audio/mp4', 'audio/ogg;codecs=opus'
  ];
  return candidates.find(m => window.MediaRecorder && MediaRecorder.isTypeSupported(m)) || '';
}

/**
 * Stop all microphone tracks and clear ASR.stream.
 */
function releaseStream(){
  if(ASR.stream){
    ASR.stream.getTracks().forEach(tr => { try { tr.stop(); } catch(e) {} });
  }
  ASR.stream = null;
}

/**
 * Interval tick while recording: enforces the MAX_MS auto-stop cap
 *  * and repaints the elapsed-seconds label.
 */
function asrTick(){
  if(!ASR.recorder) return;
  if(Date.now() - ASR.startedAt > ASR.MAX_MS){
    stopRec();
    return;
  }
  asrPaint();
}

/**
 * Start dictation: open the mic, pick a mime, begin a MediaRecorder.
 *  * Model download starts in parallel so it is warm by transcription time.
 */
async function startRec(){
  if(!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || !window.MediaRecorder || !window.AudioContext && !window.webkitAudioContext){
    toast(t('toast.noRec'));
    return;
  }
  try {
    ASR.stream = await navigator.mediaDevices.getUserMedia({ audio:{ echoCancellation:true, noiseSuppression:true, channelCount:1 } });
  } catch(err) {
    toast(t('toast.micBlocked'));
    return;
  }

  // Start pulling the model down while the user is still talking.
  ensureModel();

  const mime = pickMime();
  try {
    ASR.recorder = new MediaRecorder(ASR.stream, mime ? { mimeType:mime } : undefined);
  } catch(err) {
    ASR.recorder = null;
    releaseStream();
    toast(t('toast.recUnsupported'));
    return;
  }

  ASR.chunks = [];
  ASR.recorder.ondataavailable = e => { if(e.data && e.data.size) ASR.chunks.push(e.data); };
  ASR.recorder.onstop = () => { onRecStop().catch(err => console.warn('homecook: transcribe failed', err)); };
  try {
    ASR.recorder.start();
  } catch(err) {
    ASR.recorder = null;
    releaseStream();
    toast(t('toast.recFail'));
    return;
  }
  ASR.startedAt = Date.now();
  ASR.timer = setInterval(asrTick, 500);
  asrPaint();
}

/**
 * Stop the MediaRecorder; onstop fires onRecStop() to transcribe.
 */
function stopRec(){
  if(!ASR.recorder) return;
  const rec = ASR.recorder;
  ASR.recorder = null;
  clearInterval(ASR.timer);
  ASR.timer = 0;
  try { rec.stop(); } catch(e) { /* recorder may already be inactive */ }
  asrPaint();
}

/**
 * Assemble recorded chunks into a Blob, transcribe, and append the
 *  * result to the ingredients list (deduped). Skips clips under ~2 KB.
 */
async function onRecStop(){
  const type = (ASR.chunks.length && ASR.chunks[0].type) || 'audio/webm';
  const blob = new Blob(ASR.chunks, { type });
  ASR.chunks = [];
  releaseStream();

  // Under ~2 KB is a stray click or pure silence — skip the transcription.
  if(blob.size < 2000){
    toast(t('toast.tooShort'));
    asrPaint();
    return;
  }

  const ready = await ensureModel();
  if(!ready){
    toast(t('asr.modelErrToast'));
    return;
  }

  ASR.status = 'transcribing';
  asrPaint();
  try {
    const text = await transcribeBlob(blob);
    if(text){
      appendIngredients(text);
      toast(t('toast.added', { text:text.slice(0, 90) }));
    } else {
      toast(t('toast.noWords'));
    }
  } catch(err) {
    console.warn('homecook: transcription failed', err);
    toast(t('toast.noTranscribe'));
  }
  ASR.status = ASR.transcriber ? 'ready' : 'idle';
  asrPaint();
}

/**
 * Merge dictated text into the ingredients list: splits on commas/
 *  * newlines/semicolons and dedupes case-insensitively.
 *  * @param {string} text - transcription
 */
function appendIngredients(text){
  const add = String(text || '').replace(/\s+/g, ' ').replace(/^[\s,.;]+|[\s,.;]+$/g, '');
  if(!add) return;
  const list = ingList();
  const have = new Set(list.map(s => s.toLowerCase()));
  // Dedupe case-insensitively — "Onion" and "onion" are the same purchase.
  add.split(/[,\n;]+/).map(s => s.trim()).filter(Boolean).forEach(item => {
    if(!have.has(item.toLowerCase())) { list.push(item); have.add(item.toLowerCase()); }
  });
  setIngList(list);
}

/* ------------------------------------------------------------------
 * UI helpers
 * ------------------------------------------------------------------ */
let toastTimer = 0;
/**
 * Show a transient toast message for ~3.8 s (shared timer).
 *  * @param {string} msg
 */
function toast(msg){
  const el = $('#toast');
  el.textContent = msg;
  el.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { el.hidden = true; }, 3800);
}

/**
 * Disable a button and flag it busy while a request runs.
 *  * @param {Element} btn
 *  * @param {boolean} on
 */
function setBusy(btn, on){
  btn.disabled = !!on;
  btn.classList.toggle('busy', !!on);
}
/**
 * Sync the header status UI with aiReady(): shows the model name
 *  * when configured, hides pill+gear and reveals the Connect CTA otherwise.
 */
function statusPill(){
  const pill = $('#statusPill');
  const txt = $('#statusText');
  const connect = $('#connectBtn');
  const gear = $('#settingsBtn');
  const ready = aiReady();
  // No endpoint → hide the status pill and settings gear, show a CTA instead
  // (same pattern as the other aikit apps).
  pill.hidden = !ready;
  if(connect) connect.hidden = ready;
  if(gear) gear.hidden = !ready;
  pill.classList.toggle('on', ready);
  txt.textContent = ready ? (S.cfg.model || t('status.aiReady')) : t('status.noAi');
  pill.title = ready ? t('status.usingTitle', { model:S.cfg.model }) : t('status.openSettings');
}

/**
 * Gate for AI actions: returns false when configured; otherwise
 *  * toasts and opens the settings sheet, returning true.
 */
function needSetup(){
  if(aiReady()) return false;
  toast(t('toast.needSetup'));
  openSettings();
  return true;
}

/* ------------------------------------------------------------------
 * Actions
 * ------------------------------------------------------------------ */
/**
 * Generate recipes from the photo/ingredients and render them.
 *  * Guarded by S.busy and needSetup(); requires photo or typed ingredients.
 */
async function runCook(){
  if(S.busy) return;
  if(needSetup()) return;
  if(!S.photo && !ingList().length){
    toast(t('toast.addPhotoOrType'));
    $('#ingredients').focus();
    return;
  }
  const btn = $('#cookBtn');
  S.busy = 'cook';
  setBusy(btn, true);
  try {
    const data = await askJson(cookMessages(), { maxTokens:2000 });
    S.cook = data;
    renderCook(data);
    save();
    $('#cookOut').scrollIntoView({ behavior:'smooth', block:'start' });
  } catch(err) {
    toast(describeError(err));
  } finally {
    S.busy = '';
    setBusy(btn, false);
  }
}

/**
 * Generate the weekly meal plan and render it with a fresh
 *  * (empty) grocery-check state. Guarded by S.busy and needSetup().
 */
async function runPlan(){
  if(S.busy) return;
  if(needSetup()) return;
  const btn = $('#planBtn');
  S.busy = 'plan';
  setBusy(btn, true);
  try {
    const data = await askJson(planMessages(), { maxTokens:3200 });
    S.week = data;
    // A new plan invalidates old ticks — item identities won't match anyway.
    S.checks = {};
    renderPlan(data);
    save();
    $('#planOut').scrollIntoView({ behavior:'smooth', block:'start' });
  } catch(err) {
    toast(describeError(err));
  } finally {
    S.busy = '';
    setBusy(btn, false);
  }
}

/**
 * Copy the grocery list to the clipboard, falling back to
 *  * execCommand when the Clipboard API is unavailable.
 */
async function copyGroceries(){
  const text = groceryText();
  if(!text){ toast(t('toast.nothingCopy')); return; }
  try {
    await navigator.clipboard.writeText(text);
    toast(t('toast.groceriesCopied'));
  } catch(err) {
    // Clipboard API can be blocked (permissions, insecure contexts) —
    // fall back to the legacy execCommand path.
    const ta = document.createElement('textarea');
    ta.value = text;
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand('copy'); toast(t('toast.groceriesCopied')); }
    catch(e) { toast(t('toast.copyFail')); }
    ta.remove();
  }
}

/* ------------------------------------------------------------------
 * Settings
 * ------------------------------------------------------------------ */
/**
 * Fill the settings sheet from S.cfg and show it.
 */
function openSettings(){
  $('#cfgUrl').value = S.cfg.baseUrl || '';
  $('#cfgKey').value = S.cfg.apiKey || '';
  $('#cfgModel').value = S.cfg.model || '';
  $('#cfgTemp').value = S.cfg.temperature == null ? 0.6 : S.cfg.temperature;
  $('#cfgTempVal').textContent = Number($('#cfgTemp').value).toFixed(2);
  $('#cfgKey').type = 'password';
  $('#toggleKey').textContent = t('settings.show');
  $('#modelChips').hidden = true;
  $('#modelChips').innerHTML = '';
  setTest('');
  updateResolved();
  $('#settingsSheet').hidden = false;
  setTimeout(() => $('#cfgUrl').focus(), 60);
}
/**
 * Hide the settings sheet.
 */
function closeSettings(){ $('#settingsSheet').hidden = true; }
/**
 * Show the normalized endpoint URL under the base-URL field.
 */
function updateResolved(){
  const raw = $('#cfgUrl').value.trim();
  $('#cfgResolved').textContent = raw ? resolveEndpoint(raw) : '—';
}
/**
 * Collect the settings form into a cfg object; prepends https://
 *  * when the scheme is missing and strips trailing slashes.
 *  * @returns {object} cfg record
 */
function readSettings(){
  let url = $('#cfgUrl').value.trim();
  if(url && !/^https?:\/\//i.test(url)) url = 'https://' + url;
  return {
    baseUrl: url.replace(/\/+$/, ''),
    apiKey: $('#cfgKey').value.trim(),
    model: $('#cfgModel').value.trim(),
    temperature: Number($('#cfgTemp').value)
  };
}
/**
 * Write a status line into the settings test-result area.
 *  * @param {string} msg
 *  * @param {string} [kind] - 'ok' | 'bad' styling class
 */
function setTest(msg, kind){
  const el = $('#testResult');
  el.textContent = msg;
  el.className = 'testResult' + (kind ? ' ' + kind : '');
}
/**
 * Send a one-word probe chat to verify endpoint+key+model.
 *  * Uses unsaved form values via readSettings().
 */
async function testConnection(){
  const cfg = readSettings();
  if(!cfg.baseUrl || !cfg.model){ setTest(t('set.errNeed'), 'bad'); return; }
  setTest(t('set.testing', { model:cfg.model }));
  try {
    const out = await chat([{ role:'user', content:'Reply with exactly one word: ready' }], { cfg, maxTokens:12 });
    setTest(t('set.connected', { reply:String(out).trim().slice(0, 40) }), 'ok');
  } catch(err) {
    setTest(describeError(err), 'bad');
  }
}
/**
 * GET {endpoint}/models and render model id chips for one-click
 *  * selection into the model field. Caps the list at 120.
 */
async function fetchModels(){
  const cfg = readSettings();
  if(!cfg.baseUrl){ setTest(t('set.errNeedUrl'), 'bad'); return; }
  const url = resolveEndpoint(cfg.baseUrl).replace(/\/chat\/completions$/i, '') + '/models';
  setTest(t('set.listing'));
  try {
    const res = await fetch(url, { headers: authHeaders(cfg) });
    if(!res.ok){ setTest(t('set.errList', { status:res.status }), 'bad'); return; }
    const data = await res.json();
    const list = ((data && (data.data || data.models)) || [])
      .map(m => (m && (m.id || m.name)) || '')
      .filter(Boolean)
      .slice(0, 120);
    if(!list.length){ setTest(t('set.noModels'), 'bad'); return; }
    const box = $('#modelChips');
    box.hidden = false;
    box.innerHTML = list.map(id => '<button type="button" data-model="' + esc(id) + '">' + esc(id) + '</button>').join('');
    setTest(t('set.found', { n:list.length }), 'ok');
  } catch(err) {
    setTest(describeError(err), 'bad');
  }
}

/* ------------------------------------------------------------------
 * Tabs
 * ------------------------------------------------------------------ */
/**
 * Switch the visible tab pane (cook/plan) and persist S.tab.
 */
function setTab(tab){
  S.tab = tab === 'plan' ? 'plan' : 'cook';
  $$('#tabs button').forEach(b => {
    const on = b.dataset.tab === S.tab;
    b.setAttribute('aria-selected', on ? 'true' : 'false');
  });
  $('#cookPane').hidden = S.tab !== 'cook';
  $('#planPane').hidden = S.tab !== 'plan';
  $('#tabCook').setAttribute('aria-selected', S.tab === 'cook' ? 'true' : 'false');
  $('#tabPlan').setAttribute('aria-selected', S.tab === 'plan' ? 'true' : 'false');
  save();
}

/* ------------------------------------------------------------------
 * Wiring
 * ------------------------------------------------------------------ */
/**
 * Push S.planIn values into the plan form controls.
 */
function fillPlanFromState(){
  $('#adults').value = String(S.planIn.adults);
  $('#children').value = String(S.planIn.children);
  $('#mealsPerDay').value = String(S.planIn.meals);
  $('#curPrefix').textContent = S.planIn.cur || '$';
  $('#kcalGoal').value = S.planIn.kcal;
  $('#budgetGoal').value = S.planIn.budget;
  $('#planDiet').value = S.planIn.diet;
  $('#planPantry').value = S.planIn.pantry;
  $('#planAvoid').value = S.planIn.avoid;
  $$('#daysSeg button').forEach(b => b.setAttribute('aria-selected', Number(b.dataset.days) === S.planIn.days ? 'true' : 'false'));
}

/**
 * Attach all event listeners for tabs, settings, photo, ingredients,
 *  * cook options, plan options and delegated result-pane handlers.
 */
function wire(){
  // tabs
  $$('#tabs button').forEach(b => b.addEventListener('click', () => setTab(b.dataset.tab)));

  // theme
  $('#themeBtn').addEventListener('click', () => {
    const dark = document.documentElement.getAttribute('data-theme') !== 'dark';
    document.documentElement.setAttribute('data-theme', dark ? 'dark' : 'light');
    S.theme = dark ? 'dark' : 'light';
    save();
  });

  // settings
  const connectBtn = $('#connectBtn');
  if(connectBtn) connectBtn.addEventListener('click', openSettings);
  $('#settingsBtn').addEventListener('click', openSettings);
  $('#statusPill').addEventListener('click', openSettings);
  $$('[data-close-settings]').forEach(el => el.addEventListener('click', closeSettings));
  $('#settingsForm').addEventListener('submit', (e) => {
    e.preventDefault();
    S.cfg = readSettings();
    save();
    statusPill();
    closeSettings();
    toast(t('toast.settingsSaved'));
  });
  $('#cfgUrl').addEventListener('input', updateResolved);
  $('#cfgTemp').addEventListener('input', () => {
    $('#cfgTempVal').textContent = Number($('#cfgTemp').value).toFixed(2);
  });
  $('#toggleKey').addEventListener('click', () => {
    const k = $('#cfgKey');
    const show = k.type === 'password';
    k.type = show ? 'text' : 'password';
    $('#toggleKey').textContent = show ? t('settings.hide') : t('settings.show');
  });
  $('#testConn').addEventListener('click', testConnection);
  $('#fetchModels').addEventListener('click', fetchModels);
  $('#modelChips').addEventListener('click', (e) => {
    const b = e.target.closest('[data-model]');
    if(!b) return;
    $('#cfgModel').value = b.dataset.model;
    toast(t('toast.modelSet', { model:b.dataset.model }));
  });

  // photo
  $('#snapBtn').addEventListener('click', () => $('#camInput').click());
  $('#pickBtn').addEventListener('click', () => $('#fileInput').click());
  $('#retakeBtn').addEventListener('click', () => $('#camInput').click());
  $('#removeShot').addEventListener('click', () => {
    S.photo = '';
    renderPhoto();
    save();
  });
  $('#fileInput').addEventListener('change', (e) => {
    const f = e.target.files && e.target.files[0];
    // Clear so picking the same file twice still fires 'change'; resizeImage
    // snapshots the bytes synchronously, so clearing can't strand the File.
    e.target.value = '';
    handleFile(f);
  });
  $('#camInput').addEventListener('change', (e) => {
    const f = e.target.files && e.target.files[0];
    e.target.value = '';
    handleFile(f);
  });

  // ingredients
  $('#ingredients').addEventListener('input', () => {
    S.ingredients = $('#ingredients').value;
    save();
  });
  $('#micBtn').addEventListener('click', () => {
    if(ASR.recorder) stopRec();
    else startRec();
  });

  // cook options
  $('#serves').addEventListener('change', () => { S.serves = Number($('#serves').value) || 2; save(); });
  $('#maxTime').addEventListener('change', () => { S.time = Number($('#maxTime').value) || 30; save(); });
  $('#diet').addEventListener('change', () => { S.diet = $('#diet').value; save(); });
  $('#avoid').addEventListener('input', () => { S.avoid = $('#avoid').value; save(); });
  $('#cookBtn').addEventListener('click', runCook);

  // plan options
  $$('#daysSeg button').forEach(b => b.addEventListener('click', () => {
    S.planIn.days = Number(b.dataset.days);
    $$('#daysSeg button').forEach(x => x.setAttribute('aria-selected', x === b ? 'true' : 'false'));
    save();
  }));
  // Bind both events: steppers/selects may only commit on 'change',
  // text/number fields stream 'input'.
    /**
   * Bind a plan input to S.planIn[key] on both 'input' and 'change'
   *      * (steppers commit on change, text fields stream input) and persist.
   */
const bindPlan = (sel, key, cast) => {
    $(sel).addEventListener('input', () => {
      S.planIn[key] = cast ? cast($(sel).value) : $(sel).value;
      save();
    });
    $(sel).addEventListener('change', () => {
      S.planIn[key] = cast ? cast($(sel).value) : $(sel).value;
      save();
    });
  };
  bindPlan('#adults', 'adults', Number);
  bindPlan('#children', 'children', Number);
  bindPlan('#mealsPerDay', 'meals', Number);
  bindPlan('#kcalGoal', 'kcal');
  bindPlan('#budgetGoal', 'budget');
  bindPlan('#planDiet', 'diet');
  bindPlan('#planPantry', 'pantry');
  bindPlan('#planAvoid', 'avoid');

  // "Use my ingredients" copies the cook-tab list into the plan pantry field.
  $('#useIng').addEventListener('click', () => {
    const list = ingList();
    if(!list.length){ toast(t('toast.needCookFirst')); return; }
    S.planIn.pantry = list.join(', ');
    $('#planPantry').value = S.planIn.pantry;
    save();
    toast(t('toast.ingCopied'));
  });

  $('#planBtn').addEventListener('click', runPlan);

  // plan results (delegated — re-rendered often)
  $('#planOut').addEventListener('change', (e) => {
    const box = e.target.closest('.gItem input');
    if(!box) return;
    S.checks[box.dataset.key] = box.checked;
    const row = box.closest('.gItem');
    if(row) row.classList.toggle('done', box.checked);
    save();
  });
  $('#planOut').addEventListener('click', (e) => {
    if(e.target.closest('#copyGroceries')) copyGroceries();
    if(e.target.closest('#clearChecks')){
      S.checks = {};
      save();
      syncChecks();
      toast(t('toast.unticked'));
    }
  });
}

/**
 * Rebuild the entire UI from persisted state S.
 */
function restore(){
  renderPhoto();
  statusPill();
  setTab(S.tab);
  $('#ingredients').value = S.ingredients;
  $('#avoid').value = S.avoid;
  $('#serves').value = String(S.serves);
  $('#maxTime').value = String(S.time);
  $('#diet').value = S.diet;
  fillPlanFromState();
  if(S.cook){
    try { renderCook(S.cook); } catch(err) { /* stale shape — ignore */ }
  }
  if(S.week){
    try { renderPlan(S.week); } catch(err) { /* stale shape — ignore */ }
  }
  asrPaint();
}

/* ------------------------------------------------------------------
 * UI language selector / share / contact
 * ------------------------------------------------------------------ */
/**
 * Attach listeners for the language selector, share buttons
 *  * and the contact sheet — chrome shared by every page.
 */
function wireChrome(){
  const langSelect = $('#langSelect');
  if (langSelect) {
    const langBtn = langSelect.querySelector('.lang-btn');
    const langMenu = langSelect.querySelector('.lang-menu');
    const langItems = [...langMenu.querySelectorAll('li')];
    const langFull = langBtn.querySelector('.lang-full');
    const langCode = langBtn.querySelector('.lang-code');
    const curFile = location.pathname.split('/').pop() || 'index.html';
        /**
     * Mark the current page's language in the menu and sync the button label.
     */
const markLang = () => {
      langItems.forEach(li => {
        const on = li.dataset.value === curFile;
        li.setAttribute('aria-selected', on ? 'true' : 'false');
        if (on) { langFull.textContent = li.dataset.full; langCode.textContent = li.dataset.code; }
      });
    };
        /**
     * Close the language dropdown.
     */
const closeLang = () => { langMenu.hidden = true; langBtn.setAttribute('aria-expanded', 'false'); };
    markLang();
    langBtn.addEventListener('click', e => {
      e.stopPropagation();
      const open = langMenu.hidden;
      langMenu.hidden = !open;
      langBtn.setAttribute('aria-expanded', String(open));
    });
    langItems.forEach(li => li.addEventListener('click', () => { location.href = li.dataset.value; }));
    document.addEventListener('click', e => { if (!langSelect.contains(e.target)) closeLang(); });
    document.addEventListener('keydown', e => { if (e.key === 'Escape') closeLang(); });
  }

    /**
   * Share the page URL via navigator.share, falling back to
   *    * clipboard copy + toast when the API is unavailable or cancelled.
   */
async function sharePage(){
    const data = { title: document.title, url: location.href };
    try {
      if (navigator.share) { await navigator.share(data); }
      else {
        await navigator.clipboard.writeText(location.href);
        toast(t('nav.copied'));
      }
    } catch (e) {}
  }
  const footShare = $('#footShare');
  if (footShare) footShare.addEventListener('click', sharePage);
  const shareBtn = $('#shareBtn');
  if (shareBtn) shareBtn.addEventListener('click', sharePage);

  const contactSheet = $('#contactSheet');
  const contactForm = $('#contactForm');
  const contactStatus = $('#contactStatus');
  const cfSend = $('#cfSend');

    /**
   * Hide the contact sheet.
   */
function closeContact(){ if (contactSheet) contactSheet.hidden = true; }
  $$('[data-contact-open]').forEach(btn => btn.addEventListener('click', () => {
    if (!contactSheet) return;
    contactStatus.hidden = true; contactStatus.textContent = '';
    contactStatus.className = 'cStatus';
    contactSheet.hidden = false;
    const n = $('#cfName'); if (n) n.focus();
  }));
  $$('[data-close-contact]').forEach(el => el.addEventListener('click', closeContact));
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && contactSheet && !contactSheet.hidden) closeContact(); });

  if (contactForm) contactForm.addEventListener('submit', async ev => {
    ev.preventDefault();
    if (cfSend.disabled) return;
        /**
     * Render a status line inside the contact sheet.
     *      * @param {string} msg
     *      * @param {boolean} ok - success styling
     */
const status = (msg, ok) => {
      contactStatus.hidden = false;
      contactStatus.textContent = msg;
      contactStatus.className = 'cStatus ' + (ok ? 'ok' : 'err');
    };
    const name = $('#cfName').value.trim();
    const email = $('#cfEmail').value.trim();
    const message = $('#cfMessage').value.trim();
    if (!name) { status(t('contact.errName'), false); return; }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { status(t('contact.errEmail'), false); return; }
    if (message.length < 10) { status(t('contact.errMessage'), false); return; }
    cfSend.disabled = true;
    const sendLabel = cfSend.querySelector('span');
    const oldLabel = sendLabel ? sendLabel.textContent : '';
    if (sendLabel) sendLabel.textContent = t('contact.sending');
    try {
      const body = new URLSearchParams({
        name, email, message,
        website: contactForm.querySelector('[name="website"]').value || ''
      });
      const res = await fetch('https://jctansg.alwaysdata.net/contact/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded;charset=UTF-8' },
        body
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.ok) {
        contactForm.reset();
        status(t('contact.success'), true);
        setTimeout(closeContact, 2200);
      } else {
        status(t('contact.error'), false);
      }
    } catch (e) {
      status(t('contact.error'), false);
    } finally {
      cfSend.disabled = false;
      if (sendLabel) sendLabel.textContent = oldLabel;
    }
  });
}

load();
restore();
wire();
wireChrome();
applyStaticI18n();
