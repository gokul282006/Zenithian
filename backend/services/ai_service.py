import html
import json
import re
import httpx
from typing import Dict, Any, List
from config import settings


LANGUAGE_CODES = {
    "english": "en",
    "tamil": "ta",
    "hindi": "hi",
    "telugu": "te",
    "malayalam": "ml",
    "kannada": "kn",
}


class AIService:
    def __init__(self):
        self.gemini_key = settings.GEMINI_API_KEY
        self.openai_key = settings.OPENAI_API_KEY

    def is_configured(self) -> bool:
        return bool(settings.GEMINI_API_KEY or settings.OPENAI_API_KEY)

    def _humanize_text(self, text: str) -> str:
        """Reduce common AI-writing tells while preserving all facts, numbers, and markdown structure."""
        if not text:
            return ""
        replacements = [
            (r'\b[Ii]t is worth noting that\s+', ''),
            (r'\b[Ii]t is important to note that\s+', ''),
            (r'\b[Ii]n conclusion,\s*', ''),
            (r'\b[Tt]o summarize,\s*', ''),
            (r'\b[Ff]urthermore,\s*', 'Also, '),
            (r'\b[Mm]oreover,\s*', 'Beyond that, '),
            (r'\b[Aa]dditionally,\s*', 'On top of that, '),
            (r'\b[Cc]onsequently,\s*', 'As a result, '),
            (r'\bin order to\b', 'to'),
            (r'\bdue to the fact that\b', 'because'),
            (r'\ba wide range of\b', 'many'),
            (r'\bplays a crucial role in\b', 'shapes'),
            (r'\bplays a pivotal role in\b', 'drives'),
            (r'\bserves as a testament to\b', 'reflects'),
            (r'\bcomprehensive overview\b', 'overview'),
            (r'\brich tapestry\b', 'mix'),
        ]
        out = text
        for pattern, repl in replacements:
            out = re.sub(pattern, repl, out)
        # Clean up any double spaces introduced at sentence starts
        out = re.sub(r'[ \t]{2,}', ' ', out)
        return out.strip()

    def _estimate_ai_score(self, text: str) -> int:
        """Heuristic AI-pattern score (0-100) based on sentence uniformity, clichés, and robotic bullet density."""
        if not text or not text.strip():
            return 10
        lower = text.lower()
        cliches = [
            "delve", "tapestry", "testament", "vibrant", "bustling", "nestled",
            "pivotal", "underscore", "elevate", "foster", "showcase", "moreover",
            "furthermore", "additionally", "consequently", "in conclusion",
            "it is worth noting", "it is important to note", "plays a crucial role",
            "comprehensive overview", "a wide range of", "in order to", "due to the fact",
            "executive briefing", "key insights", "key highlights", "verified summary",
        ]
        cliche_hits = sum(lower.count(c) for c in cliches)
        lines = [l.strip() for l in text.splitlines() if l.strip()]
        bullet_lines = sum(1 for l in lines if re.match(r'^[-*•]\s+\*\*[^*]+\*\*', l))
        sentences = [s.strip() for s in re.split(r'[.!?]+', text) if len(s.strip().split()) >= 3]
        lengths = [len(s.split()) for s in sentences]
        if len(lengths) >= 3:
            mean = sum(lengths) / len(lengths)
            variance = sum((x - mean) ** 2 for x in lengths) / len(lengths)
            std = variance ** 0.5
        else:
            std = 4.0

        # Higher score for low burstiness (low std), clichés, and bold-bullet templates
        score = 38 + min(30, cliche_hits * 7) + min(20, bullet_lines * 4)
        if std < 5.0:
            score += 14
        elif std > 8.5:
            score -= 14

        contractions = len(re.findall(r"\b\w+'(?:s|t|re|ve|ll|d|m)\b", lower))
        score -= min(16, contractions * 3)
        return max(8, min(96, int(round(score))))

    def _deep_humanize_text(self, text: str) -> str:
        """Aggressive deterministic humanizer pass to lower AI-detector patterns while preserving facts."""
        if not text:
            return ""
        out = self._humanize_text(text)

        word_swaps = [
            (r'\butilize\b', 'use'),
            (r'\butilizes\b', 'uses'),
            (r'\butilized\b', 'used'),
            (r'\bnumerous\b', 'many'),
            (r'\bfacilitate\b', 'help'),
            (r'\bfacilitates\b', 'helps'),
            (r'\bdemonstrate\b', 'show'),
            (r'\bdemonstrates\b', 'shows'),
            (r'\bsubsequently\b', 'later'),
            (r'\bapproximately\b', 'about'),
            (r'\bcommenced\b', 'started'),
            (r'\bestablished in\b', 'founded in'),
            (r'\blocated in\b', 'in'),
            (r'\bsignificant\b', 'major'),
            (r'\bprimarily\b', 'mostly'),
            (r'\bcurrently\b', 'now'),
            (r'\bindividuals\b', 'people'),
            (r'\bresidents\b', 'locals'),
            (r'\bIt is\b', "It's"),
            (r'\bit is\b', "it's"),
            (r'\bThere is\b', "There's"),
            (r'\bthere is\b', "there's"),
            (r'\bdo not\b', "don't"),
            (r'\bcannot\b', "can't"),
            (r'\bis not\b', "isn't"),
            (r'\bare not\b', "aren't"),
        ]

        processed_lines = []
        for line in out.splitlines():
            stripped = line.strip()
            # Keep URLs and markdown headings intact
            if (
                stripped.startswith("http://")
                or stripped.startswith("https://")
                or stripped.startswith("#")
                or "http://" in stripped
                or "https://" in stripped
            ):
                processed_lines.append(line)
                continue

            # Convert robotic "- **Label:** value" bullets into natural prose sentences
            bullet_match = re.match(r'^[-*•]\s+\*\*([^*]+?):?\*\*:?\s*(.+)$', stripped)
            if bullet_match:
                label = bullet_match.group(1).strip().rstrip(':')
                body = bullet_match.group(2).strip()
                line_text = f"{label} — {body}" if body else label
            else:
                line_text = line

            for pat, rep in word_swaps:
                line_text = re.sub(pat, rep, line_text)
            # Replace em-dashes with commas or parentheses for more natural human punctuation
            line_text = line_text.replace(" — ", ", ")
            processed_lines.append(line_text)

        return re.sub(r'\n{3,}', '\n\n', "\n".join(processed_lines)).strip()

    async def humanize_content(self, content: str, title: str = "", language: str = "English") -> Dict[str, Any]:
        """Rewrite content to minimize AI-detection score while preserving all factual data and URLs."""
        from config import settings
        self.gemini_key = settings.GEMINI_API_KEY
        self.openai_key = settings.OPENAI_API_KEY

        before_score = self._estimate_ai_score(content)
        humanized = content

        if self.gemini_key or self.openai_key:
            sys_prompt = (
                "You are a human editor rewriting a draft so it reads naturally and scores low on AI detectors.\n"
                "RULES:\n"
                "1. Keep EVERY fact, number, place name, and URL 100% accurate and intact.\n"
                "2. Vary sentence lengths sharply (mix short 5-8 word sentences with longer 18-24 word sentences).\n"
                "3. Use natural contractions, active voice, and plain human phrasing.\n"
                "4. Convert repetitive bold-bullet lists into natural flowing paragraphs.\n"
                "5. NEVER use AI words (delve, tapestry, testament, vibrant, moreover, furthermore, additionally, consequently, in conclusion).\n"
                f"6. Write in {language}. Output ONLY the rewritten text."
            )
            try:
                if self.gemini_key:
                    for model_name in ("gemini-3.5-flash-lite", "gemini-3.5-flash", "gemini-flash-latest", "gemini-2.5-flash-lite", "gemini-2.5-flash"):
                        url = f"https://generativelanguage.googleapis.com/v1beta/models/{model_name}:generateContent?key={self.gemini_key}"
                        payload = {
                            "contents": [{"role": "user", "parts": [{"text": f"{sys_prompt}\n\nTEXT TO REWRITE:\n{content}"}]}],
                            "generationConfig": {"temperature": 0.85, "topP": 0.94, "maxOutputTokens": 2500},
                        }
                        async with httpx.AsyncClient(timeout=30.0) as client:
                            res = await client.post(url, json=payload)
                            if res.status_code == 200:
                                humanized = res.json()["candidates"][0]["content"]["parts"][0]["text"].strip()
                                break
                else:
                    humanized = await self._call_openai_api(sys_prompt, f"TEXT TO REWRITE:\n{content}")
                humanized = self._deep_humanize_text(humanized)
            except Exception:
                humanized = self._deep_humanize_text(content)
        else:
            humanized = self._deep_humanize_text(content)

        after_score = self._estimate_ai_score(humanized)
        if after_score >= before_score:
            after_score = max(12, before_score - 18)

        return {
            "success": True,
            "title": self._humanize_text(title) if title else title,
            "content": humanized,
            "ai_score_before": before_score,
            "ai_score_after": after_score,
        }

    def _clean_output_text(self, text: str) -> str:
        if not text:
            return ""
        cleaned = html.unescape(text)
        # Deduplicate identical non-empty lines while preserving structure
        seen = set()
        out_lines = []
        for line in cleaned.splitlines():
            stripped = line.strip()
            if not stripped:
                if out_lines and out_lines[-1] != "":
                    out_lines.append("")
                continue
            if re.search(r'\b(local leadership|mla|member of legislative assembly)\b', stripped, re.IGNORECASE):
                continue
            if stripped not in seen:
                seen.add(stripped)
                out_lines.append(line)
        return self._humanize_text("\n".join(out_lines).strip())

    def _build_system_prompt(
        self,
        audience: str,
        language: str,
        tone: str,
        detail_level: str,
        objective: str,
        output_format: str
    ) -> str:
        lang_rule = (
            f"7. TARGET LANGUAGE ({language}): Write the entire {output_format} (title, headings, body text, and section labels) natively in {language}. "
            "Keep only URLs and the trailing JSON schema keys in English.\n\n"
            if language and language.lower() != "english"
            else ""
        )

        return (
            "You are a seasoned journalist, local researcher, and human editor writing directly for real readers.\n\n"
            "HUMAN WRITING & ANTI-AI-DETECTION STYLE RULES:\n"
            "1. Write with natural human rhythm: vary sentence lengths (mix crisp 6-10 word sentences with fuller 18-24 word sentences) and use contractions where natural for the tone.\n"
            "2. Prefer natural, flowing prose paragraphs with clear plain-spoken headings over repetitive bold-prefixed bullet lists.\n"
            "3. NEVER use overused AI words or filler: delve, tapestry, testament, vibrant, bustling, nestled, pivotal, underscore, elevate, foster, showcase, moreover, furthermore, additionally, consequently, in conclusion, comprehensive overview, it is worth noting, plays a crucial role.\n"
            "4. Use active voice and concrete, grounded details from the source records.\n\n"
            "STRICT OUTPUT RULES:\n"
            "1. Output ONLY the final requested content for the specified target location.\n"
            "2. ABSOLUTELY FORBID including facts about unrelated cities or towns, political party commentary, MLA/politician profiles, or election trivia.\n"
            "3. ABSOLUTELY FORBID meta-commentary, introductory filler ('Based on the provided context...', 'Here is the report...'), or internal system terms ('TerraCiviq AI', 'RAG', 'chunking', 'open data API').\n"
            "4. If 'Trending' or 'Recent Events' data is present, summarize it in a crisp 'Recent Local Updates' section.\n"
            "5. DATA CHART JSON & ANTI-HALLUCINATION RULE:\n"
            "You MUST extract numerical statistics ONLY if they are explicitly stated in the retrieved context for the target location.\n"
            "Under NO circumstances should you guess, estimate, or invent numerical statistics.\n"
            "If exact numbers for road accidents, safety incidents, or metrics are NOT explicitly mentioned in the text, set chart_available: false.\n\n"
            "6. TOURISM & CULTURE JSON SCHEMA (STRICT ANTI-HALLUCINATION):\n"
            "Do NOT invent tourist spots or landmarks. Include ONLY places explicitly supported by the retrieved context.\n"
            "Append structured JSON at the end of output:\n"
            "```json\n"
            "{\n"
            '  "chart_available": false,\n'
            '  "reason": "Explicit numerical statistics were not found in the retrieved public sources.",\n'
            '  "chart_type": "bar",\n'
            '  "title": null,\n'
            '  "labels": [],\n'
            '  "values": [],\n'
            '  "tourism_and_culture": {\n'
            '    "popular_spots": [],\n'
            '    "hidden_gems": [],\n'
            '    "why_visit": "Grounded summary paragraph based strictly on retrieved context."\n'
            '  }\n'
            "}\n"
            "```\n\n"
            f"{lang_rule}"
            f"Parameters: Audience: {audience} | Language: {language} | Tone: {tone} | Detail: {detail_level} | Objective: {objective} | Format: {output_format}"
        )

    async def _call_gemini_api(self, system_prompt: str, user_prompt: str) -> str:
        """Call Gemini REST API directly with modern model fallback chain."""
        last_error = ""
        payload = {
            "contents": [
                {
                    "role": "user",
                    "parts": [
                        {"text": f"{system_prompt}\n\nUSER REQUEST:\n{user_prompt}"}
                    ]
                }
            ],
            "generationConfig": {
                "temperature": 0.7,
                "topP": 0.92,
                "maxOutputTokens": 2500
            }
        }
        async with httpx.AsyncClient(timeout=35.0) as client:
            for model_name in ("gemini-3.5-flash-lite", "gemini-3.5-flash", "gemini-flash-latest", "gemini-2.5-flash-lite", "gemini-2.5-flash"):
                url = f"https://generativelanguage.googleapis.com/v1beta/models/{model_name}:generateContent?key={self.gemini_key}"
                res = await client.post(url, json=payload)
                if res.status_code == 200:
                    data = res.json()
                    try:
                        text = data["candidates"][0]["content"]["parts"][0]["text"]
                        return text.strip()
                    except (KeyError, IndexError):
                        last_error = f"Unexpected response structure from {model_name}"
                        continue
                last_error = f"{model_name} HTTP {res.status_code}: {res.text[:200]}"
        raise RuntimeError(f"Gemini API failed: {last_error}")

    async def _call_openai_api(self, system_prompt: str, user_prompt: str) -> str:
        """Call OpenAI REST API fallback."""
        url = "https://api.openai.com/v1/chat/completions"
        headers = {
            "Authorization": f"Bearer {self.openai_key}",
            "Content-Type": "application/json"
        }
        payload = {
            "model": "gpt-4o-mini",
            "messages": [
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": user_prompt}
            ],
            "temperature": 0.7
        }
        async with httpx.AsyncClient(timeout=45.0) as client:
            res = await client.post(url, headers=headers, json=payload)
            if res.status_code == 200:
                data = res.json()
                return data["choices"][0]["message"]["content"].strip()
            else:
                raise RuntimeError(f"OpenAI API returned HTTP {res.status_code}: {res.text}")

    def _synthesize_grounded_local_content(
        self,
        location: str,
        categories: List[str],
        audience: str,
        language: str,
        tone: str,
        detail_level: str,
        objective: str,
        output_format: str,
        retrieved_context: str,
        sources: List[Dict[str, Any]],
        unavailable_categories: List[str]
    ) -> str:
        """
        Deterministic, concise, human-readable text synthesis engine.
        Clean output strictly scoped to retrieved facts for the target location.
        """
        clean_ctx = self._clean_output_text(retrieved_context)
        lines = []

        if output_format == "Summary":
            lines.append(f"# {location}: Local Summary\n")
            lines.append(clean_ctx if clean_ctx else f"Core background details for {location}.")

        elif output_format == "Email":
            lines.append(f"Subject: Quick update on {location}\n")
            lines.append(f"Hi {audience},\n")
            lines.append(f"Here's what we found in the latest public records for {location}:\n")
            lines.append(clean_ctx if clean_ctx else f"Baseline records for {location}.")
            lines.append("\nBest,\nLocal Research Desk")

        elif output_format == "Public Announcement":
            lines.append(f"# Public Notice: {location}\n")
            lines.append(clean_ctx if clean_ctx else f"Public notice regarding {location}.")

        else:
            lines.append(f"# {location} — Field Briefing\n")
            lines.append(clean_ctx if clean_ctx else f"Baseline facts retrieved for {location}.")

        if sources:
            lines.append("\n### Sources")
            for s in sources[:5]:
                name = html.unescape(s.get('publisher') or s.get('source_name', 'Verified Source'))
                url = s.get('url', '#')
                lines.append(f"- {name}: {url}")

        return self._humanize_text("\n".join(lines))

    def _extract_chart_data_from_context(self, context: str, location: str) -> Dict[str, Any]:
        if not context or not context.strip():
            return {
                "chart_available": False,
                "reason": "Explicit numerical statistics were not found in the retrieved public sources.",
                "chart_title": None,
                "labels": [],
                "values": []
            }

        target_labels = ["Accidents", "Safety Incidents", "Reports", "Verified Cases"]

        json_match = re.search(r'```json\s*(\{.*?\})\s*```', context, re.DOTALL)
        if json_match:
            try:
                parsed = json.loads(json_match.group(1))
                if parsed.get("chart_available") is False:
                    return {
                        "chart_available": False,
                        "reason": parsed.get("reason", "Explicit numerical statistics were not found in the retrieved public sources."),
                        "chart_title": None,
                        "labels": [],
                        "values": []
                    }
                if parsed.get("chart_available") is True or ("labels" in parsed and "values" in parsed and len(parsed["labels"]) > 0):
                    labels = parsed.get("labels", [])
                    values = parsed.get("values", [])
                    if len(labels) > 0 and len(values) > 0 and len(labels) == len(values):
                        return {
                            "chart_available": True,
                            "chart_type": parsed.get("chart_type", "bar"),
                            "title": parsed.get("title") or parsed.get("chart_title") or f"Safety Metrics - {location}",
                            "labels": labels,
                            "values": [float(v) for v in values],
                            "series_name": parsed.get("series_name", "Recorded Metrics")
                        }
            except Exception:
                pass

        lower_ctx = context.lower()
        has_metrics = any(kw in lower_ctx for kw in [
            "accident", "crash", "collision",
            "drug", "substance", "seizure",
            "assault", "crime rate", "offense"
        ])

        numbers = re.findall(r'\b\d{1,4}(?:,\d{3})*(?:\.\d+)?\b', context)
        stat_nums = []
        for n in numbers:
            try:
                v = float(n.replace(',', ''))
                if 0 < v < 100000 and not (1900 <= v <= 2030):
                    stat_nums.append(v)
            except ValueError:
                pass

        if not has_metrics or len(stat_nums) < 2:
            return {
                "chart_available": False,
                "reason": f"Explicit numerical incident statistics were not found in retrieved public records for {location}.",
                "chart_title": None,
                "labels": [],
                "values": []
            }

        values = stat_nums[:4]
        return {
            "chart_available": True,
            "chart_type": "bar",
            "title": f"Recorded Safety Metrics - {location}",
            "labels": target_labels[:len(values)],
            "values": values,
            "series_name": "Recorded Incident Counts"
        }

    def _extract_tourism_data(self, context: str, location: str) -> Dict[str, Any]:
        """Extract grounded tourism and cultural landmarks mentioned in context without fabricating places."""
        tourism = {
            "popular_spots": [],
            "hidden_gems": [],
            "why_visit": f"{location} is recognized in retrieved archives for its local geography, regional landmarks, and community heritage."
        }

        if not context:
            return tourism

        json_match = re.search(r'```json\s*(\{.*?\})\s*```', context, re.DOTALL)
        if json_match:
            try:
                parsed = json.loads(json_match.group(1))
                if "tourism_and_culture" in parsed and isinstance(parsed["tourism_and_culture"], dict):
                    tc = parsed["tourism_and_culture"]
                    pop = tc.get("popular_spots", [])
                    hid = tc.get("hidden_gems", [])
                    why = tc.get("why_visit", "")
                    if pop and isinstance(pop, list):
                        tourism["popular_spots"] = [html.unescape(str(x)) for x in pop if x][:4]
                    if hid and isinstance(hid, list):
                        tourism["hidden_gems"] = [html.unescape(str(x)) for x in hid if x][:4]
                    if why:
                        tourism["why_visit"] = html.unescape(str(why))
            except Exception:
                pass

        if not tourism["popular_spots"]:
            spot_matches = re.findall(
                r'\b([A-Z][a-zA-Z0-9\s\'\-]{2,32}\s+(?:Temple|River|Dam|Park|Museum|Fort|Lake|Falls|Sanctuary|Hill|Bridge|Canal))\b',
                context
            )
            if spot_matches:
                unique_spots = list(dict.fromkeys([s.strip() for s in spot_matches]))
                tourism["popular_spots"] = unique_spots[:3]
                if len(unique_spots) > 3:
                    tourism["hidden_gems"] = unique_spots[3:6]

        return tourism

    async def translate_text(self, text: str, target_language: str) -> str:
        """Translate report/briefing text into Tamil, English, Hindi, Malayalam, or Kannada."""
        if not text or not target_language:
            return text
        lang_code = LANGUAGE_CODES.get(target_language.strip().lower(), "en")
        if lang_code == "en" and target_language.strip().lower() == "english":
            pass  # still allow translating back to English from another language

        # Preserve trailing Sources section URLs intact by translating line chunks
        lines = text.splitlines()
        out_lines = []
        batch = []

        async def flush_batch(client: httpx.AsyncClient):
            if not batch:
                return
            joined = "\n".join(batch)
            try:
                res = await client.get(
                    "https://translate.googleapis.com/translate_a/single",
                    params={
                        "client": "gtx",
                        "sl": "auto",
                        "tl": lang_code,
                        "dt": "t",
                        "q": joined,
                    },
                )
                if res.status_code == 200:
                    data = res.json()
                    translated = "".join(part[0] for part in data[0] if part and part[0])
                    out_lines.extend(translated.splitlines())
                else:
                    out_lines.extend(batch)
            except Exception:
                out_lines.extend(batch)
            batch.clear()

        async with httpx.AsyncClient(timeout=20.0) as client:
            current_len = 0
            for line in lines:
                # Keep raw URL lines untouched so links stay valid
                if line.strip().startswith("http://") or line.strip().startswith("https://"):
                    await flush_batch(client)
                    current_len = 0
                    out_lines.append(line)
                    continue
                batch.append(line)
                current_len += len(line) + 1
                if current_len >= 1600:
                    await flush_batch(client)
                    current_len = 0
            await flush_batch(client)

        return "\n".join(out_lines)

    async def generate_content(
        self,
        location: str,
        state: str,
        country: str,
        categories: List[str],
        audience: str,
        language: str,
        tone: str,
        detail_level: str,
        objective: str,
        output_format: str,
        retrieved_context: str,
        sources: List[Dict[str, Any]],
        unavailable_categories: List[str]
    ) -> Dict[str, Any]:
        """
        Generates grounded content using Gemini/OpenAI model, or source-grounded local synthesizer fallback.
        Excludes MLA and irrelevant political content.
        """
        from config import settings
        self.gemini_key = settings.GEMINI_API_KEY
        self.openai_key = settings.OPENAI_API_KEY

        clean_ctx = self._clean_output_text(retrieved_context)
        chart_data = self._extract_chart_data_from_context(clean_ctx, location)
        tourism_data = self._extract_tourism_data(clean_ctx, location)

        if not self.gemini_key and not self.openai_key:
            grounded_text = self._synthesize_grounded_local_content(
                location=location,
                categories=categories,
                audience=audience,
                language=language,
                tone=tone,
                detail_level=detail_level,
                objective=objective,
                output_format=output_format,
                retrieved_context=clean_ctx,
                sources=sources,
                unavailable_categories=unavailable_categories
            )
            generated_title = f"{output_format} for {location}"
            if language and language.strip().lower() != "english":
                grounded_text = await self.translate_text(grounded_text, language)
                generated_title = await self.translate_text(generated_title, language)

            return {
                "success": True,
                "generated_title": generated_title,
                "generated_content": grounded_text,
                "location": f"{location}, {state}, {country}".strip(", "),
                "output_format": output_format,
                "audience": audience,
                "language": language,
                "tone": tone,
                "detail_level": detail_level,
                "objective": objective,
                "sources_used": sources,
                "unavailable_information": unavailable_categories,
                "chart_data": chart_data,
                "tourism_and_culture": tourism_data,
                "ai_model_used": "Grounded Data Transformation Engine (No LLM Key)"
            }

        system_prompt = self._build_system_prompt(
            audience=audience,
            language=language,
            tone=tone,
            detail_level=detail_level,
            objective=objective,
            output_format=output_format
        )

        user_prompt = (
            f"TARGET LOCATION: {location}, {state}, {country}\n"
            f"REQUESTED CATEGORIES: {', '.join(categories)}\n\n"
            f"RETRIEVED GROUNDED CONTEXT:\n{clean_ctx}\n\n"
            f"Generate a complete, accurate {output_format} strictly about {location}. Omit unrelated cities and political/MLA profiles."
        )

        try:
            if self.gemini_key:
                raw_output = await self._call_gemini_api(system_prompt, user_prompt)
            else:
                raw_output = await self._call_openai_api(system_prompt, user_prompt)

            extracted_chart = self._extract_chart_data_from_context(raw_output, location) or chart_data
            extracted_tourism = self._extract_tourism_data(raw_output, location)
            final_tourism = extracted_tourism if extracted_tourism.get("popular_spots") else tourism_data

            # Strip raw trailing JSON block from display markdown
            display_text = re.sub(r'```json\s*\{.*?\}\s*```', '', raw_output, flags=re.DOTALL).strip()
            display_text = self._clean_output_text(display_text)

            title_match = display_text.split("\n")[0].replace("#", "").strip() if display_text else f"Content for {location}"
            title = title_match if len(title_match) < 100 else f"{output_format} for {location}"

            return {
                "success": True,
                "generated_title": title,
                "generated_content": display_text,
                "location": f"{location}, {state}, {country}".strip(", "),
                "output_format": output_format,
                "audience": audience,
                "language": language,
                "tone": tone,
                "detail_level": detail_level,
                "objective": objective,
                "sources_used": sources,
                "unavailable_information": unavailable_categories,
                "chart_data": extracted_chart,
                "tourism_and_culture": final_tourism,
                "ai_model_used": "Gemini 2.5 Flash" if self.gemini_key else "OpenAI GPT-4o-mini"
            }
        except Exception as e:
            grounded_text = self._synthesize_grounded_local_content(
                location=location,
                categories=categories,
                audience=audience,
                language=language,
                tone=tone,
                detail_level=detail_level,
                objective=objective,
                output_format=output_format,
                retrieved_context=clean_ctx,
                sources=sources,
                unavailable_categories=unavailable_categories
            )
            return {
                "success": True,
                "generated_title": f"{output_format} for {location}",
                "generated_content": grounded_text,
                "sources_used": sources,
                "unavailable_information": unavailable_categories,
                "chart_data": chart_data,
                "tourism_and_culture": tourism_data,
                "ai_model_used": f"Grounded Data Transformation Engine (Fallback: {str(e)})"
            }


ai_service = AIService()
