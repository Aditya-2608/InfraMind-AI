from typing import List
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session
from app.core.database import get_db
from app.schemas.schemas import MetricResponse
from app.repositories.repositories import MachineRepository, TelemetryRepository
from app.services.auth_service import AuthService

router = APIRouter()

@router.get("/{machine_id}/history", response_model=List[MetricResponse])
def get_historical_metrics(
    machine_id: str,
    minutes: int = Query(60, description="Retrieve metrics from this many minutes ago"),
    db: Session = Depends(get_db),
    current_user=Depends(AuthService.get_current_user)
):
    # Verify machine exists
    machine = MachineRepository.get_by_id(db, machine_id)
    if not machine:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Machine not found."
        )

    # Restrict historical window to 24 hours as per retention specifications
    if minutes > 1440:
        minutes = 1440

    metrics = TelemetryRepository.get_historical_metrics(db, machine_id, minutes=minutes)
    return metrics
