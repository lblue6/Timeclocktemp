#!/usr/bin/env python3
"""
=============================================================================
Time Clock Temp — Executive Value Proposition & Proposal PDF for Fiber Drums
=============================================================================
Author: Senior Full-Stack & Enterprise Solutions Architect (Lblue inter Lab)
Description: Generates a polished, executive-grade two-page PDF business case
             featuring the official "Time Clock Temp" application title and
             icon in the hero header, the "Lblue inter Lab" company banner
             in the footer, and an automatic vertical space distribution engine
             so every page is airy, well-proportioned, and fills the page
             cleanly down to the footer without cramped text or bottom gaps.
Output: Fiber_Drums_Executive_Proposal.pdf
=============================================================================
"""

import os
import sys
from collections import deque
from datetime import datetime
from typing import List, Optional, Tuple

from PIL import Image as PILImage
from reportlab.lib import colors
from reportlab.lib.pagesizes import letter
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import inch
from reportlab.lib.utils import ImageReader
from reportlab.pdfgen import canvas
from reportlab.platypus import (
    Flowable,
    Image,
    PageBreak,
    Paragraph,
    SimpleDocTemplate,
    Spacer,
    Table,
    TableStyle,
)


class ExecutiveProposalCanvas(canvas.Canvas):
    """
    Custom two-pass ReportLab canvas that renders a corporate top accent bar
    and dynamic page-numbered footers branded with Lblue inter Lab & Time Clock Temp.
    """

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self._saved_page_states = []

    def showPage(self):
        """Captures the current page state before advancing to the next page."""
        self._saved_page_states.append(dict(self.__dict__))
        self._startPage()

    def save(self):
        """Renders headers and footers across all captured pages before saving."""
        total_pages = len(self._saved_page_states)
        for state in self._saved_page_states:
            self.__dict__.update(state)
            self._draw_page_chrome(total_pages)
            super().showPage()
        super().save()

    def _draw_page_chrome(self, total_pages: int) -> None:
        """Draws the top accent bar and bottom running footer on every page."""
        self.saveState()

        # Top Dual-Tone Corporate Accent Bar
        self.setFillColor(colors.HexColor("#0F172A"))  # Slate 900
        self.rect(0, 11 * inch - 8, 8.5 * inch, 8, fill=1, stroke=0)
        self.setFillColor(colors.HexColor("#0284C7"))  # Sky 600
        self.rect(0, 11 * inch - 11, 8.5 * inch, 3, fill=1, stroke=0)

        # Bottom Running Footer Separator Line
        self.setStrokeColor(colors.HexColor("#CBD5E1"))  # Slate 300
        self.setLineWidth(0.75)
        self.line(36, 36, 8.5 * inch - 36, 36)

        # Footer Metadata Typography featuring Lblue inter Lab & Time Clock Temp
        self.setFont("Helvetica-Bold", 8.2)
        self.setFillColor(colors.HexColor("#0F172A"))
        self.drawString(36, 22, "Lblue inter Lab")

        self.setFont("Helvetica", 8.2)
        self.setFillColor(colors.HexColor("#64748B"))  # Slate 500
        self.drawString(
            104,
            22,
            "•  Time Clock Temp  |  Prepared Exclusively for Fiber Drums",
        )

        footer_right = (
            f"Lblue inter Lab Executive Proposal  •  Page {self._pageNumber} of {total_pages}"
        )
        self.drawRightString(8.5 * inch - 36, 22, footer_right)

        self.restoreState()


