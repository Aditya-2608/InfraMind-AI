from datetime import datetime, timedelta
from typing import List, Optional
from sqlalchemy.orm import Session
from sqlalchemy import delete
from app.models.models import User, Machine, Metric, ProcessSnapshot, NetworkInterface
from app.schemas.schemas import UserRegister, MachineRegisterInput, TelemetryPayload

class UserRepository:
    @staticmethod
    def get_by_email(db: Session, email: str) -> Optional[User]:
        return db.query(User).filter(User.email == email).first()

    @staticmethod
    def get_by_id(db: Session, user_id: str) -> Optional[User]:
        return db.query(User).filter(User.id == user_id).first()

    @staticmethod
    def create(db: Session, user_in: UserRegister, password_hash: str) -> User:
        db_user = User(
            email=user_in.email,
            password_hash=password_hash,
            full_name=user_in.full_name
        )
        db.add(db_user)
        db.commit()
        db.refresh(db_user)
        return db_user

class MachineRepository:
    @staticmethod
    def get_by_id(db: Session, machine_id: str) -> Optional[Machine]:
        return db.query(Machine).filter(Machine.id == machine_id).first()

    @staticmethod
    def get_all(db: Session) -> List[Machine]:
        return db.query(Machine).order_by(Machine.hostname).all()

    @staticmethod
    def create(db: Session, machine_id: str, machine_in: MachineRegisterInput, agent_token: str) -> Machine:
        db_machine = Machine(
            id=machine_id,
            hostname=machine_in.hostname,
            os_type=machine_in.os_type,
            os_version=machine_in.os_version,
            cpu_model=machine_in.cpu_model,
            cpu_cores=machine_in.cpu_cores,
            ram_total=machine_in.ram_total,
            disk_total=machine_in.disk_total,
            ip_address=machine_in.ip_address,
            agent_token=agent_token,
            status="offline"
        )
        db.add(db_machine)
        db.commit()
        db.refresh(db_machine)
        return db_machine

    @staticmethod
    def update_status(db: Session, machine_id: str, status: str, ip_address: Optional[str] = None) -> Optional[Machine]:
        machine = db.query(Machine).filter(Machine.id == machine_id).first()
        if machine:
            machine.status = status
            machine.last_seen = datetime.utcnow()
            if ip_address:
                machine.ip_address = ip_address
            db.commit()
            db.refresh(machine)
        return machine

class TelemetryRepository:
    @staticmethod
    def add_metric(db: Session, payload: TelemetryPayload) -> Metric:
        timestamp = payload.timestamp or datetime.utcnow()
        db_metric = Metric(
            machine_id=payload.machine_id,
            cpu_usage=payload.cpu_usage,
            ram_usage=payload.ram_usage,
            disk_usage=payload.disk_usage,
            network_in=payload.network_in,
            network_out=payload.network_out,
            timestamp=timestamp
        )
        db.add(db_metric)
        db.commit()
        db.refresh(db_metric)
        return db_metric

    @staticmethod
    def get_historical_metrics(db: Session, machine_id: str, minutes: int = 60) -> List[Metric]:
        since = datetime.utcnow() - timedelta(minutes=minutes)
        return db.query(Metric).filter(
            Metric.machine_id == machine_id,
            Metric.timestamp >= since
        ).order_by(Metric.timestamp.asc()).all()

    @staticmethod
    def save_process_snapshots(db: Session, machine_id: str, processes: list) -> None:
        # Delete existing process snapshots for this machine to keep only the latest snapshot
        db.query(ProcessSnapshot).filter(ProcessSnapshot.machine_id == machine_id).delete()
        
        # Bulk insert new snapshots
        db_processes = [
            ProcessSnapshot(
                machine_id=machine_id,
                pid=p.pid,
                name=p.name,
                cpu_percent=p.cpu_percent,
                memory_percent=p.memory_percent,
                status=p.status,
                updated_at=datetime.utcnow()
            )
            for p in processes
        ]
        db.add_all(db_processes)
        db.commit()

    @staticmethod
    def save_network_interfaces(db: Session, machine_id: str, interfaces: list) -> None:
        # Delete existing interfaces
        db.query(NetworkInterface).filter(NetworkInterface.machine_id == machine_id).delete()
        
        # Bulk insert new interfaces
        db_interfaces = [
            NetworkInterface(
                machine_id=machine_id,
                interface_name=i.interface_name,
                ip_address=i.ip_address,
                mac_address=i.mac_address,
                is_up=i.is_up,
                updated_at=datetime.utcnow()
            )
            for i in interfaces
        ]
        db.add_all(db_interfaces)
        db.commit()

    @staticmethod
    def get_latest_processes(db: Session, machine_id: str) -> List[ProcessSnapshot]:
        return db.query(ProcessSnapshot).filter(
            ProcessSnapshot.machine_id == machine_id
        ).order_by(ProcessSnapshot.cpu_percent.desc()).all()

    @staticmethod
    def get_interfaces(db: Session, machine_id: str) -> List[NetworkInterface]:
        return db.query(NetworkInterface).filter(
            NetworkInterface.machine_id == machine_id
        ).all()

    @staticmethod
    def purge_old_metrics(db: Session, hours: int = 24) -> int:
        cutoff = datetime.utcnow() - timedelta(hours=hours)
        deleted_count = db.query(Metric).filter(Metric.timestamp < cutoff).delete()
        db.commit()
        return deleted_count
