"""Create the three databases, collections and indexes. Idempotent and non-destructive.

    python -m scripts.initialize_database                 # create collections/indexes
    python -m scripts.initialize_database --cleanup-orphans   # also remove private files no record references
"""
import asyncio
import sys
from datetime import timedelta

from app.core.config import get_settings
from app.database import mongo
from app.database.indexes import initialize
from app.utils.common import utcnow


async def cleanup_orphans() -> int:
    db = mongo.private_db()
    referenced = set()
    async for m in db.property_media.find({}, {"file_id": 1}):
        referenced.add(m["file_id"])
    async for v in db.plan_versions.find({"file_id": {"$ne": None}}, {"file_id": 1}):
        referenced.add(v["file_id"])
    async for p in db.agent_profiles.find({"photo_file_id": {"$ne": None}}, {"photo_file_id": 1}):
        referenced.add(p["photo_file_id"])
    cutoff = utcnow() - timedelta(hours=1)
    removed = 0
    async for f in db["private_files.files"].find({"uploadDate": {"$lt": cutoff}}, {"_id": 1}):
        if f["_id"] not in referenced:
            await mongo.private_files().delete(f["_id"])
            removed += 1
    return removed


async def main() -> None:
    s = get_settings()
    try:
        await mongo.connect()
    except Exception as exc:
        print(f"ERROR: cannot reach MongoDB at the configured URI ({type(exc).__name__}). Start it with:  net start MongoDB")
        sys.exit(1)
    created = await initialize(mongo.auth_db(), mongo.private_db(), mongo.approval_db())
    print(f"Databases: {s.MONGODB_DATABASE}, {s.MONGODB_PRIVATE_DATABASE}, {s.MONGODB_APPROVAL_DATABASE}")
    print(f"Created {len(created)} new collection(s); indexes verified.")
    for c in created:
        print("  +", c)
    if "--cleanup-orphans" in sys.argv:
        print(f"Removed {await cleanup_orphans()} orphaned private file(s).")
    await mongo.close()


if __name__ == "__main__":
    asyncio.run(main())
