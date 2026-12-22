"""PDF brochures with embedded Noto Sans Telugu (Latin + Telugu) and HarfBuzz text shaping,
so Telugu conjuncts and vowel signs render correctly. Labels arrive already translated from the client;
user-entered values are printed exactly as stored."""
from pathlib import Path

from fpdf import FPDF

FONT_DIR = Path(__file__).resolve().parent.parent / "assets" / "fonts"
GREEN = (46, 139, 87)
TEAL = (19, 78, 74)
INK = (23, 43, 36)
MUTED = (100, 116, 139)
LINE = (220, 231, 225)
TINT = (240, 253, 244)


class _Pdf(FPDF):
    def __init__(self, heading: str, subheading: str, footer_text: str, page_label: str):
        super().__init__(format="A4", unit="pt")
        self.heading, self.subheading, self.footer_text, self.page_label = heading, subheading, footer_text, page_label
        self.add_font("Noto", "", str(FONT_DIR / "NotoSansTelugu-Regular.ttf"))
        self.add_font("Noto", "B", str(FONT_DIR / "NotoSansTelugu-Bold.ttf"))
        self.set_text_shaping(True)
        self.set_auto_page_break(True, margin=70)
        self.set_margins(48, 130, 48)
        self.alias_nb_pages("{pages}")

    def header(self):
        self.set_fill_color(*TEAL)
        self.rect(0, 0, self.w, 96, "F")
        self.set_fill_color(*GREEN)
        self.rect(0, 96, self.w, 6, "F")
        self.set_xy(48, 26)
        self.set_text_color(255, 255, 255)
        self.set_font("Noto", "B", 20)
        self.cell(0, 26, self.heading)
        self.set_xy(48, 56)
        self.set_text_color(217, 242, 230)
        self.set_font("Noto", "", 11)
        self.cell(0, 18, self.subheading)
        self.set_y(130)

    def footer(self):
        self.set_y(-48)
        self.set_font("Noto", "", 8)
        self.set_text_color(*MUTED)
        self.cell(0, 12, f"{self.footer_text}  ·  {self.page_label.replace('{page}', str(self.page_no()))}")


def build_brochure(*, heading: str, subheading: str, rows: list[tuple[str, str]], footer_text: str, page_label: str,
                   note: str | None = None, contact: tuple[str, str] | None = None) -> bytes:
    pdf = _Pdf(heading, subheading, footer_text, page_label)
    pdf.add_page()
    label_w = 150
    value_w = pdf.w - pdf.l_margin - pdf.r_margin - label_w
    for label, value in rows:
        y = pdf.get_y()
        if y > pdf.h - 140:
            pdf.add_page()
            y = pdf.get_y()
        pdf.set_font("Noto", "B", 9.5)
        pdf.set_text_color(*MUTED)
        pdf.set_xy(pdf.l_margin, y)
        pdf.multi_cell(label_w - 10, 14, label.upper() if label.isascii() else label)
        y_label = pdf.get_y()
        pdf.set_font("Noto", "", 11)
        pdf.set_text_color(*INK)
        pdf.set_xy(pdf.l_margin + label_w, y)
        pdf.multi_cell(value_w, 16, value)
        y_end = max(pdf.get_y(), y_label) + 6
        pdf.set_draw_color(*LINE)
        pdf.set_line_width(0.5)
        pdf.line(pdf.l_margin, y_end, pdf.w - pdf.r_margin, y_end)
        pdf.set_y(y_end + 8)
    if note:
        pdf.ln(4)
        pdf.set_font("Noto", "", 9)
        pdf.set_text_color(*MUTED)
        pdf.multi_cell(0, 13, note)
    if contact:
        pdf.ln(10)
        if pdf.get_y() > pdf.h - 150:
            pdf.add_page()
        y = pdf.get_y()
        pdf.set_fill_color(*TINT)
        pdf.rect(pdf.l_margin, y, pdf.w - pdf.l_margin - pdf.r_margin, 58, "F")
        pdf.set_xy(pdf.l_margin + 14, y + 10)
        pdf.set_font("Noto", "B", 12)
        pdf.set_text_color(*INK)
        pdf.cell(0, 18, contact[0])
        pdf.set_xy(pdf.l_margin + 14, y + 31)
        pdf.set_font("Noto", "", 11)
        pdf.cell(0, 16, contact[1])
    return bytes(pdf.output())
