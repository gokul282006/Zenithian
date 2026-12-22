import os
import re
import uuid
import io
import httpx
from typing import Dict, Any, List, Optional, Tuple
from PIL import Image, ImageOps
from pptx import Presentation
from pptx.util import Inches, Pt
from pptx.dml.color import RGBColor
from pptx.enum.text import PP_ALIGN, MSO_ANCHOR
from pptx.enum.shapes import MSO_SHAPE
from pptx.chart.data import CategoryChartData
from pptx.enum.chart import XL_CHART_TYPE


class PresentationService:
    def __init__(self):
        self.storage_dir = os.path.join(os.path.dirname(os.path.dirname(__file__)), "storage", "presentations")
        os.makedirs(self.storage_dir, exist_ok=True)

    def _download_image_bytes(
        self,
        image_url: str,
        fallback_url: str = "",
        cache: Optional[Dict[str, bytes]] = None
    ) -> Optional[bytes]:
        """Download image bytes from URL (with optional fallback URL) and validate it is a real raster image."""
        urls = [u.strip() for u in (image_url, fallback_url) if u and u.strip()]
        if not urls:
            return None

        if cache is not None:
            for u in urls:
                if u in cache:
                    return cache[u]

        ua_candidates = [
            "TerraCiviqAI/1.0 (https://terraciviq.ai; contact@terraciviq.ai)",
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36",
        ]

        for u in urls:
            if u.split("?")[0].lower().endswith(".svg"):
                continue
            for ua in ua_candidates:
                try:
                    with httpx.Client(timeout=10.0, headers={"User-Agent": ua}, follow_redirects=True) as client:
                        res = client.get(u)
                        ctype = (res.headers.get("content-type") or "").lower()
                        if res.status_code == 200 and len(res.content) > 256 and "svg" not in ctype and "html" not in ctype:
                            # Verify Pillow can decode the image
                            with Image.open(io.BytesIO(res.content)) as im:
                                im.verify()
                            if cache is not None:
                                cache[u] = res.content
                            return res.content
                except Exception as e:
                    print(f"[Presentation] Image fetch attempt failed for {u}: {e}")
        return None

    def _prepare_fitted_image(
        self,
        raw_bytes: bytes,
        target_w_in: float,
        target_h_in: float,
        mode: str = "cover"
    ) -> Optional[io.BytesIO]:
        """
        Normalize and aspect-ratio-fit an image using Pillow so python-pptx never distorts or fails on WEBP/EXIF/RGBA.
        mode='cover' center-crops cleanly to match the target frame aspect ratio.
        """
        try:
            with Image.open(io.BytesIO(raw_bytes)) as img:
                img = ImageOps.exif_transpose(img)
                if img.mode not in ("RGB", "RGBA"):
                    img = img.convert("RGB")
                elif img.mode == "RGBA":
                    bg = Image.new("RGB", img.size, (255, 255, 255))
                    bg.paste(img, mask=img.split()[3])
                    img = bg

                px_w = max(400, int(target_w_in * 140))
                px_h = max(300, int(target_h_in * 140))

                if mode == "cover":
                    fitted = ImageOps.fit(img, (px_w, px_h), method=Image.Resampling.LANCZOS)
                else:
                    fitted = ImageOps.contain(img, (px_w, px_h), method=Image.Resampling.LANCZOS)

                out = io.BytesIO()
                fitted.save(out, format="JPEG", quality=88, optimize=True)
                out.seek(0)
                return out
        except Exception as e:
            print(f"[Presentation] Error normalizing image: {e}")
            return None

    def _add_picture_to_slide(
        self,
        slide,
        image_item: Any,
        left_in: float,
        top_in: float,
        width_in: float,
        height_in: float,
        colors: Optional[Dict[str, RGBColor]] = None,
        cache: Optional[Dict[str, bytes]] = None,
        with_frame: bool = True
    ) -> bool:
        """
        Download, center-crop to target aspect ratio, and insert a framed picture shape.
        Accepts either an image dict ({url, thumbnail, ...}) or a URL string.
        """
        if isinstance(image_item, dict):
            primary = image_item.get("url") or ""
            fallback = image_item.get("thumbnail") or ""
        else:
            primary = str(image_item or "")
            fallback = ""

        raw_bytes = self._download_image_bytes(primary, fallback_url=fallback, cache=cache)
        if not raw_bytes:
            return False

        fitted = self._prepare_fitted_image(raw_bytes, width_in, height_in, mode="cover")
        if not fitted:
            return False

        try:
            if with_frame and colors:
                pad = 0.05
                frame = slide.shapes.add_shape(
                    MSO_SHAPE.ROUNDED_RECTANGLE,
                    Inches(left_in - pad),
                    Inches(top_in - pad),
                    Inches(width_in + pad * 2),
                    Inches(height_in + pad * 2),
                )
                frame.fill.solid()
                frame.fill.fore_color.rgb = colors["card_bg"]
                frame.line.color.rgb = colors["card_border"]

            slide.shapes.add_picture(fitted, Inches(left_in), Inches(top_in), Inches(width_in), Inches(height_in))
            return True
        except Exception as e:
            print(f"[Presentation] Error embedding picture: {e}")
            return False

    def _add_chart_to_slide(self, slide, chart_data: Dict[str, Any], left, top, width, height) -> bool:
        """Create native, fully-editable PowerPoint chart slide shape."""
        try:
            cd = CategoryChartData()
            cd.categories = [str(l) for l in chart_data.get("labels", [])]
            series_name = chart_data.get("series_name", "Data Metrics")
            raw_vals = chart_data.get("values", [])
            float_vals = [float(v) for v in raw_vals]
            cd.add_series(series_name, float_vals)

            chart_type_str = str(chart_data.get("chart_type", "bar")).lower()
            chart_type = XL_CHART_TYPE.PIE if chart_type_str == "pie" else XL_CHART_TYPE.COLUMN_CLUSTERED

            graphic_frame = slide.shapes.add_chart(chart_type, left, top, width, height, cd)
            chart = graphic_frame.chart
            chart.has_legend = True
            title_text = chart_data.get("title") or chart_data.get("chart_title")
            if title_text:
                chart.has_title = True
                chart.chart_title.text_frame.text = title_text
            return True
        except Exception as e:
            print(f"[Presentation] Error adding native PPTX chart: {e}")
            return False

    def _get_theme_colors(self, theme_name: str) -> Dict[str, RGBColor]:
        """
        High-contrast Canva-inspired palettes with explicit separation between cover colors and content slide colors.
        """
        theme = (theme_name or "zenithian_creative_flow").lower()
        if theme == "zenithian_minimal_studio":
            return {
                "cover_bg": RGBColor(24, 24, 27),
                "cover_title": RGBColor(250, 250, 250),
                "cover_sub": RGBColor(96, 165, 250),
                "slide_bg": RGBColor(250, 250, 250),
                "header_text": RGBColor(24, 24, 27),
                "sub_text": RGBColor(37, 99, 235),
                "body_text": RGBColor(63, 63, 70),
                "muted_text": RGBColor(113, 113, 122),
                "card_bg": RGBColor(255, 255, 255),
                "card_border": RGBColor(228, 228, 231),
                "accent": RGBColor(37, 99, 235),
                "accent_text": RGBColor(255, 255, 255),
            }
        elif theme == "zenithian_future_grid":
            return {
                "cover_bg": RGBColor(3, 7, 18),
                "cover_title": RGBColor(240, 249, 255),
                "cover_sub": RGBColor(34, 211, 238),
                "slide_bg": RGBColor(10, 17, 34),
                "header_text": RGBColor(34, 211, 238),
                "sub_text": RGBColor(125, 211, 252),
                "body_text": RGBColor(226, 232, 240),
                "muted_text": RGBColor(148, 163, 184),
                "card_bg": RGBColor(15, 23, 42),
                "card_border": RGBColor(14, 116, 144),
                "accent": RGBColor(6, 182, 212),
                "accent_text": RGBColor(3, 7, 18),
            }
        elif theme == "zenithian_impact_story":
            return {
                "cover_bg": RGBColor(30, 41, 59),
                "cover_title": RGBColor(255, 255, 255),
                "cover_sub": RGBColor(251, 191, 36),
                "slide_bg": RGBColor(255, 251, 235),
                "header_text": RGBColor(30, 41, 59),
                "sub_text": RGBColor(5, 150, 105),
                "body_text": RGBColor(51, 65, 85),
                "muted_text": RGBColor(100, 116, 139),
                "card_bg": RGBColor(255, 255, 255),
                "card_border": RGBColor(252, 211, 77),
                "accent": RGBColor(217, 119, 6),
                "accent_text": RGBColor(255, 255, 255),
            }
        elif theme == "zenithian_executive":
            return {
                "cover_bg": RGBColor(15, 34, 74),
                "cover_title": RGBColor(255, 255, 255),
                "cover_sub": RGBColor(147, 197, 253),
                "slide_bg": RGBColor(248, 250, 252),
                "header_text": RGBColor(30, 58, 138),
                "sub_text": RGBColor(37, 99, 235),
                "body_text": RGBColor(51, 65, 85),
                "muted_text": RGBColor(100, 116, 139),
                "card_bg": RGBColor(255, 255, 255),
                "card_border": RGBColor(203, 213, 225),
                "accent": RGBColor(30, 58, 138),
                "accent_text": RGBColor(255, 255, 255),
            }
        else:  # Default: zenithian_creative_flow
            return {
                "cover_bg": RGBColor(15, 23, 42),
                "cover_title": RGBColor(255, 255, 255),
                "cover_sub": RGBColor(56, 189, 248),
                "slide_bg": RGBColor(241, 245, 249),
                "header_text": RGBColor(15, 23, 42),
                "sub_text": RGBColor(37, 99, 235),
                "body_text": RGBColor(51, 65, 85),
                "muted_text": RGBColor(100, 116, 139),
                "card_bg": RGBColor(255, 255, 255),
                "card_border": RGBColor(191, 219, 254),
                "accent": RGBColor(37, 99, 235),
                "accent_text": RGBColor(255, 255, 255),
            }

    def _clean_markdown_text(self, text: str) -> str:
        """Strip markdown headings/bold syntax so PPTX slides read cleanly."""
        if not text:
            return ""
        text = re.sub(r'```json\s*\{.*?\}\s*```', '', text, flags=re.DOTALL)
        text = re.sub(r'^#{1,6}\s*', '', text, flags=re.MULTILINE)
        text = re.sub(r'\*\*(.*?)\*\*', r'\1', text)
        text = re.sub(r'__(.*?)__', r'\1', text)
        text = re.sub(r'`([^`]+)`', r'\1', text)
        return text.strip()

    def _extract_sentences_or_bullets(self, text: str, max_items: int = 5, max_chars: int = 160) -> List[str]:
        """Extract clean, non-empty bullet points or concise sentences from prose."""
        cleaned = self._clean_markdown_text(text)
        if not cleaned:
            return []

        items: List[str] = []
        seen = set()
        for raw_line in cleaned.splitlines():
            line = raw_line.strip().lstrip("•-*✦▪ ").strip()
            if len(line) < 18:
                continue
            if line.lower().startswith(("audience:", "objective:", "tone:", "key references", "sources:")):
                continue
            if line.startswith("http"):
                continue
            if len(line) > max_chars:
                # Try first sentence
                sent = re.split(r'(?<=[.!?])\s+', line)[0]
                line = sent if 18 <= len(sent) <= max_chars else (line[: max_chars - 3].rstrip() + "...")
            norm = line.lower()
            if norm not in seen:
                seen.add(norm)
                items.append(line)
            if len(items) >= max_items:
                break

        if len(items) < 2:
            for sent in re.split(r'(?<=[.!?])\s+', cleaned.replace("\n", " ")):
                sent = sent.strip()
                if len(sent) < 20:
                    continue
                if len(sent) > max_chars:
                    sent = sent[: max_chars - 3].rstrip() + "..."
                norm = sent.lower()
                if norm not in seen:
                    seen.add(norm)
                    items.append(sent)
                if len(items) >= max_items:
                    break
        return items

    def _set_card_padding(self, tf, left_in: float = 0.22, right_in: float = 0.22, top_in: float = 0.18, bottom_in: float = 0.16):
        tf.word_wrap = True
        tf.margin_left = Inches(left_in)
        tf.margin_right = Inches(right_in)
        tf.margin_top = Inches(top_in)
        tf.margin_bottom = Inches(bottom_in)

    def _style_card(self, shape, colors: Dict[str, RGBColor], accent_border: bool = False):
        shape.fill.solid()
        shape.fill.fore_color.rgb = colors["card_bg"]
        shape.line.color.rgb = colors["accent"] if accent_border else colors["card_border"]
        shape.line.width = Pt(1.25)

    def generate_storyboard(
        self,
        title: str,
        location: str,
        categories: List[str],
        audience: str,
        objective: str,
        theme: str = "zenithian_creative_flow",
        include_recent_events: bool = False,
        recent_events_timeframe: str = "7d"
    ) -> List[Dict[str, Any]]:
        """Generates structured slide-by-slide storyboard preview."""
        storyboard = [
            {
                "slide_number": 1,
                "type": "Cover Slide",
                "title": title or f"Location Intelligence: {location}",
                "layout_name": "Hero Cover + Featured Photo",
                "key_message": f"Source-grounded visual briefing tailored for {audience}."
            },
            {
                "slide_number": 2,
                "type": "Executive Summary",
                "title": "1. Location Overview & Visual Context",
                "layout_name": "Split Profile + Location Photo",
                "key_message": f"Baseline profile, coordinates, and key facts for {location}."
            },
            {
                "slide_number": 3,
                "type": "Background & Context",
                "title": "2. Executive Summary Cards",
                "layout_name": "Three-Card Overview Layout",
                "key_message": f"Analytical highlights across {', '.join(categories[:3]) or 'core sectors'}."
            },
            {
                "slide_number": 4,
                "type": "Visual Media Gallery",
                "title": "3. Visual Landmarks & Media Gallery",
                "layout_name": "Multi-Source Photo Showcase",
                "key_message": f"Verified photos from Wikimedia, Unsplash & Openverse for {location}."
            }
        ]

        if include_recent_events:
            storyboard.append({
                "slide_number": len(storyboard) + 1,
                "type": "Recent Developments & Local News",
                "title": f"{len(storyboard)}. Recent Developments & Local News",
                "layout_name": "Split Media + News Citations",
                "key_message": f"Verified live updates and publisher citations for {location} ({recent_events_timeframe})."
            })

        remaining_slides = [
            ("Category Breakdown", "Category Findings Breakdown", "Two-Column Card Grid", "Structured grounded insights per requested category."),
            ("Process & Pipeline", "Strategic Sector Pillars", "Four-Node Flow Layout", "Infrastructure, economy, community & future priorities."),
            ("Key Takeaways", "Key Grounded Takeaways", "Comparison / Highlight Layout", "Regional strengths paired with development priorities."),
            ("Public Communication", "Executive Briefing Statement", "High-Contrast Accent Banner", f"Core briefing statement for {audience} ({objective})."),
            ("Limitations", "Operating Scope & Disclosures", "Information Block Layout", "Transparent data scope and unavailable category notices."),
            ("Source References", "Verified Source Citations", "Source Reference Card Layout", "Attributed citations including image & open-data URLs."),
            ("Conclusion", "Conclusion & Next Steps", "Dark Hero Closing Layout", "Final visual synthesis.")
        ]

        for s_type, s_title, s_layout, s_msg in remaining_slides:
            s_num = len(storyboard) + 1
            storyboard.append({
                "slide_number": s_num,
                "type": s_type,
                "title": f"{s_num - 1}. {s_title}",
                "layout_name": s_layout,
                "key_message": s_msg
            })

        return storyboard

    def _build_presentation(
        self,
        title: str,
        subtitle: str,
        location: str,
        content: str,
        categories: List[str],
        audience: str,
        objective: str,
        sources: List[Dict[str, Any]] = None,
        unavailable_categories: List[str] = None,
        theme: str = "zenithian_creative_flow",
        aspect_ratio: str = "16:9",
        include_sources: bool = True,
        include_limitations: bool = True,
        recent_events: List[Dict[str, Any]] = None,
        include_recent_events: bool = False,
        recent_events_timeframe: str = "7d",
        images: List[Dict[str, Any]] = None,
        chart_data: Dict[str, Any] = None,
        local_leadership: Dict[str, Any] = None,
        tourism_and_culture: Dict[str, Any] = None,
        categories_content: Dict[str, str] = None,
        geo_baseline: Dict[str, Any] = None,
    ) -> Tuple[Presentation, int]:
        """Build the styled Presentation object and return (prs, embedded_image_count)."""
        sources = sources or []
        unavailable_categories = unavailable_categories or []
        recent_events = recent_events or []
        images = images or []
        categories_content = categories_content or {}
        colors = self._get_theme_colors(theme)

        prs = Presentation()
        if aspect_ratio == "4:3":
            slide_w_in = 10.0
            slide_h_in = 7.5
        else:
            slide_w_in = 13.333
            slide_h_in = 7.5

        margin_x = 0.7
        content_w_in = slide_w_in - 2 * margin_x
        prs.slide_width = Inches(slide_w_in)
        prs.slide_height = Inches(slide_h_in)
        blank_layout = prs.slide_layouts[6]

        img_cache: Dict[str, bytes] = {}
        embedded_images_count = 0
        theme_label = (theme or "zenithian_creative_flow").replace("_", " ").title()
        bullets = self._extract_sentences_or_bullets(content, max_items=8, max_chars=165)

        def set_slide_bg(slide, color: RGBColor):
            bg = slide.background
            fill = bg.fill
            fill.solid()
            fill.fore_color.rgb = color

        def add_chrome(slide, heading: str, subheading: str = "", slide_num: int = 1):
            set_slide_bg(slide, colors["slide_bg"])
            # Top accent bar
            top_bar = slide.shapes.add_shape(MSO_SHAPE.RECTANGLE, Inches(0), Inches(0), Inches(slide_w_in), Inches(0.08))
            top_bar.fill.solid()
            top_bar.fill.fore_color.rgb = colors["accent"]
            top_bar.line.fill.background()

            # Small vertical accent pill beside heading
            pill = slide.shapes.add_shape(MSO_SHAPE.ROUNDED_RECTANGLE, Inches(margin_x), Inches(0.38), Inches(0.08), Inches(0.75))
            pill.fill.solid()
            pill.fill.fore_color.rgb = colors["accent"]
            pill.line.fill.background()

            header_box = slide.shapes.add_textbox(Inches(margin_x + 0.18), Inches(0.32), Inches(content_w_in - 0.18), Inches(1.0))
            tf = header_box.text_frame
            tf.word_wrap = True
            tf.margin_left = Inches(0)
            tf.margin_top = Inches(0)
            p = tf.paragraphs[0]
            p.text = heading
            p.font.size = Pt(24 if aspect_ratio == "4:3" else 26)
            p.font.bold = True
            p.font.color.rgb = colors["header_text"]
            if subheading:
                p2 = tf.add_paragraph()
                p2.text = subheading
                p2.font.size = Pt(12)
                p2.font.color.rgb = colors["sub_text"]
                p2.space_before = Pt(2)

            # Footer
            foot_box = slide.shapes.add_textbox(Inches(margin_x), Inches(slide_h_in - 0.42), Inches(content_w_in - 1.2), Inches(0.3))
            tf_f = foot_box.text_frame
            tf_f.margin_left = Inches(0)
            pf = tf_f.paragraphs[0]
            pf.text = f"TerraCiviq AI Intelligence  •  {location}  •  {theme_label}"
            pf.font.size = Pt(9.5)
            pf.font.color.rgb = colors["muted_text"]

            num_box = slide.shapes.add_textbox(Inches(slide_w_in - margin_x - 1.1), Inches(slide_h_in - 0.42), Inches(1.1), Inches(0.3))
            tf_n = num_box.text_frame
            tf_n.margin_right = Inches(0)
            pn = tf_n.paragraphs[0]
            pn.alignment = PP_ALIGN.RIGHT
            pn.text = f"{slide_num}"
            pn.font.size = Pt(9.5)
            pn.font.bold = True
            pn.font.color.rgb = colors["accent"]

        # =====================================================================
        # SLIDE 1: HERO COVER SLIDE (with featured location photo when available)
        # =====================================================================
        s1 = prs.slides.add_slide(blank_layout)
        set_slide_bg(s1, colors["cover_bg"])

        # Top & left decorative accent stripes
        cov_top = s1.shapes.add_shape(MSO_SHAPE.RECTANGLE, Inches(0), Inches(0), Inches(slide_w_in), Inches(0.1))
        cov_top.fill.solid()
        cov_top.fill.fore_color.rgb = colors["accent"]
        cov_top.line.fill.background()

        hero_img_ok = False
        hero_img = images[0] if images else None
        if hero_img:
            hero_w = 4.2 if aspect_ratio == "4:3" else 5.3
            hero_h = 4.6
            hero_left = slide_w_in - margin_x - hero_w
            hero_img_ok = self._add_picture_to_slide(
                s1, hero_img, hero_left, 1.35, hero_w, hero_h,
                colors={"card_bg": colors["accent"], "card_border": colors["cover_sub"]},
                cache=img_cache, with_frame=True
            )
            if hero_img_ok:
                embedded_images_count += 1
                cap = s1.shapes.add_textbox(Inches(hero_left), Inches(1.35 + hero_h + 0.14), Inches(hero_w), Inches(0.55))
                tf_c = cap.text_frame
                tf_c.word_wrap = True
                pc = tf_c.paragraphs[0]
                pc.text = f"{hero_img.get('title', location)[:64]}"
                pc.font.size = Pt(10)
                pc.font.bold = True
                pc.font.color.rgb = colors["cover_title"]
                pc2 = tf_c.add_paragraph()
                pc2.text = f"Source: {hero_img.get('source', 'Verified Media')}"
                pc2.font.size = Pt(9)
                pc2.font.color.rgb = colors["cover_sub"]

        text_w = (content_w_in - (5.7 if aspect_ratio == "16:9" else 4.5)) if hero_img_ok else content_w_in
        badge_shape = s1.shapes.add_shape(MSO_SHAPE.ROUNDED_RECTANGLE, Inches(margin_x), Inches(1.35), Inches(3.2), Inches(0.42))
        badge_shape.fill.solid()
        badge_shape.fill.fore_color.rgb = colors["accent"]
        badge_shape.line.fill.background()
        tf_b = badge_shape.text_frame
        tf_b.vertical_anchor = MSO_ANCHOR.MIDDLE
        pb = tf_b.paragraphs[0]
        pb.alignment = PP_ALIGN.CENTER
        pb.text = f"LOCATION BRIEFING  •  {audience.upper()[:22]}"
        pb.font.size = Pt(10)
        pb.font.bold = True
        pb.font.color.rgb = colors["accent_text"]

        tb1 = s1.shapes.add_textbox(Inches(margin_x), Inches(2.0), Inches(text_w), Inches(3.8))
        tf1 = tb1.text_frame
        tf1.word_wrap = True
        tf1.margin_left = Inches(0)
        p1 = tf1.paragraphs[0]
        p1.text = title if title else f"Location Intelligence: {location}"
        p1.font.size = Pt(30 if aspect_ratio == "4:3" else 34)
        p1.font.bold = True
        p1.font.color.rgb = colors["cover_title"]

        p1_sub = tf1.add_paragraph()
        p1_sub.text = subtitle if subtitle else f"Audience: {audience}  |  Objective: {objective}"
        p1_sub.font.size = Pt(15)
        p1_sub.font.color.rgb = colors["cover_sub"]
        p1_sub.space_before = Pt(14)

        if categories:
            p1_cats = tf1.add_paragraph()
            p1_cats.text = f"Focus Areas: {' • '.join([c.title() for c in categories[:5]])}"
            p1_cats.font.size = Pt(12)
            p1_cats.font.color.rgb = RGBColor(203, 213, 225)
            p1_cats.space_before = Pt(14)

        p1_foot = s1.shapes.add_textbox(Inches(margin_x), Inches(slide_h_in - 0.65), Inches(content_w_in), Inches(0.4))
        pf1 = p1_foot.text_frame.paragraphs[0]
        pf1.text = f"TERRACIVIQ AI STUDIO  •  Theme: {theme_label}  •  {len(sources)} Verified Sources"
        pf1.font.size = Pt(10.5)
        pf1.font.color.rgb = colors["cover_sub"]

        # =====================================================================
        # SLIDE 2: LOCATION OVERVIEW & VISUAL CONTEXT (SPLIT WITH IMAGE)
        # =====================================================================
        s2 = prs.slides.add_slide(blank_layout)
        add_chrome(s2, "1. Location Overview & Profile", f"Geographical & Strategic Baseline for {location}", slide_num=2)

        overview_img = images[1] if len(images) > 1 else (images[0] if images else None)
        s2_img_ok = False
        s2_img_w = 3.8 if aspect_ratio == "4:3" else 4.7
        if overview_img:
            s2_img_left = slide_w_in - margin_x - s2_img_w
            s2_img_ok = self._add_picture_to_slide(
                s2, overview_img, s2_img_left, 1.55, s2_img_w, 3.8,
                colors=colors, cache=img_cache, with_frame=True
            )
            if s2_img_ok:
                embedded_images_count += 1
                cap_card = s2.shapes.add_shape(MSO_SHAPE.ROUNDED_RECTANGLE, Inches(s2_img_left), Inches(5.5), Inches(s2_img_w), Inches(1.2))
                self._style_card(cap_card, colors)
                tf_cap = cap_card.text_frame
                self._set_card_padding(tf_cap, 0.16, 0.16, 0.12, 0.1)
                pc = tf_cap.paragraphs[0]
                pc.text = overview_img.get("title", location)[:65]
                pc.font.size = Pt(11)
                pc.font.bold = True
                pc.font.color.rgb = colors["accent"]
                pc2 = tf_cap.add_paragraph()
                pc2.text = f"Source: {overview_img.get('source', 'Wikimedia Commons')} — {overview_img.get('description', '')[:75]}"
                pc2.font.size = Pt(9.5)
                pc2.font.color.rgb = colors["body_text"]
                pc2.space_before = Pt(3)

        ov_card_w = (content_w_in - s2_img_w - 0.35) if s2_img_ok else content_w_in
        stat_card = s2.shapes.add_shape(MSO_SHAPE.ROUNDED_RECTANGLE, Inches(margin_x), Inches(1.55), Inches(ov_card_w), Inches(5.15))
        self._style_card(stat_card, colors)
        tf_stat = stat_card.text_frame
        self._set_card_padding(tf_stat, 0.28, 0.25, 0.24, 0.2)

        p_st = tf_stat.paragraphs[0]
        p_st.text = f"LOCATION PROFILE: {location.upper()}"
        p_st.font.size = Pt(15)
        p_st.font.bold = True
        p_st.font.color.rgb = colors["accent"]

        if geo_baseline:
            geo_parts = []
            if geo_baseline.get("state") or geo_baseline.get("country"):
                geo_parts.append(f"{geo_baseline.get('state', '')}, {geo_baseline.get('country', '')}".strip(", "))
            if geo_baseline.get("lat") and geo_baseline.get("lon"):
                geo_parts.append(f"Coords: {float(geo_baseline['lat']):.4f}, {float(geo_baseline['lon']):.4f}")
            if geo_baseline.get("type"):
                geo_parts.append(f"Class: {str(geo_baseline['type']).title()}")
            if geo_parts:
                p_geo = tf_stat.add_paragraph()
                p_geo.text = "  |  ".join(geo_parts)
                p_geo.font.size = Pt(10.5)
                p_geo.font.bold = True
                p_geo.font.color.rgb = colors["sub_text"]
                p_geo.space_before = Pt(6)

        overview_bullets = self._extract_sentences_or_bullets(
            categories_content.get("overview") or content, max_items=4, max_chars=175
        )
        if overview_bullets:
            for b in overview_bullets:
                p_b = tf_stat.add_paragraph()
                p_b.text = f"• {b}"
                p_b.font.size = Pt(12.5)
                p_b.font.color.rgb = colors["body_text"]
                p_b.space_before = Pt(9)
        else:
            p_b = tf_stat.add_paragraph()
            p_b.text = f"• Verified geographic and public intelligence profile compiled for {location}."
            p_b.font.size = Pt(13)
            p_b.font.color.rgb = colors["body_text"]
            p_b.space_before = Pt(10)

        # =====================================================================
        # SLIDE 3: EXECUTIVE SUMMARY (3 RESPONSIVE CARDS)
        # =====================================================================
        s3 = prs.slides.add_slide(blank_layout)
        add_chrome(s3, "2. Executive Summary", f"Key Highlights & Scope for {location}", slide_num=3)

        card_gap = 0.28
        card_w_in = (content_w_in - 2 * card_gap) / 3.0
        cards_data = [
            (
                "01 · Core Findings",
                bullets[0] if len(bullets) > 0 else f"Primary factual intelligence synthesized for {location}.",
                bullets[1] if len(bullets) > 1 else f"Grounded strictly in {len(sources)} consulted public records."
            ),
            (
                "02 · Sectoral Scope",
                f"Analyzed categories: {', '.join([c.title() for c in categories[:5]]) or 'General Overview'}.",
                f"Unavailable records: {', '.join([u.title() for u in unavailable_categories]) if unavailable_categories else 'All requested sectors verified.'}"
            ),
            (
                "03 · Strategic Purpose",
                f"Tailored specifically for {audience} stakeholders.",
                f"Communication objective: {objective}."
            ),
        ]

        for idx, (ctitle, cdesc1, cdesc2) in enumerate(cards_data):
            left_in = margin_x + idx * (card_w_in + card_gap)
            c_shape = s3.shapes.add_shape(MSO_SHAPE.ROUNDED_RECTANGLE, Inches(left_in), Inches(1.6), Inches(card_w_in), Inches(5.0))
            self._style_card(c_shape, colors)

            # Top accent header bar on each card
            bar = s3.shapes.add_shape(MSO_SHAPE.RECTANGLE, Inches(left_in), Inches(1.6), Inches(card_w_in), Inches(0.1))
            bar.fill.solid()
            bar.fill.fore_color.rgb = colors["accent"]
            bar.line.fill.background()

            tf_c = c_shape.text_frame
            self._set_card_padding(tf_c, 0.22, 0.22, 0.28, 0.2)
            p_ct = tf_c.paragraphs[0]
            p_ct.text = ctitle
            p_ct.font.size = Pt(15)
            p_ct.font.bold = True
            p_ct.font.color.rgb = colors["accent"]

            p_cd1 = tf_c.add_paragraph()
            p_cd1.text = f"• {cdesc1}"
            p_cd1.font.size = Pt(12.5)
            p_cd1.font.color.rgb = colors["body_text"]
            p_cd1.space_before = Pt(12)

            p_cd2 = tf_c.add_paragraph()
            p_cd2.text = f"• {cdesc2}"
            p_cd2.font.size = Pt(12.5)
            p_cd2.font.color.rgb = colors["body_text"]
            p_cd2.space_before = Pt(10)

        # =====================================================================
        # SLIDE 4 (OPTIONAL): RECENT DEVELOPMENTS & LOCAL NEWS (SPLIT WITH PHOTO)
        # =====================================================================
        if include_recent_events or recent_events:
            s_news = prs.slides.add_slide(blank_layout)
            add_chrome(
                s_news,
                "Recent Developments & Local News",
                f"Verified live updates ({recent_events_timeframe}) for {location}",
                slide_num=len(prs.slides)
            )

            # Prefer real news photo first, fallback to location images
            news_photo = None
            for ev in recent_events:
                if ev.get("image_url") and not ev.get("image_is_fallback"):
                    news_photo = {"url": ev.get("image_url"), "title": ev.get("title", location), "source": ev.get("publisher", "News Media")}
                    break
            if not news_photo and images:
                news_photo = images[min(2, len(images) - 1)]

            news_img_w = 3.8 if aspect_ratio == "4:3" else 4.8
            inserted_img = False
            if news_photo:
                inserted_img = self._add_picture_to_slide(
                    s_news, news_photo, margin_x, 1.6, news_img_w, 3.6,
                    colors=colors, cache=img_cache, with_frame=True
                )
                if inserted_img:
                    embedded_images_count += 1
                    cap_box = s_news.shapes.add_shape(MSO_SHAPE.ROUNDED_RECTANGLE, Inches(margin_x), Inches(5.35), Inches(news_img_w), Inches(1.25))
                    self._style_card(cap_box, colors)
                    tf_cap = cap_box.text_frame
                    self._set_card_padding(tf_cap, 0.16, 0.16, 0.12, 0.1)
                    p_capt = tf_cap.paragraphs[0]
                    p_capt.text = (news_photo.get("title") or location)[:75]
                    p_capt.font.size = Pt(11)
                    p_capt.font.bold = True
                    p_capt.font.color.rgb = colors["accent"]
                    p_cs = tf_cap.add_paragraph()
                    p_cs.text = f"Visual Citation: {news_photo.get('source', 'Verified Media')}"
                    p_cs.font.size = Pt(9.5)
                    p_cs.font.color.rgb = colors["body_text"]
                    p_cs.space_before = Pt(3)

            rc_left = (margin_x + news_img_w + 0.35) if inserted_img else margin_x
            rc_w = (content_w_in - news_img_w - 0.35) if inserted_img else content_w_in
            right_card = s_news.shapes.add_shape(MSO_SHAPE.ROUNDED_RECTANGLE, Inches(rc_left), Inches(1.6), Inches(rc_w), Inches(5.0))
            self._style_card(right_card, colors)
            tf_rc = right_card.text_frame
            self._set_card_padding(tf_rc, 0.24, 0.24, 0.22, 0.18)

            p_rct = tf_rc.paragraphs[0]
            p_rct.text = f"LIVE DEVELOPMENTS FEED ({recent_events_timeframe.upper()})"
            p_rct.font.size = Pt(14)
            p_rct.font.bold = True
            p_rct.font.color.rgb = colors["accent"]

            if recent_events:
                for ev in recent_events[:3]:
                    p_ev = tf_rc.add_paragraph()
                    p_ev.text = f"• [{ev.get('publisher', 'News Source')} | {ev.get('pub_date', 'Recent')}] {ev.get('title', '')[:110]}"
                    p_ev.font.size = Pt(12)
                    p_ev.font.bold = True
                    p_ev.font.color.rgb = colors["body_text"]
                    p_ev.space_before = Pt(9)

                    snippet = (ev.get("snippet") or "").strip()
                    if snippet and snippet != ev.get("title"):
                        p_sn = tf_rc.add_paragraph()
                        p_sn.text = f"  {snippet[:150]}"
                        p_sn.font.size = Pt(10.5)
                        p_sn.font.color.rgb = colors["muted_text"]
                        p_sn.space_before = Pt(2)
            else:
                p_empty = tf_rc.add_paragraph()
                p_empty.text = f"No major breaking news updates reported for {location} in the selected timeframe ({recent_events_timeframe})."
                p_empty.font.size = Pt(13)
                p_empty.font.color.rgb = colors["body_text"]
                p_empty.space_before = Pt(12)

        # =====================================================================
        # SLIDE 4C (OPTIONAL): NATIVE EDITABLE DATA CHART OR DISCLOSURE
        # =====================================================================
        if chart_data:
            s_chart = prs.slides.add_slide(blank_layout)
            is_avail = chart_data.get("chart_available", True) and len(chart_data.get("labels", [])) > 0 and len(chart_data.get("values", [])) > 0

            if is_avail:
                chart_title = chart_data.get("title") or chart_data.get("chart_title") or f"Key Metrics — {location}"
                add_chrome(s_chart, chart_title, f"Editable PowerPoint Data Chart for {location}", slide_num=len(prs.slides))
                info_w = 3.2 if aspect_ratio == "4:3" else 4.0
                ch_w = content_w_in - info_w - 0.35

                c_info = s_chart.shapes.add_shape(MSO_SHAPE.ROUNDED_RECTANGLE, Inches(margin_x), Inches(1.6), Inches(info_w), Inches(5.0))
                self._style_card(c_info, colors)
                tf_ci = c_info.text_frame
                self._set_card_padding(tf_ci, 0.22, 0.22, 0.22, 0.18)
                p_cit = tf_ci.paragraphs[0]
                p_cit.text = chart_data.get("series_name", "Recorded Metrics")
                p_cit.font.size = Pt(15)
                p_cit.font.bold = True
                p_cit.font.color.rgb = colors["accent"]

                for lbl, val in zip(chart_data.get("labels", []), chart_data.get("values", [])):
                    p_l = tf_ci.add_paragraph()
                    p_l.text = f"• {lbl}: {val:,.2f}" if isinstance(val, (int, float)) and not float(val).is_integer() else f"• {lbl}: {int(val) if isinstance(val, (int, float)) else val}"
                    p_l.font.size = Pt(13)
                    p_l.font.color.rgb = colors["body_text"]
                    p_l.space_before = Pt(8)

                self._add_chart_to_slide(
                    s_chart, chart_data,
                    Inches(margin_x + info_w + 0.35), Inches(1.6), Inches(ch_w), Inches(5.0)
                )
            else:
                add_chrome(s_chart, "Data Visualization & Metrics Status", f"Statistical Disclosure for {location}", slide_num=len(prs.slides))
                c_unavail = s_chart.shapes.add_shape(MSO_SHAPE.ROUNDED_RECTANGLE, Inches(margin_x), Inches(1.6), Inches(content_w_in), Inches(5.0))
                self._style_card(c_unavail, colors)
                tf_u = c_unavail.text_frame
                self._set_card_padding(tf_u, 0.3, 0.3, 0.28, 0.22)
                p_ut = tf_u.paragraphs[0]
                p_ut.text = "VERIFIED STATISTICAL DATA DISCLOSURE"
                p_ut.font.size = Pt(16)
                p_ut.font.bold = True
                p_ut.font.color.rgb = colors["accent"]

                p_ub = tf_u.add_paragraph()
                reason_msg = chart_data.get("reason") or "Verified statistical data for this specific metric is currently unavailable in the retrieved public records."
                p_ub.text = f"• {reason_msg}"
                p_ub.font.size = Pt(14)
                p_ub.font.color.rgb = colors["body_text"]
                p_ub.space_before = Pt(14)

                p_policy = tf_u.add_paragraph()
                p_policy.text = "• Zero-Hallucination Safeguard: TerraCiviq AI avoids estimating or fabricating numerical statistics when primary open records are missing."
                p_policy.font.size = Pt(12.5)
                p_policy.font.color.rgb = colors["sub_text"]
                p_policy.space_before = Pt(12)

        # =====================================================================
        # SLIDE 4D: VISUAL MEDIA & LANDMARKS GALLERY (MULTI-SOURCE IMAGES)
        # =====================================================================
        if images:
            # Download up to 3 working images cleanly first so there are never empty card gaps
            loaded_imgs: List[Tuple[Dict[str, Any], bytes]] = []
            for img_obj in images:
                if len(loaded_imgs) >= 3:
                    break
                raw = self._download_image_bytes(
                    img_obj.get("url") or "",
                    fallback_url=img_obj.get("thumbnail") or "",
                    cache=img_cache
                )
                if raw:
                    loaded_imgs.append((img_obj, raw))

            if loaded_imgs:
                s_img = prs.slides.add_slide(blank_layout)
                img_sources_label = ", ".join(dict.fromkeys([im.get("source", "Verified Media") for im, _ in loaded_imgs]))
                add_chrome(
                    s_img,
                    "Visual Media & Landmarks Gallery",
                    f"Verified Visuals ({img_sources_label}) for {location}",
                    slide_num=len(prs.slides)
                )

                cnt = len(loaded_imgs)
                gap = 0.3
                w_in = (content_w_in - gap * (cnt - 1)) / cnt
                pic_h = 3.45

                for idx, (img_obj, raw) in enumerate(loaded_imgs):
                    l_in = margin_x + idx * (w_in + gap)
                    fitted = self._prepare_fitted_image(raw, w_in, pic_h, mode="cover")
                    if not fitted:
                        continue

                    # Framed card container
                    gal_card = s_img.shapes.add_shape(MSO_SHAPE.ROUNDED_RECTANGLE, Inches(l_in), Inches(1.6), Inches(w_in), Inches(5.05))
                    self._style_card(gal_card, colors)

                    s_img.shapes.add_picture(fitted, Inches(l_in + 0.08), Inches(1.68), Inches(w_in - 0.16), Inches(pic_h))
                    embedded_images_count += 1

                    cap_box = s_img.shapes.add_textbox(Inches(l_in + 0.12), Inches(1.68 + pic_h + 0.08), Inches(w_in - 0.24), Inches(1.3))
                    tf_cap = cap_box.text_frame
                    tf_cap.word_wrap = True
                    tf_cap.margin_left = Inches(0.04)
                    tf_cap.margin_right = Inches(0.04)
                    p_ct = tf_cap.paragraphs[0]
                    p_ct.text = (img_obj.get("title") or location)[:58]
                    p_ct.font.size = Pt(11.5)
                    p_ct.font.bold = True
                    p_ct.font.color.rgb = colors["accent"]

                    p_src = tf_cap.add_paragraph()
                    p_src.text = f"Source: {img_obj.get('source', 'Wikimedia Commons')}"
                    p_src.font.size = Pt(9.5)
                    p_src.font.bold = True
                    p_src.font.color.rgb = colors["sub_text"]
                    p_src.space_before = Pt(3)

                    desc = (img_obj.get("description") or "").strip()
                    if desc:
                        p_cd = tf_cap.add_paragraph()
                        p_cd.text = desc[:75]
                        p_cd.font.size = Pt(9)
                        p_cd.font.color.rgb = colors["body_text"]
                        p_cd.space_before = Pt(2)

        # =====================================================================
        # SLIDE 4F (OPTIONAL): TOURISM, LANDMARKS & LOCAL CHARM
        # =====================================================================
        if tourism_and_culture and (
            tourism_and_culture.get("popular_spots")
            or tourism_and_culture.get("hidden_gems")
            or tourism_and_culture.get("why_visit")
        ):
            s_tour = prs.slides.add_slide(blank_layout)
            add_chrome(
                s_tour,
                f"Discover {location}: Cultural Identity & Landmarks",
                "Popular Attractions, Offbeat Gems & Local Character",
                slide_num=len(prs.slides)
            )

            pop_spots = tourism_and_culture.get("popular_spots", [])
            hid_gems = tourism_and_culture.get("hidden_gems", [])
            why_visit = tourism_and_culture.get("why_visit", f"{location} offers distinct cultural heritage and local charm.")

            t_gap = 0.28
            t_w = (content_w_in - 2 * t_gap) / 3.0
            tour_cards = [
                ("POPULAR LANDMARKS", [f"• {s}" for s in pop_spots[:5]] or [f"• Key civic & heritage sites in {location}"], False),
                ("HIDDEN & OFFBEAT GEMS", [f"✦ {g}" for g in hid_gems[:5]] or [f"✦ Regional trails & local cultural spots"], False),
                ("WHY VISIT & LOCAL CHARM", [why_visit[:280]], True),
            ]
            for idx, (hdr, lines_list, accent_b) in enumerate(tour_cards):
                l_in = margin_x + idx * (t_w + t_gap)
                card = s_tour.shapes.add_shape(MSO_SHAPE.ROUNDED_RECTANGLE, Inches(l_in), Inches(1.6), Inches(t_w), Inches(5.0))
                self._style_card(card, colors, accent_border=accent_b)
                tf_t = card.text_frame
                self._set_card_padding(tf_t, 0.22, 0.22, 0.22, 0.18)
                pt = tf_t.paragraphs[0]
                pt.text = hdr
                pt.font.size = Pt(14)
                pt.font.bold = True
                pt.font.color.rgb = colors["accent"]
                for ln in lines_list:
                    pl = tf_t.add_paragraph()
                    pl.text = ln
                    pl.font.size = Pt(12)
                    pl.font.color.rgb = colors["body_text"]
                    pl.space_before = Pt(8)

        # =====================================================================
        # SLIDE 5: CATEGORY FINDINGS BREAKDOWN (GROUNDED CONTENT)
        # =====================================================================
        s5 = prs.slides.add_slide(blank_layout)
        add_chrome(s5, "Category Findings Breakdown", f"Structured sector observations for {location}", slide_num=len(prs.slides))

        cat_items: List[Tuple[str, str]] = []
        if categories_content:
            for k, v in categories_content.items():
                if k in ("recent_events",):
                    continue
                clean_v = self._clean_markdown_text(str(v))
                if clean_v:
                    cat_items.append((k.replace("_", " ").title(), clean_v[:220]))
        if not cat_items:
            for idx, c in enumerate(categories[:4]):
                snippet = bullets[idx] if idx < len(bullets) else f"Verified open-data highlights synthesized for {c.title()} in {location}."
                cat_items.append((c.title(), snippet))

        cat_items = cat_items[:4]
        if len(cat_items) == 1:
            cat_items.append(("Regional Context", bullets[0] if bullets else f"Baseline geographic context for {location}."))

        cols = 2
        g_x = 0.3
        g_y = 0.25
        cell_w = (content_w_in - g_x) / cols
        rows = (len(cat_items) + 1) // 2
        cell_h = (5.05 - g_y * max(0, rows - 1)) / max(1, rows)

        for idx, (cname, ctext) in enumerate(cat_items):
            r = idx // 2
            c = idx % 2
            lx = margin_x + c * (cell_w + g_x)
            ty = 1.6 + r * (cell_h + g_y)
            c_box = s5.shapes.add_shape(MSO_SHAPE.ROUNDED_RECTANGLE, Inches(lx), Inches(ty), Inches(cell_w), Inches(cell_h))
            self._style_card(c_box, colors)
            tf_cb = c_box.text_frame
            self._set_card_padding(tf_cb, 0.22, 0.22, 0.18, 0.16)
            p_h = tf_cb.paragraphs[0]
            p_h.text = cname.upper()
            p_h.font.size = Pt(13.5)
            p_h.font.bold = True
            p_h.font.color.rgb = colors["accent"]

            p_b = tf_cb.add_paragraph()
            p_b.text = ctext
            p_b.font.size = Pt(11.5)
            p_b.font.color.rgb = colors["body_text"]
            p_b.space_before = Pt(6)

        # =====================================================================
        # SLIDE 6: STRATEGIC PILLARS (4-NODE RESPONSIVE FLOW)
        # =====================================================================
        s6 = prs.slides.add_slide(blank_layout)
        add_chrome(s6, "Key Sectoral Pillars", f"Structured Dimensions of {location}", slide_num=len(prs.slides))

        cat_titles = [c.title() for c in categories if c.lower() not in ("trending", "recent_events")]
        pillars = [
            ("01", cat_titles[0] if len(cat_titles) > 0 else "Geography & History", bullets[0] if len(bullets) > 0 else f"Spatial & historical baseline of {location}."),
            ("02", cat_titles[1] if len(cat_titles) > 1 else "Infrastructure", bullets[1] if len(bullets) > 1 else "Civic connectivity, transit & public utilities."),
            ("03", cat_titles[2] if len(cat_titles) > 2 else "Community Services", bullets[2] if len(bullets) > 2 else "Education, healthcare & local institutions."),
            ("04", cat_titles[3] if len(cat_titles) > 3 else "Development Outlook", bullets[3] if len(bullets) > 3 else f"Regional growth aligned for {audience}."),
        ]
        p_gap = 0.24
        step_w = (content_w_in - 3 * p_gap) / 4.0
        for idx, (num_str, stitle, sdesc) in enumerate(pillars):
            s_left = margin_x + idx * (step_w + p_gap)
            node = s6.shapes.add_shape(MSO_SHAPE.ROUNDED_RECTANGLE, Inches(s_left), Inches(1.85), Inches(step_w), Inches(4.4))
            self._style_card(node, colors, accent_border=(idx == 0))

            # Number badge
            nb = s6.shapes.add_shape(MSO_SHAPE.ROUNDED_RECTANGLE, Inches(s_left + 0.18), Inches(2.05), Inches(0.55), Inches(0.42))
            nb.fill.solid()
            nb.fill.fore_color.rgb = colors["accent"]
            nb.line.fill.background()
            tf_nb = nb.text_frame
            tf_nb.vertical_anchor = MSO_ANCHOR.MIDDLE
            p_nb = tf_nb.paragraphs[0]
            p_nb.alignment = PP_ALIGN.CENTER
            p_nb.text = num_str
            p_nb.font.size = Pt(12)
            p_nb.font.bold = True
            p_nb.font.color.rgb = colors["accent_text"]

            tb_node = s6.shapes.add_textbox(Inches(s_left + 0.18), Inches(2.62), Inches(step_w - 0.36), Inches(3.45))
            tf_n = tb_node.text_frame
            tf_n.word_wrap = True
            tf_n.margin_left = Inches(0)
            tf_n.margin_right = Inches(0)
            p_nt = tf_n.paragraphs[0]
            p_nt.text = stitle
            p_nt.font.bold = True
            p_nt.font.size = Pt(14)
            p_nt.font.color.rgb = colors["accent"]

            p_nd = tf_n.add_paragraph()
            p_nd.text = sdesc[:145]
            p_nd.font.size = Pt(11.5)
            p_nd.font.color.rgb = colors["body_text"]
            p_nd.space_before = Pt(8)

        # =====================================================================
        # SLIDE 7: KEY GROUNDED TAKEAWAYS (2-COLUMN COMPARISON)
        # =====================================================================
        s7 = prs.slides.add_slide(blank_layout)
        add_chrome(s7, "Key Strategic Takeaways", f"Verified Insights & Stakeholder Alignment for {location}", slide_num=len(prs.slides))

        comp_gap = 0.35
        comp_w = (content_w_in - comp_gap) / 2.0

        left_bullets = bullets[:3] if bullets else [
            f"Established geographic & civic identity for {location}.",
            f"Verified public records across {len(sources)} consulted sources.",
        ]
        right_bullets = bullets[3:6] if len(bullets) > 3 else [
            f"Tailored communication framing for {audience}.",
            f"Aligned with {objective} priorities across {', '.join([c.title() for c in categories[:3]])}.",
            "Full source attribution preserved for transparent review."
        ]

        for col_idx, (c_head, c_list) in enumerate([
            ("Verified Grounded Highlights", left_bullets),
            ("Communication & Planning Focus", right_bullets)
        ]):
            lx = margin_x + col_idx * (comp_w + comp_gap)
            cp = s7.shapes.add_shape(MSO_SHAPE.ROUNDED_RECTANGLE, Inches(lx), Inches(1.6), Inches(comp_w), Inches(5.0))
            self._style_card(cp, colors, accent_border=(col_idx == 1))
            tf_cp = cp.text_frame
            self._set_card_padding(tf_cp, 0.26, 0.24, 0.24, 0.2)
            p_t = tf_cp.paragraphs[0]
            p_t.text = c_head
            p_t.font.bold = True
            p_t.font.size = Pt(16)
            p_t.font.color.rgb = colors["accent"]
            for item in c_list:
                p_i = tf_cp.add_paragraph()
                p_i.text = f"• {item}"
                p_i.font.size = Pt(12.5)
                p_i.font.color.rgb = colors["body_text"]
                p_i.space_before = Pt(10)

        # =====================================================================
        # SLIDE 8: EXECUTIVE BRIEFING STATEMENT (FIXED HIGH-CONTRAST ACCENT CARD)
        # =====================================================================
        s8 = prs.slides.add_slide(blank_layout)
        add_chrome(s8, "Executive Briefing Statement", f"Key Message for {audience}", slide_num=len(prs.slides))

        q_box = s8.shapes.add_shape(MSO_SHAPE.ROUNDED_RECTANGLE, Inches(margin_x), Inches(1.65), Inches(content_w_in), Inches(4.85))
        q_box.fill.solid()
        q_box.fill.fore_color.rgb = colors["accent"]
        q_box.line.fill.background()
        tf_q = q_box.text_frame
        self._set_card_padding(tf_q, 0.45, 0.45, 0.45, 0.35)

        p_qt = tf_q.paragraphs[0]
        p_qt.text = f"“Strategic Briefing: {location}”"
        p_qt.font.size = Pt(24)
        p_qt.font.bold = True
        p_qt.font.color.rgb = colors["accent_text"]

        p_qb = tf_q.add_paragraph()
        lead_quote = bullets[0] if bullets else f"Verified open-data intelligence compiled for {location}."
        p_qb.text = lead_quote
        p_qb.font.size = Pt(15)
        p_qb.font.color.rgb = colors["accent_text"]
        p_qb.space_before = Pt(16)

        p_qm = tf_q.add_paragraph()
        p_qm.text = f"Audience: {audience}   |   Objective: {objective}   |   Sources Consulted: {len(sources)}"
        p_qm.font.size = Pt(12.5)
        p_qm.font.bold = True
        p_qm.font.color.rgb = colors["accent_text"]
        p_qm.space_before = Pt(22)

        # =====================================================================
        # SLIDE 9 (OPTIONAL): OPERATING SCOPE & DATA DISCLOSURES
        # =====================================================================
        if include_limitations:
            s9 = prs.slides.add_slide(blank_layout)
            add_chrome(s9, "Operating Scope & Disclosures", "Verification Boundaries & Missing-Data Notice", slide_num=len(prs.slides))
            l_box = s9.shapes.add_shape(MSO_SHAPE.ROUNDED_RECTANGLE, Inches(margin_x), Inches(1.6), Inches(content_w_in), Inches(5.0))
            self._style_card(l_box, colors)
            tf_l = l_box.text_frame
            self._set_card_padding(tf_l, 0.3, 0.3, 0.26, 0.22)
            p_lt = tf_l.paragraphs[0]
            p_lt.text = "TRANSPARENCY & GROUNDING POLICY"
            p_lt.font.size = Pt(15)
            p_lt.font.bold = True
            p_lt.font.color.rgb = colors["accent"]

            disc_lines = [
                f"• Information synthesized strictly from verified public APIs and open repositories for {location}.",
                "• Zero-Hallucination Policy: Unverified statistics or absent municipal records are never fabricated.",
            ]
            if unavailable_categories:
                disc_lines.append(f"• Unavailable Public Categories: {', '.join([u.title() for u in unavailable_categories])} had limited or no public records.")
            else:
                disc_lines.append("• All requested topic categories returned accessible public reference records.")

            for dl in disc_lines:
                p_lb = tf_l.add_paragraph()
                p_lb.text = dl
                p_lb.font.size = Pt(13)
                p_lb.font.color.rgb = colors["body_text"]
                p_lb.space_before = Pt(10)

        # =====================================================================
        # SLIDE 10 (OPTIONAL): VERIFIED SOURCE REFERENCES
        # =====================================================================
        if include_sources:
            s10 = prs.slides.add_slide(blank_layout)
            add_chrome(s10, "Verified Source References", "Open-Data & Visual Attribution Trail", slide_num=len(prs.slides))
            s_box = s10.shapes.add_shape(MSO_SHAPE.ROUNDED_RECTANGLE, Inches(margin_x), Inches(1.6), Inches(content_w_in), Inches(5.0))
            self._style_card(s_box, colors)
            tf_s = s_box.text_frame
            self._set_card_padding(tf_s, 0.28, 0.28, 0.24, 0.2)

            p_sh = tf_s.paragraphs[0]
            p_sh.text = f"CONSULTED SOURCES ({len(sources)})"
            p_sh.font.size = Pt(14)
            p_sh.font.bold = True
            p_sh.font.color.rgb = colors["accent"]

            s_lines = [f"• {s.get('source_name', 'Open Data')}: {s.get('url', 'N/A')}" for s in sources[:7]]
            if not s_lines:
                s_lines.append("• OpenStreetMap Nominatim, Wikipedia REST API, Wikimedia Commons")
            for line in s_lines:
                p = tf_s.add_paragraph()
                p.text = line[:135]
                p.font.size = Pt(11.5)
                p.font.color.rgb = colors["body_text"]
                p.space_before = Pt(7)

        # =====================================================================
        # SLIDE 11: CLOSING HERO SLIDE
        # =====================================================================
        s11 = prs.slides.add_slide(blank_layout)
        set_slide_bg(s11, colors["cover_bg"])

        end_bar = s11.shapes.add_shape(MSO_SHAPE.RECTANGLE, Inches(0), Inches(0), Inches(slide_w_in), Inches(0.1))
        end_bar.fill.solid()
        end_bar.fill.fore_color.rgb = colors["accent"]
        end_bar.line.fill.background()

        c_fin = s11.shapes.add_textbox(Inches(margin_x), Inches(2.1), Inches(content_w_in), Inches(3.2))
        tf_fin = c_fin.text_frame
        tf_fin.word_wrap = True
        p_ft = tf_fin.paragraphs[0]
        p_ft.text = f"Thank You  •  {location} Briefing"
        p_ft.font.size = Pt(32)
        p_ft.font.bold = True
        p_ft.font.color.rgb = colors["cover_title"]

        p_fb = tf_fin.add_paragraph()
        p_fb.text = (
            f"Generated by TerraCiviq AI Content Transformation Studio  •  Theme: {theme_label}\n"
            f"Slides: {len(prs.slides)}  |  Embedded Photos: {embedded_images_count}  |  Sources Cited: {len(sources)}"
        )
        p_fb.font.size = Pt(14)
        p_fb.font.color.rgb = colors["cover_sub"]
        p_fb.space_before = Pt(14)

        return prs, embedded_images_count

    def generate_presentation_bytes(
        self,
        title: str,
        subtitle: str,
        location: str,
        content: str,
        categories: List[str],
        audience: str,
        objective: str,
        sources: List[Dict[str, Any]] = None,
        unavailable_categories: List[str] = None,
        theme: str = "zenithian_creative_flow",
        aspect_ratio: str = "16:9",
        include_sources: bool = True,
        include_limitations: bool = True,
        recent_events: List[Dict[str, Any]] = None,
        include_recent_events: bool = False,
        recent_events_timeframe: str = "7d",
        images: List[Dict[str, Any]] = None,
        chart_data: Dict[str, Any] = None,
        local_leadership: Dict[str, Any] = None,
        tourism_and_culture: Dict[str, Any] = None,
        categories_content: Dict[str, str] = None,
        geo_baseline: Dict[str, Any] = None,
    ) -> bytes:
        prs, _ = self._build_presentation(
            title=title,
            subtitle=subtitle,
            location=location,
            content=content,
            categories=categories,
            audience=audience,
            objective=objective,
            sources=sources,
            unavailable_categories=unavailable_categories,
            theme=theme,
            aspect_ratio=aspect_ratio,
            include_sources=include_sources,
            include_limitations=include_limitations,
            recent_events=recent_events,
            include_recent_events=include_recent_events,
            recent_events_timeframe=recent_events_timeframe,
            images=images,
            chart_data=chart_data,
            local_leadership=local_leadership,
            tourism_and_culture=tourism_and_culture,
            categories_content=categories_content,
            geo_baseline=geo_baseline,
        )
        stream = io.BytesIO()
        prs.save(stream)
        stream.seek(0)
        return stream.read()

    def generate_presentation_file(
        self,
        title: str,
        subtitle: str,
        location: str,
        content: str,
        categories: List[str],
        audience: str,
        objective: str,
        sources: List[Dict[str, Any]] = None,
        unavailable_categories: List[str] = None,
        theme: str = "zenithian_creative_flow",
        aspect_ratio: str = "16:9",
        include_sources: bool = True,
        include_limitations: bool = True,
        recent_events: List[Dict[str, Any]] = None,
        include_recent_events: bool = False,
        recent_events_timeframe: str = "7d",
        images: List[Dict[str, Any]] = None,
        chart_data: Dict[str, Any] = None,
        local_leadership: Dict[str, Any] = None,
        tourism_and_culture: Dict[str, Any] = None,
        categories_content: Dict[str, str] = None,
        geo_baseline: Dict[str, Any] = None,
    ) -> Dict[str, Any]:
        """
        Builds a Canva-inspired PowerPoint presentation using python-pptx, saves it to storage, and returns metadata.
        """
        prs, embedded_images_count = self._build_presentation(
            title=title,
            subtitle=subtitle,
            location=location,
            content=content,
            categories=categories,
            audience=audience,
            objective=objective,
            sources=sources,
            unavailable_categories=unavailable_categories,
            theme=theme,
            aspect_ratio=aspect_ratio,
            include_sources=include_sources,
            include_limitations=include_limitations,
            recent_events=recent_events,
            include_recent_events=include_recent_events,
            recent_events_timeframe=recent_events_timeframe,
            images=images,
            chart_data=chart_data,
            local_leadership=local_leadership,
            tourism_and_culture=tourism_and_culture,
            categories_content=categories_content,
            geo_baseline=geo_baseline,
        )

        presentation_id = str(uuid.uuid4())
        clean_loc = re.sub(r'[^a-zA-Z0-9_\-]+', '_', location).strip('_') or "Location"
        safe_name = f"TerraCiviq_{clean_loc}_{theme}_{presentation_id[:8]}.pptx"
        file_path = os.path.join(self.storage_dir, safe_name)
        prs.save(file_path)

        slide_count = len(prs.slides)
        storyboard = self.generate_storyboard(
            title=title,
            location=location,
            categories=categories,
            audience=audience,
            objective=objective,
            theme=theme,
            include_recent_events=include_recent_events,
            recent_events_timeframe=recent_events_timeframe
        )

        return {
            "presentation_id": presentation_id,
            "title": title,
            "location": location,
            "theme": theme,
            "aspect_ratio": aspect_ratio,
            "slide_count": slide_count,
            "embedded_images": embedded_images_count,
            "file_name": safe_name,
            "file_path": file_path,
            "file_size": os.path.getsize(file_path),
            "download_url": f"/api/presentations/{presentation_id}/download",
            "storyboard": storyboard,
            "slide_outline": [f"Slide {s['slide_number']}: {s['type']} ({s['layout_name']})" for s in storyboard]
        }


presentation_service = PresentationService()
