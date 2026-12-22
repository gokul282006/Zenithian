// Zen AI — Multi-turn Conversational AI Endpoint (Vercel Serverless)
// Supports: Gemini 2.5 Flash -> OpenAI GPT-4o-mini -> Render Backend Proxy -> Open-Data Grounded Fallback

const LANGUAGE_RULES = {
  English: 'Reply in clear, natural English.',
  Tamil: 'Reply in natural, fluent Tamil (தமிழ்). Keep code blocks and technical identifiers in English.',
  Hindi: 'Reply in natural, fluent Hindi (हिन्दी). Keep code blocks and technical identifiers in English.',
  Malayalam: 'Reply in natural, fluent Malayalam (മലയാളം). Keep code blocks and technical identifiers in English.',
  Kannada: 'Reply in natural, fluent Kannada (ಕನ್ನಡ). Keep code blocks and technical identifiers in English.',
};

function getBackendBase() {
  const raw = (process.env.VITE_API_URL || process.env.BACKEND_API_URL || 'https://zenithian-backend.onrender.com').replace(/\/+$/, '');
  return raw.endsWith('/api') ? raw : `${raw}/api`;
}

function buildSystemPrompt({ mode = 'fast', language = 'English', userLocation = null, groundingText = '' }) {
  const langRule = LANGUAGE_RULES[language] || LANGUAGE_RULES.English;
  const locCtx = userLocation?.name
    ? `\nUser's current approximate location: ${userLocation.name}${userLocation.state ? `, ${userLocation.state}` : ''}${userLocation.country ? `, ${userLocation.country}` : ''}.`
    : '';
  const modeRule =
    mode === 'research'
      ? 'Mode: Research. Synthesize thoroughly, cite provided web/open-data sources clearly, and note uncertainty when records are missing.'
      : mode === 'location'
        ? 'Mode: Location Expert. Focus on geography, civic infrastructure, history, local culture, and practical insights.'
        : 'Mode: Fast. Be concise, accurate, helpful, and directly structured with clean Markdown.';

  return [
    'You are Zen AI, the flagship conversational AI assistant built into the TerraCiviq AI platform.',
    'Help users with coding, writing, learning, analysis, research, planning, math, and location intelligence.',
    'Format responses with clean Markdown (headings, bullet points, bold highlights, and fenced code blocks with language tags when showing code).',
    'Never fabricate facts, citations, URLs, or live statistics. If live data is not present in the context, state that honestly.',
    modeRule,
    langRule,
    locCtx,
    groundingText ? `\n--- LIVE VERIFIED CONTEXT (cite URLs when referencing) ---\n${groundingText}\n--- END CONTEXT ---` : '',
  ]
    .filter(Boolean)
    .join('\n');
}

function safeMathEval(expr) {
  const cleaned = String(expr || '')
    .replace(/^(what is|calculate|solve|compute|eval)\s+/i, '')
    .replace(/[?=]+$/g, '')
    .replace(/×/g, '*')
    .replace(/÷/g, '/')
    .trim();
  if (!cleaned || !/^[0-9+\-*/().%\s^]+$/.test(cleaned) || !/[0-9]/.test(cleaned) || !/[+\-*/%^]/.test(cleaned)) {
    return null;
  }
  if (cleaned.length > 80) return null;
  try {
    const jsExpr = cleaned.replace(/\^/g, '**');
    // Strict character allowlist above guarantees only numbers and arithmetic operators reach Function
    const val = Function(`"use strict"; return (${jsExpr});`)();
    if (typeof val === 'number' && Number.isFinite(val)) {
      return { expression: cleaned, result: Number.isInteger(val) ? val.toString() : val.toFixed(6).replace(/\.?0+$/, '') };
    }
  } catch {
    return null;
  }
  return null;
}

