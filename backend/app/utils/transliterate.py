"""Rule-based English (Latin) to Telugu transliteration for personal names.

Used only to suggest a Telugu display name. The original name is never changed and the agent can
correct the suggestion in Edit Profile. No external service is used.
"""
import re

_VOWELS = [  # (latin, independent, matra)
    ("aa", "ఆ", "ా"), ("ai", "ఐ", "ై"), ("au", "ఔ", "ౌ"), ("ou", "ఔ", "ౌ"), ("ee", "ఈ", "ీ"), ("ii", "ఈ", "ీ"),
    ("oo", "ఊ", "ూ"), ("uu", "ఊ", "ూ"), ("a", "అ", ""), ("i", "ఇ", "ి"), ("u", "ఉ", "ు"), ("e", "ఏ", "ే"), ("o", "ఓ", "ో"),
]
_SHORT = {"e": ("ఎ", "ె"), "o": ("ఒ", "ొ")}
_CONSONANTS = [
    ("ksh", "క్ష"), ("chh", "ఛ"), ("kh", "ఖ"), ("gh", "ఘ"), ("ch", "చ"), ("jh", "ఝ"), ("th", "త"), ("dh", "ధ"), ("ph", "ఫ"),
    ("bh", "భ"), ("sh", "ష"), ("k", "క"), ("g", "గ"), ("c", "క"), ("j", "జ"), ("t", "ట"), ("d", "డ"), ("n", "న"), ("p", "ప"),
    ("f", "ఫ"), ("b", "బ"), ("m", "మ"), ("y", "య"), ("r", "ర"), ("l", "ల"), ("v", "వ"), ("w", "వ"), ("s", "స"), ("h", "హ"),
    ("z", "జ"), ("q", "క"), ("x", "క్స"),
]
_NO_ANUSVARA = {"య", "ర", "ల", "వ", "హ"}
_HALANT = "్"
_LETTERS = dict(zip("abcdefghijklmnopqrstuvwxyz", ["ఎ", "బి", "సి", "డి", "ఈ", "ఎఫ్", "జి", "హెచ్", "ఐ", "జె", "కె", "ఎల్", "ఎం", "ఎన్", "ఓ", "పి",
                                                   "క్యూ", "ఆర్", "ఎస్", "టి", "యు", "వి", "డబ్ల్యూ", "ఎక్స్", "వై", "జెడ్"]))


def _match(word: str, i: int, table):
    for item in table:
        if word.startswith(item[0], i):
            return item
    return None


def _word(word: str) -> str:
    if len(word) == 1:
        return _LETTERS.get(word, word)  # initials such as "K."
    if word.endswith("ao"):
        return _word(word[:-1]) + "ావు"  # Rao -> రావు
    if word.startswith(("sri", "shri", "sree")):
        head = next(p for p in ("shri", "sree", "sri") if word.startswith(p))
        rest = word[len(head):]
        return "శ్రీ" + (_word(rest) if rest else "")
    out: list[str] = []
    pending = None  # Telugu consonant waiting for a vowel
    i = 0
    while i < len(word):
        v = _match(word, i, _VOWELS)
        if v:
            latin, indep, matra = v
            if latin in _SHORT:
                # short e/o in a closed syllable (followed by two consonants)
                c1 = _match(word, i + 1, _CONSONANTS)
                c2 = _match(word, i + 1 + len(c1[0]), _CONSONANTS) if c1 else None
                if c1 and c2:
                    indep, matra = _SHORT[latin]
            if latin == "a" and pending:
                # "a" before a single final consonant is usually long in names: Gopal, Kumar, Srinivas
                c1 = _match(word, i + 1, _CONSONANTS)
                if c1 and i + 1 + len(c1[0]) == len(word) and len(word) >= 3:
                    matra = "ా"
            if pending:
                out.append(matra)
                pending = None
            else:
                out.append(indep)
            i += len(latin)
            continue
        c = _match(word, i, _CONSONANTS)
        if c:
            latin, tel = c
            if latin == "y" and pending and i == len(word) - 1:  # "Reddy" -> -డ్డీ
                out.append("ి")
                pending = None
                i += 1
                continue
            if pending:
                if pending in ("న", "మ") and tel not in _NO_ANUSVARA:
                    out[-1] = "ం"
                else:
                    out.append(_HALANT)
            out.append(tel)
            pending = tel
            i += len(latin)
            continue
        if pending:
            out.append(_HALANT)
            pending = None
        out.append(word[i])
        i += 1
    if pending:
        out.append(_HALANT)
    return "".join(out)


def to_telugu(name: str | None) -> str | None:
    if not name:
        return None
    if re.search(r"[ఀ-౿]", name):
        return name.strip()  # already Telugu
    parts = re.split(r"(\s+|[.\-'])", name.strip().lower())
    return "".join(_word(p) if p and p[0].isalpha() and p.isascii() else p for p in parts).strip() or None
