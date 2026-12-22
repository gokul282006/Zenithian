import io
from datetime import datetime, timezone
from typing import Dict, Any, List, Optional
from docx import Document
from docx.shared import Pt, RGBColor
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle
from services.presentation_service import presentation_service


class OutputService:
    def generate_pptx(
        self,
        title: str,
        location: str,
        content: str,
        categories: List[str],
        audience: str,
        objective: str,
        sources: List[Dict[str, Any]],
        unavailable_categories: List[str],
        images: Optional[List[Dict[str, Any]]] = None,
        chart_data: Optional[Dict[str, Any]] = None,
        local_leadership: Optional[Dict[str, Any]] = None,
        tourism_and_culture: Optional[Dict[str, Any]] = None,
        recent_events: Optional[List[Dict[str, Any]]] = None,
        categories_content: Optional[Dict[str, str]] = None,
        geo_baseline: Optional[Dict[str, Any]] = None,
        theme: str = "zenithian_executive",
        aspect_ratio: str = "16:9",
    ) -> bytes:
        """
        Generates a styled, image-enriched PowerPoint presentation (.pptx) using the shared PresentationService engine.
        """
        return presentation_service.generate_presentation_bytes(
            title=title or f"Location Intelligence: {location}",
            subtitle=f"Audience: {audience}  |  Objective: {objective}",
            location=location,
            content=content,
            categories=categories,
            audience=audience,
            objective=objective,
            sources=sources or [],
            unavailable_categories=unavailable_categories or [],
            theme=theme,
            aspect_ratio=aspect_ratio,
            include_sources=True,
            include_limitations=True,
            recent_events=recent_events or [],
            include_recent_events=bool(recent_events),
            images=images or [],
            chart_data=chart_data,
            local_leadership=local_leadership,
            tourism_and_culture=tourism_and_culture,
            categories_content=categories_content or {},
            geo_baseline=geo_baseline,
        )

    def generate_pdf(
        self,
        title: str,
        location: str,
        content: str,
        audience: str = "Public",
        objective: str = "Report",
        sources: Optional[List[Dict[str, Any]]] = None,
        unavailable_categories: Optional[List[str]] = None,
    ) -> bytes:
        """Generate a structured Government / Public Intelligence PDF dossier using ReportLab."""
        buf = io.BytesIO()
        doc = SimpleDocTemplate(buf, pagesize=A4, leftMargin=44, rightMargin=44, topMargin=44, bottomMargin=44)
        styles = getSampleStyleSheet()

        h1 = ParagraphStyle("ZenH1", parent=styles["Heading1"], fontSize=18, textColor=colors.HexColor("#1E3A8A"), spaceAfter=8)
        h2 = ParagraphStyle("ZenH2", parent=styles["Heading2"], fontSize=12, textColor=colors.HexColor("#0F172A"), spaceBefore=12, spaceAfter=6)
        meta = ParagraphStyle("ZenMeta", parent=styles["Normal"], fontSize=9, textColor=colors.HexColor("#475569"), spaceAfter=12)
        body = ParagraphStyle("ZenBody", parent=styles["Normal"], fontSize=10, leading=14, textColor=colors.HexColor("#1E293B"), spaceAfter=6)

        def safe_xml(text: str) -> str:
            return (
                str(text or "")
                .replace("&", "&amp;")
                .replace("<", "&lt;")
                .replace(">", "&gt;")
            )

        story = [
            Paragraph(safe_xml(title or f"Intelligence Report — {location}"), h1),
            Paragraph(
                safe_xml(f"Target Location: {location} | Audience: {audience} | Objective: {objective} | Generated: {datetime.now(timezone.utc).strftime('%Y-%m-%d %H:%M UTC')}"),
                meta,
            ),
        ]

        for line in (content or "").splitlines():
            clean = line.strip()
            if not clean:
                story.append(Spacer(1, 5))
            elif clean.startswith("#"):
                story.append(Paragraph(safe_xml(clean.lstrip("#").strip()), h2))
            elif clean.startswith("- ") or clean.startswith("* "):
                story.append(Paragraph(f"&bull; {safe_xml(clean[2:].strip())}", body))
            else:
                story.append(Paragraph(safe_xml(clean), body))

        if unavailable_categories:
            story.append(Paragraph("Information Limitations Notice", h2))
            story.append(
                Paragraph(
                    safe_xml(f"Categories with no public records retrieved (not fabricated): {', '.join(unavailable_categories)}"),
                    body,
                )
            )

        if sources:
            story.append(Paragraph(f"Verified Source Citations ({len(sources[:15])})", h2))
            rows = [["Source / Publisher", "URL"]]
            for src in sources[:15]:
                rows.append([
                    Paragraph(safe_xml(src.get("source_name") or src.get("title") or "Source"), body),
                    Paragraph(safe_xml(src.get("url") or ""), meta),
                ])
            tbl = Table(rows, colWidths=[210, 290])
            tbl.setStyle(TableStyle([
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#EFF6FF")),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.HexColor("#1E3A8A")),
                ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#CBD5E1")),
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
                ("FONTSIZE", (0, 0), (-1, -1), 8),
            ]))
            story.append(tbl)

        doc.build(story)
        return buf.getvalue()

    def generate_docx(
        self,
        title: str,
        location: str,
        content: str,
        audience: str = "Public",
        objective: str = "Report",
        sources: Optional[List[Dict[str, Any]]] = None,
        unavailable_categories: Optional[List[str]] = None,
    ) -> bytes:
        """Generate an editable Government / Analytical Word document (.docx)."""
        document = Document()
        heading = document.add_heading(title or f"Location Intelligence: {location}", level=0)
        for run in heading.runs:
            run.font.color.rgb = RGBColor(30, 58, 138)

        meta_p = document.add_paragraph()
        meta_run = meta_p.add_run(
            f"Location: {location} | Audience: {audience} | Objective: {objective} | Generated: {datetime.now(timezone.utc).strftime('%Y-%m-%d %H:%M UTC')}"
        )
        meta_run.font.size = Pt(9)
        meta_run.font.color.rgb = RGBColor(100, 116, 139)

        for line in (content or "").splitlines():
            clean = line.strip()
            if not clean:
                continue
            if clean.startswith("#"):
                document.add_heading(clean.lstrip("#").strip(), level=2)
            elif clean.startswith("- ") or clean.startswith("* "):
                document.add_paragraph(clean[2:].strip(), style="List Bullet")
            else:
                document.add_paragraph(clean)

        if unavailable_categories:
            document.add_heading("Information Limitations Notice", level=2)
            document.add_paragraph(
                f"No public records were retrieved for: {', '.join(unavailable_categories)}. TerraCiviq AI strictly omits unverified claims."
            )

        if sources:
            document.add_heading(f"Verified Source Citations ({len(sources[:15])})", level=2)
            for src in sources[:15]:
                name = src.get("source_name") or src.get("title") or "Source"
                url = src.get("url") or ""
                document.add_paragraph(f"{name}: {url}", style="List Bullet")

        buf = io.BytesIO()
        document.save(buf)
        return buf.getvalue()


output_service = OutputService()
