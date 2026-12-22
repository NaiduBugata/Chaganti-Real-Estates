from fastapi import APIRouter, Depends, File, Form, Query, UploadFile

from app.core.errors import bad_request, conflict
from app.database.mongo import approval_db
from app.dependencies.auth import Ctx, approved_agent
from app.models import constants as C
from app.repositories.owned import AgentRepo
from app.schemas.common import Medium, Strict
from app.schemas.records import PlanIn
from app.services.agent_events import log_activity, notify, sync_agent
from app.services.file_service import copy_to_review, delete_private, store_private, stream_private
from app.services.serializers import plan_brief, version_out
from app.utils.common import contains_regex, iso, oid_or_none, paginate_meta, utcnow
from app.utils.files import DOC_TYPES, IMAGE_TYPES, read_validated

router = APIRouter(prefix="/plans", tags=["plans"])
EDITABLE = ("draft", "resubmission")


class SubmitIn(Strict):
    submission_remarks: Medium | None = None


async def _plan_detail(repo: AgentRepo, plan: dict) -> dict:
    versions = await repo.plan_versions.find({"plan_id": plan["_id"]}, sort=[("version", -1)], limit=200)
    subs = await approval_db().plan_submissions.find({"agent_id": repo.agent_id, "plan_id": plan["_id"]}, {"_id": 1, "version": 1}).to_list(None)
    sub_version = {s["_id"]: s["version"] for s in subs}
    reviews = await approval_db().plan_reviews.find({"agent_id": repo.agent_id, "submission_id": {"$in": list(sub_version)}}).sort("created_at", -1).to_list(None)
    out = plan_brief(plan)
    out.update(description=plan.get("description"), property_id=str(plan["property_id"]) if plan.get("property_id") else None,
               property_title=plan.get("property_title"))
    history = [{"action": r["action"], "status": r.get("status"), "remarks": r.get("remarks"), "version": sub_version.get(r["submission_id"]),
                "created_at": iso(r["created_at"])} for r in reviews]
    return {"plan": out, "versions": [version_out(v) for v in versions], "history": history}


async def _validated_property(repo: AgentRepo, property_id: str | None):
    pid = oid_or_none(property_id)
    if pid is None:
        return None, None
    p = await repo.properties.find_one({"_id": pid}, {"title": 1})
    if not p:
        raise bad_request("Selected property was not found", "INVALID_PROPERTY")
    return pid, p["title"]


@router.get("")
async def list_plans(ctx: Ctx = Depends(approved_agent), q: str | None = Query(None, max_length=100), status: str | None = Query(None, max_length=20),
                     category: str | None = Query(None, max_length=40), page: int = Query(1, ge=1, le=10000), page_size: int = Query(10, ge=1, le=100)):
    repo = AgentRepo(ctx.agent_id)
    await sync_agent(repo)
    f: dict = {}
    if q:
        rx = contains_regex(q)
        f["$or"] = [{"title": rx}, {"plan_ref": rx}, {"location": rx}]
    if status in C.PLAN_STATUSES:
        f["status"] = status
    if category in C.PLAN_CATEGORIES:
        f["category"] = category
    total = await repo.plans.count(f)
    items = await repo.plans.find(f, sort=[("updated_at", -1)], skip=(page - 1) * page_size, limit=page_size)
    counts = {s["_id"]: s["n"] for s in await repo.plans.aggregate([{"$group": {"_id": "$status", "n": {"$sum": 1}}}])}
    return {"items": [plan_brief(p) for p in items], "status_counts": counts, **paginate_meta(total, page, page_size)}


@router.post("", status_code=201)
async def create_plan(data: PlanIn, ctx: Ctx = Depends(approved_agent)):
    repo = AgentRepo(ctx.agent_id)
    pid, ptitle = await _validated_property(repo, data.property_id)
    plan = await repo.plans.insert({"plan_ref": await repo.next_ref("plan", "PL"), "title": data.title, "category": data.category, "location": data.location,
                                    "description": data.description, "property_id": pid, "property_title": ptitle, "status": "draft",
                                    "current_version": 1, "approved_version": None})
    await repo.plan_versions.insert({"plan_id": plan["_id"], "version": 1, "status": "draft", "file_id": None, "locked": False,
                                     "submission_remarks": data.submission_remarks})
    await log_activity(repo, "created", "plan", plan["_id"], f"Created plan draft {plan['title']}", {"name": plan["title"]})
    return await _plan_detail(repo, plan)


