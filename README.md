# InfraMind AI - Infrastructure Observability Platform (Phase 1)

InfraMind AI is a startup-quality, real-time AI-powered observability platform designed to monitor personal computers, virtual machines, cloud hosts, and microservice containers. 

Instead of simple static dashboard visualization, it establishes a high-performance foundation for streaming telemetry, root-cause diagnostics, and future copilot capabilities.

---

## 🚀 Phase 1 Accomplishments & Features

In this initial phase, we have built the end-to-end telemetry distribution pipeline from scratch, covering Stages 1-3 of the project roadmap:

### 1. Unified Project Layout & Orchestration
* Created a decoupled, modular multi-tier codebase (`backend`, `frontend`, `agent`) designed for future microservice scaling.
* Written local configuration environment templates (`.env`) and orchestration scripts (`docker-compose.yml`) for unified container execution.

### 2. FastAPI Ingestion Engine (`backend/`)
* **Clean Architecture:** Built on the Repository-Service design pattern to isolate database transactions, validation schemas, and business services.
* **Database Fallback Integration:** Utilizes PostgreSQL by default (for Docker environments) and falls back natively to SQLite (`sqlite:///./inframind.db`) for lightweight local testing.
* **JWT Access Security:** Encapsulated API access controls behind JSON Web Tokens. Admin passwords are encrypted using native, direct `bcrypt` hashing.
* **WebSocket Connection Broker:** Coordinates real-time streams, allowing agents to pipe packets and distributing them instantly to dashboard clients subscribed to those machines.
* **Hourly Retention Job:** Automatically runs a background cleaner task every hour to purge time-series metrics older than 24 hours.

### 3. Next.js Frosted-Glass Console (`frontend/`)
* **Dark Aesthetics:** A high-fidelity obsidian dashboard featuring translucent panels, glowing neon cyan/indigo nodes, scrollbars, and card hover scaling.
* **Hydration-Safe Recharts:** Configured client-side area and line chart plots to display CPU loads, RAM memory usage, and inbound/outbound bandwidth throughput speeds.
* **Protected Routing:** Built a global session wrapper that guards pages, forcing unauthenticated users back to the `/login` portal.
* **Dynamic Process Table:** A searchable list of active host processes (sorted by cumulative resources) with highlights for resource-intensive threads, excluding IDLE processes.
* **Interfaces Diagnostics:** Indexes active network adapters with corresponding IPv4/IPv6 and MAC hardware addresses.

### 4. Lightweight Python Daemon (`agent/`)
* **System Profiling:** Automatically profiles hardware specs (CPU model, physical core count, RAM capacity, disk totals) on launch.
* **Agent Security Key Handshake:** Automated registration on first boot using a pre-shared backend registration key, saving the assigned machine ID locally to cache credentials.
* **Throughput Speeds Evaluator:** Differs network IO bytes over the elapsed time interval to measure live download/upload speeds.
* **Top Resource Processes:** Iterates processes using `psutil`, normalizing CPU load against core counts, and reporting the top 30 resource-heavy entries every 5 seconds.
* **Auto-Reconnection:** Native WS handler that reconnects automatically with exponential backoff on connection drops.

---

## 🛠️ Quickstart Guide

### Prerequisite Dependencies:
* Python 3.11+
* Node.js v20+ / npm v10+

### 1. Start the API Backend
Navigate to the backend directory, configure the virtual environment, install requirements, and run the server:
```bash
cd backend
python -m venv venv
venv\Scripts\activate      # On Windows
source venv/bin/activate  # On Linux/macOS
pip install -r requirements.txt
python -u -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```
*API docs will be active at:* [http://localhost:8000/docs](http://localhost:8000/docs)

### 2. Start the Observability Agent
In a separate terminal:
```bash
cd agent
python -m venv venv
venv\Scripts\activate      # On Windows
source venv/bin/activate  # On Linux/macOS
pip install -r requirements.txt
python -u agent.py
```

### 3. Launch the Next.js Dashboard
In a third terminal:
```bash
cd frontend
npm install
npm run dev
```
*The web console will be active at:* [http://localhost:3000](http://localhost:3000)

---

## 🗄️ SQLite/PostgreSQL Database Schema

```mermaid
erDiagram
    users {
        string id PK
        string email UK
        string password_hash
        string full_name
        datetime created_at
    }
    machines {
        string id PK
        string hostname
        string status
        string ip_address
        string os_type
        string os_version
        string cpu_model
        int cpu_cores
        bigint ram_total
        bigint disk_total
        string agent_token
        datetime last_seen
        datetime created_at
    }
    metrics {
        bigint id PK
        string machine_id FK
        float cpu_usage
        float ram_usage
        float disk_usage
        float network_in
        float network_out
        datetime timestamp
    }
    process_snapshots {
        bigint id PK
        string machine_id FK
        int pid
        string name
        float cpu_percent
        float memory_percent
        string status
        datetime updated_at
    }
    network_interfaces {
        bigint id PK
        string machine_id FK
        string interface_name
        string ip_address
        string mac_address
        boolean is_up
        datetime updated_at
    }

    machines ||--o{ metrics : registers
    machines ||--o{ process_snapshots : reports
    machines ||--o{ network_interfaces : binds
```
