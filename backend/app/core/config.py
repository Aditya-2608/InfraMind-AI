import os
from pydantic import BaseModel

class Settings(BaseModel):
    PROJECT_NAME: str = "InfraMind AI Backend"
    API_V1_STR: str = "/api/v1"
    
    # Security
    SECRET_KEY: str = os.getenv("SECRET_KEY", "inframind_super_secret_jwt_key_9988776655")
    ALGORITHM: str = os.getenv("ALGORITHM", "HS256")
    ACCESS_TOKEN_EXPIRE_MINUTES: int = int(os.getenv("ACCESS_TOKEN_EXPIRE_MINUTES", "1440"))
    
    # Registration
    AGENT_REGISTRATION_TOKEN: str = os.getenv("AGENT_REGISTRATION_TOKEN", "inframind_agent_reg_token_abc123")
    
    # Database
    DATABASE_URL: str = os.getenv("DATABASE_URL", "sqlite:///./inframind.db")

settings = Settings()