@router.get("/{plan_id}")
async def get_plan(plan_id: str, ctx: Ctx = Depends(approved_agent)):
    repo = AgentRepo(ctx.agent_id)
    await sync_agent(repo)
    return await _plan_detail(repo, await repo.plans.get(plan_id, "Plan"))


@router.patch("/{plan_id}")
async def update_plan(plan_id: str, data: PlanIn, ctx: Ctx = Depends(approved_agent)):
    repo = AgentRepo(ctx.agent_id)
    plan = await repo.plans.get(plan_id, "Plan")
    if plan["status"] not in EDITABLE:
        raise conflict("Submitted or reviewed plans are immutable. Upload a new version to make changes.", "PLAN_LOCKED")
    pid, ptitle = await _validated_property(repo, data.property_id)
    plan = await repo.plans.update(plan["_id"], {"title": data.title, "category": data.category, "location": data.location,
                                                 "description": data.description, "property_id": pid, "property_title": ptitle})
    await repo.plan_versions.col.update_one(repo.plan_versions.scope({"plan_id": plan["_id"], "version": plan["current_version"], "locked": False}),
                                            {"$set": {"submission_remarks": data.submission_remarks}})
    return await _plan_detail(repo, plan)


@router.delete("/{plan_id}")
async def delete_plan(plan_id: str, ctx: Ctx = Depends(approved_agent)):
    repo = AgentRepo(ctx.agent_id)
    plan = await repo.plans.get(plan_id, "Plan")
    if await repo.plan_versions.count({"plan_id": plan["_id"], "locked": True}):
        raise conflict("Plans that have been submitted for approval cannot be deleted", "PLAN_LOCKED")
    for v in await repo.plan_versions.find({"plan_id": plan["_id"]}):
        await delete_private(ctx.agent_id, v.get("file_id"))
    await repo.plan_versions.delete_many({"plan_id": plan["_id"]})
    await repo.plans.delete(plan["_id"])
    await log_activity(repo, "deleted", "plan", None, f"Deleted plan draft {plan['title']}", {"name": plan["title"]})
    return {"ok": True}


@router.get("/{plan_id}/versions")
async def versions(plan_id: str, ctx: Ctx = Depends(approved_agent)):
    repo = AgentRepo(ctx.agent_id)
    plan = await repo.plans.get(plan_id, "Plan")
    vs = await repo.plan_versions.find({"plan_id": plan["_id"]}, sort=[("version", -1)], limit=200)
    return {"items": [version_out(v) for v in vs]}


@router.post("/{plan_id}/versions", status_code=201)
async def upload_version(plan_id: str, file: UploadFile = File(...), submission_remarks: str | None = Form(None, max_length=300),
                         ctx: Ctx = Depends(approved_agent)):
    """Attach a document. Unsubmitted versions are replaced; submitted versions are never modified -
    a new version is created instead."""
    repo = AgentRepo(ctx.agent_id)
    await sync_agent(repo)
    plan = await repo.plans.get(plan_id, "Plan")
    if plan["status"] in ("in_process", "under_review"):
        raise conflict("This plan is awaiting review. Wait for the decision before uploading a new version.", "PLAN_IN_REVIEW")
    data, ctype, name = await read_validated(file, DOC_TYPES | IMAGE_TYPES)
    current = await repo.plan_versions.find_one({"plan_id": plan["_id"], "version": plan["current_version"]})
    fid = await store_private(ctx.agent_id, data, ctype, name, "plan_document")
    file_fields = {"file_id": fid, "filename": name, "content_type": ctype, "size": len(data)}
    if current and not current.get("locked"):
        old = current.get("file_id")
        await repo.plan_versions.update(current["_id"], {**file_fields, **({"submission_remarks": submission_remarks} if submission_remarks else {})})
        await delete_private(ctx.agent_id, old)
        version = current["version"]
    else:
        version = plan["current_version"] + 1
        new_status = "resubmission" if plan["status"] == "rejected" else "draft"
        await repo.plan_versions.insert({"plan_id": plan["_id"], "version": version, "status": new_status, "locked": False,
                                         "submission_remarks": submission_remarks, **file_fields})
        await repo.plans.update(plan["_id"], {"current_version": version, "status": new_status})
    await log_activity(repo, "uploaded", "plan", plan["_id"], f"Uploaded document v{version} for {plan['title']}", {"name": plan["title"], "version": version})
    return await _plan_detail(repo, await repo.plans.get(plan_id, "Plan"))


