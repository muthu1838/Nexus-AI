from fastapi import APIRouter

router = APIRouter(prefix="/workspaces", tags=["Workspaces"])


@router.get("/status", summary="Workspaces module status")
async def module_status() -> dict[str, str]:
    return {"module": "workspaces", "status": "initialized"}