def prepare_hero_icon(
    src_path: str, dst_path: str, bg_rgb: Tuple[int, int, int] = (15, 23, 42)
) -> str:
    """
    Flood-fills only the exterior white background around the Time Clock Temp
    icon with the exact Hero Banner dark navy color (#0F172A) while preserving
    all internal white details (such as the timecard and clock hands), and crops
    tight margins around the icon.
    """
    if not os.path.exists(src_path):
        return src_path

    try:
        img = PILImage.open(src_path).convert("RGBA")
        width, height = img.size
        pixels = img.load()

        visited = [[False] * height for _ in range(width)]
        queue = deque()

        for x in range(width):
            queue.append((x, 0))
            queue.append((x, height - 1))
        for y in range(height):
            queue.append((0, y))
            queue.append((width - 1, y))

        def is_exterior_white(r: int, g: int, b: int, a: int) -> bool:
            return a < 30 or (r > 235 and g > 235 and b > 235)

        while queue:
            cx, cy = queue.popleft()
            if cx < 0 or cx >= width or cy < 0 or cy >= height:
                continue
            if visited[cx][cy]:
                continue
            visited[cx][cy] = True

            r, g, b, a = pixels[cx, cy]
            if is_exterior_white(r, g, b, a):
                pixels[cx, cy] = (bg_rgb[0], bg_rgb[1], bg_rgb[2], 255)
                queue.append((cx + 1, cy))
                queue.append((cx - 1, cy))
                queue.append((cx, cy + 1))
                queue.append((cx, cy - 1))

        min_x, min_y, max_x, max_y = width, height, 0, 0
        for y in range(height):
            for x in range(width):
                if not visited[x][y]:
                    if x < min_x:
                        min_x = x
                    if x > max_x:
                        max_x = x
                    if y < min_y:
                        min_y = y
                    if y > max_y:
                        max_y = y

        pad = 12
        crop_box = (
            max(0, min_x - pad),
            max(0, min_y - pad),
            min(width, max_x + pad),
            min(height, max_y + pad),
        )
        cropped = img.crop(crop_box).convert("RGB")
        cropped.save(dst_path, format="PNG")
        return dst_path
    except Exception as exc:
        print(f"[Warning] Icon preprocessing skipped: {exc}")
        return src_path


def build_scaled_image(
    image_path: str,
    target_width: float,
    max_height: float,
    h_align: str = "CENTER",
) -> Optional[Image]:
    """
    Loads an image from disk and scales it proportionally within the given
    bounding box (target_width x max_height) to prevent aspect-ratio distortion.
    """
    if not os.path.exists(image_path):
        return None

    try:
        reader = ImageReader(image_path)
        orig_width, orig_height = reader.getSize()
        aspect_ratio = orig_height / float(orig_width)

        computed_width = target_width
        computed_height = computed_width * aspect_ratio

        if computed_height > max_height:
            computed_height = max_height
            computed_width = computed_height / aspect_ratio

        img = Image(image_path, width=computed_width, height=computed_height)
        img.hAlign = h_align
        return img
    except Exception as exc:
        print(f"[Warning] Could not load image '{image_path}': {exc}")
        return None


def auto_balance_page_vertical_space(
    flowables: List[Flowable],
    avail_width: float,
    target_page_height: float,
) -> List[Flowable]:
    """
    Measures the exact vertical height of all non-Spacer flowables on a page
    (including Paragraph spaceBefore/spaceAfter) and distributes the remaining
    vertical budget proportionally across all Spacer elements so the content
    fills the page evenly from top to bottom with zero bottom gap and zero
    page overflow.
    """
    fixed_height = 0.0
    spacer_indices: List[int] = []
    spacer_weights: List[float] = []

    for idx, item in enumerate(flowables):
        if isinstance(item, Spacer):
            spacer_indices.append(idx)
            spacer_weights.append(max(1.0, float(item.height)))
        else:
            _, h = item.wrap(avail_width, target_page_height)
            space_before = getattr(item, "getSpaceBefore", lambda: 0)() or 0
            space_after = getattr(item, "getSpaceAfter", lambda: 0)() or 0
            fixed_height += h + space_before + space_after

    remaining = max(0.0, target_page_height - fixed_height - 6.0)
    total_weight = sum(spacer_weights)

    if total_weight > 0:
        for idx, weight in zip(spacer_indices, spacer_weights):
            allocated = max(1.0, remaining * (weight / total_weight))
            flowables[idx] = Spacer(1, allocated)

    return flowables


