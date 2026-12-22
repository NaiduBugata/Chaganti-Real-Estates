"""Create a VAPID key pair for Web Push and add it to backend/.env (does nothing if keys are already set).

    python -m scripts.generate_vapid
"""
import base64
import re
from pathlib import Path

from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric import ec

ENV = Path(__file__).resolve().parents[1] / ".env"


def main() -> None:
    text = ENV.read_text(encoding="utf-8") if ENV.exists() else ""
    if re.search(r"^VAPID_PRIVATE_KEY=\S+", text, re.M):
        print("VAPID keys are already set in backend/.env")
        return
    key = ec.generate_private_key(ec.SECP256R1())
    b64 = lambda b: base64.urlsafe_b64encode(b).decode().rstrip("=")  # noqa: E731
    priv = b64(key.private_numbers().private_value.to_bytes(32, "big"))
    pub = b64(key.public_key().public_bytes(serialization.Encoding.X962, serialization.PublicFormat.UncompressedPoint))
    with ENV.open("a", encoding="utf-8") as f:
        f.write(f"\nVAPID_PUBLIC_KEY={pub}\nVAPID_PRIVATE_KEY={priv}\nVAPID_SUBJECT=mailto:admin@example.com\n")
    print("VAPID keys added to backend/.env. Restart the backend.")


if __name__ == "__main__":
    main()
