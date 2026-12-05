from __future__ import annotations

from decimal import Decimal, ROUND_HALF_UP
from pathlib import Path

from reportlab.lib import colors
from reportlab.lib.enums import TA_LEFT, TA_RIGHT
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.units import mm
from reportlab.pdfgen import canvas
from reportlab.platypus import Paragraph, Table, TableStyle


ROOT = Path(__file__).resolve().parents[1]
OUTPUT_DIR = ROOT / "output" / "pdf" / "cotizaciones"
OUTPUT_PATH = OUTPUT_DIR / "cotizacion-grupo-sid-2026-12-01.pdf"
LOGO_PATH = Path(
    r"G:\Meu Drive\FosterTech\ReBranding\LOGOS\LOGO FUNDO BRANCO 1.png"
)

DEEP_INDIGO = colors.HexColor("#0B1444")
TECH_BLUE = colors.HexColor("#1E90FF")
INK = colors.HexColor("#101426")
MUTED = colors.HexColor("#536078")
LINE = colors.HexColor("#D7DEE9")
PALE_BLUE = colors.HexColor("#EEF5FF")
WHITE = colors.white

COMPANY_NAME = "FOSTERTECH SOLUTIONS SRL"
COMPANY_RNC = "132071506"
COMPANY_ADDRESS = (
    "Calle Máximo Avilés Blonda #12 - IM Plaza Local 2B, "
    "Julieta Morales, República Dominicana"
)
COMPANY_PHONE = "(849) 220-8455"

QUOTATION_NUMBER = "COT-2026-001"
ISSUE_DATE = "01/12/2026"
VALID_UNTIL = "31/12/2026"
TERMS = "Crédito - 30 días"
SERVICE_USD = Decimal("21000.00")
INITIAL_PAYMENT_USD = Decimal("8000.00")
BALANCE_USD = SERVICE_USD - INITIAL_PAYMENT_USD
EXCHANGE_RATE = Decimal("61.45")
ITBIS_RATE = Decimal("0.18")

SERVICE_DESCRIPTION = (
    "Entrega de wireframes, diseño UI/UX, arquitectura y diseño de base de datos"
)
BANK_NOTE = (
    "Instrucciones para transferencias bancarias: Banco Popular Dominicano, "
    "cuenta corriente 817687411."
)


def quantize(value: Decimal) -> Decimal:
    return value.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)


BASE_TOTAL = quantize(SERVICE_USD * EXCHANGE_RATE)
ITBIS_TOTAL = quantize(BASE_TOTAL * ITBIS_RATE)
GRAND_TOTAL = BASE_TOTAL + ITBIS_TOTAL

INITIAL_BASE = quantize(INITIAL_PAYMENT_USD * EXCHANGE_RATE)
INITIAL_ITBIS = quantize(INITIAL_BASE * ITBIS_RATE)
INITIAL_TOTAL = INITIAL_BASE + INITIAL_ITBIS

BALANCE_BASE = quantize(BALANCE_USD * EXCHANGE_RATE)
BALANCE_ITBIS = quantize(BALANCE_BASE * ITBIS_RATE)
BALANCE_TOTAL = BALANCE_BASE + BALANCE_ITBIS


def money(value: Decimal, currency: str = "RD$ ") -> str:
    return f"{currency}{value:,.2f}"


def paragraph(
    text: str,
    size: float = 8,
    bold: bool = False,
    align: int = TA_LEFT,
    color=INK,
    leading: float | None = None,
) -> Paragraph:
    return Paragraph(
        text,
        ParagraphStyle(
            name=f"quotation-{size}-{bold}-{align}",
            fontName="Helvetica-Bold" if bold else "Helvetica",
            fontSize=size,
            leading=leading or size * 1.25,
            alignment=align,
            textColor=color,
            spaceAfter=0,
            spaceBefore=0,
        ),
    )


