#!/usr/bin/env python3
"""
=============================================================================
Surestaff Mobile PWA — Technical Architecture & Stack Summary PDF Generator
=============================================================================
Description:
    Generates a clean, well-structured, presentation-ready PDF in Spanish
    explaining how the Surestaff Mobile PWA was built, the architecture flow,
    and why each technology (React, Vite PWA, Express, Prisma, PostgreSQL,
    Docker, Fly.io, etc.) was selected.

Output:
    Arquitectura_PWA_Surestaff.pdf (project root)
=============================================================================
"""

import os
from datetime import datetime
from typing import List, Tuple

from reportlab.lib import colors
from reportlab.lib.enums import TA_CENTER, TA_LEFT
from reportlab.lib.pagesizes import letter
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import inch
from reportlab.pdfgen import canvas
from reportlab.platypus import (
    PageBreak,
    Paragraph,
    SimpleDocTemplate,
    Spacer,
    Table,
    TableStyle,
)

# ---------------------------------------------------------------------------
# Color Palette (Corporate Navy & Modern Tech Blue)
# ---------------------------------------------------------------------------
NAVY_DARK = colors.HexColor("#0F172A")
NAVY_MID = colors.HexColor("#1E293B")
PRIMARY_BLUE = colors.HexColor("#1D4ED8")
ACCENT_BLUE = colors.HexColor("#0284C7")
ACCENT_TEAL = colors.HexColor("#0F766E")
TEXT_MAIN = colors.HexColor("#1E293B")
TEXT_MUTED = colors.HexColor("#475569")
BORDER_LIGHT = colors.HexColor("#CBD5E1")
BG_SOFT = colors.HexColor("#F8FAFC")
BG_BLUE_TINT = colors.HexColor("#EFF6FF")
BG_TEAL_TINT = colors.HexColor("#F0FDFA")
BG_AMBER_TINT = colors.HexColor("#FFFBEB")
BORDER_AMBER = colors.HexColor("#F59E0B")
WHITE = colors.white


class NumberedArchitectureCanvas(canvas.Canvas):
    """
    Two-pass ReportLab canvas that draws a subtle top accent stripe and
    consistent page-numbered footers across every page of the document.
    """

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self._saved_page_states: List[dict] = []

    def showPage(self) -> None:
        self._saved_page_states.append(dict(self.__dict__))
        self._startPage()

    def save(self) -> None:
        total_pages = len(self._saved_page_states)
        for state in self._saved_page_states:
            self.__dict__.update(state)
            self._draw_chrome(total_pages)
            super().showPage()
        super().save()

    def _draw_chrome(self, total_pages: int) -> None:
        """Draws the header accent line and page footer."""
        page_w, page_h = letter
        margin = 0.6 * inch

        # Subtle top brand bar
        self.saveState()
        self.setFillColor(PRIMARY_BLUE)
        self.rect(0, page_h - 6, page_w, 6, stroke=0, fill=1)

        # Footer divider line
        self.setStrokeColor(BORDER_LIGHT)
        self.setLineWidth(0.6)
        self.line(margin, 0.52 * inch, page_w - margin, 0.52 * inch)

        # Footer text
        self.setFont("Helvetica", 8)
        self.setFillColor(TEXT_MUTED)
        self.drawString(
            margin,
            0.35 * inch,
            "Surestaff Time Clock v2.0  |  Guía Resumida de Arquitectura PWA",
        )
        self.drawRightString(
            page_w - margin,
            0.35 * inch,
            f"Página {self._pageNumber} de {total_pages}",
        )
        self.restoreState()