def create_typography_styles() -> dict:
    """
    Defines an open, readable, executive-level typography hierarchy.
    """
    base = getSampleStyleSheet()

    return {
        "hero_badge": ParagraphStyle(
            "HeroBadge",
            parent=base["Normal"],
            fontName="Helvetica-Bold",
            fontSize=8.5,
            leading=11,
            textColor=colors.HexColor("#38BDF8"),  # Sky 400
        ),
        "app_brand_title": ParagraphStyle(
            "AppBrandTitle",
            parent=base["Normal"],
            fontName="Helvetica-Bold",
            fontSize=23,
            leading=27,
            textColor=colors.white,
        ),
        "hero_title": ParagraphStyle(
            "HeroTitle",
            parent=base["Normal"],
            fontName="Helvetica-Bold",
            fontSize=13,
            leading=16,
            textColor=colors.HexColor("#7DD3FC"),  # Sky 300
        ),
        "hero_subtitle": ParagraphStyle(
            "HeroSubtitle",
            parent=base["Normal"],
            fontName="Helvetica",
            fontSize=9.4,
            leading=13.2,
            textColor=colors.HexColor("#E2E8F0"),  # Slate 200
        ),
        "section_kicker": ParagraphStyle(
            "SectionKicker",
            parent=base["Normal"],
            fontName="Helvetica-Bold",
            fontSize=8.2,
            leading=10.5,
            textColor=colors.HexColor("#0284C7"),  # Sky 600
            spaceBefore=0,
            spaceAfter=3,
        ),
        "section_heading": ParagraphStyle(
            "SectionHeading",
            parent=base["Normal"],
            fontName="Helvetica-Bold",
            fontSize=12.8,
            leading=16,
            textColor=colors.HexColor("#0F172A"),  # Slate 900
            spaceAfter=6,
        ),
        "body": ParagraphStyle(
            "BodyParagraph",
            parent=base["Normal"],
            fontName="Helvetica",
            fontSize=9.3,
            leading=13.5,
            textColor=colors.HexColor("#334155"),  # Slate 700
            spaceAfter=4,
        ),
        "bullet_item": ParagraphStyle(
            "BulletItem",
            parent=base["Normal"],
            fontName="Helvetica",
            fontSize=9.1,
            leading=13.2,
            leftIndent=14,
            firstLineIndent=-9,
            textColor=colors.HexColor("#1E293B"),
            spaceAfter=4,
        ),
        "card_title": ParagraphStyle(
            "CardTitle",
            parent=base["Normal"],
            fontName="Helvetica-Bold",
            fontSize=9.6,
            leading=13,
            textColor=colors.HexColor("#0F172A"),
            spaceAfter=4,
        ),
        "card_body": ParagraphStyle(
            "CardBody",
            parent=base["Normal"],
            fontName="Helvetica",
            fontSize=8.8,
            leading=12.8,
            textColor=colors.HexColor("#475569"),
        ),
        "roi_metric": ParagraphStyle(
            "RoiMetric",
            parent=base["Normal"],
            fontName="Helvetica-Bold",
            fontSize=14.5,
            leading=18,
            textColor=colors.HexColor("#0284C7"),
            alignment=1,
        ),
        "roi_label": ParagraphStyle(
            "RoiLabel",
            parent=base["Normal"],
            fontName="Helvetica",
            fontSize=8.2,
            leading=11,
            textColor=colors.HexColor("#334155"),
            alignment=1,
        ),
        "th_left": ParagraphStyle(
            "TableHeaderLeft",
            parent=base["Normal"],
            fontName="Helvetica-Bold",
            fontSize=8.8,
            leading=11.5,
            textColor=colors.white,
            alignment=0,
        ),
        "td_metric": ParagraphStyle(
            "TableCellMetric",
            parent=base["Normal"],
            fontName="Helvetica-Bold",
            fontSize=8.6,
            leading=12,
            textColor=colors.HexColor("#0F172A"),
        ),
        "td_legacy": ParagraphStyle(
            "TableCellLegacy",
            parent=base["Normal"],
            fontName="Helvetica",
            fontSize=8.5,
            leading=12,
            textColor=colors.HexColor("#991B1B"),  # Red 800
        ),
        "td_modern": ParagraphStyle(
            "TableCellModern",
            parent=base["Normal"],
            fontName="Helvetica-Bold",
            fontSize=8.5,
            leading=12,
            textColor=colors.HexColor("#065F46"),  # Emerald 800
        ),
        "caption": ParagraphStyle(
            "ScreenshotCaption",
            parent=base["Normal"],
            fontName="Helvetica-Bold",
            fontSize=8.0,
            leading=10.8,
            textColor=colors.HexColor("#334155"),
            alignment=1,
        ),
        "cta_title": ParagraphStyle(
            "CtaTitle",
            parent=base["Normal"],
            fontName="Helvetica-Bold",
            fontSize=10.8,
            leading=14,
            textColor=colors.white,
            spaceAfter=3,
        ),
        "cta_body": ParagraphStyle(
            "CtaBody",
            parent=base["Normal"],
            fontName="Helvetica",
            fontSize=8.7,
            leading=12.4,
            textColor=colors.HexColor("#E2E8F0"),
        ),
        "footer_brand_bar": ParagraphStyle(
            "FooterBrandBar",
            parent=base["Normal"],
            fontName="Helvetica-Bold",
            fontSize=8.5,
            leading=11,
            textColor=colors.HexColor("#38BDF8"),
            alignment=1,
        ),
    }