def draw_company(c: canvas.Canvas) -> None:
    _, page_height = A4
    if not LOGO_PATH.exists():
        raise FileNotFoundError(f"Logo no encontrado: {LOGO_PATH}")
    c.drawImage(
        str(LOGO_PATH),
        20 * mm,
        page_height - 41 * mm,
        51 * mm,
        21 * mm,
        preserveAspectRatio=True,
        anchor="w",
        mask="auto",
    )
    c.setFillColor(DEEP_INDIGO)
    c.setFont("Helvetica-Bold", 8)
    c.drawString(20 * mm, page_height - 48 * mm, COMPANY_NAME)
    c.setFont("Helvetica", 7.5)
    c.setFillColor(MUTED)
    lines = [
        COMPANY_ADDRESS,
        f"República Dominicana | Tel. {COMPANY_PHONE}",
        f"RNC: {COMPANY_RNC}",
    ]
    y = page_height - 53 * mm
    for line in lines:
        p = paragraph(line, 7.5, color=MUTED)
        _, height = p.wrap(92 * mm, 15 * mm)
        p.drawOn(c, 20 * mm, y - height + 2 * mm)
        y -= height + 1.2 * mm


def draw_header(c: canvas.Canvas) -> None:
    page_width, page_height = A4
    right_x = page_width - 20 * mm
    c.setFillColor(DEEP_INDIGO)
    c.setFont("Helvetica-Bold", 21)
    c.drawRightString(right_x, page_height - 25 * mm, "COTIZACIÓN")
    c.setFont("Helvetica-Bold", 8)
    c.setFillColor(TECH_BLUE)
    c.drawRightString(right_x, page_height - 31 * mm, "SIN NCF - SIN VALOR FISCAL")

    rows = [
        ("Cotización No.:", QUOTATION_NUMBER),
        ("Fecha de emisión:", ISSUE_DATE),
        ("Válida hasta:", VALID_UNTIL),
        ("Términos:", TERMS),
        ("Moneda:", "DOP"),
        ("Referencia:", money(SERVICE_USD, "USD ")),
    ]
    table = Table(
        [
            [
                paragraph(label, 7, align=TA_RIGHT, color=MUTED),
                paragraph(value, 7, True, TA_RIGHT),
            ]
            for label, value in rows
        ],
        colWidths=[32 * mm, 42 * mm],
    )
    table.setStyle(
        TableStyle(
            [
                ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                ("LEFTPADDING", (0, 0), (-1, -1), 2),
                ("RIGHTPADDING", (0, 0), (-1, -1), 0),
                ("TOPPADDING", (0, 0), (-1, -1), 1.5),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 1.5),
            ]
        )
    )
    _, height = table.wrap(74 * mm, 45 * mm)
    table.drawOn(c, page_width - 94 * mm, page_height - 36 * mm - height)


def draw_customer(c: canvas.Canvas) -> float:
    page_width, page_height = A4
    top = page_height - 91 * mm
    c.setStrokeColor(LINE)
    c.setLineWidth(0.7)
    c.line(20 * mm, top + 7 * mm, page_width - 20 * mm, top + 7 * mm)
    c.setFillColor(TECH_BLUE)
    c.setFont("Helvetica-Bold", 9)
    c.drawString(20 * mm, top + 1.5 * mm, "COTIZAR A")
    c.setFillColor(INK)
    c.setFont("Helvetica-Bold", 11)
    c.drawString(20 * mm, top - 5 * mm, "GRUPO SID")
    c.setFont("Helvetica-Bold", 8)
    c.drawString(20 * mm, top - 10.5 * mm, "Induveca, S.A. + Mercasid, S.A.")
    c.setFont("Helvetica", 7.5)
    c.drawString(
        20 * mm,
        top - 15.5 * mm,
        "RNC: Induveca 122-01122-6 | Mercasid 101-80768-7",
    )
    address = paragraph(
        "Av. Máximo Gómez #182, Ensanche La Fe, Santo Domingo, República Dominicana",
        8,
        color=MUTED,
    )
    _, height = address.wrap(82 * mm, 18 * mm)
    address.drawOn(c, 108 * mm, top - 6 * mm - height)
    return top - 26 * mm