def build_styles() -> dict:
    """Creates and returns all custom ParagraphStyles used in the document."""
    base = getSampleStyleSheet()

    return {
        "hero_kicker": ParagraphStyle(
            "HeroKicker",
            parent=base["Normal"],
            fontName="Helvetica-Bold",
            fontSize=8.5,
            leading=11,
            textColor=colors.HexColor("#93C5FD"),
            spaceAfter=4,
        ),
        "hero_title": ParagraphStyle(
            "HeroTitle",
            parent=base["Title"],
            fontName="Helvetica-Bold",
            fontSize=20,
            leading=24,
            textColor=WHITE,
            alignment=TA_LEFT,
            spaceAfter=5,
        ),
        "hero_subtitle": ParagraphStyle(
            "HeroSubtitle",
            parent=base["Normal"],
            fontName="Helvetica",
            fontSize=10,
            leading=14,
            textColor=colors.HexColor("#E2E8F0"),
        ),
        "section_title": ParagraphStyle(
            "SectionTitle",
            parent=base["Heading2"],
            fontName="Helvetica-Bold",
            fontSize=12.5,
            leading=16,
            textColor=NAVY_DARK,
            spaceBefore=10,
            spaceAfter=5,
        ),
        "subsection_title": ParagraphStyle(
            "SubsectionTitle",
            parent=base["Heading3"],
            fontName="Helvetica-Bold",
            fontSize=10.5,
            leading=13.5,
            textColor=PRIMARY_BLUE,
            spaceBefore=8,
            spaceAfter=4,
        ),
        "body": ParagraphStyle(
            "BodyTextCustom",
            parent=base["Normal"],
            fontName="Helvetica",
            fontSize=9.3,
            leading=13.5,
            textColor=TEXT_MAIN,
            spaceAfter=5,
        ),
        "bullet": ParagraphStyle(
            "BulletCustom",
            parent=base["Normal"],
            fontName="Helvetica",
            fontSize=9.2,
            leading=13,
            textColor=TEXT_MAIN,
            leftIndent=12,
            firstLineIndent=-8,
            spaceAfter=3.5,
        ),
        "table_header": ParagraphStyle(
            "TableHeader",
            parent=base["Normal"],
            fontName="Helvetica-Bold",
            fontSize=8.8,
            leading=11.5,
            textColor=WHITE,
        ),
        "table_cell_bold": ParagraphStyle(
            "TableCellBold",
            parent=base["Normal"],
            fontName="Helvetica-Bold",
            fontSize=8.6,
            leading=11.8,
            textColor=NAVY_DARK,
        ),
        "table_cell": ParagraphStyle(
            "TableCell",
            parent=base["Normal"],
            fontName="Helvetica",
            fontSize=8.5,
            leading=11.8,
            textColor=TEXT_MAIN,
        ),
        "flow_title": ParagraphStyle(
            "FlowTitle",
            parent=base["Normal"],
            fontName="Helvetica-Bold",
            fontSize=8.5,
            leading=10.5,
            textColor=PRIMARY_BLUE,
            alignment=TA_CENTER,
        ),
        "flow_desc": ParagraphStyle(
            "FlowDesc",
            parent=base["Normal"],
            fontName="Helvetica",
            fontSize=7.6,
            leading=9.8,
            textColor=TEXT_MUTED,
            alignment=TA_CENTER,
        ),
        "flow_arrow": ParagraphStyle(
            "FlowArrow",
            parent=base["Normal"],
            fontName="Helvetica-Bold",
            fontSize=13,
            leading=14,
            textColor=ACCENT_BLUE,
            alignment=TA_CENTER,
        ),
        "card_title": ParagraphStyle(
            "CardTitle",
            parent=base["Normal"],
            fontName="Helvetica-Bold",
            fontSize=9.4,
            leading=12,
            textColor=NAVY_DARK,
            spaceAfter=3,
        ),
        "card_body": ParagraphStyle(
            "CardBody",
            parent=base["Normal"],
            fontName="Helvetica",
            fontSize=8.5,
            leading=11.8,
            textColor=TEXT_MAIN,
        ),
        "callout_title": ParagraphStyle(
            "CalloutTitle",
            parent=base["Normal"],
            fontName="Helvetica-Bold",
            fontSize=9.3,
            leading=12,
            textColor=colors.HexColor("#92400E"),
            spaceAfter=3,
        ),
        "callout_body": ParagraphStyle(
            "CalloutBody",
            parent=base["Normal"],
            fontName="Helvetica-Oblique",
            fontSize=9.0,
            leading=13,
            textColor=NAVY_DARK,
        ),
    }


def make_section_header(title: str, styles: dict, content_width: float) -> Table:
    """Builds a clean section heading with a thin bottom accent rule."""
    tbl = Table([[Paragraph(title, styles["section_title"])]], colWidths=[content_width])
    tbl.setStyle(
        TableStyle(
            [
                ("LEFTPADDING", (0, 0), (-1, -1), 0),
                ("RIGHTPADDING", (0, 0), (-1, -1), 0),
                ("TOPPADDING", (0, 0), (-1, -1), 2),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 3),
                ("LINEBELOW", (0, 0), (-1, -1), 1.2, PRIMARY_BLUE),
            ]
        )
    )
    return tbl


