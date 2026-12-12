from fastapi import APIRouter

router = APIRouter(prefix="/audit-logs", tags=["Audit Logs"])


@router.get("/status", summary="Audit Logs module status")
async def module_status() -> dict[str, str]:
    return {"module": "audit_logs", "status": "initialized"}
