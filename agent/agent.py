import os
import sys
import time
import json
import socket
import platform
import subprocess
import requests
import websocket
import psutil

# Configuration settings fallback (can be overridden by environment variables)
BACKEND_HOST = os.getenv("BACKEND_HOST", "localhost")
BACKEND_PORT = os.getenv("BACKEND_PORT", "8000")
BACKEND_URL = f"http://{BACKEND_HOST}:{BACKEND_PORT}"
WS_URL = f"ws://{BACKEND_HOST}:{BACKEND_PORT}"
REGISTRATION_TOKEN = os.getenv("AGENT_REGISTRATION_TOKEN", "inframind_agent_reg_token_abc123")

CONFIG_FILE = "agent_config.json"

def get_cpu_model():
    """Tries to get a human-readable CPU model string across platforms."""
    try:
        if platform.system() == "Windows":
            return platform.processor() or "Generic Windows CPU"
        elif platform.system() == "Darwin":
            # MacOS
            return subprocess.check_output(["sysctl", "-n", "machdep.cpu.brand_string"]).strip().decode()
        elif platform.system() == "Linux":
            with open("/proc/cpuinfo", "r") as f:
                for line in f:
                    if "model name" in line:
                        return line.split(":")[1].strip()
        return platform.processor() or "Generic CPU"
    except Exception:
        return "Generic CPU"

def get_ip_address():
    """Gets the main IPv4 address used to connect externally."""
    s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    try:
        # Doesn't need to be reachable, just triggers OS interface lookup
        s.connect(('8.8.8.8', 80))
        ip = s.getsockname()[0]
    except Exception:
        try:
            ip = socket.gethostbyname(socket.gethostname())
        except Exception:
            ip = "127.0.0.1"
    finally:
        s.close()
    return ip

def get_system_specs():
    """Gathers system specs for initial host registration."""
    os_name = platform.system().lower()
    if os_name == "darwin":
        os_name = "macos"
    
    return {
        "hostname": socket.gethostname(),
        "os_type": os_name,
        "os_version": f"{platform.release()} (Kernel {platform.version()})",
        "cpu_model": get_cpu_model(),
        "cpu_cores": psutil.cpu_count(logical=True),
        "ram_total": psutil.virtual_memory().total,
        "disk_total": psutil.disk_usage('/').total,
        "ip_address": get_ip_address()
    }

def register_agent():
    """Registers the agent with the FastAPI backend if config.json does not exist."""
    print("[Agent] Checking registration status...")
    if os.path.exists(CONFIG_FILE):
        try:
            with open(CONFIG_FILE, "r") as f:
                config = json.load(f)
                if "machine_id" in config and "agent_token" in config:
                    print(f"[Agent] Found existing credentials for machine ID: {config['machine_id']}")
                    return config
        except Exception as e:
            print(f"[Agent] Error reading config file, re-registering: {e}")

    specs = get_system_specs()
    headers = {
        "X-Agent-Registration-Token": REGISTRATION_TOKEN,
        "Content-Type": "application/json"
    }
    
    register_url = f"{BACKEND_URL}/api/v1/machines/register"
    print(f"[Agent] Registering at {register_url}...")
    
    max_retries = 10
    retry_delay = 5
    for attempt in range(1, max_retries + 1):
        try:
            response = requests.post(register_url, json=specs, headers=headers, timeout=10)
            if response.status_code == 200:
                config_data = response.json()
                # Save config
                with open(CONFIG_FILE, "w") as f:
                    json.dump(config_data, f, indent=4)
                print(f"[Agent] Registration successful. Assigned ID: {config_data['machine_id']}")
                return config_data
            else:
                print(f"[Agent] Registration denied (HTTP {response.status_code}): {response.text}")
        except requests.RequestException as e:
            print(f"[Agent] Registration attempt {attempt}/{max_retries} failed to reach backend: {e}")
        
        if attempt < max_retries:
            time.sleep(retry_delay)
    
    print("[Agent] Could not register agent. Exiting.")
    sys.exit(1)

def get_network_interfaces():
    """Collects network interfaces metadata."""
    interfaces = []
    try:
        if_addrs = psutil.net_if_addrs()
        if_stats = psutil.net_if_stats()
        
        for name, addrs in if_addrs.items():
            ip_addr = None
            mac_addr = None
            for addr in addrs:
                # AF_INET is IPv4
                if addr.family == socket.AF_INET:
                    ip_addr = addr.address
                # MAC addresses
                elif addr.family in (psutil.AF_LINK, getattr(socket, 'AF_LINK', -1)):
                    mac_addr = addr.address
            
            is_up = True
            if name in if_stats:
                is_up = if_stats[name].isup
                
            interfaces.append({
                "interface_name": name,
                "ip_address": ip_addr,
                "mac_address": mac_addr,
                "is_up": is_up
            })
    except Exception as e:
        print(f"[Agent] Error collecting network interfaces: {e}")
    return interfaces

