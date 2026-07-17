from fastapi import APIRouter
from app.api.v1.endpoints import auth, machines, metrics

api_router = APIRouter()
api_router.include_router(auth.router, prefix="/auth", tags=["auth"])
api_router.include_router(machines.router, prefix="/machines", tags=["machines"])
api_router.include_router(metrics.router, prefix="/metrics", tags=["metrics"])
