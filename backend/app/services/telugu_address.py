"""English address text -> Telugu, for sharing in Telugu. Nothing is stored and no external service is used.

Known place names (Andhra Pradesh and Telangana districts and main towns) and common address words come from the
tables below. Any other word is transliterated with the existing rule-based `to_telugu` and reported back as a guess,
so the screen can ask the agent to check it. Numbers (house, survey, plot, PIN), links and phone numbers are kept as written.
"""
import re

from app.utils.transliterate import to_telugu

# exact spellings for places (lower-case English, spaces allowed)
PLACES = {
    "andhra pradesh": "ఆంధ్రప్రదేశ్", "telangana": "తెలంగాణ", "india": "భారతదేశం",
    # Andhra Pradesh
    "srikakulam": "శ్రీకాకుళం", "vizianagaram": "విజయనగరం", "visakhapatnam": "విశాఖపట్నం", "vizag": "వైజాగ్", "anakapalli": "అనకాపల్లి",
    "east godavari": "తూర్పు గోదావరి", "west godavari": "పశ్చిమ గోదావరి", "kakinada": "కాకినాడ", "rajahmundry": "రాజమండ్రి",
    "rajamahendravaram": "రాజమహేంద్రవరం", "eluru": "ఏలూరు", "bhimavaram": "భీమవరం", "krishna": "కృష్ణా", "ntr": "ఎన్టీఆర్",
    "vijayawada": "విజయవాడ", "machilipatnam": "మచిలీపట్నం", "guntur": "గుంటూరు", "tenali": "తెనాలి", "amaravati": "అమరావతి",
    "mangalagiri": "మంగళగిరి", "palnadu": "పల్నాడు", "narasaraopet": "నరసరావుపేట", "bapatla": "బాపట్ల", "prakasam": "ప్రకాశం",
    "ongole": "ఒంగోలు", "chirala": "చీరాల", "nellore": "నెల్లూరు", "kavali": "కావలి", "tirupati": "తిరుపతి", "chittoor": "చిత్తూరు",
    "kadapa": "కడప", "ysr": "వైఎస్ఆర్", "proddatur": "ప్రొద్దుటూరు", "anantapur": "అనంతపురం", "anantapuram": "అనంతపురం",
    "hindupur": "హిందూపురం", "kurnool": "కర్నూలు", "nandyal": "నంద్యాల", "adoni": "ఆదోని", "parvathipuram": "పార్వతీపురం",
    "manyam": "మన్యం", "alluri sitharama raju": "అల్లూరి సీతారామ రాజు", "konaseema": "కోనసీమ", "amalapuram": "అమలాపురం",
    "annamayya": "అన్నమయ్య", "sri sathya sai": "శ్రీ సత్యసాయి", "puttaparthi": "పుట్టపర్తి", "laveru": "లావేరు",
    "palasa": "పలాస", "tekkali": "టెక్కలి", "narasannapeta": "నరసన్నపేట", "amadalavalasa": "ఆమదాలవలస", "rajam": "రాజాం",
    "bobbili": "బొబ్బిలి", "srikalahasti": "శ్రీకాళహస్తి", "madanapalle": "మదనపల్లె", "gudivada": "గుడివాడ", "nuzvid": "నూజివీడు",
    "tadepalligudem": "తాడేపల్లిగూడెం", "tanuku": "తణుకు", "narsipatnam": "నర్సీపట్నం", "repalle": "రేపల్లె", "ponnur": "పొన్నూరు",
    # Telangana
    "hyderabad": "హైదరాబాద్", "secunderabad": "సికింద్రాబాద్", "rangareddy": "రంగారెడ్డి", "ranga reddy": "రంగారెడ్డి",
    "medchal": "మేడ్చల్", "malkajgiri": "మల్కాజిగిరి", "sangareddy": "సంగారెడ్డి", "medak": "మెదక్", "siddipet": "సిద్దిపేట",
    "warangal": "వరంగల్", "hanamkonda": "హనుమకొండ", "karimnagar": "కరీంనగర్", "nizamabad": "నిజామాబాద్", "adilabad": "ఆదిలాబాద్",
    "khammam": "ఖమ్మం", "nalgonda": "నల్గొండ", "suryapet": "సూర్యాపేట", "mahabubnagar": "మహబూబ్‌నగర్", "mahbubnagar": "మహబూబ్‌నగర్",
    "nagarkurnool": "నాగర్‌కర్నూల్", "wanaparthy": "వనపర్తి", "jagtial": "జగిత్యాల", "peddapalli": "పెద్దపల్లి",
    "mancherial": "మంచిర్యాల", "nirmal": "నిర్మల్", "kamareddy": "కామారెడ్డి", "vikarabad": "వికారాబాద్", "jangaon": "జనగామ",
    "bhadradri kothagudem": "భద్రాద్రి కొత్తగూడెం", "kothagudem": "కొత్తగూడెం", "mulugu": "ములుగు", "gachibowli": "గచ్చిబౌలి",
    "kukatpally": "కూకట్‌పల్లి", "madhapur": "మాదాపూర్", "kondapur": "కొండాపూర్", "lb nagar": "ఎల్బీ నగర్", "uppal": "ఉప్పల్",
    "shamshabad": "శంషాబాద్", "miyapur": "మియాపూర్", "kothapeta": "కొత్తపేట", "kothapet": "కొత్తపేట", "kothapalli": "కొత్తపల్లి",
    # names common in street and colony names
    "gandhi": "గాంధీ", "nehru": "నెహ్రూ", "ambedkar": "అంబేద్కర్", "rajiv": "రాజీవ్", "indira": "ఇందిర", "vivekananda": "వివేకానంద",
    "patel": "పటేల్", "subhash": "సుభాష్", "sai": "సాయి", "venkateswara": "వేంకటేశ్వర", "lakshmi": "లక్ష్మి", "rama": "రామ",
}
# common address words (translated, not transliterated)
TERMS = {
    "street": "వీధి", "st": "వీధి", "veedhi": "వీధి", "vidhi": "వీధి", "road": "రోడ్డు", "rd": "రోడ్డు", "main road": "మెయిన్ రోడ్డు",
    "cross road": "క్రాస్ రోడ్డు", "cross": "క్రాస్", "lane": "లేన్", "nagar": "నగర్", "colony": "కాలనీ", "layout": "లేఅవుట్",
    "near": "దగ్గర", "opp": "ఎదురుగా", "opposite": "ఎదురుగా", "behind": "వెనుక", "beside": "పక్కన", "village": "గ్రామం",
    "mandal": "మండలం", "district": "జిల్లా", "dist": "జిల్లా", "town": "పట్టణం", "city": "నగరం", "post": "పోస్ట్",
    "temple": "గుడి", "school": "పాఠశాల", "bus stand": "బస్టాండ్", "bus stop": "బస్ స్టాప్", "railway station": "రైల్వే స్టేషన్",
    "junction": "జంక్షన్", "center": "సెంటర్", "centre": "సెంటర్", "market": "మార్కెట్", "highway": "హైవే", "national highway": "జాతీయ రహదారి",
    "nh": "ఎన్‌హెచ్", "bypass": "బైపాస్", "church": "చర్చి", "mosque": "మసీదు", "hospital": "ఆసుపత్రి", "college": "కళాశాల",
    "panchayat": "పంచాయతీ", "east": "తూర్పు", "west": "పశ్చిమ", "north": "ఉత్తర", "south": "దక్షిణ", "new": "కొత్త", "old": "పాత",
    "pet": "పేట", "peta": "పేట", "palem": "పాలెం", "puram": "పురం", "gudem": "గూడెం", "and": "మరియు",
}
_POSTPOSITIONS = {"near", "opp", "opposite", "behind", "beside"}  # Telugu puts these after the place: "బస్టాండ్ దగ్గర"
_KEEP_WORDS = {"sy", "no", "h", "d", "s", "hno", "dno", "sno", "dr"}  # survey / house / door number abbreviations stay as written
_PHRASES = sorted({**PLACES, **TERMS}.items(), key=lambda kv: -len(kv[0]))
_LOOKUP = dict(_PHRASES)
# common place-name endings, spelled correctly even when the start of the name has to be transliterated
_SUFFIXES = [("puram", "పురం"), ("peta", "పేట"), ("pet", "పేట"), ("palem", "పాలెం"), ("palli", "పల్లి"), ("palle", "పల్లె"),
             ("gudem", "గూడెం"), ("nagar", "నగర్"), ("valasa", "వలస"), ("wada", "వాడ"), ("konda", "కొండ"), ("cheruvu", "చెరువు"),
             ("padu", "పాడు"), ("pudi", "పూడి"), ("varam", "వరం"), ("patnam", "పట్నం"), ("pally", "పల్లి")]


