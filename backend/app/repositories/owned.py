"""Tenant-scoped data access for private agent collections.

Every query issued through OwnedCollection is forced to include the authenticated agent's
`agent_id`. Any `agent_id` present in a caller-supplied filter or document is overwritten, so
ownership can never come from client input. MongoDB has no row-level security, so this layer
is the single enforcement point for private data.
"""
from bson import ObjectId

from app.core.errors import not_found
from app.database.mongo import private_db
from app.utils.common import oid, utcnow


class OwnedCollection:
    def __init__(self, name: str, agent_id: ObjectId):
        if not isinstance(agent_id, ObjectId):
            raise ValueError("agent_id must be an ObjectId from the session")
        self.name = name
        self.agent_id = agent_id
        self.col = private_db()[name]

    def scope(self, filt: dict | None = None) -> dict:
        f = dict(filt or {})
        f["agent_id"] = self.agent_id
        return f

    async def find_one(self, filt: dict | None = None, projection=None):
        return await self.col.find_one(self.scope(filt), projection)

    async def get(self, id_, entity: str = "Record", projection=None) -> dict:
        doc = await self.col.find_one(self.scope({"_id": oid(id_, entity)}), projection)
        if not doc:
            raise not_found(entity)
        return doc

    async def exists(self, id_) -> bool:
        return await self.col.count_documents(self.scope({"_id": id_}), limit=1) > 0

    async def find(self, filt=None, sort=None, skip: int = 0, limit: int = 100, projection=None) -> list[dict]:
        cur = self.col.find(self.scope(filt), projection)
        if sort:
            cur = cur.sort(sort)
        if skip:
            cur = cur.skip(skip)
        cur = cur.limit(min(limit, 1000))
        return await cur.to_list(length=None)

    async def count(self, filt=None) -> int:
        return await self.col.count_documents(self.scope(filt))

    async def insert(self, doc: dict) -> dict:
        now = utcnow()
        doc = {**doc, "agent_id": self.agent_id}
        doc.setdefault("created_at", now)
        doc.setdefault("updated_at", now)
        res = await self.col.insert_one(doc)
        doc["_id"] = res.inserted_id
        return doc

    async def update(self, id_, set_: dict, extra: dict | None = None, touch: bool = True) -> dict | None:
        set_ = {k: v for k, v in set_.items() if k not in ("_id", "agent_id")}
        if touch:
            set_["updated_at"] = utcnow()
        update = {"$set": set_} if set_ else {}
        if extra:
            update.update(extra)
        from pymongo import ReturnDocument
        return await self.col.find_one_and_update(self.scope({"_id": id_}), update, return_document=ReturnDocument.AFTER)

    async def update_many(self, filt: dict, update: dict) -> int:
        res = await self.col.update_many(self.scope(filt), update)
        return res.modified_count

    async def delete(self, id_) -> bool:
        res = await self.col.delete_one(self.scope({"_id": id_}))
        return res.deleted_count == 1

    async def delete_many(self, filt: dict) -> int:
        res = await self.col.delete_many(self.scope(filt))
        return res.deleted_count

    async def aggregate(self, pipeline: list[dict]) -> list[dict]:
        cur = await self.col.aggregate([{"$match": {"agent_id": self.agent_id}}, *pipeline])
        return await cur.to_list(length=None)

    def lookup(self, from_: str, local: str, foreign: str, as_: str, pipeline: list | None = None) -> dict:
        """$lookup stage that is also restricted to this agent's documents."""
        return {"$lookup": {"from": from_, "let": {"k": f"${local}"}, "as": as_, "pipeline": [
            {"$match": {"$expr": {"$and": [{"$eq": [f"${foreign}", "$$k"]}, {"$eq": ["$agent_id", self.agent_id]}]}}},
            *(pipeline or []),
        ]}}


class AgentRepo:
    """Convenience accessor: repo.sellers, repo.properties, ... all scoped to one agent."""

    def __init__(self, agent_id: ObjectId):
        self.agent_id = agent_id
        self._cache: dict[str, OwnedCollection] = {}

    def __getattr__(self, name: str) -> OwnedCollection:
        if name.startswith("_"):
            raise AttributeError(name)
        if name not in self._cache:
            self._cache[name] = OwnedCollection(name, self.agent_id)
        return self._cache[name]

    async def next_ref(self, kind: str, prefix: str, width: int = 5) -> str:
        from pymongo import ReturnDocument
        doc = await private_db().counters.find_one_and_update(
            {"_id": f"{self.agent_id}:{kind}"}, {"$inc": {"seq": 1}, "$setOnInsert": {"agent_id": self.agent_id}},
            upsert=True, return_document=ReturnDocument.AFTER)
        return f"{prefix}-{doc['seq']:0{width}d}"
