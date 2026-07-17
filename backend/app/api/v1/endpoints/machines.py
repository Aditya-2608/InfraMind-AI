from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, Header, status
from sqlalchemy.orm import Session
from app.core.database import get_db
from app.core.config import settings
from app.schemas.schemas import (
    MachineRegisterInput, MachineRegisterResponse, MachineResponse,
    MachineDetailsResponse, ProcessResponse, InterfaceResponse, MetricResponse
)
from app.repositories.repositories import MachineRepository, TelemetryRepository
from app.services.machine_service import MachineService
from app.services.auth_service import AuthService

router = APIRouter()

@router.post("/register", response_model=MachineRegisterResponse)
def register_machine(
    machine_in: MachineRegisterInput,
    x_agent_registration_token: Optional[str] = Header(None, alias="X-Agent-Registration-Token"),
    db: Session = Depends(get_db)
):
    # Verify the registration pre-shared token
    if not x_agent_registration_token or x_agent_registration_token != settings.AGENT_REGISTRATION_TOKEN:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or missing agent registration token."
        )
    
    machine = MachineService.register_machine(db, machine_in)
    return {
        "machine_id": machine.id,
        "agent_token": machine.agent_token
    }

@router.get("/", response_model=List[MachineResponse])
def get_machines(
    db: Session = Depends(get_db),
    current_user=Depends(AuthService.get_current_user)
):
    return MachineRepository.get_all(db)

@router.get("/{machine_id}", response_model=MachineDetailsResponse)
def get_machine_details(
    machine_id: str,
    history_minutes: int = 60,
    db: Session = Depends(get_db),
    current_user=Depends(AuthService.get_current_user)
):
    machine = MachineRepository.get_by_id(db, machine_id)
    if not machine:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Machine not found."
        )

    processes = TelemetryRepository.get_latest_processes(db, machine_id)
    interfaces = TelemetryRepository.get_interfaces(db, machine_id)
    metrics = TelemetryRepository.get_historical_metrics(db, machine_id, minutes=history_minutes)

    return {
        "machine": machine,
        "processes": processes,
        "interfaces": interfaces,
        "metrics_summary": metrics
    }
