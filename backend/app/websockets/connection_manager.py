from typing import Dict, Set, Optional
from fastapi import WebSocket

class ConnectionManager:
    def __init__(self):
        # Track active agent connections: machine_id -> WebSocket
        self.active_agents: Dict[str, WebSocket] = {}
        
        # Track active dashboard clients viewing the main list
        self.active_dashboards: Set[WebSocket] = set()
        
        # Track active dashboard clients viewing specific machine details: machine_id -> Set[WebSocket]
        self.machine_subscribers: Dict[str, Set[WebSocket]] = {}

    async def connect_agent(self, machine_id: str, websocket: WebSocket):
        await websocket.accept()
        self.active_agents[machine_id] = websocket

    def disconnect_agent(self, machine_id: str):
        if machine_id in self.active_agents:
            del self.active_agents[machine_id]

    async def connect_dashboard(self, websocket: WebSocket, machine_id: Optional[str] = None):
        await websocket.accept()
        if machine_id:
            if machine_id not in self.machine_subscribers:
                self.machine_subscribers[machine_id] = set()
            self.machine_subscribers[machine_id].add(websocket)
        else:
            self.active_dashboards.add(websocket)

    def disconnect_dashboard(self, websocket: WebSocket, machine_id: Optional[str] = None):
        if machine_id:
            if machine_id in self.machine_subscribers:
                if websocket in self.machine_subscribers[machine_id]:
                    self.machine_subscribers[machine_id].remove(websocket)
                if not self.machine_subscribers[machine_id]:
                    del self.machine_subscribers[machine_id]
        else:
            if websocket in self.active_dashboards:
                self.active_dashboards.remove(websocket)

    async def broadcast_to_machine(self, machine_id: str, message: dict):
        """Send message to all clients listening to a specific machine detail page."""
        subscribers = self.machine_subscribers.get(machine_id, set())
        disconnected = set()
        for websocket in subscribers:
            try:
                await websocket.send_json(message)
            except Exception:
                disconnected.add(websocket)
        
        for websocket in disconnected:
            self.disconnect_dashboard(websocket, machine_id)

    async def broadcast_to_dashboards(self, message: dict):
        """Send message to all general dashboard index page listeners."""
        disconnected = set()
        for websocket in self.active_dashboards:
            try:
                await websocket.send_json(message)
            except Exception:
                disconnected.add(websocket)
        
        for websocket in disconnected:
            self.disconnect_dashboard(websocket)

manager = ConnectionManager()
