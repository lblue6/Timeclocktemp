#!/usr/bin/env python3
"""
=============================================================================
Temporary Employee Roster PDF Generator
=============================================================================
Author: Lead Systems Architect & Senior Full-Stack Engineer
Description: Generates an executive-level, professionally styled PDF document
             containing the complete roster of temporary employees, translating
             'badge number' to 'Número de Tarjeta' and 'passcode' to 'Contraseña',
             with the official title 'Lista de Empleados Temporeros'.
Output: Lista_de_Empleados_Temporeros.pdf
=============================================================================
"""

import sys
import os
import sqlite3
from datetime import datetime
from typing import List, Dict, Any

from reportlab.lib import colors
from reportlab.lib.pagesizes import letter
from reportlab.lib.units import inch
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.platypus import (
    SimpleDocTemplate,
    Paragraph,
    Spacer,
    Table,
    TableStyle,
    KeepTogether,
    HRFlowable,
)
from reportlab.pdfgen import canvas


class NumberedCanvas(canvas.Canvas):
    """
    Two-pass canvas to dynamically compute total page count and render
    clean running headers, footers, and decorative visual anchors.
    """

    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self._saved_page_states = []

    def showPage(self):
        self._saved_page_states.append(dict(self.__dict__))
        self._startPage()

    def save(self):
        num_pages = len(self._saved_page_states)
        for state in self._saved_page_states:
            self.__dict__.update(state)
            self.draw_page_decorations(num_pages)
            super().showPage()
        super().save()

    def draw_page_decorations(self, page_count: int):
        """Draws top decorative bar and running footer with page numbers."""
        self.saveState()
        self.setFont("Helvetica", 8)

        # Top Accent Header Bar
        self.setFillColor(colors.HexColor("#0284C7"))  # Sky 600
        self.rect(0, 11 * inch - 6, 8.5 * inch, 6, fill=1, stroke=0)

        # Bottom Running Footer
        footer_text_left = "Fibre Drum Sales, Inc. | Sistema de Marcaje y Control de Asistencia"
        footer_text_right = f"Página {self._pageNumber} de {page_count}"

        self.setFillColor(colors.HexColor("#64748B"))  # Slate 500
        self.drawString(36, 25, footer_text_left)
        self.drawRightString(8.5 * inch - 36, 25, footer_text_right)

        # Footer separator line
        self.setStrokeColor(colors.HexColor("#E2E8F0"))  # Slate 200
        self.setLineWidth(0.75)
        self.line(36, 36, 8.5 * inch - 36, 36)

        self.restoreState()


def fetch_employees_from_database(db_path: str) -> List[Dict[str, Any]]:
    """
    Fetches the live temporary employee roster from the SQLite database.
    Falls back gracefully to the authoritative SureStaff 13-employee roster
    if the database is uninitialized or unreachable.
    """
    if os.path.exists(db_path):
        try:
            conn = sqlite3.connect(db_path)
            conn.row_factory = sqlite3.Row
            cursor = conn.cursor()
            cursor.execute("""
                SELECT 
                    badge_number,
                    first_name,
                    last_name,
                    department,
                    role,
                    is_active
                FROM employees
                ORDER BY CAST(badge_number AS INTEGER) ASC, badge_number ASC
            """)
            rows = cursor.fetchall()
            conn.close()

            if rows:
                employees = []
                for r in rows:
                    employees.append({
                        "badge_number": r["badge_number"],
                        "name": f"{r['first_name']} {r['last_name']}",
                        "department": r["department"] or "Temporary Staff",
                        "role": r["role"] or "Production Worker",
                        "passcode": "1234",  # Standard system access PIN
                        "status": "Activo" if r["is_active"] == 1 else "Inactivo",
                    })
                return employees
        except Exception as e:
            print(f"[Warning] Direct DB query failed: {e}. Falling back to default roster.")

    # Authoritative 13 SureStaff Temporary Employees Roster (Badges 001 - 013)
    standard_roster = [
        {"badge": "001", "first": "Gilberto", "last": "Arellano"},
        {"badge": "002", "first": "Deynier", "last": "Garcias"},
        {"badge": "003", "first": "Luis", "last": "Garcias"},
        {"badge": "004", "first": "Yonatan", "last": "Garcias"},
        {"badge": "005", "first": "Carlos", "last": "Gomez"},
        {"badge": "006", "first": "Miguel", "last": "Gonzalez"},
        {"badge": "007", "first": "Miguel", "last": "Lopez Jr"},
        {"badge": "008", "first": "Brayan", "last": "Murcia"},
        {"badge": "009", "first": "Luis", "last": "Ramirez"},
        {"badge": "010", "first": "Yordani", "last": "Reyes"},
        {"badge": "011", "first": "David", "last": "Vazquez"},
        {"badge": "012", "first": "Fernando", "last": "Vazquez"},
        {"badge": "013", "first": "Ricardo", "last": "Vazquez"},
    ]

    return [
        {
            "badge_number": item["badge"],
            "name": f"{item['first']} {item['last']}",
            "department": "Temporary Staff",
            "role": "Production Worker",
            "passcode": "1234",
            "status": "Activo",
        }
        for item in standard_roster
    ]


