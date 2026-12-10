import html
import json
import re
import httpx
from typing import Dict, Any, List
from config import settings


class AIService:
    def __init__(self):
        self.gemini_key = settings.GEMINI_API_KEY
        self.openai_key = settings.OPENAI_API_KEY

    def is_configured(self) -> bool:
        return bool(settings.GEMINI_API_KEY or settings.OPENAI_API_KEY)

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
        return "\n".join(out_lines).strip()

    def _build_system_prompt(
        self,
        audience: str,
        language: str,
        tone: str,
        detail_level: str,
        objective: str,
        output_format: str
    ) -> str:
        return (
            "You are an expert communications strategist, data analyst, and human editorial writer.\n\n"
            "STRICT OUTPUT RULES:\n"
            "1. Output ONLY the final requested content for the specified target location. Write naturally like a human expert directly addressing the audience.\n"
            "2. ABSOLUTELY FORBID including facts about unrelated cities or towns, political party commentary, MLA/politician profiles, or election trivia.\n"
            "3. ABSOLUTELY FORBID meta-commentary, introductory filler ('Based on the provided context...', 'Here is the report...'), or internal system terms ('Zenithian', 'RAG', 'chunking', 'open data API').\n"
            "4. Use concise, human-readable formatting: short bullet points, clear headings, and zero fluff.\n"
            "5. If 'Trending' or 'Recent Events' data is present, format it as a crisp 'Live Updates' feed.\n"
            "6. DATA CHART JSON & ANTI-HALLUCINATION RULE:\n"
            "You MUST extract numerical statistics ONLY if they are explicitly stated in the retrieved context for the target location.\n"
            "Under NO circumstances should you guess, estimate, or invent numerical statistics.\n"
            "If exact numbers for road accidents, safety incidents, or metrics are NOT explicitly mentioned in the text, set chart_available: false.\n\n"
            "7. TOURISM & CULTURE JSON SCHEMA (STRICT ANTI-HALLUCINATION):\n"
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
            f"Parameters: Audience: {audience} | Language: {language} | Tone: {tone} | Detail: {detail_level} | Objective: {objective} | Format: {output_format}"
        )

    async def _call_gemini_api(self, system_prompt: str, user_prompt: str) -> str:
        """Call Gemini REST API directly for maximum compatibility."""
        url = f"https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key={self.gemini_key}"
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
                "temperature": 0.2,
                "maxOutputTokens": 2500
            }
        }
        async with httpx.AsyncClient(timeout=45.0) as client:
            res = await client.post(url, json=payload)
            if res.status_code == 200:
                data = res.json()
                try:
                    text = data["candidates"][0]["content"]["parts"][0]["text"]
                    return text.strip()
                except (KeyError, IndexError):
                    raise ValueError(f"Unexpected response structure from Gemini API: {data}")
            else:
                error_detail = res.text
                raise RuntimeError(f"Gemini API returned HTTP {res.status_code}: {error_detail}")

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
            "temperature": 0.2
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
            lines.append(f"# {location}: Executive Briefing")
            lines.append(f"**Audience:** {audience} | **Objective:** {objective}\n")
            lines.append("### Key Highlights")
            lines.append(clean_ctx if clean_ctx else f"Core background details for {location}.")

        elif output_format == "Email":
            lines.append(f"Subject: Briefing – {location}\n")
            lines.append(f"Hello {audience},\n")
            lines.append(f"Here is a verified summary regarding **{location}**:\n")
            lines.append(clean_ctx if clean_ctx else f"Baseline records for {location}.")
            lines.append("\nBest regards,\nExecutive Communications")

        elif output_format == "Public Announcement":
            lines.append(f"# PUBLIC ANNOUNCEMENT: {location.upper()}")
            lines.append(f"**For:** {audience}\n")
            lines.append(clean_ctx if clean_ctx else f"Public notice regarding {location}.")

        else:
            lines.append(f"# {location} – Information Briefing")
            lines.append(f"**Audience:** {audience} | **Tone:** {tone}\n")
            lines.append("## Key Insights")
            lines.append(clean_ctx if clean_ctx else f"Baseline facts retrieved for {location}.")

        if sources:
            lines.append("\n### Key References")
            for s in sources[:5]:
                name = html.unescape(s.get('publisher') or s.get('source_name', 'Verified Source'))
                url = s.get('url', '#')
                lines.append(f"• **{name}**: {url}")

        return "\n".join(lines)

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

            return {
                "success": True,
                "generated_title": f"{output_format} for {location}",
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
