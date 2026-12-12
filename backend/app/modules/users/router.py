from fastapi import APIRouter

router = APIRouter(prefix="/users", tags=["Users"])


@router.get("/status", summary="Users module status")
async def module_status() -> dict[str, str]:
    return {"module": "users", "status": "initialized"}
