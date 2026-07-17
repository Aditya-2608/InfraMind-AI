from datetime import datetime
from typing import List, Optional
from pydantic import BaseModel, EmailStr, Field

# --- User / Auth Schemas ---

class UserRegister(BaseModel):
    email: EmailStr
    password: str = Field(..., min_length=6)
    full_name: Optional[str] = None

class UserLogin(BaseModel):
    email: EmailStr
    password: str

class Token(BaseModel):
    access_token: str
    token_type: str

class UserResponse(BaseModel):
    id: str
    email: str
    full_name: Optional[str]
    created_at: datetime

    class Config:
        from_attributes = True


# --- Machine / Registration Schemas ---

class MachineRegisterInput(BaseModel):
    hostname: str
    os_type: str  # windows, linux, macos
    os_version: Optional[str] = None
    cpu_model: Optional[str] = None
    cpu_cores: Optional[int] = None
    ram_total: Optional[int] = None
    disk_total: Optional[int] = None
    ip_address: Optional[str] = None

class MachineRegisterResponse(BaseModel):
    machine_id: str
    agent_token: str

class MachineResponse(BaseModel):
    id: str
    hostname: str
    status: str
    ip_address: Optional[str]
    os_type: str
    os_version: Optional[str]
    cpu_model: Optional[str]
    cpu_cores: Optional[int]
    ram_total: Optional[int]
    disk_total: Optional[int]
    last_seen: Optional[datetime]
    created_at: datetime

    class Config:
        from_attributes = True


# --- Network & Process Sub-schemas ---

class NetworkInterfaceInput(BaseModel):
    interface_name: str
    ip_address: Optional[str] = None
    mac_address: Optional[str] = None
    is_up: bool = True

class ProcessInput(BaseModel):
    pid: int
    name: str
    cpu_percent: float
    memory_percent: float
    status: Optional[str] = None


# --- Telemetry Ingestion Schemas ---

class TelemetryPayload(BaseModel):
    machine_id: str
    cpu_usage: float
    ram_usage: float
    disk_usage: float
    network_in: float  # bytes per second
    network_out: float  # bytes per second
    timestamp: Optional[datetime] = None
    processes: List[ProcessInput] = []
    interfaces: List[NetworkInterfaceInput] = []


# --- Historical Metrics Schemas ---

class MetricResponse(BaseModel):
    timestamp: datetime
    cpu_usage: float
    ram_usage: float
    disk_usage: float
    network_in: float
    network_out: float

    class Config:
        from_attributes = True

class ProcessResponse(BaseModel):
    pid: int
    name: str
    cpu_percent: float
    memory_percent: float
    status: Optional[str]
    updated_at: datetime

    class Config:
        from_attributes = True

class InterfaceResponse(BaseModel):
    interface_name: str
    ip_address: Optional[str]
    mac_address: Optional[str]
    is_up: bool
    updated_at: datetime

    class Config:
        from_attributes = True

class MachineDetailsResponse(BaseModel):
    machine: MachineResponse
    processes: List[ProcessResponse]
    interfaces: List[InterfaceResponse]
    metrics_summary: List[MetricResponse]
