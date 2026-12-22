"""WhatsApp message templates for property ads: one per property type and language (5 x English/Telugu).

Each template has an IMAGE header (the property photo, or a collage of the selected photos) and a BODY whose
formatting (bold labels, emojis, line breaks) is fixed in the approved template, with the values as positional
parameters {{1}}..{{n}}. WhatsApp does not allow line breaks, tabs or 4+ consecutive spaces inside a parameter,
does not allow a body to start or end with a parameter, and needs every parameter to be non-empty.
"""
from app.core.config import get_settings

LANGS = {"en": "en", "te": "te"}  # app language -> WhatsApp template language code

# Parameter keys per category, in {{n}} order. "business" and "contact" are always the last two.
KEYS = {
    "open_plot": ["title", "location", "dimensions", "plot_area", "road_facing", "road_distance", "price_per_sq_yard", "total_price", "negotiable"],
    "agricultural_land": ["title", "location", "land_area", "total_area_conv", "road_facing", "road_distance", "price_per_unit", "total_price", "negotiable"],
    "apartment": ["title", "location", "bhk", "flat_area", "floor", "entrance_facing", "road_distance", "price_per_sft", "total_price", "negotiable"],
    "commercial_building": ["title", "location", "total_sft", "floors", "land_area", "building_facing", "road_facing", "road_distance", "selling_price", "rent", "negotiable"],
    "house_villa": ["title", "location", "land_area", "built_up", "entrance_facing", "road_facing", "road_distance", "selling_price", "negotiable"],
}
ICONS = {"location": "📍", "dimensions": "📐", "plot_area": "📏", "road_facing": "🧭", "road_distance": "🛣️", "price_per_sq_yard": "💲",
         "total_price": "💰", "negotiable": "🤝", "land_area": "📏", "total_area_conv": "📐", "price_per_unit": "💲", "bhk": "🛏️",
         "flat_area": "📏", "floor": "🏬", "entrance_facing": "🚪", "price_per_sft": "💲", "total_sft": "📏", "floors": "🏢",
         "building_facing": "🧭", "selling_price": "💰", "rent": "🔑", "built_up": "🏠"}