def make_stack_table(
    rows: List[Tuple[str, str, str]],
    styles: dict,
    content_width: float,
    header_color=NAVY_DARK,
) -> Table:
    """
    Creates a clean 3-column technology breakdown table:
    [Tecnología | ¿Para qué se usa? | ¿Por qué se eligió?]
    """
    col_widths = [content_width * 0.23, content_width * 0.37, content_width * 0.40]
    table_data = [
        [
            Paragraph("Tecnología", styles["table_header"]),
            Paragraph("¿Para qué se usa?", styles["table_header"]),
            Paragraph("¿Por qué se eligió?", styles["table_header"]),
        ]
    ]

    for tech, purpose, reason in rows:
        table_data.append(
            [
                Paragraph(tech, styles["table_cell_bold"]),
                Paragraph(purpose, styles["table_cell"]),
                Paragraph(reason, styles["table_cell"]),
            ]
        )

    table = Table(table_data, colWidths=col_widths, repeatRows=1)
    table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), header_color),
                ("ROWBACKGROUNDS", (0, 1), (-1, -1), [WHITE, BG_SOFT]),
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
                ("LEFTPADDING", (0, 0), (-1, -1), 7),
                ("RIGHTPADDING", (0, 0), (-1, -1), 7),
                ("TOPPADDING", (0, 0), (-1, -1), 6),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 6),
                ("GRID", (0, 0), (-1, -1), 0.5, BORDER_LIGHT),
            ]
        )
    )
    return table


def make_flow_diagram(styles: dict, content_width: float) -> Table:
    """Renders a 5-stage horizontal architecture flow diagram."""
    box_w = content_width * 0.176
    arr_w = content_width * 0.03

    steps = [
        ("1. Teléfono", "React + Vite PWA<br/>(Instalable)"),
        ("2. Nube / HTTPS", "Fly.io<br/>(SSL automático)"),
        ("3. API Backend", "Node + Express<br/>(JWT + Zod)"),
        ("4. Capa ORM", "Prisma Client<br/>(Tipado seguro)"),
        ("5. Base de Datos", "PostgreSQL 16<br/>(Datos y nómina)"),
    ]

    row_cells = []
    for idx, (title, desc) in enumerate(steps):
        cell_content = [
            Paragraph(title, styles["flow_title"]),
            Spacer(1, 2),
            Paragraph(desc, styles["flow_desc"]),
        ]
        row_cells.append(cell_content)
        if idx < len(steps) - 1:
            row_cells.append(Paragraph("&rarr;", styles["flow_arrow"]))

    col_widths = [box_w, arr_w, box_w, arr_w, box_w, arr_w, box_w, arr_w, box_w]
    flow_tbl = Table([row_cells], colWidths=col_widths)

    style_cmds = [
        ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
        ("LEFTPADDING", (0, 0), (-1, -1), 4),
        ("RIGHTPADDING", (0, 0), (-1, -1), 4),
        ("TOPPADDING", (0, 0), (-1, -1), 7),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 7),
    ]
    for col_idx in (0, 2, 4, 6, 8):
        style_cmds.extend(
            [
                ("BACKGROUND", (col_idx, 0), (col_idx, 0), BG_BLUE_TINT),
                ("BOX", (col_idx, 0), (col_idx, 0), 0.9, ACCENT_BLUE),
            ]
        )

    flow_tbl.setStyle(TableStyle(style_cmds))
    return flow_tbl