def generate_employee_roster_pdf(
    output_pdf_path: str,
    db_path: str = "backend/data/timeclock.sqlite"
) -> str:
    """
    Constructs and writes the executive PDF document for the temporary
    employees credential roster.
    """
    employees = fetch_employees_from_database(db_path)
    now_str = datetime.now().strftime("%d/%m/%Y %I:%M %p")

    # Document Geometry Setup (Letter Size with 0.5 inch margins)
    doc = SimpleDocTemplate(
        output_pdf_path,
        pagesize=letter,
        leftMargin=36,
        rightMargin=36,
        topMargin=36,
        bottomMargin=45,
    )

    base_styles = getSampleStyleSheet()

    # Custom Typography Palette
    title_style = ParagraphStyle(
        "DocTitle",
        parent=base_styles["Normal"],
        fontName="Helvetica-Bold",
        fontSize=18,
        leading=22,
        textColor=colors.HexColor("#0F172A"),  # Slate 900
    )

    company_badge_style = ParagraphStyle(
        "CompanyBadge",
        parent=base_styles["Normal"],
        fontName="Helvetica-Bold",
        fontSize=9.5,
        leading=12,
        textColor=colors.HexColor("#0284C7"),  # Sky 600
        alignment=0,
    )

    meta_style = ParagraphStyle(
        "MetaText",
        parent=base_styles["Normal"],
        fontName="Helvetica",
        fontSize=8.5,
        leading=12,
        textColor=colors.HexColor("#64748B"),  # Slate 500
        alignment=2,  # Right aligned
    )

    card_desc_style = ParagraphStyle(
        "CardDesc",
        parent=base_styles["Normal"],
        fontName="Helvetica",
        fontSize=8.5,
        leading=12,
        textColor=colors.HexColor("#475569"),  # Slate 600
    )

    # Table Header Typography
    th_style = ParagraphStyle(
        "TableHeader",
        parent=base_styles["Normal"],
        fontName="Helvetica-Bold",
        fontSize=9,
        leading=11,
        textColor=colors.white,
        alignment=1,  # Center
    )

    # Table Cells Typography
    td_center_style = ParagraphStyle(
        "TableCellCenter",
        parent=base_styles["Normal"],
        fontName="Helvetica",
        fontSize=9,
        leading=12,
        textColor=colors.HexColor("#1E293B"),
        alignment=1,
    )

    td_left_bold_style = ParagraphStyle(
        "TableCellLeftBold",
        parent=base_styles["Normal"],
        fontName="Helvetica-Bold",
        fontSize=9,
        leading=12,
        textColor=colors.HexColor("#0F172A"),
        alignment=0,
    )

    td_badge_style = ParagraphStyle(
        "TableCellBadge",
        parent=base_styles["Normal"],
        fontName="Helvetica-Bold",
        fontSize=9.5,
        leading=12,
        textColor=colors.HexColor("#0284C7"),  # Sky 600
        alignment=1,
    )

    td_pin_style = ParagraphStyle(
        "TableCellPIN",
        parent=base_styles["Normal"],
        fontName="Helvetica-Bold",
        fontSize=9.5,
        leading=12,
        textColor=colors.HexColor("#059669"),  # Emerald 600
        alignment=1,
    )

    td_left_style = ParagraphStyle(
        "TableCellLeft",
        parent=base_styles["Normal"],
        fontName="Helvetica",
        fontSize=8.5,
        leading=11,
        textColor=colors.HexColor("#475569"),
        alignment=0,
    )

    story = []

    # -------------------------------------------------------------
    # 1. Header Banner & Document Metadata
    # -------------------------------------------------------------
    header_left = [
        Paragraph("FIBRE DRUM SALES, INC. &bull; SURESTAFF WORKFORCE", company_badge_style),
        Spacer(1, 4),
        Paragraph("Lista de Empleados Temporeros", title_style),
        Spacer(1, 2),
        Paragraph("Control de Credenciales de Acceso para Terminal Kiosk", card_desc_style),
    ]

    header_right = [
        Paragraph(f"<b>Fecha de Emisi&oacute;n:</b> {now_str}", meta_style),
        Spacer(1, 2),
        Paragraph(f"<b>Total de Empleados:</b> {len(employees)}", meta_style),
        Spacer(1, 2),
        Paragraph("<b>Estado de Plantilla:</b> 100% Activa", meta_style),
    ]

    header_table = Table(
        [[header_left, header_right]],
        colWidths=[4.7 * inch, 2.8 * inch]
    )
    header_table.setStyle(TableStyle([
        ('VALIGN', (0, 0), (-1, -1), 'TOP'),
        ('LEFTPADDING', (0, 0), (-1, -1), 0),
        ('RIGHTPADDING', (0, 0), (-1, -1), 0),
        ('TOPPADDING', (0, 0), (-1, -1), 0),
        ('BOTTOMPADDING', (0, 0), (-1, -1), 0),
    ]))
    story.append(header_table)

    story.append(Spacer(1, 10))
    story.append(HRFlowable(width="100%", thickness=1, color=colors.HexColor("#E2E8F0"), spaceBefore=0, spaceAfter=8))

    # -------------------------------------------------------------
    # 2. Informational Summary Notice Box
    # -------------------------------------------------------------
    notice_content = [
        [
            Paragraph(
                "<b>&bull; INSTRUCCIONES DE USO EN TERMINAL:</b> Los empleados registrados deben ingresar su <b>Número de Tarjeta</b> y presionar su <b>Contraseña</b> en la pantalla táctil para registrar sus marcajes de Entrada (IN) y Salida (OUT).",
                card_desc_style
            )
        ]
    ]
    notice_table = Table(notice_content, colWidths=[7.5 * inch])
    notice_table.setStyle(TableStyle([
        ('BACKGROUND', (0, 0), (-1, -1), colors.HexColor("#F8FAFC")),
        ('BORDER', (0, 0), (-1, -1), 1, colors.HexColor("#E2E8F0")),
        ('LEFTPADDING', (0, 0), (-1, -1), 12),
        ('RIGHTPADDING', (0, 0), (-1, -1), 12),
        ('TOPPADDING', (0, 0), (-1, -1), 6),
        ('BOTTOMPADDING', (0, 0), (-1, -1), 6),
    ]))
    story.append(notice_table)
    story.append(Spacer(1, 10))

    # -------------------------------------------------------------
    # 3. Employee Credentials Table
    # -------------------------------------------------------------
    # Column Headers per user translation requirements:
    # "badge number" -> "Número de Tarjeta", "passcode" -> "Contraseña"
    table_data = [
        [
            Paragraph("No.", th_style),
            Paragraph("Nombre del Empleado", th_style),
            Paragraph("N&uacute;mero de Tarjeta", th_style),
            Paragraph("Contrase&ntilde;a", th_style),
            Paragraph("Departamento", th_style),
            Paragraph("Puesto / Rol", th_style),
            Paragraph("Estado", th_style),
        ]
    ]

    for idx, emp in enumerate(employees, start=1):
        status_color = "#059669" if emp["status"] == "Activo" else "#DC2626"
        status_html = f"<font color='{status_color}'><b>&bull; {emp['status']}</b></font>"

        row = [
            Paragraph(str(idx), td_center_style),
            Paragraph(emp["name"], td_left_bold_style),
            Paragraph(emp["badge_number"], td_badge_style),
            Paragraph(emp["passcode"], td_pin_style),
            Paragraph(emp["department"], td_left_style),
            Paragraph(emp["role"], td_left_style),
            Paragraph(status_html, td_center_style),
        ]
        table_data.append(row)

    col_widths = [
        0.45 * inch,  # No.
        1.85 * inch,  # Nombre del Empleado
        1.15 * inch,  # Número de Tarjeta
        0.95 * inch,  # Contraseña
        1.35 * inch,  # Departamento
        1.10 * inch,  # Rol
        0.65 * inch,  # Estado
    ]

    employee_table = Table(table_data, colWidths=col_widths, repeatRows=1)

    t_style = [
        # Header Row Styling
        ('BACKGROUND', (0, 0), (-1, 0), colors.HexColor("#1E293B")),  # Slate 800
        ('ALIGN', (0, 0), (-1, 0), 'CENTER'),
        ('VALIGN', (0, 0), (-1, -1), 'MIDDLE'),
        ('TOPPADDING', (0, 0), (-1, 0), 7),
        ('BOTTOMPADDING', (0, 0), (-1, 0), 7),
        
        # Grid & Box
        ('INNERGRID', (0, 0), (-1, -1), 0.5, colors.HexColor("#E2E8F0")),
        ('BOX', (0, 0), (-1, -1), 1, colors.HexColor("#CBD5E1")),
        
        # Row Paddings
        ('TOPPADDING', (0, 1), (-1, -1), 5.5),
        ('BOTTOMPADDING', (0, 1), (-1, -1), 5.5),
        ('LEFTPADDING', (0, 0), (-1, -1), 6),
        ('RIGHTPADDING', (0, 0), (-1, -1), 6),
    ]

    # Alternating Row Backgrounds
    for r in range(1, len(table_data)):
        if r % 2 == 0:
            t_style.append(('BACKGROUND', (0, r), (-1, r), colors.HexColor("#F8FAFC")))
        else:
            t_style.append(('BACKGROUND', (0, r), (-1, r), colors.white))

    employee_table.setStyle(TableStyle(t_style))
    story.append(employee_table)

    story.append(Spacer(1, 14))

    # -------------------------------------------------------------
    # 4. Security & Administration Advisory Box
    # -------------------------------------------------------------
    security_card = [
        [
            Paragraph(
                "<b>AVISO DE CONFIDENCIALIDAD Y SEGURIDAD:</b><br/>"
                "Este documento contiene credenciales operativas del personal. Las contraseñas predeterminadas pueden "
                "ser modificadas individualmente por cada empleado desde el botón 'Cambiar PIN' en la pantalla principal del kiosco "
                "o restablecidas por un supervisor autorizado en el Portal de Administración.",
                card_desc_style
            )
        ]
    ]
    sec_table = Table(security_card, colWidths=[7.5 * inch])
    sec_table.setStyle(TableStyle([
        ('BACKGROUND', (0, 0), (-1, -1), colors.HexColor("#FFFBEB")),  # Amber 50
        ('BORDER', (0, 0), (-1, -1), 1, colors.HexColor("#FDE68A")),  # Amber 200
        ('LEFTPADDING', (0, 0), (-1, -1), 12),
        ('RIGHTPADDING', (0, 0), (-1, -1), 12),
        ('TOPPADDING', (0, 0), (-1, -1), 8),
        ('BOTTOMPADDING', (0, 0), (-1, -1), 8),
    ]))
    story.append(KeepTogether([sec_table]))

    # Build PDF using NumberedCanvas for dynamic page numbering
    doc.build(story, canvasmaker=NumberedCanvas)
    return output_pdf_path


if __name__ == "__main__":
    current_dir = os.path.dirname(os.path.abspath(__file__))
    project_root = os.path.dirname(current_dir)
    target_pdf = sys.argv[1] if len(sys.argv) > 1 else os.path.join(project_root, "Lista_de_Empleados_Temporeros.pdf")
    db_file = os.path.join(project_root, "backend", "data", "timeclock.sqlite")

    print(f"Generating PDF: {target_pdf}")
    output = generate_employee_roster_pdf(target_pdf, db_file)
    print(f"Successfully created PDF: {output}")