LABELS = {
    "en": {"location": "Location", "dimensions": "Dimensions", "plot_area": "Plot Area", "road_facing": "Road Facing", "road_distance": "Main Road",
           "price_per_sq_yard": "Price per Sq. Yard", "total_price": "Total Price", "negotiable": "Negotiation", "land_area": "Land Area",
           "total_area_conv": "Total Area", "price_per_unit": "Price per Unit", "bhk": "BHK", "flat_area": "Flat Area", "floor": "Floor",
           "entrance_facing": "Main Entrance Facing", "price_per_sft": "Price per SFT", "total_sft": "Total SFT", "floors": "Floors",
           "building_facing": "Building Facing", "selling_price": "Selling Price", "rent": "Current Rent", "built_up": "Built-up Area"},
    "te": {"location": "ప్రదేశం", "dimensions": "కొలతలు", "plot_area": "ప్లాట్ విస్తీర్ణం", "road_facing": "రోడ్ ఫేసింగ్", "road_distance": "ప్రధాన రహదారి",
           "price_per_sq_yard": "చ. గజానికి ధర", "total_price": "మొత్తం ధర", "negotiable": "బేరం", "land_area": "భూమి విస్తీర్ణం",
           "total_area_conv": "మొత్తం విస్తీర్ణం", "price_per_unit": "యూనిట్‌కు ధర", "bhk": "BHK", "flat_area": "ఫ్లాట్ విస్తీర్ణం", "floor": "అంతస్తు",
           "entrance_facing": "ప్రధాన ద్వారం దిశ", "price_per_sft": "SFT కు ధర", "total_sft": "మొత్తం SFT", "floors": "అంతస్తులు",
           "building_facing": "బిల్డింగ్ ఫేసింగ్", "selling_price": "అమ్మకం ధర", "rent": "ప్రస్తుత అద్దె", "built_up": "నిర్మిత విస్తీర్ణం"},
}
HEADINGS = {
    "en": {"open_plot": "🏞️ *OPEN PLOT FOR SALE*", "agricultural_land": "🌾 *AGRICULTURAL LAND FOR SALE*", "apartment": "🏢 *APARTMENT FOR SALE*",
           "commercial_building": "🏬 *COMMERCIAL BUILDING FOR SALE*", "house_villa": "🏡 *HOUSE / VILLA FOR SALE*"},
    "te": {"open_plot": "🏞️ *ఓపెన్ ప్లాట్ అమ్మకానికి ఉంది*", "agricultural_land": "🌾 *వ్యవసాయ భూమి అమ్మకానికి ఉంది*", "apartment": "🏢 *అపార్ట్‌మెంట్ అమ్మకానికి ఉంది*",
           "commercial_building": "🏬 *కమర్షియల్ బిల్డింగ్ అమ్మకానికి ఉంది*", "house_villa": "🏡 *ఇల్లు / విల్లా అమ్మకానికి ఉంది*"},
}
CONTACT = {"en": "Contact", "te": "సంప్రదించండి"}
CLOSING = {"en": "Reply to this message for more details.", "te": "మరిన్ని వివరాల కోసం ఈ సందేశానికి రిప్లై చేయండి."}
RULE = "━━━━━━━━━━━━━━━━━━━━"
EXAMPLES = {"title": "Sunrise Enclave Plot 12", "location": "Guntur, Andhra Pradesh", "dimensions": "E 40 ft, W 40 ft, N 30 ft, S 30 ft",
            "plot_area": "133.33 Sq. Yards", "road_facing": "East", "road_distance": "250 m, NH-16", "price_per_sq_yard": "₹15,000",
            "total_price": "₹20,00,000", "negotiable": "Negotiable", "land_area": "2 Acres 50 Cents", "total_area_conv": "2.5 Acres = 250 Cents",
            "price_per_unit": "₹10,00,000 / Acre", "bhk": "2 BHK", "flat_area": "1,200 SFT", "floor": "3", "entrance_facing": "East",
            "price_per_sft": "₹4,000", "total_sft": "3,000 SFT", "floors": "3", "building_facing": "North", "selling_price": "₹1,20,00,000",
            "rent": "₹1,00,000 / Monthly", "built_up": "1,800 SFT", "business": "Chaganti Real Estate", "contact": "+91 98765 43210"}


def template_name(category: str, lang: str) -> str:
    return f"{get_settings().WHATSAPP_TEMPLATE_PREFIX}_{category}_{lang}"


def params(category: str) -> list[str]:
    return KEYS[category] + ["business", "contact"]


def body(category: str, lang: str) -> str:
    keys = KEYS[category]
    lines = [HEADINGS[lang][category], "*{{1}}*", RULE]
    for i, k in enumerate(keys[1:], start=2):
        lines.append(f"{ICONS[k]} *{LABELS[lang][k]}:* {{{{{i}}}}}")
    n = len(keys)
    lines += [RULE, f"🏢 *{{{{{n + 1}}}}}*", f"📞 {CONTACT[lang]}: {{{{{n + 2}}}}}", "", CLOSING[lang]]
    return "\n".join(lines)


def render(category: str, lang: str, values: list[str]) -> str:
    text = body(category, lang)
    for i, v in reversed(list(enumerate(values, start=1))):  # reversed so {{1}} does not touch {{10}}
        text = text.replace(f"{{{{{i}}}}}", v)
    return text


def definitions() -> list[dict]:
    """What the ad window needs to preview and edit: name, language, body and parameter keys (no credentials)."""
    return [{"category": c, "lang": lang, "name": template_name(c, lang), "body": body(c, lang), "params": params(c)}
            for c in KEYS for lang in LANGS]


def create_payload(category: str, lang: str, header_handle: str) -> dict:
    return {"name": template_name(category, lang), "language": LANGS[lang], "category": "MARKETING",
            "components": [
                {"type": "HEADER", "format": "IMAGE", "example": {"header_handle": [header_handle]}},
                {"type": "BODY", "text": body(category, lang), "example": {"body_text": [[EXAMPLES[k] for k in params(category)]]}},
            ]}
