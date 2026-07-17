import asyncio
from typing import Optional
from jose import JWTError, jwt
from fastapi import FastAPI, Depends, WebSocket, WebSocketDisconnect, Query, status
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.database import engine, Base, DBContextManager, get_db
from app.api.v1.router import api_router
from app.repositories.repositories import MachineRepository, TelemetryRepository, UserRepository
from app.services.machine_service import MachineService
from app.websockets.connection_manager import manager
from app.schemas.schemas import TelemetryPayload

app = FastAPI(
    title=settings.PROJECT_NAME,
    description="FastAPI Backend for InfraMind AI Observability Platform",
    version="1.0.0"
)

# Enable CORS for the Next.js frontend
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # For local development, restrict in production
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Register REST endpoints
app.include_router(api_router, prefix=settings.API_V1_STR)


# --- Startup & Background Tasks ---

async def purge_expired_metrics_job():
    """Background task to delete telemetry points older than 24 hours."""
    while True:
        try:
            with DBContextManager() as db:
                deleted_rows = TelemetryRepository.purge_old_metrics(db, hours=24)
                if deleted_rows > 0:
                    print(f"[Retention Cleanup] Purged {deleted_rows} old metrics records.")
        except Exception as e:
            print(f"[Retention Cleanup] Error occurred during purge: {e}")
        # Run once every hour
        await asyncio.sleep(3600)

@app.on_event("startup")
async def startup_event():
    # Automatically initialize tables in Postgres database on launch
    Base.metadata.create_all(bind=engine)
    print("[Database] Schema synchronized successfully.")
    
    # Fire up the background data purging thread
    asyncio.create_task(purge_expired_metrics_job())
    print("[Retention] 24-hour cleanup worker started.")


@app.get("/")
def read_root():
    return {"status": "ok", "service": "InfraMind AI Backend API"}


# --- WebSockets Ingestion (Agent Connection) ---

@app.websocket("/api/v1/telemetry/ws")
async def telemetry_ws_endpoint(
    websocket: WebSocket,
    machine_id: str = Query(...),
    agent_token: str = Query(...)
):
    # Verify the agent token
    with DBContextManager() as db:
        authenticated = MachineService.authenticate_agent(db, machine_id, agent_token)
        
    if not authenticated:
        await websocket.close(code=status.WS_1008_POLICY_VIOLATION)
        print(f"[WebSocket Agent] Authentication failed for machine {machine_id}")
        return

    # Accept the agent connection and flag status as online
    await manager.connect_agent(machine_id, websocket)
    with DBContextManager() as db:
        MachineService.update_machine_status(db, machine_id, status="online")
    
    # Broadcast status change to dashboards
    await manager.broadcast_to_dashboards({
        "event": "machine_status_change",
        "data": {
            "machine_id": machine_id,
            "status": "online"
        }
    })
    print(f"[WebSocket Agent] Monitored agent connected: {machine_id}")

    try:
        while True:
            # Wait for performance telemetry broadcast from agent
            data = await websocket.receive_json()
            payload = TelemetryPayload(**data)
            
            with DBContextManager() as db:
                # Save metrics, processes, and interfaces inside database
                TelemetryRepository.add_metric(db, payload)
                TelemetryRepository.save_process_snapshots(db, machine_id, payload.processes)
                TelemetryRepository.save_network_interfaces(db, machine_id, payload.interfaces)
                
                # Fetch fresh status details to broadcast
                machine = MachineRepository.get_by_id(db, machine_id)
                hostname = machine.hostname if machine else "Unknown"

            # 1. Broadcast details to subscribers viewing this specific machine
            await manager.broadcast_to_machine(machine_id, {
                "event": "telemetry_update",
                "data": {
                    "machine_id": machine_id,
                    "cpu_usage": payload.cpu_usage,
                    "ram_usage": payload.ram_usage,
                    "disk_usage": payload.disk_usage,
                    "network_in": payload.network_in,
                    "network_out": payload.network_out,
                    "timestamp": datetime_to_iso(payload.timestamp),
                    "processes": [p.dict() for p in payload.processes],
                    "interfaces": [i.dict() for i in payload.interfaces]
                }
            })

            # 2. Broadcast simpler updates to dashboards listing all machines
            await manager.broadcast_to_dashboards({
                "event": "machine_telemetry_tick",
                "data": {
                    "machine_id": machine_id,
                    "hostname": hostname,
                    "cpu_usage": payload.cpu_usage,
                    "ram_usage": payload.ram_usage,
                    "disk_usage": payload.disk_usage,
                    "status": "online"
                }
            })

    except WebSocketDisconnect:
        manager.disconnect_agent(machine_id)
        # Update state to offline
        with DBContextManager() as db:
            MachineService.update_machine_status(db, machine_id, status="offline")
            
        await manager.broadcast_to_dashboards({
            "event": "machine_status_change",
            "data": {
                "machine_id": machine_id,
                "status": "offline"
            }
        })
        print(f"[WebSocket Agent] Monitored agent disconnected: {machine_id}")
    except Exception as e:
        print(f"[WebSocket Agent] Ingestion loop error for {machine_id}: {e}")
        manager.disconnect_agent(machine_id)


# --- WebSockets Distribution (Dashboard User Connection) ---

@app.websocket("/api/v1/dashboard/ws")
async def dashboard_ws_endpoint(
    websocket: WebSocket,
    token: str = Query(...),
    machine_id: Optional[str] = Query(None)
):
    # Verify dashboard user session using JWT token
    try:
        payload = jwt.decode(token, settings.SECRET_KEY, algorithms=[settings.ALGORITHM])
        email: str = payload.get("sub")
        if email is None:
            await websocket.close(code=status.WS_1008_POLICY_VIOLATION)
            return
        
        with DBContextManager() as db:
            user = UserRepository.get_by_email(db, email=email)
            if not user:
                await websocket.close(code=status.WS_1008_POLICY_VIOLATION)
                return
    except JWTError:
        await websocket.close(code=status.WS_1008_POLICY_VIOLATION)
        return

    # Add dashboard client to connections registry
    await manager.connect_dashboard(websocket, machine_id=machine_id)
    print(f"[WebSocket UI] UI client connected. Machine view scope: {machine_id or 'all'}")

    try:
        while True:
            # We keep the socket open. If clients send text, we handle it or discard.
            await websocket.receive_text()
    except WebSocketDisconnect:
        manager.disconnect_dashboard(websocket, machine_id=machine_id)
        print(f"[WebSocket UI] UI client disconnected. Machine view scope: {machine_id or 'all'}")


# Helper functions
def datetime_to_iso(dt):
    if not dt:
        from datetime import datetime
        dt = datetime.utcnow()
    return dt.isoformat() + "Z"
