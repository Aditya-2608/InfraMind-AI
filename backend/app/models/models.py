import uuid
from datetime import datetime
from sqlalchemy import Column, String, Integer, BigInteger, Float, Boolean, DateTime, ForeignKey, Index
from sqlalchemy.orm import relationship
from app.core.database import Base

class User(Base):
    __tablename__ = "users"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    email = Column(String(255), unique=True, nullable=False, index=True)
    password_hash = Column(String(255), nullable=False)
    full_name = Column(String(255), nullable=True)
    created_at = Column(DateTime(timezone=True), default=datetime.utcnow)
    updated_at = Column(DateTime(timezone=True), default=datetime.utcnow, onupdate=datetime.utcnow)

class Machine(Base):
    __tablename__ = "machines"

    id = Column(String(36), primary_key=True) # Generated and passed by backend/agent
    hostname = Column(String(255), nullable=False)
    status = Column(String(50), nullable=False, default="offline") # online, offline
    ip_address = Column(String(50), nullable=True)
    os_type = Column(String(50), nullable=False) # windows, linux, macos
    os_version = Column(String(100), nullable=True)
    cpu_model = Column(String(255), nullable=True)
    cpu_cores = Column(Integer, nullable=True)
    ram_total = Column(BigInteger, nullable=True) # In bytes
    disk_total = Column(BigInteger, nullable=True) # In bytes
    agent_token = Column(String(255), nullable=False) # Secret auth token
    last_seen = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), default=datetime.utcnow)
    updated_at = Column(DateTime(timezone=True), default=datetime.utcnow, onupdate=datetime.utcnow)

    # Relationships
    metrics = relationship("Metric", back_populates="machine", cascade="all, delete-orphan")
    processes = relationship("ProcessSnapshot", back_populates="machine", cascade="all, delete-orphan")
    interfaces = relationship("NetworkInterface", back_populates="machine", cascade="all, delete-orphan")

class Metric(Base):
    __tablename__ = "metrics"

    id = Column(Integer, primary_key=True, autoincrement=True)
    machine_id = Column(String(36), ForeignKey("machines.id", ondelete="CASCADE"), nullable=False)
    cpu_usage = Column(Float, nullable=False) # Percentage (0-100)
    ram_usage = Column(Float, nullable=False) # Percentage (0-100)
    disk_usage = Column(Float, nullable=False) # Percentage (0-100)
    network_in = Column(Float, nullable=False) # Bytes per second
    network_out = Column(Float, nullable=False) # Bytes per second
    timestamp = Column(DateTime(timezone=True), default=datetime.utcnow, nullable=False, index=True)

    machine = relationship("Machine", back_populates="metrics")

# Index for historical timeseries queries
Index("ix_metrics_machine_timestamp", Metric.machine_id, Metric.timestamp)

class ProcessSnapshot(Base):
    __tablename__ = "process_snapshots"

    id = Column(Integer, primary_key=True, autoincrement=True)
    machine_id = Column(String(36), ForeignKey("machines.id", ondelete="CASCADE"), nullable=False)
    pid = Column(Integer, nullable=False)
    name = Column(String(255), nullable=False)
    cpu_percent = Column(Float, nullable=False)
    memory_percent = Column(Float, nullable=False)
    status = Column(String(50), nullable=True)
    updated_at = Column(DateTime(timezone=True), default=datetime.utcnow, onupdate=datetime.utcnow)

    machine = relationship("Machine", back_populates="processes")

# Unique constraint / Index to query/upsert processes per machine
Index("ix_process_machine_pid", ProcessSnapshot.machine_id, ProcessSnapshot.pid, unique=True)

class NetworkInterface(Base):
    __tablename__ = "network_interfaces"

    id = Column(Integer, primary_key=True, autoincrement=True)
    machine_id = Column(String(36), ForeignKey("machines.id", ondelete="CASCADE"), nullable=False)
    interface_name = Column(String(100), nullable=False)
    ip_address = Column(String(50), nullable=True)
    mac_address = Column(String(50), nullable=True)
    is_up = Column(Boolean, default=True)
    updated_at = Column(DateTime(timezone=True), default=datetime.utcnow, onupdate=datetime.utcnow)

    machine = relationship("Machine", back_populates="interfaces")

# Unique constraint to query/upsert interface per machine
Index("ix_interface_machine_name", NetworkInterface.machine_id, NetworkInterface.interface_name, unique=True)