@router.post("/{plan_id}/submit")
async def submit(plan_id: str, data: SubmitIn, ctx: Ctx = Depends(approved_agent)):
    repo = AgentRepo(ctx.agent_id)
    plan = await repo.plans.get(plan_id, "Plan")
    if plan["status"] not in EDITABLE:
        raise conflict("Only draft or resubmission plans can be submitted", "INVALID_STATUS")
    v = await repo.plan_versions.find_one({"plan_id": plan["_id"], "version": plan["current_version"]})
    if not v or not v.get("file_id"):
        raise bad_request("Upload a document before submitting for approval", "FILE_REQUIRED")
    remarks = data.submission_remarks if data.submission_remarks is not None else v.get("submission_remarks")
    now = utcnow()
    adb = approval_db()
    existing = await adb.plan_submissions.find_one({"agent_id": ctx.agent_id, "plan_id": plan["_id"], "version": v["version"]})
    if existing:  # idempotent recovery from a previously interrupted submit
        sub_id = existing["_id"]
    else:
        review_fid = await copy_to_review(ctx.agent_id, v["file_id"], {"plan_version": v["version"]})
        try:
            res = await adb.plan_submissions.insert_one({
                "agent_id": ctx.agent_id, "agent_ref": ctx.user["agent_ref"], "agent_name": ctx.user["full_name"], "plan_id": plan["_id"],
                "plan_ref": plan["plan_ref"], "version": v["version"], "title": plan["title"], "category": plan["category"],
                "location": plan.get("location"), "description": plan.get("description"), "submission_remarks": remarks,
                "file_id": review_fid, "filename": v["filename"], "content_type": v["content_type"], "size": v["size"],
                "status": "in_process", "submitted_at": now, "updated_at": now, "is_resubmission": v["version"] > 1,
            })
        except Exception:
            from app.database.mongo import review_files
            await review_files().delete(review_fid)
            raise
        sub_id = res.inserted_id
        await adb.plan_reviews.insert_one({"submission_id": sub_id, "agent_id": ctx.agent_id, "action": "submitted", "status": "in_process",
                                           "remarks": remarks, "by": "agent", "created_at": now})
        await adb.admin_notifications.insert_one({"kind": "plan_submitted", "title": "Plan submitted for approval",
                                                  "message": f"{plan['title']} (v{v['version']}) from {ctx.user['agent_ref']}",
                                                  "params": {"title": plan["title"], "version": v["version"], "ref": ctx.user["agent_ref"]},
                                                  "link": f"/admin/plan-approvals/{sub_id}", "read": False, "created_at": now})
    await repo.plan_versions.update(v["_id"], {"status": "in_process", "locked": True, "submission_id": sub_id, "submitted_at": now, "submission_remarks": remarks})
    plan = await repo.plans.update(plan["_id"], {"status": "in_process"})
    await notify(repo, "plan_submitted", "Plan submitted", f"{plan['title']} (v{v['version']}) was submitted for approval.", f"/plans/{plan['_id']}", category="plan_updates",
                 params={"title": plan["title"], "version": v["version"]})
    await log_activity(repo, "submitted", "plan", plan["_id"], f"Submitted {plan['title']} v{v['version']} for approval", {"name": plan["title"], "version": v["version"]})
    return await _plan_detail(repo, plan)


@router.get("/{plan_id}/status")
async def plan_status(plan_id: str, ctx: Ctx = Depends(approved_agent)):
    repo = AgentRepo(ctx.agent_id)
    await sync_agent(repo)
    d = await _plan_detail(repo, await repo.plans.get(plan_id, "Plan"))
    return {"status": d["plan"]["status"], "current_version": d["plan"]["current_version"], "approved_version": d["plan"]["approved_version"], "history": d["history"]}


@router.get("/{plan_id}/download")
async def download(plan_id: str, version: int | None = Query(None, ge=1, le=10000), inline: bool = False, ctx: Ctx = Depends(approved_agent)):
    repo = AgentRepo(ctx.agent_id)
    plan = await repo.plans.get(plan_id, "Plan")
    n = version or plan.get("approved_version") or plan["current_version"]
    v = await repo.plan_versions.find_one({"plan_id": plan["_id"], "version": n})
    if not v or not v.get("file_id"):
        raise bad_request("No document is attached to this version", "FILE_REQUIRED")
    return await stream_private(ctx.agent_id, v["file_id"], download=not inline)