function getLocalConversationalReply(message, language = 'English') {
  const raw = String(message || '').trim();
  const q = raw.toLowerCase().replace(/[!.,?]+/g, ' ').replace(/\s+/g, ' ').trim();

  // Greetings
  if (/^(hi+|hello+|hey+|helo+|hlo|yo|hola|sup|hai+|gm|gn|good\s*(morning|afternoon|evening|night)|vanakkam|namaste|namaskaram)(\s+(zen|zen\s*ai|there|bro|friend|bot|ai))?$/.test(q)) {
    if (language === 'Tamil') {
      return `வணக்கம்! நான் **Zen AI**. இன்று உங்களுக்கு எப்படி உதவலாம்?\n\nநீங்கள் கேட்கலாம்:\n- **பொது அறிவு மற்றும் ஆராய்ச்சி** (Wikipedia மற்றும் நேரடி ஆதாரங்களுடன்)\n- **ஊர்கள், நகரங்கள், மாவட்டங்கள்** பற்றிய தகவல்கள்\n- **கணக்கு** (எ.கா. \`25 * 14\`) மற்றும் **செய்திகள்**`;
    }
    if (language === 'Hindi') {
      return `नमस्ते! मैं **Zen AI** हूँ। आज मैं आपकी कैसे मदद कर सकता हूँ?\n\nआप मुझसे पूछ सकते हैं:\n- **तथ्य और रिसर्च** (सत्यापित स्रोतों के साथ)\n- **शहरों और ज़िलों** की जानकारी\n- **गणित** (जैसे \`25 * 14\`) और **ताज़ा खबरें**`;
    }
    return (
      `Hello! I'm **Zen AI**. How can I help you today?\n\n` +
      `Here's what you can ask me right now:\n` +
      `- **Look up any topic** — science, history, tech, people, or concepts with live sources\n` +
      `- **Explore locations** — cities, towns, districts, and recent regional news\n` +
      `- **Quick math & info** — try \`125 * 8 + 40\` or *"what is today's date?"*\n\n` +
      `What would you like to explore first?`
    );
  }

  // How are you
  if (/^(how are you|how r u|how are u|how do you do|whats up|what is up|how is it going)(\s+zen(\s*ai)?)?$/.test(q)) {
    return `I'm doing great and ready to help! What's on your mind — a topic to research, a place to explore, or a quick question?`;
  }

  // Who are you / Identity
  if (/(who are you|what is zen ai|who made you|who created you|tell me about yourself|what are you)/.test(q)) {
    return (
      `I'm **Zen AI**, the built-in AI assistant inside the **TerraCiviq AI** platform.\n\n` +
      `- **In Open-Data Mode**, I answer greetings, run quick calculations, and pull live verified summaries from Wikipedia, DuckDuckGo Instant Answer, and regional news feeds with clickable citations.\n` +
      `- **When connected to an LLM key** (\`GEMINI_API_KEY\` or \`OPENAI_API_KEY\`), I also handle full multi-turn chat, coding, writing, translation, and deep reasoning just like ChatGPT and Gemini.`
    );
  }

  // Help / Capabilities
  if (/^(help|what can you do|commands|features|menu)$/.test(q)) {
    return (
      `Here is what **Zen AI** can help you with:\n\n` +
      `- **Research & Explanations** — ask *"Explain Retrieval-Augmented Generation"* or *"Quantum computing"*\n` +
      `- **Location Intelligence** — ask *"Tell me about Chennai"* or switch to **Location** mode\n` +
      `- **Regional News** — ask *"Latest news about Madurai"*\n` +
      `- **Quick Calculations** — type any math expression like \`(45 * 12) / 3\`\n` +
      `- **Date & Time** — ask *"What is today's date?"*`
    );
  }

  // Thanks / Acknowledgements
  if (/^(thanks|thank you|thx|ty|ok|okay|cool|nice|great|awesome|got it|good)$/.test(q)) {
    return `You're welcome! Let me know if you'd like to ask anything else.`;
  }

  // Bye
  if (/^(bye|goodbye|see you|cya|take care)$/.test(q)) {
    return `Goodbye! Come back anytime you need help with research, places, or quick answers.`;
  }

  // Date & Time
  if (/(what is (the )?(date|day)|todays? date|current date|what day is it)/.test(q)) {
    const now = new Date();
    const formatted = now.toLocaleDateString('en-IN', {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric',
      timeZone: 'Asia/Kolkata',
    });
    return `Today is **${formatted}** (IST).`;
  }
  if (/(what is (the )?time|current time|time now)/.test(q)) {
    const now = new Date();
    const formatted = now.toLocaleTimeString('en-IN', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: true,
      timeZone: 'Asia/Kolkata',
    });
    return `The current time in IST is **${formatted}**.`;
  }

  // Simple arithmetic
  const math = safeMathEval(raw);
  if (math) {
    return `\`${math.expression}\` = **${math.result}**`;
  }

  return null;
}