def get_processes():
    """Gathers running processes list, sorted by resource consumption."""
    processes = []
    try:
        cpu_cores = psutil.cpu_count(logical=True) or 1
        for proc in psutil.process_iter(['pid', 'name', 'cpu_percent', 'memory_percent', 'status']):
            try:
                # Store process details
                pinfo = proc.info
                # Clean up percentages
                cpu_p = pinfo.get('cpu_percent') or 0.0
                mem_p = pinfo.get('memory_percent') or 0.0
                processes.append({
                    "pid": pinfo['pid'],
                    "name": pinfo['name'] or "Unknown",
                    "cpu_percent": round(cpu_p / cpu_cores, 2),
                    "memory_percent": round(mem_p, 2),
                    "status": pinfo['status'] or "unknown"
                })
            except (psutil.NoSuchProcess, psutil.AccessDenied, psutil.ZombieProcess):
                pass
        
        # Sort by CPU usage and RAM usage combined to capture heavy hitters
        processes.sort(key=lambda x: x['cpu_percent'] + x['memory_percent'], reverse=True)
        # Limit to top 30 processes to conserve bandwidth and DB footprint
        return processes[:30]
    except Exception as e:
        print(f"[Agent] Error collecting processes: {e}")
        return []

def run_agent_loop(config):
    """Establishes the WebSocket connection and starts the telemetry push loop."""
    machine_id = config["machine_id"]
    agent_token = config["agent_token"]
    
    ws_endpoint = f"{WS_URL}/api/v1/telemetry/ws?machine_id={machine_id}&agent_token={agent_token}"
    
    # Store previous IO counters for throughput calculations
    try:
        prev_net = psutil.net_io_counters()
        prev_time = time.time()
    except Exception:
        prev_net = None
        prev_time = time.time()

    backoff = 2
    
    while True:
        print(f"[Agent] Connecting to telemetry socket at {ws_endpoint}...")
        try:
            ws = websocket.create_connection(ws_endpoint, timeout=10)
            print("[Agent] Telemetry streaming active.")
            backoff = 2  # Reset backoff on success
            
            while True:
                # Wait 5 seconds between ticks
                time.sleep(5)
                
                # Fetch performance metrics
                cpu_usage = psutil.cpu_percent(interval=None)
                ram_usage = psutil.virtual_memory().percent
                disk_usage = psutil.disk_usage('/').percent
                
                # Calculate bandwidth throughput bytes/sec
                now = time.time()
                elapsed = now - prev_time
                prev_time = now
                
                net_in_speed = 0.0
                net_out_speed = 0.0
                try:
                    curr_net = psutil.net_io_counters()
                    if prev_net and elapsed > 0:
                        net_in_speed = max(0.0, (curr_net.bytes_recv - prev_net.bytes_recv) / elapsed)
                        net_out_speed = max(0.0, (curr_net.bytes_sent - prev_net.bytes_sent) / elapsed)
                    prev_net = curr_net
                except Exception:
                    pass
                
                # Retrieve active network interfaces and process snapshot
                interfaces = get_network_interfaces()
                processes = get_processes()
                
                # Package telemetry payload
                payload = {
                    "machine_id": machine_id,
                    "cpu_usage": round(cpu_usage, 2),
                    "ram_usage": round(ram_usage, 2),
                    "disk_usage": round(disk_usage, 2),
                    "network_in": round(net_in_speed, 2),
                    "network_out": round(net_out_speed, 2),
                    "processes": processes,
                    "interfaces": interfaces
                }
                
                # Stream payload
                ws.send(json.dumps(payload))
                
        except (websocket.WebSocketException, ConnectionRefusedError, socket.error) as e:
            print(f"[Agent] WebSocket connection lost or refused: {e}")
        except Exception as e:
            print(f"[Agent] Unexpected error in agent loop: {e}")
            
        print(f"[Agent] Reconnecting in {backoff} seconds...")
        time.sleep(backoff)
        backoff = min(60, backoff * 2)

if __name__ == "__main__":
    # Wait briefly for FastAPI server to spin up if run side-by-side
    time.sleep(2)
    config = register_agent()
    run_agent_loop(config)
