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
    'You are Zen AI, the flagship conversational AI assistant built into the Zenithian platform.',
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
  const cleanQ = extractSearchQuery(query) || String(query || '').trim().slice(0, 80);
  if (!cleanQ) return { sources, context: '' };

  const tasks = [
    // Wikipedia search + summary
    (async () => {
      try {
        const sr = await fetch(
          `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(cleanQ)}&srlimit=2&format=json`,
          { headers: { 'User-Agent': 'ZenAI/1.0 (Zenithian Platform)' }, signal: AbortSignal.timeout(5000) }
        );
        if (!sr.ok) return;
        const sd = await sr.json();
        const hits = sd?.query?.search || [];
        for (const h of hits.slice(0, 2)) {
          const sumRes = await fetch(
            `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(h.title.replace(/ /g, '_'))}`,
            { headers: { 'User-Agent': 'ZenAI/1.0 (Zenithian Platform)' }, signal: AbortSignal.timeout(5000) }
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

async function callGemini(apiKey, systemPrompt, messages) {
  const contents = messages.slice(-16).map((m) => ({
    role: m.role === 'assistant' ? 'model' : 'user',
    parts: [{ text: String(m.content || '') }],
  }));

  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`,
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
      signal: AbortSignal.timeout(40000),
    }
  );

  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new Error(`Gemini HTTP ${res.status}: ${errText.slice(0, 180)}`);
  }

  const data = await res.json();
  const text = data?.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('').trim();
  if (!text) throw new Error('Empty response from Gemini API.');
  return { text, model: 'Zen AI · Gemini 2.5 Flash', provider: 'gemini' };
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
  const { sources, context } = grounding;
  const qLower = lastUserMessage.toLowerCase();

  if (/^(hi|hello|hey|good morning|good afternoon|good evening|vanakkam|namaste)\b/.test(qLower.trim())) {
    return (
      `Hello! I'm **Zen AI**, your assistant inside Zenithian.\n\n` +
      `Right now I'm running in **Open-Data Mode** (add \`GEMINI_API_KEY\` or \`OPENAI_API_KEY\` in your server environment to unlock full ChatGPT/Gemini-class reasoning, coding, and multilingual generation).\n\n` +
      `You can ask me right now to:\n` +
      `- Look up **facts, history, and profiles** from Wikipedia & Wikidata\n` +
      `- Check **cities, towns, and districts** with live open records\n` +
      `- Pull **recent regional news** with source links`
    );
  }

  if (context && sources.length > 0) {
    const bullets = sources
      .map((s) => `- **${s.title}**${s.url ? ` — [Open Source](${s.url})` : ''}\n  ${s.snippet ? s.snippet.trim() : ''}`)
      .join('\n\n');
    const langNote =
      language && language !== 'English'
        ? `\n\n> *Note: Live Open-Data Mode currently returns English source extracts. Configure \`GEMINI_API_KEY\` or \`OPENAI_API_KEY\` for full ${language} responses.*`
        : '';
    return (
      `Here is what I retrieved from verified live sources for **"${lastUserMessage.slice(0, 90)}"**:\n\n` +
      `${bullets}${langNote}\n\n` +
      `> *Running in **Zen AI Open-Data Mode**. Set \`GEMINI_API_KEY\` or \`OPENAI_API_KEY\` on your Vercel/Render backend to enable full generative chat, coding, and deep reasoning.*`
    );
  }

  return (
    `I couldn't find direct open-data extracts matching **"${lastUserMessage.slice(0, 90)}"**.\n\n` +
    `- Try asking about a **specific topic, person, concept, or place** (e.g., *"Musiri"*, *"Artificial Intelligence"*, *"Photosynthesis"*).\n` +
    `- To enable full ChatGPT/Gemini-class general chat, coding, math, and ${language} answers, configure **` +
    `\`GEMINI_API_KEY\`** or **\`OPENAI_API_KEY\`** in your deployment environment variables.`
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
      active_engine: geminiKey ? 'Zen AI · Gemini 2.5 Flash' : openaiKey ? 'Zen AI · GPT-4o-mini' : 'Zen AI · Open-Data Mode',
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
  if (webSearch || (!geminiKey && !openaiKey)) {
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
    } catch {
      // Fall through to OpenAI or backend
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
    } catch {
      // Fall through to Render backend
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
      if (bdata?.success && bdata?.reply) {
        return res.status(200).json({
          success: true,
          reply: bdata.reply,
          model: bdata.model || 'Zen AI',
          provider: bdata.provider || 'backend',
          sources: Array.isArray(bdata.sources) && bdata.sources.length > 0 ? bdata.sources : grounding.sources,
        });
      }
    }
  } catch {
    // Fall through to Open-Data grounded response
  }

  // 4. Honest Open-Data Research Fallback
  return res.status(200).json({
    success: true,
    reply: buildOpenDataReply(lastUserMessage, grounding, language),
    model: 'Zen AI · Open-Data Mode',
    provider: 'open-data',
    sources: grounding.sources,
  });
}
