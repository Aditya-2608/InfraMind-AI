import secrets
import uuid
from typing import Optional
from sqlalchemy.orm import Session
from app.repositories.repositories import MachineRepository
from app.schemas.schemas import MachineRegisterInput
from app.models.models import Machine

class MachineService:
    @staticmethod
    def register_machine(db: Session, machine_in: MachineRegisterInput) -> Machine:
        # Generate a new unique Machine ID and a secure long-lived Agent Token
        machine_id = str(uuid.uuid4())
        agent_token = f"inframind_agent_{secrets.token_hex(32)}"
        return MachineRepository.create(db, machine_id, machine_in, agent_token)

    @staticmethod
    def authenticate_agent(db: Session, machine_id: str, agent_token: str) -> bool:
        machine = MachineRepository.get_by_id(db, machine_id)
        if not machine:
            return False
        # Constant-time comparison to prevent timing attacks
        return secrets.compare_digest(machine.agent_token, agent_token)

    @staticmethod
    def update_machine_status(db: Session, machine_id: str, status: str, ip_address: Optional[str] = None) -> Optional[Machine]:
        return MachineRepository.update_status(db, machine_id, status, ip_address)