def generate_pdf(output_path: str) -> None:
    """Assembles all sections and writes the final PDF to output_path."""
    margin = 0.6 * inch
    doc = SimpleDocTemplate(
        output_path,
        pagesize=letter,
        leftMargin=margin,
        rightMargin=margin,
        topMargin=0.55 * inch,
        bottomMargin=0.68 * inch,
        title="Arquitectura Técnica — Surestaff Mobile PWA",
        author="Surestaff Time Clock Engineering",
    )

    content_width = letter[0] - (2 * margin)
    styles = build_styles()
    story = []

    # =========================================================================
    # PAGE 1: OVERVIEW, ARCHITECTURE FLOW & HOW THE PWA WAS BUILT
    # =========================================================================
    today_str = datetime.now().strftime("%d/%m/%Y")
    hero_table = Table(
        [
            [
                Paragraph("DOCUMENTO TÉCNICO RESUMIDO  •  VERSIÓN 2.0", styles["hero_kicker"]),
            ],
            [
                Paragraph("Arquitectura de la PWA — Surestaff Time Clock", styles["hero_title"]),
            ],
            [
                Paragraph(
                    f"Guía clara para explicar cómo se construyó la aplicación móvil instalable, "
                    f"qué tecnologías se usaron y cuál es el propósito de cada una.  ({today_str})",
                    styles["hero_subtitle"],
                ),
            ],
        ],
        colWidths=[content_width],
    )
    hero_table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, -1), NAVY_DARK),
                ("LEFTPADDING", (0, 0), (-1, -1), 14),
                ("RIGHTPADDING", (0, 0), (-1, -1), 14),
                ("TOPPADDING", (0, 0), (0, 0), 12),
                ("BOTTOMPADDING", (0, -1), (0, -1), 12),
                ("TOPPADDING", (0, 1), (-1, -1), 1),
                ("BOTTOMPADDING", (0, 0), (-1, -2), 1),
            ]
        )
    )
    story.append(hero_table)
    story.append(Spacer(1, 12))

    # Section 1: What is it & Why PWA
    story.append(make_section_header("1. ¿Por qué se construyó como una PWA?", styles, content_width))
    story.append(Spacer(1, 5))
    story.append(
        Paragraph(
            "Una <b>PWA (Progressive Web App)</b> es una aplicación web diseñada para comportarse como una "
            "app nativa en teléfonos Android y iPhone. Se eligió este enfoque para el portal de empleados "
            "por tres razones prácticas:",
            styles["body"],
        )
    )
    story.append(
        Paragraph(
            "• <b>Sin fricción de tiendas:</b> No requiere pagar ni esperar aprobaciones de App Store o Google Play; "
            "el empleado abre el enlace y la instala en su pantalla de inicio en segundos.",
            styles["bullet"],
        )
    )
    story.append(
        Paragraph(
            "• <b>Actualizaciones inmediatas:</b> Al desplegar una mejora en el servidor, todos los empleados "
            "reciben la nueva versión automáticamente gracias al Service Worker.",
            styles["bullet"],
        )
    )
    story.append(
        Paragraph(
            "• <b>Un solo código base:</b> Funciona igual en iOS y Android con experiencia a pantalla completa "
            "(<i>standalone</i>), reduciendo tiempo de desarrollo y costos de mantenimiento.",
            styles["bullet"],
        )
    )
    story.append(Spacer(1, 8))

    # Section 2: End-to-End Flow
    story.append(make_section_header("2. Flujo del Sistema de Extremo a Extremo", styles, content_width))
    story.append(Spacer(1, 7))
    story.append(make_flow_diagram(styles, content_width))
    story.append(Spacer(1, 6))
    story.append(
        Paragraph(
            "La PWA vive en un módulo separado (<b>mobile-pwa/</b>), desacoplado del kiosko/panel administrativo "
            "(<b>frontend/</b>). En producción, el mismo servidor Express sirve la PWA bajo la ruta <b>/mobile</b> "
            "y expone una API versionada exclusiva en <b>/api/v1/mobile</b>.",
            styles["body"],
        )
    )
    story.append(Spacer(1, 6))

    # Section 3: How the PWA was built (3 Pillars)
    story.append(make_section_header("3. ¿Cómo se convirtió en una PWA instalable?", styles, content_width))
    story.append(Spacer(1, 6))

    pillars_data = [
        [
            [
                Paragraph("A. Web App Manifest", styles["card_title"]),
                Paragraph(
                    "Configurado en <b>vite.config.ts</b>. Define el nombre (<i>Surestaff Time Clock</i>), "
                    "colores, íconos (192px y 512px <i>maskable</i>), pantalla de bienvenida y el modo "
                    "<b>standalone</b> (abre sin barra de navegador).",
                    styles["card_body"],
                ),
            ],
            [
                Paragraph("B. Service Worker (Workbox)", styles["card_title"]),
                Paragraph(
                    "Generado automáticamente con <b>autoUpdate</b>. Guarda en caché los archivos visuales "
                    "(JS, CSS, imágenes) para carga instantánea, pero <b>excluye /api/</b> para que "
                    "los ponches y pagos sean siempre en vivo.",
                    styles["card_body"],
                ),
            ],
            [
                Paragraph("C. Experiencia Móvil", styles["card_title"]),
                Paragraph(
                    "Incluye un banner inteligente (<b>InstallPromptBanner</b>) que guía la instalación en "
                    "Android e iOS, navegación tipo app y descarga de recibos de pago en PDF directo al celular.",
                    styles["card_body"],
                ),
            ],
        ]
    ]
    pillar_w = content_width / 3.0
    pillars_tbl = Table(pillars_data, colWidths=[pillar_w, pillar_w, pillar_w])
    pillars_tbl.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, -1), BG_SOFT),
                ("BOX", (0, 0), (0, 0), 0.6, BORDER_LIGHT),
                ("BOX", (1, 0), (1, 0), 0.6, BORDER_LIGHT),
                ("BOX", (2, 0), (2, 0), 0.6, BORDER_LIGHT),
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
                ("LEFTPADDING", (0, 0), (-1, -1), 8),
                ("RIGHTPADDING", (0, 0), (-1, -1), 8),
                ("TOPPADDING", (0, 0), (-1, -1), 8),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 8),
            ]
        )
    )
    story.append(pillars_tbl)
    story.append(Spacer(1, 10))

    # Elevator Pitch Callout
    callout_tbl = Table(
        [
            [
                Paragraph("GUION RÁPIDO — CÓMO EXPLICARLO EN 30 SEGUNDOS", styles["callout_title"]),
            ],
            [
                Paragraph(
                    "\"Construimos el portal móvil como una PWA con React, TypeScript y Vite para que los empleados "
                    "la instalen directo en su teléfono sin depender de App Store. Se conecta de forma segura por HTTPS "
                    "a nuestra API en Node.js y Express, protegida con tokens JWT y validación Zod. Toda la información "
                    "de ponches, sucursales y pagos vive en PostgreSQL, administrada a través de Prisma ORM, y todo el "
                    "sistema corre empaquetado en Docker sobre Fly.io.\"",
                    styles["callout_body"],
                ),
            ],
        ],
        colWidths=[content_width],
    )
    callout_tbl.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, -1), BG_AMBER_TINT),
                ("LINEBEFORE", (0, 0), (0, -1), 3.5, BORDER_AMBER),
                ("BOX", (0, 0), (-1, -1), 0.5, colors.HexColor("#FDE68A")),
                ("LEFTPADDING", (0, 0), (-1, -1), 10),
                ("RIGHTPADDING", (0, 0), (-1, -1), 10),
                ("TOPPADDING", (0, 0), (0, 0), 8),
                ("BOTTOMPADDING", (0, -1), (0, -1), 8),
                ("TOPPADDING", (0, 1), (0, 1), 2),
                ("BOTTOMPADDING", (0, 0), (0, 0), 2),
            ]
        )
    )
    story.append(callout_tbl)

    # =========================================================================
    # PAGE 2: FRONTEND & BACKEND TECHNOLOGY STACK BREAKDOWN
    # =========================================================================
    story.append(PageBreak())
    story.append(make_section_header("4. Stack Tecnológico — Frontend y Backend", styles, content_width))
    story.append(Spacer(1, 4))
    story.append(
        Paragraph(
            "A continuación se detalla cada herramienta del proyecto, su función específica y la razón "
            "técnica por la cual fue seleccionada.",
            styles["body"],
        )
    )

    # Frontend Layer
    story.append(Paragraph("Capa 1: Frontend / Mobile PWA (Interfaz del Empleado)", styles["subsection_title"]))
    frontend_rows = [
        (
            "React 18 + TypeScript",
            "Construcción de todas las vistas (Dashboard, Horarios, Historial de Pagos, Perfil y Cambio de PIN).",
            "Permite dividir la app en componentes reutilizables. TypeScript detecta errores de datos antes de subir a producción.",
        ),
        (
            "Vite + vite-plugin-pwa",
            "Compila la app y genera automáticamente el Web App Manifest y el Service Worker (Workbox).",
            "Es mucho más rápido que herramientas antiguas y automatiza la configuración PWA siguiendo estándares modernos.",
        ),
        (
            "Tailwind CSS + Lucide React",
            "Diseño visual adaptable a pantallas móviles (mobile-first) e íconos vectoriales nítidos.",
            "Acelera el diseño manteniendo consistencia visual y generando archivos CSS muy livianos.",
        ),
        (
            "jsPDF",
            "Genera y descarga los recibos de pago (Pay Stubs) en formato PDF directamente en el teléfono.",
            "Evita sobrecargar el servidor generando PDFs en el cliente de forma instantánea.",
        ),
    ]
    story.append(make_stack_table(frontend_rows, styles, content_width, header_color=PRIMARY_BLUE))
    story.append(Spacer(1, 10))

    # Backend Layer
    story.append(Paragraph("Capa 2: Backend / API y Seguridad (Cerebro del Sistema)", styles["subsection_title"]))
    backend_rows = [
        (
            "Node.js + Express + TypeScript",
            "Servidor que expone los endpoints de la API (/api/v1/mobile y /api) y sirve los archivos compilados.",
            "Permite usar TypeScript en todo el proyecto con una arquitectura limpia en capas (rutas, controladores y servicios).",
        ),
        (
            "JWT + cookie-parser",
            "Autenticación de empleados mediante Access Tokens cortos y Refresh Tokens en cookies HttpOnly.",
            "Mantiene sesiones activas y seguras en móviles; además los Refresh Tokens se guardan en BD para poder revocarlos.",
        ),
        (
            "bcryptjs",
            "Encripta (hashea) los PINs de acceso de empleados y administradores.",
            "Estándar de seguridad: garantiza que ningún PIN se almacene en texto plano en la base de datos.",
        ),
        (
            "Zod",
            "Valida la estructura y el formato de todos los datos que entran a la API.",
            "Evita errores inesperados y protege la lógica de negocio rechazando peticiones mal formadas al instante.",
        ),
        (
            "Helmet, CORS y Rate Limit",
            "Cabeceras HTTP de seguridad, control de dominios permitidos y límite de peticiones por IP.",
            "Protege la API contra ataques comunes (fuerza bruta, accesos no autorizados y vulnerabilidades web).",
        ),
        (
            "SSE (Server-Sent Events)",
            "Envía actualizaciones en tiempo real del servidor hacia las pantallas conectadas.",
            "Más simple, ligero y estable que WebSockets para notificaciones unidireccionales en vivo.",
        ),
    ]
    story.append(make_stack_table(backend_rows, styles, content_width, header_color=NAVY_MID))

    # =========================================================================
    # PAGE 3: DATABASE, ORM, INFRASTRUCTURE & KEY BENEFITS
    # =========================================================================
    story.append(PageBreak())
    story.append(make_section_header("5. Base de Datos, ORM e Infraestructura", styles, content_width))
    story.append(Spacer(1, 5))

    # Database & ORM Layer
    story.append(Paragraph("Capa 3: Persistencia de Datos (PostgreSQL + Prisma)", styles["subsection_title"]))
    db_rows = [
        (
            "PostgreSQL 16",
            "Almacena sucursales, empleados, ponches, horarios, períodos de pago, recibos y tokens de sesión.",
            "Base de datos relacional empresarial: garantiza integridad de datos, precisión decimal exacta para salarios (Decimal 10,2), manejo nativo de zonas horarias (America/Chicago) e índices rápidos.",
        ),
        (
            "Prisma ORM",
            "Puente entre el código TypeScript y PostgreSQL (definido en schema.prisma).",
            "Genera consultas 100% tipadas, previene inyecciones SQL y controla los cambios de tablas mediante migraciones versionadas (prisma migrate deploy).",
        ),
    ]
    story.append(make_stack_table(db_rows, styles, content_width, header_color=ACCENT_TEAL))
    story.append(Spacer(1, 8))

    # Core Data Models Summary Strip
    models_tbl = Table(
        [
            [
                Paragraph(
                    "<b>Modelos principales en Prisma:</b>  "
                    "Branch (Sucursales)  •  Employee (Empleados)  •  Punch (Ponches)  •  "
                    "ShiftOverride (Turnos)  •  PayPeriod & PayStub (Nómina)  •  RefreshToken (Sesiones)",
                    styles["card_body"],
                )
            ]
        ],
        colWidths=[content_width],
    )
    models_tbl.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, -1), BG_TEAL_TINT),
                ("BOX", (0, 0), (-1, -1), 0.7, ACCENT_TEAL),
                ("LEFTPADDING", (0, 0), (-1, -1), 9),
                ("RIGHTPADDING", (0, 0), (-1, -1), 9),
                ("TOPPADDING", (0, 0), (-1, -1), 6),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 6),
            ]
        )
    )
    story.append(models_tbl)
    story.append(Spacer(1, 10))

    # Infrastructure Layer
    story.append(Paragraph("Capa 4: Infraestructura y Despliegue (Docker + Fly.io)", styles["subsection_title"]))
    infra_rows = [
        (
            "Docker + Docker Compose",
            "En local levanta PostgreSQL 16 idéntico a producción. En la nube compila los 3 proyectos (frontend, mobile-pwa y backend) en una sola imagen multi-stage.",
            "Elimina el clásico 'en mi computadora sí funciona': garantiza que desarrollo y producción corran en el mismo entorno exacto.",
        ),
        (
            "Fly.io + Fly Postgres",
            "Aloja la aplicación y la base de datos en producción con monitoreo continuo en /health.",
            "Ofrece HTTPS obligatorio (requisito indispensable para PWA), bajo costo operativo y ejecuta automáticamente las migraciones de Prisma antes de cada despliegue.",
        ),
    ]
    story.append(make_stack_table(infra_rows, styles, content_width, header_color=NAVY_DARK))
    story.append(Spacer(1, 12))

    # Section 6: Executive Benefits (2x2 Grid)
    story.append(make_section_header("6. Ventajas Clave de esta Arquitectura", styles, content_width))
    story.append(Spacer(1, 7))

    benefits_data = [
        [
            [
                Paragraph("1. Seguridad de Nivel Empresarial", styles["card_title"]),
                Paragraph(
                    "PINs encriptados con bcrypt, cookies HttpOnly, tokens revocables en base de datos, "
                    "validación Zod, HTTPS forzado y protección contra fuerza bruta.",
                    styles["card_body"],
                ),
            ],
            [
                Paragraph("2. Escalabilidad Multi-Sucursal", styles["card_title"]),
                Paragraph(
                    "El modelo relacional en PostgreSQL ya soporta múltiples sucursales (Branch), roles "
                    "administrativos y miles de registros de asistencia con índices optimizados.",
                    styles["card_body"],
                ),
            ],
        ],
        [
            [
                Paragraph("3. Bajo Costo y Despliegue Simple", styles["card_title"]),
                Paragraph(
                    "Un solo contenedor Docker sirve el Kiosko, la PWA Móvil y la API en Fly.io, "
                    "evitando pagar múltiples servidores o licencias de tiendas móviles.",
                    styles["card_body"],
                ),
            ],
            [
                Paragraph("4. Mantenimiento Rápido y Confiable", styles["card_title"]),
                Paragraph(
                    "TypeScript de punta a punta + Prisma ORM reducen drásticamente los errores en "
                    "producción y facilitan agregar nuevas funciones en el futuro.",
                    styles["card_body"],
                ),
            ],
        ],
    ]

    half_w = content_width / 2.0
    benefits_tbl = Table(benefits_data, colWidths=[half_w, half_w])
    benefits_tbl.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, -1), BG_SOFT),
                ("GRID", (0, 0), (-1, -1), 0.7, BORDER_LIGHT),
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
                ("LEFTPADDING", (0, 0), (-1, -1), 10),
                ("RIGHTPADDING", (0, 0), (-1, -1), 10),
                ("TOPPADDING", (0, 0), (-1, -1), 8),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 8),
            ]
        )
    )
    story.append(benefits_tbl)

    # Build the PDF using the custom numbered canvas
    doc.build(story, canvasmaker=NumberedArchitectureCanvas)


if __name__ == "__main__":
    project_root = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
    output_file = os.path.join(project_root, "Arquitectura_PWA_Surestaff.pdf")
    generate_pdf(output_file)
    print(f"PDF generated successfully at: {output_file}")