function extractSearchQuery(prompt) {
  return String(prompt || '')
    .replace(/\b(what is|who is|tell me about|explain|give me|latest news about|search for|can you|please|about|the|a|an|in|of|for)\b/gi, ' ')
    .replace(/[?!.,;:()"']/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 80);
}

async function fetchOpenDataGrounding(query, origin) {
  const sources = [];
  const snippets = [];
  const cleanQ = extractSearchQuery(query);
  // Skip open-data search for ultra-short or greeting-only queries
  if (!cleanQ || cleanQ.length < 3 || getLocalConversationalReply(query)) {
    return { sources, context: '' };
  }

  const tasks = [
    // Wikipedia search + summary
    (async () => {
      try {
        const sr = await fetch(
          `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(cleanQ)}&srlimit=2&format=json`,
          { headers: { 'User-Agent': 'ZenAI/1.0 (TerraCiviq AI Platform)' }, signal: AbortSignal.timeout(5000) }
        );
        if (!sr.ok) return;
        const sd = await sr.json();
        const hits = sd?.query?.search || [];
        for (const h of hits.slice(0, 2)) {
          const sumRes = await fetch(
            `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(h.title.replace(/ /g, '_'))}`,
            { headers: { 'User-Agent': 'ZenAI/1.0 (TerraCiviq AI Platform)' }, signal: AbortSignal.timeout(5000) }
          );
          if (!sumRes.ok) continue;
          const sum = await sumRes.json();
          if (sum?.extract) {
            const url = sum?.content_urls?.desktop?.page || `https://en.wikipedia.org/wiki/${encodeURIComponent(h.title.replace(/ /g, '_'))}`;
            sources.push({ title: `Wikipedia — ${sum.title || h.title}`, url, snippet: sum.extract.slice(0, 200) });
            snippets.push(`[Wikipedia: ${sum.title || h.title}] (${url})\n${sum.extract}`);
          }
        }
      } catch {
        // ignore
      }
    })(),

    // DuckDuckGo Instant Answer
    (async () => {
      try {
        const dr = await fetch(
          `https://api.duckduckgo.com/?q=${encodeURIComponent(cleanQ)}&format=json&no_html=1&skip_disambig=1`,
          { signal: AbortSignal.timeout(4500) }
        );
        if (!dr.ok) return;
        const dd = await dr.json();
        if (dd?.AbstractText) {
          const url = dd.AbstractURL || 'https://duckduckgo.com/';
          sources.push({ title: dd.Heading || dd.AbstractSource || 'Instant Answer', url, snippet: dd.AbstractText.slice(0, 200) });
          snippets.push(`[Reference: ${dd.Heading || cleanQ}] (${url})\n${dd.AbstractText}`);
        }
      } catch {
        // ignore
      }
    })(),
  ];

  // Optional same-origin news check when query looks location/news oriented
  if (origin && /\b(news|latest|today|recent|alert|weather|update|incident)\b/i.test(query)) {
    tasks.push(
      (async () => {
        try {
          const nr = await fetch(`${origin}/api/news?location=${encodeURIComponent(cleanQ)}&timeframe=7d`, {
            signal: AbortSignal.timeout(5000),
          });
          if (!nr.ok) return;
          const nd = await nr.json();
          for (const ev of (nd?.recent_events || []).slice(0, 3)) {
            if (ev?.title) {
              sources.push({ title: `${ev.publisher || 'News'}: ${ev.title}`, url: ev.url || '', snippet: ev.pub_date || '' });
              snippets.push(`[Recent News: ${ev.title} (${ev.publisher}, ${ev.pub_date})] (${ev.url || ''})`);
            }
          }
        } catch {
          // ignore
        }
      })()
    );
  }

  await Promise.all(tasks);
  return {
    sources: sources.filter((s, idx, arr) => s.title && arr.findIndex((x) => x.url === s.url && x.title === s.title) === idx).slice(0, 6),
    context: snippets.join('\n\n').slice(0, 5000),
  };
}

function sanitizeError(err) {
  return String(err?.message || err || '')
    .replace(/key=[^&\s"'}\]]+/gi, 'key=REDACTED')
    .replace(/AIza[0-9A-Za-z_-]{15,}/g, 'REDACTED')
    .replace(/sk-[0-9A-Za-z_-]{15,}/g, 'REDACTED')
    .slice(0, 220);
}

const GEMINI_MODELS = [
  'gemini-3.5-flash-lite',
  'gemini-3.5-flash',
  'gemini-3.0-flash',
  'gemini-flash-latest',
  'gemini-2.5-flash-lite',
  'gemini-2.5-flash',
];

async function discoverGeminiFlashModels(apiKey) {
  try {
    const r = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(apiKey)}`,
      { signal: AbortSignal.timeout(8000) }
    );
    if (!r.ok) return [];
    const d = await r.json();
    const list = (d?.models || [])
      .filter((m) => Array.isArray(m.supportedGenerationMethods) && m.supportedGenerationMethods.includes('generateContent'))
      .map((m) => String(m.name || '').replace(/^models\//, ''))
      .filter((n) => n && /gemini/i.test(n) && !/embedding|tts|imagen|veo|audio|live|robotics/i.test(n));
    // Prefer flash / flash-lite models first
    list.sort((a, b) => {
      const score = (n) => (/flash-lite/i.test(n) ? 0 : /flash/i.test(n) ? 1 : 2);
      return score(a) - score(b);
    });
    return list.slice(0, 6);
  } catch {
    return [];
  }
}

async function callGemini(apiKey, systemPrompt, messages) {
  const contents = messages.slice(-16).map((m) => ({
    role: m.role === 'assistant' ? 'model' : 'user',
    parts: [{ text: String(m.content || '') }],
  }));

  const tryModels = async (modelList) => {
    const errs = [];
    for (const modelName of modelList) {
      try {
        const res = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/${modelName}:generateContent?key=${encodeURIComponent(apiKey)}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              systemInstruction: { parts: [{ text: systemPrompt }] },
              contents,
              generationConfig: {
                temperature: 0.7,
                topP: 0.92,
                maxOutputTokens: 2048,
              },
            }),
            signal: AbortSignal.timeout(25000),
          }
        );

        if (!res.ok) {
          const errText = await res.text().catch(() => '');
          const msg = sanitizeError(`${modelName} HTTP ${res.status}: ${errText.slice(0, 180)}`);
          errs.push(msg);
          if (res.status === 401 || (res.status === 400 && /API_KEY_INVALID|invalid api key/i.test(errText))) {
            return { result: null, errors: errs, fatal: true };
          }
          continue;
        }

        const data = await res.json();
        const text = data?.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('').trim();
        if (!text) {
          errs.push(`${modelName}: empty response`);
          continue;
        }
        return { result: { text, model: `Zen AI · ${modelName}`, provider: 'gemini' }, errors: errs, fatal: false };
      } catch (e) {
        errs.push(sanitizeError(e));
        if (/API_KEY_INVALID|invalid api key|HTTP 401/i.test(String(e?.message || ''))) {
          return { result: null, errors: errs, fatal: true };
        }
      }
    }
    return { result: null, errors: errs, fatal: false };
  };

  // First try preferred modern models
  const firstPass = await tryModels(GEMINI_MODELS);
  if (firstPass.result) return firstPass.result;
  if (firstPass.fatal) throw new Error(firstPass.errors.join(' | ').slice(0, 260));

  // Auto-discover available models for this API key (future-proof against deprecations)
  const discovered = (await discoverGeminiFlashModels(apiKey)).filter((n) => !GEMINI_MODELS.includes(n));
  if (discovered.length > 0) {
    const secondPass = await tryModels(discovered);
    if (secondPass.result) return secondPass.result;
    firstPass.errors.push(...secondPass.errors);
  }

  throw new Error(firstPass.errors.join(' | ').slice(0, 320) || 'Gemini call failed.');
}

async function callOpenAI(apiKey, systemPrompt, messages) {
  const formatted = [
    { role: 'system', content: systemPrompt },
    ...messages.slice(-16).map((m) => ({
      role: m.role === 'assistant' ? 'assistant' : 'user',
      content: String(m.content || ''),
    })),
  ];

  const res = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model: 'gpt-4o-mini',
      messages: formatted,
      temperature: 0.7,
      max_tokens: 2048,
    }),
    signal: AbortSignal.timeout(40000),
  });

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`OpenAI HTTP ${res.status}: ${errText.slice(0, 180)}`);
  }

  const data = await res.json();
  const text = data?.choices?.[0]?.message?.content?.trim();
  if (!text) throw new Error('Empty response from OpenAI API.');
  return { text, model: 'Zen AI · GPT-4o-mini', provider: 'openai' };
}

function buildOpenDataReply(lastUserMessage, grounding, language) {
  const localReply = getLocalConversationalReply(lastUserMessage, language);
  if (localReply) {
    return localReply;
  }

  const { sources, context } = grounding;
  if (context && sources.length > 0) {
    const bullets = sources
      .map((s) => `- **${s.title}**${s.url ? ` — [Open Source](${s.url})` : ''}\n  ${s.snippet ? s.snippet.trim() : ''}`)
      .join('\n\n');
    const langNote =
      language && language !== 'English'
        ? `\n\n> *Tip: Live Open-Data Mode currently returns English source extracts. Connect a language model key in Developer Console for full ${language} answers.*`
        : '';
    return `Here is what I found for **"${lastUserMessage.slice(0, 90)}"**:\n\n${bullets}${langNote}`;
  }

  return (
    `I'm currently in **Open-Data Mode**, so I couldn't generate a direct answer for **"${lastUserMessage.slice(0, 90)}"**.\n\n` +
    `Try asking about:\n` +
    `- A **topic or concept** (e.g., *"Photosynthesis"*, *"Retrieval-Augmented Generation"*)\n` +
    `- A **city, town, or district** (e.g., *"Musiri"*, *"Chennai"*)\n` +
    `- A **recent news update** (e.g., *"Latest news about Coimbatore"*)\n` +
    `- A **calculation** (e.g., \`24 * 36\`)`
  );
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');

  if (req.method === 'GET') {
    const geminiKey = (process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || '').trim();
    const openaiKey = (process.env.OPENAI_API_KEY || '').trim();
    return res.status(200).json({
      success: true,
      name: 'Zen AI',
      llm_configured: Boolean(geminiKey || openaiKey),
      active_engine: geminiKey ? 'Zen AI · Gemini 3.5 Flash' : openaiKey ? 'Zen AI · GPT-4o-mini' : 'Zen AI · Open-Data Mode',
      providers: {
        gemini: Boolean(geminiKey),
        openai: Boolean(openaiKey),
        open_data_rag: true,
      },
    });
  }

  if (req.method !== 'POST') {
    return res.status(405).json({ success: false, error: 'Method not allowed' });
  }

  const body = req.body || {};
  const messages = Array.isArray(body.messages)
    ? body.messages.filter((m) => m && (m.role === 'user' || m.role === 'assistant') && String(m.content || '').trim())
    : [];

  if (messages.length === 0) {
    return res.status(400).json({ success: false, error: 'Please send at least one message.' });
  }

  const lastUserMessage = String([...messages].reverse().find((m) => m.role === 'user')?.content || '').trim();
  if (!lastUserMessage) {
    return res.status(400).json({ success: false, error: 'User message cannot be empty.' });
  }

  const mode = ['fast', 'research', 'location'].includes(body.mode) ? body.mode : 'fast';
  const language = String(body.language || 'English');
  const webSearch = body.webSearch !== false && (mode === 'research' || mode === 'location' || body.webSearch === true);
  const userLocation = body.userLocation || null;

  const geminiKey = (process.env.GEMINI_API_KEY || process.env.GOOGLE_API_KEY || '').trim();
  const openaiKey = (process.env.OPENAI_API_KEY || '').trim();
  const origin = req.headers.host ? `${req.headers['x-forwarded-proto'] || 'https'}://${req.headers.host}` : '';

  let grounding = { sources: [], context: '' };
  const localConversational = !geminiKey && !openaiKey ? getLocalConversationalReply(lastUserMessage, language) : null;
  if (!localConversational && (webSearch || (!geminiKey && !openaiKey))) {
    grounding = await fetchOpenDataGrounding(
      mode === 'location' && userLocation?.name ? `${lastUserMessage} ${userLocation.name}` : lastUserMessage,
      origin
    );
  }

  const systemPrompt = buildSystemPrompt({
    mode,
    language,
    userLocation,
    groundingText: grounding.context,
  });

  // 1. Try local Gemini key on Vercel
  let providerError = '';
  if (geminiKey) {
    try {
      const result = await callGemini(geminiKey, systemPrompt, messages);
      return res.status(200).json({
        success: true,
        reply: result.text,
        model: result.model,
        provider: result.provider,
        sources: grounding.sources,
      });
    } catch (e) {
      providerError = sanitizeError(e);
    }
  }

  // 2. Try OpenAI key on Vercel
  if (openaiKey) {
    try {
      const result = await callOpenAI(openaiKey, systemPrompt, messages);
      return res.status(200).json({
        success: true,
        reply: result.text,
        model: result.model,
        provider: result.provider,
        sources: grounding.sources,
      });
    } catch (e) {
      providerError = providerError || sanitizeError(e);
    }
  }

  // 3. Try Render FastAPI backend proxy (if it has GEMINI_API_KEY / OPENAI_API_KEY configured)
  try {
    const backendBase = getBackendBase();
    const br = await fetch(`${backendBase}/zen-ai/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ messages: messages.slice(-16), mode, language, web_search: webSearch, user_location: userLocation }),
      signal: AbortSignal.timeout(25000),
    });
    if (br.ok) {
      const bdata = await br.json();
      if (bdata?.success && bdata?.reply && (bdata.provider === 'gemini' || bdata.provider === 'openai')) {
        return res.status(200).json({
          success: true,
          reply: bdata.reply,
          model: bdata.model || 'Zen AI',
          provider: bdata.provider,
          sources: Array.isArray(bdata.sources) && bdata.sources.length > 0 ? bdata.sources : grounding.sources,
        });
      }
    }
  } catch {
    // Fall through to Open-Data grounded response
  }

  // 4. Honest Open-Data & Conversational Fallback
  return res.status(200).json({
    success: true,
    reply: buildOpenDataReply(lastUserMessage, grounding, language),
    model: 'Zen AI · Open-Data Mode',
    provider: 'open-data',
    sources: localConversational ? [] : grounding.sources,
    ...(providerError ? { provider_error: providerError } : {}),
  });
}