def draw_items(c: canvas.Canvas, top: float) -> float:
    page_width, _ = A4
    header = [
        paragraph("EMPRESA / DESCRIPCIÓN", 7.2, True, color=WHITE),
        paragraph("CANT.", 7.2, True, TA_RIGHT, WHITE),
        paragraph("PRECIO", 7.2, True, TA_RIGHT, WHITE),
        paragraph("ITBIS", 7.2, True, TA_RIGHT, WHITE),
        paragraph("TOTAL", 7.2, True, TA_RIGHT, WHITE),
    ]

    def item() -> list[Paragraph]:
        description = (
            "<b>SERVICIO INTEGRAL PARA GRUPO SID</b><br/>"
            f"<font color='#536078'>{SERVICE_DESCRIPTION}</font>"
        )
        return [
            Paragraph(
                description,
                ParagraphStyle(
                    name="item-grupo-sid",
                    fontName="Helvetica",
                    fontSize=7.8,
                    leading=9.5,
                    textColor=INK,
                ),
            ),
            paragraph("1.00", 8, align=TA_RIGHT),
            paragraph(money(BASE_TOTAL), 8, align=TA_RIGHT),
            paragraph(money(ITBIS_TOTAL), 8, align=TA_RIGHT),
            paragraph(money(GRAND_TOTAL), 8, True, TA_RIGHT),
        ]

    table = Table(
        [header, item()],
        colWidths=[79 * mm, 17 * mm, 25 * mm, 23 * mm, 26 * mm],
    )
    table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), DEEP_INDIGO),
                ("BACKGROUND", (0, 1), (-1, 1), colors.white),
                ("GRID", (0, 0), (-1, -1), 0.4, LINE),
                ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                ("LEFTPADDING", (0, 0), (-1, -1), 4),
                ("RIGHTPADDING", (0, 0), (-1, -1), 4),
                ("TOPPADDING", (0, 0), (-1, -1), 6),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 6),
            ]
        )
    )
    _, height = table.wrap(page_width - 40 * mm, 70 * mm)
    table.drawOn(c, 20 * mm, top - height)
    return top - height


def draw_payment_plan(c: canvas.Canvas, top: float) -> float:
    page_width, _ = A4
    title_y = top - 10 * mm
    c.setFillColor(DEEP_INDIGO)
    c.setFont("Helvetica-Bold", 9)
    c.drawString(20 * mm, title_y, "PLAN DE PAGO")

    header = [
        paragraph("CONCEPTO", 7, True, color=WHITE),
        paragraph("REFERENCIA", 7, True, TA_RIGHT, WHITE),
        paragraph("BASE DOP", 7, True, TA_RIGHT, WHITE),
        paragraph("ITBIS", 7, True, TA_RIGHT, WHITE),
        paragraph("TOTAL DOP", 7, True, TA_RIGHT, WHITE),
    ]
    rows = [
        [
            paragraph("Pago inicial - primera entrega", 7.5),
            paragraph(money(INITIAL_PAYMENT_USD, "USD "), 7.5, align=TA_RIGHT),
            paragraph(money(INITIAL_BASE), 7.5, align=TA_RIGHT),
            paragraph(money(INITIAL_ITBIS), 7.5, align=TA_RIGHT),
            paragraph(money(INITIAL_TOTAL), 7.5, True, TA_RIGHT),
        ],
        [
            paragraph("Saldo pendiente", 7.5),
            paragraph(money(BALANCE_USD, "USD "), 7.5, align=TA_RIGHT),
            paragraph(money(BALANCE_BASE), 7.5, align=TA_RIGHT),
            paragraph(money(BALANCE_ITBIS), 7.5, align=TA_RIGHT),
            paragraph(money(BALANCE_TOTAL), 7.5, True, TA_RIGHT),
        ],
    ]
    table = Table(
        [header, *rows],
        colWidths=[48 * mm, 27 * mm, 32 * mm, 28 * mm, 35 * mm],
    )
    table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), DEEP_INDIGO),
                ("BACKGROUND", (0, 2), (-1, 2), PALE_BLUE),
                ("GRID", (0, 0), (-1, -1), 0.4, LINE),
                ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                ("LEFTPADDING", (0, 0), (-1, -1), 4),
                ("RIGHTPADDING", (0, 0), (-1, -1), 4),
                ("TOPPADDING", (0, 0), (-1, -1), 4.5),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 4.5),
            ]
        )
    )
    _, height = table.wrap(page_width - 40 * mm, 55 * mm)
    table.drawOn(c, 20 * mm, title_y - 4 * mm - height)
    return title_y - 4 * mm - height