def generate_fiber_drums_proposal_pdf(output_pdf_path: str, project_root: str) -> str:
    """
    Constructs and compiles the complete 2-page Executive Proposal PDF for
    Fiber Drums with auto-balanced vertical spacing on both pages.
    """
    styles = create_typography_styles()
    issue_date = datetime.now().strftime("%B %d, %Y")
    screenshots_dir = os.path.join(project_root, "docs", "screenshots")

    top_margin = 22
    bottom_margin = 42
    left_margin = 36
    right_margin = 36

    # SimpleDocTemplate Frame subtracts 6pt padding on all 4 sides (12pt width, 12pt height)
    avail_width = letter[0] - left_margin - right_margin - 12.0  # 528 pt exact frame width
    avail_height = letter[1] - top_margin - bottom_margin - 12.0  # 716 pt exact frame height
    target_fill_height = avail_height - 6.0

    doc = SimpleDocTemplate(
        output_pdf_path,
        pagesize=letter,
        leftMargin=left_margin,
        rightMargin=right_margin,
        topMargin=top_margin,
        bottomMargin=bottom_margin,
        title="Time Clock Temp — Fiber Drums Executive Proposal",
        author="Lblue inter Lab",
    )

    # =========================================================================
    # PAGE 1 FLOWABLES
    # =========================================================================
    page1_flowables: List[Flowable] = []

    raw_icon_path = os.path.join(screenshots_dir, "timeclock-temp-icon.png")
    processed_icon_path = os.path.join(
        screenshots_dir, "timeclock-temp-icon-hero.png"
    )
    icon_path = prepare_hero_icon(raw_icon_path, processed_icon_path)
    app_icon = build_scaled_image(
        icon_path, target_width=1.05 * inch, max_height=1.05 * inch, h_align="CENTER"
    )

    hero_text_stack = [
        Paragraph(
            f"EXECUTIVE VALUE PROPOSITION  &bull;  PREPARED FOR FIBER DRUMS  &bull;  {issue_date.upper()}",
            styles["hero_badge"],
        ),
        Spacer(1, 4),
        Paragraph("Time Clock Temp", styles["app_brand_title"]),
        Spacer(1, 3),
        Paragraph(
            "Modernizing Workforce Time &amp; Attendance at Fiber Drums",
            styles["hero_title"],
        ),
        Spacer(1, 4),
        Paragraph(
            "Replacing Manual Paper Punch Cards with Real-Time, Any-Device Workforce Intelligence "
            "Tailored for High-Volume Drum Reconditioning Operations.",
            styles["hero_subtitle"],
        ),
    ]

    if app_icon:
        hero_table = Table(
            [[app_icon, hero_text_stack]],
            colWidths=[1.25 * inch, 6.25 * inch],
        )
    else:
        hero_table = Table([[hero_text_stack]], colWidths=[7.5 * inch])

    hero_table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, -1), colors.HexColor("#0F172A")),
                ("BORDER", (0, 0), (-1, -1), 1, colors.HexColor("#1E293B")),
                ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                ("ALIGN", (0, 0), (0, 0), "CENTER"),
                ("LEFTPADDING", (0, 0), (-1, -1), 14),
                ("RIGHTPADDING", (0, 0), (-1, -1), 16),
                ("TOPPADDING", (0, 0), (-1, -1), 14),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 14),
            ]
        )
    )
    page1_flowables.append(hero_table)
    page1_flowables.append(Spacer(1, 14))

    # Section 01: The Opening Hook
    page1_flowables.append(
        Paragraph("01  •  THE EXECUTIVE QUESTION", styles["section_kicker"])
    )
    page1_flowables.append(
        Paragraph(
            "What Is Your Time Worth? (In a Company, It Easily Runs into Hundreds of Dollars)",
            styles["section_heading"],
        )
    )

    hook_callout = [
        [
            Paragraph(
                "“In a fast-paced industrial reconditioning operation like <b>Fiber Drums</b>, leadership and "
                "administrative time is valued at <b>hundreds of dollars per hour</b>. Every hour spent deciphering "
                "paper punch cards in a back office is an hour taken away from drum reconditioning throughput, "
                "logistics coordination, quality assurance, and client delivery.”",
                styles["body"],
            )
        ]
    ]
    hook_table = Table(hook_callout, colWidths=[7.5 * inch])
    hook_table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, -1), colors.HexColor("#F0F9FF")),
                ("LINEBEFORE", (0, 0), (0, -1), 4, colors.HexColor("#0284C7")),
                ("BOX", (0, 0), (-1, -1), 0.5, colors.HexColor("#BAE6FD")),
                ("LEFTPADDING", (0, 0), (-1, -1), 14),
                ("RIGHTPADDING", (0, 0), (-1, -1), 14),
                ("TOPPADDING", (0, 0), (-1, -1), 10),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 8),
            ]
        )
    )
    page1_flowables.append(hook_table)
    page1_flowables.append(Spacer(1, 10))

    page1_flowables.append(
        Paragraph(
            "Despite running a specialized reconditioning facility, relying on a legacy mechanical punch clock forces "
            "your team into a costly, repetitive administrative bottleneck every single pay period:",
            styles["body"],
        )
    )

    pain_points = [
        "<b>Manual Card-by-Card Inspection &amp; Note-Taking:</b> Supervisors or payroll personnel must physically pull "
        "every employee's paper card, read faded or overlapping ink stamps, and manually write down daily clock-in "
        "and clock-out times—a tedious process prone to human transcription and math errors.",
        "<b>Tethered to a Single Physical Office:</b> Reviewing attendance or preparing payroll requires being "
        "physically present in a specific office where the paper cards are stored. If a manager is on the plant floor, "
        "in another building, or off-site, they have zero visibility into who is currently working.",
        "<b>Recurring Paper Card &amp; Ink Ribbon Expenses:</b> Mechanical clocks demand continuous spending on "
        "replacement cardstock punch cards, ink ribbons, and hardware upkeep—expenses that add zero operational value.",
    ]
    for point in pain_points:
        page1_flowables.append(Paragraph(f"&bull;  {point}", styles["bullet_item"]))

    page1_flowables.append(Spacer(1, 14))

    # Section 02: Digital Transformation
    page1_flowables.append(
        Paragraph("02  •  DIGITAL WORKFORCE TRANSFORMATION", styles["section_kicker"])
    )
    page1_flowables.append(
        Paragraph(
            "Monitor Any Employee's Punch Schedule — From Anywhere, On Any Device",
            styles["section_heading"],
        )
    )
    page1_flowables.append(
        Paragraph(
            "<b>Time Clock Temp</b> replaces physical punch cards with an industrial-grade digital Kiosk and a live, "
            "cloud-synchronized Admin Portal engineered by <b>Lblue inter Lab</b> specifically for plant and temporary "
            "workforce environments:",
            styles["body"],
        )
    )
    page1_flowables.append(Spacer(1, 6))

    feature_grid_data = [
        [
            [
                Paragraph(
                    "1. Real-Time Visibility Anywhere &amp; On Any Device",
                    styles["card_title"],
                ),
                Paragraph(
                    "Whether walking the reconditioning bay with a tablet, working from your main office PC, or "
                    "checking in remotely from your smartphone, managers can monitor live employee statuses "
                    "(<b>Working Now</b>, <b>Late</b>, <b>Completed</b>, <b>Off</b>, or <b>Vacation</b>) the exact "
                    "second a punch occurs.",
                    styles["card_body"],
                ),
            ],
            [
                Paragraph(
                    "2. Automated Shift Math &amp; 1-Click Payroll CSV",
                    styles["card_title"],
                ),
                Paragraph(
                    "Stop calculating hours by hand. The system automatically pairs daily punches, applies configurable "
                    "weekday and Saturday shift grace-window rounding, deducts 30-minute unpaid meal breaks on shifts "
                    "of 6+ hours, and exports payroll-ready CSV reports in one click.",
                    styles["card_body"],
                ),
            ],
        ],
        [
            [
                Paragraph(
                    "3. Hardware Security Lock (Anti-Fraud Protection)",
                    styles["card_title"],
                ),
                Paragraph(
                    "While management can monitor attendance from anywhere, employees <b>cannot</b> punch in from "
                    "personal mobile phones. Our <b>Authorized Hardware Lock</b> binds punching exclusively to "
                    "approved plant tablets/terminals inside Fiber Drums via a Master Pairing Key.",
                    styles["card_body"],
                ),
            ],
            [
                Paragraph(
                    "4. Punctuality Analytics &amp; 50-Hour Goal Tracking",
                    styles["card_title"],
                ),
                Paragraph(
                    "Built-in visual charts track Monday–Friday attendance rates, on-time arrival percentages, "
                    "50-hour mandatory schedules (40h Regular + 10h Overtime), and Saturday bonus shifts—allowing "
                    "leadership to spot attendance trends or filter by any individual worker instantly.",
                    styles["card_body"],
                ),
            ],
        ],
    ]

    feature_table = Table(feature_grid_data, colWidths=[3.75 * inch, 3.75 * inch])
    feature_table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, -1), colors.HexColor("#F8FAFC")),
                ("BOX", (0, 0), (-1, -1), 1, colors.HexColor("#CBD5E1")),
                ("INNERGRID", (0, 0), (-1, -1), 0.75, colors.HexColor("#E2E8F0")),
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
                ("LEFTPADDING", (0, 0), (-1, -1), 12),
                ("RIGHTPADDING", (0, 0), (-1, -1), 12),
                ("TOPPADDING", (0, 0), (-1, -1), 8.5),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 8.5),
            ]
        )
    )
    page1_flowables.append(feature_table)
    page1_flowables.append(Spacer(1, 14))

    # ROI Bar at bottom of Page 1
    roi_bar_data = [
        [
            [
                Paragraph("100% Eliminated", styles["roi_metric"]),
                Paragraph(
                    "Paper Cards &amp; Ink Ribbon Costs", styles["roi_label"]
                ),
            ],
            [
                Paragraph("4–6 Hours Saved", styles["roi_metric"]),
                Paragraph(
                    "Per Week in Manual Timecard Audits", styles["roi_label"]
                ),
            ],
            [
                Paragraph("24/7 Live Access", styles["roi_metric"]),
                Paragraph(
                    "From Any Phone, Tablet, or PC", styles["roi_label"]
                ),
            ],
            [
                Paragraph("3 Languages", styles["roi_metric"]),
                Paragraph(
                    "English, Español &amp; Français Kiosk", styles["roi_label"]
                ),
            ],
        ]
    ]

    roi_table = Table(
        roi_bar_data,
        colWidths=[1.875 * inch, 1.875 * inch, 1.875 * inch, 1.875 * inch],
    )
    roi_table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, -1), colors.HexColor("#F1F5F9")),
                ("BOX", (0, 0), (-1, -1), 1, colors.HexColor("#94A3B8")),
                ("INNERGRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#CBD5E1")),
                ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                ("TOPPADDING", (0, 0), (-1, -1), 9),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 9),
            ]
        )
    )
    page1_flowables.append(roi_table)

    # Auto-balance Page 1 so it fills the full height comfortably without overflowing
    page1_flowables = auto_balance_page_vertical_space(
        page1_flowables, avail_width, target_fill_height - 2.0
    )

    # =========================================================================
    # PAGE 2 FLOWABLES
    # =========================================================================
    page2_flowables: List[Flowable] = []

    page2_flowables.append(
        Paragraph("03  •  OPERATIONAL BENCHMARK", styles["section_kicker"])
    )
    page2_flowables.append(
        Paragraph(
            "Side-by-Side Comparison: Paper Punch Cards vs. Time Clock Temp",
            styles["section_heading"],
        )
    )
    page2_flowables.append(Spacer(1, 4))

    comparison_rows = [
        [
            Paragraph("Operational Dimension", styles["th_left"]),
            Paragraph("Legacy Paper Punch Cards", styles["th_left"]),
            Paragraph("Time Clock Temp (Digital Platform)", styles["th_left"]),
        ],
        [
            Paragraph("Weekly Payroll Processing", styles["td_metric"]),
            Paragraph(
                "Hours spent manually reading cards &amp; writing down times",
                styles["td_legacy"],
            ),
            Paragraph(
                "Instant automated shift totals &amp; 1-click CSV export",
                styles["td_modern"],
            ),
        ],
        [
            Paragraph("Where You Can Check Attendance", styles["td_metric"]),
            Paragraph(
                "Locked to a single specific office where cards are kept",
                styles["td_legacy"],
            ),
            Paragraph(
                "Anywhere, 24/7 — Desktop, Laptop, Tablet, or Smartphone",
                styles["td_modern"],
            ),
        ],
        [
            Paragraph("Paper &amp; Ink Consumables", styles["td_metric"]),
            Paragraph(
                "Recurring expense for cardstock punch cards &amp; ink ribbons",
                styles["td_legacy"],
            ),
            Paragraph(
                "$0 Ongoing Consumables (100% digital touch-screen Kiosk)",
                styles["td_modern"],
            ),
        ],
        [
            Paragraph("Lunch &amp; Shift Rounding Rules", styles["td_metric"]),
            Paragraph(
                "Calculated by hand per employee; high risk of human error",
                styles["td_legacy"],
            ),
            Paragraph(
                "Automated 30-min meal deduction &amp; grace-window rounding",
                styles["td_modern"],
            ),
        ],
        [
            Paragraph("Duplicate or Accidental Punches", styles["td_metric"]),
            Paragraph(
                "Overlapping ink stamps ruin the card and require guesswork",
                styles["td_legacy"],
            ),
            Paragraph(
                "Smart cooldown &amp; 1-hour minimum shift lock prevent errors",
                styles["td_modern"],
            ),
        ],
        [
            Paragraph("Punctuality &amp; Overtime Insights", styles["td_metric"]),
            Paragraph(
                "Discovered only after the week is already over",
                styles["td_legacy"],
            ),
            Paragraph(
                "Live KPI gauges for On-Time Rate &amp; 50h (40h+10h OT) goals",
                styles["td_modern"],
            ),
        ],
    ]

    comp_table = Table(
        comparison_rows, colWidths=[1.95 * inch, 2.65 * inch, 2.90 * inch]
    )
    comp_style = [
        ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#0F172A")),
        ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
        ("TOPPADDING", (0, 0), (-1, 0), 5.5),
        ("BOTTOMPADDING", (0, 0), (-1, 0), 5.5),
        ("TOPPADDING", (0, 1), (-1, -1), 3.8),
        ("BOTTOMPADDING", (0, 1), (-1, -1), 3.8),
        ("LEFTPADDING", (0, 0), (-1, -1), 9),
        ("RIGHTPADDING", (0, 0), (-1, -1), 9),
        ("INNERGRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#CBD5E1")),
        ("BOX", (0, 0), (-1, -1), 1, colors.HexColor("#94A3B8")),
    ]
    for row_idx in range(1, len(comparison_rows)):
        bg = (
            colors.HexColor("#F8FAFC")
            if row_idx % 2 == 0
            else colors.white
        )
        comp_style.append(("BACKGROUND", (0, row_idx), (-1, row_idx), bg))

    comp_table.setStyle(TableStyle(comp_style))
    page2_flowables.append(comp_table)
    page2_flowables.append(Spacer(1, 18))

    # Section 04: Visual Platform Architecture
    page2_flowables.append(
        Paragraph("04  •  PRODUCTION-READY INTERFACE PREVIEW", styles["section_kicker"])
    )
    page2_flowables.append(
        Paragraph(
            "Time Clock Temp — Built for the Reconditioning Floor &amp; Executive Clarity",
            styles["section_heading"],
        )
    )
    page2_flowables.append(Spacer(1, 4))

    kiosk_img = build_scaled_image(
        os.path.join(screenshots_dir, "kiosk-terminal.png"),
        target_width=2.15 * inch,
        max_height=0.96 * inch,
    )
    timecards_img = build_scaled_image(
        os.path.join(screenshots_dir, "admin-timecards-dashboard.png"),
        target_width=2.15 * inch,
        max_height=0.96 * inch,
    )
    analytics_img = build_scaled_image(
        os.path.join(screenshots_dir, "admin-punctuality-efficiency.png"),
        target_width=2.15 * inch,
        max_height=0.96 * inch,
    )

    if kiosk_img and timecards_img and analytics_img:
        gallery_data = [
            [kiosk_img, timecards_img, analytics_img],
            [
                Paragraph(
                    "Touch Kiosk (EN / ES / FR)<br/><font size='7.5' color='#64748B'>"
                    "Fast Badge + PIN Sign-In on Plant Tablets</font>",
                    styles["caption"],
                ),
                Paragraph(
                    "Live Timecards &amp; Payroll Hub<br/><font size='7.5' color='#64748B'>"
                    "Automated Shift Hours &amp; Inline Editing</font>",
                    styles["caption"],
                ),
                Paragraph(
                    "Punctuality &amp; Efficiency KPIs<br/><font size='7.5' color='#64748B'>"
                    "On-Time Rings &amp; 50h Goal Tracking</font>",
                    styles["caption"],
                ),
            ],
        ]

        gallery_table = Table(
            gallery_data, colWidths=[2.5 * inch, 2.5 * inch, 2.5 * inch]
        )
        gallery_table.setStyle(
            TableStyle(
                [
                    ("BACKGROUND", (0, 0), (-1, -1), colors.HexColor("#F8FAFC")),
                    ("BOX", (0, 0), (-1, -1), 1, colors.HexColor("#E2E8F0")),
                    ("INNERGRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#E2E8F0")),
                    ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                    ("ALIGN", (0, 0), (-1, -1), "CENTER"),
                    ("TOPPADDING", (0, 0), (-1, -1), 5),
                    ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
                ]
            )
        )
        page2_flowables.append(gallery_table)
        page2_flowables.append(Spacer(1, 18))

    # Section 05: The Bottom Line + Lblue inter Lab Banner
    page2_flowables.append(
        Paragraph("05  •  THE BOTTOM LINE FOR FIBER DRUMS", styles["section_kicker"])
    )
    page2_flowables.append(
        Paragraph(
            "An Immediate Return on Executive Bandwidth &amp; Operational Control",
            styles["section_heading"],
        )
    )
    page2_flowables.append(
        Paragraph(
            "When you factor in the executive and administrative hours spent inspecting paper punch cards in a fixed "
            "office, correcting manual calculation mistakes, and continuously buying replacement cards and ink ribbons, "
            "<b>the legacy paper process is costing Fiber Drums thousands of dollars every year</b>. Transitioning to "
            "<b>Time Clock Temp</b> immediately reclaims those hours while giving leadership complete, real-time "
            "visibility over every shift from any device.",
            styles["body"],
        )
    )
    page2_flowables.append(Spacer(1, 6))

    cta_box_data = [
        [
            [
                Paragraph(
                    "Ready to Reclaim Your Time and Modernize Attendance at Fiber Drums?",
                    styles["cta_title"],
                ),
                Paragraph(
                    "<b>Zero Operational Disruption:</b> Time Clock Temp is pre-configured with Fiber Drums' temporary "
                    "and plant employee roster, custom shift rounding rules, and hardware security locks—ready for "
                    "immediate deployment on your plant floor tablets and administrative devices.",
                    styles["cta_body"],
                ),
            ]
        ]
    ]
    cta_table = Table(cta_box_data, colWidths=[7.5 * inch])
    cta_table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, -1), colors.HexColor("#0F172A")),
                ("LINEBEFORE", (0, 0), (0, -1), 5, colors.HexColor("#0284C7")),
                ("LEFTPADDING", (0, 0), (-1, -1), 14),
                ("RIGHTPADDING", (0, 0), (-1, -1), 14),
                ("TOPPADDING", (0, 0), (-1, -1), 7),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 7),
            ]
        )
    )
    page2_flowables.append(cta_table)
    page2_flowables.append(Spacer(1, 8))

    banner_path = os.path.join(screenshots_dir, "lblue-inter-lab-banner.jpg")
    lblue_banner_img = build_scaled_image(
        banner_path, target_width=6.20 * inch, max_height=1.18 * inch, h_align="CENTER"
    )
    if lblue_banner_img:
        banner_footer_table = Table(
            [
                [lblue_banner_img],
                [
                    Paragraph(
                        "ENGINEERED &amp; DELIVERED BY LBLUE INTER LAB  &bull;  ENTERPRISE SOFTWARE &amp; WORKFORCE AUTOMATION",
                        styles["footer_brand_bar"],
                    )
                ],
            ],
            colWidths=[7.5 * inch],
        )
        banner_footer_table.setStyle(
            TableStyle(
                [
                    ("BACKGROUND", (0, 0), (-1, -1), colors.HexColor("#061326")),
                    ("BOX", (0, 0), (-1, -1), 1, colors.HexColor("#0284C7")),
                    ("ALIGN", (0, 0), (-1, -1), "CENTER"),
                    ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                    ("LEFTPADDING", (0, 0), (-1, -1), 2),
                    ("RIGHTPADDING", (0, 0), (-1, -1), 2),
                    ("TOPPADDING", (0, 0), (0, 0), 2),
                    ("BOTTOMPADDING", (0, 0), (0, 0), 2),
                    ("TOPPADDING", (0, 1), (0, 1), 5),
                    ("BOTTOMPADDING", (0, 1), (0, 1), 6),
                ]
            )
        )
        page2_flowables.append(banner_footer_table)

    # Auto-balance Page 2 so it fills the full height down to the footer line
    page2_flowables = auto_balance_page_vertical_space(
        page2_flowables, avail_width, target_fill_height
    )

    story: List[Flowable] = []
    story.extend(page1_flowables)
    story.append(PageBreak())
    story.extend(page2_flowables)

    doc.build(story, canvasmaker=ExecutiveProposalCanvas)
    return output_pdf_path


if __name__ == "__main__":
    script_dir = os.path.dirname(os.path.abspath(__file__))
    root_dir = os.path.dirname(script_dir)

    default_output = os.path.join(root_dir, "Fiber_Drums_Executive_Proposal.pdf")
    target_path = sys.argv[1] if len(sys.argv) > 1 else default_output

    print(f"[INFO] Generating Executive Proposal PDF for Fiber Drums: {target_path}")
    generated_file = generate_fiber_drums_proposal_pdf(target_path, root_dir)
    print(f"[SUCCESS] PDF generated successfully at: {generated_file}")