def _translit(word: str) -> str:
    low = re.sub(r"tr", "thr", word.lower())  # in place names "tr" is almost always త్ర (Chitri -> చిత్రి)
    for latin, te in _SUFFIXES:
        if low.endswith(latin) and len(low) > len(latin) + 1:
            return (to_telugu(low[: -len(latin)]) or "") + te
    return to_telugu(low) or word
_KEEP = re.compile(r"https?://\S+|www\.\S+|\S*\d\S*")  # links and anything with a digit (2-15, Sy.No.45/2, 522001, phone numbers)
_TOKEN = re.compile(r"https?://\S+|www\.\S+|[A-Za-z]+(?:[ ][A-Za-z]+)*|[^A-Za-z]+")


def _convert_words(chunk: str, guesses: list[str]) -> str:
    """Longest known phrase first; unknown words are transliterated and remembered as guesses."""
    words = chunk.split(" ")
    post = None
    if len(words) > 1 and words[0].lower() in _POSTPOSITIONS:
        post, words = TERMS[words[0].lower()], words[1:]
    out, i = [], 0
    while i < len(words):
        for n in range(min(4, len(words) - i), 0, -1):
            phrase = " ".join(words[i:i + n]).lower()
            hit = _LOOKUP.get(phrase)
            if hit:
                out.append(hit); i += n; break
        else:
            w = words[i]
            if (len(w) <= 2 and w.isupper()) or w.lower() in _KEEP_WORDS:
                out.append(w)  # abbreviations such as "AP", "Sy", "No" stay as written
            else:
                out.append(_translit(w)); guesses.append(w)
            i += 1
    if post:
        out.append(post)
    return " ".join(out)


def to_telugu_address(text: str | None) -> dict:
    """{"text": Telugu text, "guessed": [words that were transliterated by rule and should be checked]}"""
    if not text or not text.strip():
        return {"text": text or "", "guessed": []}
    if re.search(r"[ఀ-౿]", text) and not re.search(r"[A-Za-z]", text):
        return {"text": text, "guessed": []}  # already Telugu
    guesses: list[str] = []
    parts = []
    for tok in _TOKEN.findall(text):
        if _KEEP.fullmatch(tok) or not re.search(r"[A-Za-z]", tok):
            parts.append(tok)
        else:
            parts.append(_convert_words(tok, guesses))
    return {"text": "".join(parts), "guessed": guesses}