def draw_totals(c: canvas.Canvas, top: float) -> float:
    page_width, _ = A4
    rows = [
        ("Subtotal", money(BASE_TOTAL), False),
        ("ITBIS (18%)", money(ITBIS_TOTAL), False),
        ("TOTAL GENERAL", money(GRAND_TOTAL), True),
    ]
    table = Table(
        [
            [
                paragraph(label, 8, bold, TA_RIGHT),
                paragraph(value, 8, bold, TA_RIGHT),
            ]
            for label, value, bold in rows
        ],
        colWidths=[42 * mm, 38 * mm],
    )
    table.setStyle(
        TableStyle(
            [
                ("LINEBELOW", (0, 0), (-1, -1), 0.4, LINE),
                ("LINEABOVE", (0, -1), (-1, -1), 1, DEEP_INDIGO),
                ("BACKGROUND", (0, -1), (-1, -1), PALE_BLUE),
                ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                ("TOPPADDING", (0, 0), (-1, -1), 4),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 4),
            ]
        )
    )
    _, height = table.wrap(80 * mm, 35 * mm)
    table.drawOn(c, page_width - 100 * mm, top - height - 4 * mm)
    return top - height - 4 * mm


def draw_notes(c: canvas.Canvas, top: float) -> None:
    page_width, _ = A4
    y = min(top - 10 * mm, 112 * mm)
    c.setFillColor(DEEP_INDIGO)
    c.setFont("Helvetica-Bold", 9)
    c.drawString(20 * mm, y, "NOTAS")
    notes = [
        (
            "Alcance consolidado para Grupo SID, correspondiente a los servicios "
            "de Induveca, S.A. y Mercasid, S.A."
        ),
        (
            f"Valor total del servicio: {money(SERVICE_USD, 'USD ')} convertido a una tasa de "
            f"{money(EXCHANGE_RATE)} por USD 1.00."
        ),
        (
            f"Pago inicial de la primera entrega: {money(INITIAL_PAYMENT_USD, 'USD ')}; "
            f"saldo pendiente: {money(BALANCE_USD, 'USD ')}."
        ),
        BANK_NOTE,
        "Esta cotización no constituye un comprobante fiscal.",
    ]
    y -= 6 * mm
    for note in notes:
        p = paragraph(note, 8, color=INK)
        _, height = p.wrap(page_width - 40 * mm, 15 * mm)
        p.drawOn(c, 20 * mm, y - height)
        y -= height + 2.2 * mm

    signature_y = 30 * mm
    c.setStrokeColor(MUTED)
    c.setLineWidth(0.6)
    c.line(35 * mm, signature_y, 78 * mm, signature_y)
    c.line(page_width - 78 * mm, signature_y, page_width - 35 * mm, signature_y)
    c.setFillColor(MUTED)
    c.setFont("Helvetica", 7)
    c.drawCentredString(56.5 * mm, signature_y - 4 * mm, "Firma autorizada")
    c.drawCentredString(
        page_width - 56.5 * mm,
        signature_y - 4 * mm,
        "Aceptación del cliente",
    )


def draw_footer(c: canvas.Canvas) -> None:
    page_width, _ = A4
    c.setStrokeColor(LINE)
    c.line(20 * mm, 18 * mm, page_width - 20 * mm, 18 * mm)
    c.setFillColor(MUTED)
    c.setFont("Helvetica", 7)
    c.drawString(20 * mm, 12 * mm, "FosterTech Solutions SRL - Cotización")
    c.drawRightString(page_width - 20 * mm, 12 * mm, QUOTATION_NUMBER)


def generate() -> Path:
    OUTPUT_DIR.mkdir(parents=True, exist_ok=True)
    c = canvas.Canvas(str(OUTPUT_PATH), pagesize=A4, pageCompression=1)
    c.setTitle(f"Cotización {QUOTATION_NUMBER} - Grupo SID")
    c.setAuthor(COMPANY_NAME)
    c.setSubject("Cotización consolidada para Grupo SID")
    draw_company(c)
    draw_header(c)
    top = draw_customer(c)
    top = draw_items(c, top)
    top = draw_totals(c, top)
    top = draw_payment_plan(c, top)
    draw_notes(c, top)
    draw_footer(c)
    c.showPage()
    c.save()
    return OUTPUT_PATH


def main() -> None:
    output = generate()
    print(f"output={output}")
    print(f"base_total={BASE_TOTAL}")
    print(f"itbis_total={ITBIS_TOTAL}")
    print(f"grand_total={GRAND_TOTAL}")
    print(f"bytes={output.stat().st_size}")


if __name__ == "__main__":
    main()
