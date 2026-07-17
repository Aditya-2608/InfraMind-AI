'use client';

import React, { useState, useEffect, useRef } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { 
  ArrowLeft, 
  Cpu, 
  Database, 
  HardDrive, 
  Network, 
  Info, 
  Search, 
  CheckCircle2, 
  XCircle,
  Activity
} from 'lucide-react';
import { 
  AreaChart, 
  Area, 
  LineChart, 
  Line, 
  XAxis, 
  YAxis, 
  CartesianGrid, 
  Tooltip, 
  ResponsiveContainer 
} from 'recharts';
import { api, authStorage, getWsUrl } from '@/lib/api-client';

interface Process {
  pid: number;
  name: string;
  cpu_percent: number;
  memory_percent: number;
  status?: string;
  updated_at: string;
}

interface NetworkInterface {
  interface_name: string;
  ip_address?: string;
  mac_address?: string;
  is_up: boolean;
  updated_at: string;
}

interface TelemetryPoint {
  timestamp: string;
  cpu_usage: number;
  ram_usage: number;
  disk_usage: number;
  network_in: number;
  network_out: number;
}

interface MachineDetails {
  id: string;
  hostname: string;
  status: string;
  ip_address?: string;
  os_type: string;
  os_version?: string;
  cpu_model?: string;
  cpu_cores?: number;
  ram_total?: number;
  disk_total?: number;
  last_seen?: string;
}

export default function MachineDetailPage() {
  const params = useParams();
  const router = useRouter();
  const machineId = params.id as string;

  const [machine, setMachine] = useState<MachineDetails | null>(null);
  const [processes, setProcesses] = useState<Process[]>([]);
  const [interfaces, setInterfaces] = useState<NetworkInterface[]>([]);
  const [chartData, setChartData] = useState<TelemetryPoint[]>([]);
  const [procSearch, setProcSearch] = useState('');
  
  // Real-time metric readouts
  const [liveMetrics, setLiveMetrics] = useState({
    cpu: 0,
    ram: 0,
    disk: 0,
    netIn: 0,
    netOut: 0
  });

  const [loading, setLoading] = useState(true);
  const [mounted, setMounted] = useState(false);
  const wsRef = useRef<WebSocket | null>(null);

  // Load initial machine data & historical metrics
  useEffect(() => {
    setMounted(true);
    const loadDetails = async () => {
      try {
        const details = await api.getMachineDetails(machineId, 60);
        setMachine(details.machine);
        setProcesses(details.processes);
        setInterfaces(details.interfaces);
        
        // Map historical database metrics
        const history = details.metrics_summary.map(pt => ({
          ...pt,
          timestamp: formatTime(pt.timestamp)
        }));
        setChartData(history);

        // Prepopulate live gauges with latest history tick
        if (history.length > 0) {
          const latest = details.metrics_summary[details.metrics_summary.length - 1];
          setLiveMetrics({
            cpu: latest.cpu_usage,
            ram: latest.ram_usage,
            disk: latest.disk_usage,
            netIn: latest.network_in,
            netOut: latest.network_out
          });
        }
      } catch (err) {
        console.error('Error loading details:', err);
      } finally {
        setLoading(false);
      }
    };

    loadDetails();

    // Setup real-time websocket listener for this machine
    const token = authStorage.getToken();
    if (!token) return;

    const wsUrl = getWsUrl(`/dashboard/ws?token=${token}&machine_id=${machineId}`);
    const ws = new WebSocket(wsUrl);
    wsRef.current = ws;

    ws.onmessage = (event) => {
      try {
        const payload = JSON.parse(event.data);
        const { event: eventName, data } = payload;

        if (eventName === 'telemetry_update') {
          // 1. Update gauges
          setLiveMetrics({
            cpu: data.cpu_usage,
            ram: data.ram_usage,
            disk: data.disk_usage,
            netIn: data.network_in,
            netOut: data.network_out
          });

          // 2. Append tick to graph, capping at last 60 points
          const timeStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' });
          setChartData(prev => {
            const next = [...prev, {
              timestamp: timeStr,
              cpu_usage: data.cpu_usage,
              ram_usage: data.ram_usage,
              disk_usage: data.disk_usage,
              network_in: data.network_in,
              network_out: data.network_out
            }];
            return next.slice(-60);
          });

          // 3. Update processes & network interface snapshots
          setProcesses(data.processes);
          setInterfaces(data.interfaces);
        }
      } catch (err) {
        console.error('[WebSocket Details] Payload parsing error:', err);
      }
    };

    return () => {
      if (wsRef.current) wsRef.current.close();
    };
  }, [machineId]);

  const formatTime = (isoString: string) => {
    try {
      const d = new Date(isoString);
      return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    } catch {
      return '';
    }
  };

  const formatBytes = (bytes?: number) => {
    if (bytes === undefined) return 'N/A';
    const gb = bytes / (1024 * 1024 * 1024);
    return `${gb.toFixed(1)} GB`;
  };

  const formatThroughput = (bytesPerSec: number) => {
    if (bytesPerSec >= 1024 * 1024) {
      return `${(bytesPerSec / (1024 * 1024)).toFixed(1)} MB/s`;
    } else if (bytesPerSec >= 1024) {
      return `${(bytesPerSec / 1024).toFixed(1)} KB/s`;
    }
    return `${bytesPerSec.toFixed(0)} B/s`;
  };

  // Filter running processes
  const filteredProcesses = processes.filter(p => 
    p.name.toLowerCase().includes(procSearch.toLowerCase()) ||
    p.pid.toString().includes(procSearch)
  );

  if (loading || !mounted) {
    return (
      <div className="h-96 flex flex-col items-center justify-center space-y-4">
        <div className="w-8 h-8 rounded-full border-2 border-cyan-400 border-t-transparent animate-spin"></div>
        <p className="text-slate-500 font-mono text-xs">Pulling telemetry streams...</p>
      </div>
    );
  }

  if (!machine) {
    return (
      <div className="glass-card p-12 text-center rounded-3xl border border-slate-800 space-y-4">
        <h3 className="text-xl font-bold text-red-400">Node not found</h3>
        <p className="text-slate-500 text-sm max-w-sm mx-auto">
          The requested system node might be deleted or registered incorrectly.
        </p>
        <button 
          onClick={() => router.push('/')}
          className="px-4 py-2 rounded-xl bg-slate-900 border border-slate-800 text-slate-200"
        >
          Return to Dashboard
        </button>
      </div>
    );
  }

  const isOnline = machine.status === 'online';

  return (
    <div className="space-y-8">
      {/* Navigation Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex items-center space-x-4">
          <button 
            onClick={() => router.push('/')}
            className="p-2.5 rounded-xl bg-slate-900 border border-slate-800 text-slate-400 hover:text-white hover:bg-slate-850 transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-5 h-5" />
          </button>
          <div>
            <div className="flex items-center space-x-2">
              <h2 className="text-3xl font-extrabold text-slate-100 tracking-tight">{machine.hostname}</h2>
              <span className={`w-2.5 h-2.5 rounded-full ${isOnline ? 'bg-green-400 cyan-glow' : 'bg-slate-600'}`}></span>
            </div>
            <p className="text-slate-500 text-xs font-mono mt-1">ID: {machine.id}</p>
          </div>
        </div>

        {/* State Summary Badge */}
        <div className="flex items-center space-x-3 bg-slate-950/40 border border-slate-850 px-4 py-2 rounded-xl">
          <span className="text-xs text-slate-450 uppercase font-mono font-semibold">Status:</span>
          <span className={`text-xs font-bold font-mono px-2 py-0.5 rounded uppercase ${
            isOnline ? 'bg-green-950/20 text-green-400 border border-green-900/40' : 'bg-slate-900 text-slate-500 border border-slate-800'
          }`}>
            {machine.status}
          </span>
        </div>
      </div>

      {/* Gauges Panel */}
      <div className="grid grid-cols-2 lg:grid-cols-5 gap-6">
        {/* CPU */}
        <div className="glass-card p-5 rounded-2xl space-y-3">
          <div className="flex items-center justify-between text-slate-400">
            <span className="text-xs font-mono font-semibold tracking-wider uppercase">CPU Load</span>
            <Cpu className="w-4 h-4 text-cyan-400" />
          </div>
          <p className="text-3xl font-black text-slate-100">{isOnline ? `${liveMetrics.cpu}%` : '--'}</p>
        </div>

        {/* RAM */}
        <div className="glass-card p-5 rounded-2xl space-y-3">
          <div className="flex items-center justify-between text-slate-400">
            <span className="text-xs font-mono font-semibold tracking-wider uppercase">RAM Load</span>
            <Database className="w-4 h-4 text-indigo-400" />
          </div>
          <p className="text-3xl font-black text-slate-100">{isOnline ? `${liveMetrics.ram}%` : '--'}</p>
        </div>

        {/* Disk */}
        <div className="glass-card p-5 rounded-2xl space-y-3">
          <div className="flex items-center justify-between text-slate-400">
            <span className="text-xs font-mono font-semibold tracking-wider uppercase">Disk Space</span>
            <HardDrive className="w-4 h-4 text-slate-350" />
          </div>
          <p className="text-3xl font-black text-slate-100">{isOnline ? `${liveMetrics.disk}%` : '--'}</p>
        </div>

        {/* Bandwidth In */}
        <div className="glass-card p-5 rounded-2xl space-y-3">
          <div className="flex items-center justify-between text-slate-400">
            <span className="text-xs font-mono font-semibold tracking-wider uppercase">Net Inbound</span>
            <Network className="w-4 h-4 text-green-400" />
          </div>
          <p className="text-3xl font-black text-slate-100">{isOnline ? formatThroughput(liveMetrics.netIn) : '--'}</p>
        </div>

        {/* Bandwidth Out */}
        <div className="glass-card p-5 rounded-2xl space-y-3">
          <div className="flex items-center justify-between text-slate-400">
            <span className="text-xs font-mono font-semibold tracking-wider uppercase">Net Outbound</span>
            <Network className="w-4 h-4 text-purple-400" />
          </div>
          <p className="text-3xl font-black text-slate-100">{isOnline ? formatThroughput(liveMetrics.netOut) : '--'}</p>
        </div>
      </div>

      {/* Metric Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* CPU & RAM Graph */}
        <div className="glass-panel p-6 rounded-3xl border border-slate-850 space-y-4">
          <div className="flex items-center justify-between">
            <h4 className="font-bold text-slate-200 text-base">CPU & RAM Utilisation (%)</h4>
            <div className="flex items-center space-x-4 text-xs font-mono">
              <span className="flex items-center space-x-1.5"><span className="w-2 h-2 rounded bg-cyan-400"></span><span className="text-slate-400">CPU</span></span>
              <span className="flex items-center space-x-1.5"><span className="w-2 h-2 rounded bg-indigo-500"></span><span className="text-slate-400">RAM</span></span>
            </div>
          </div>
          
          <div className="h-72 w-full">
            {chartData.length === 0 ? (
              <div className="h-full flex items-center justify-center text-slate-600 text-xs">Waiting for telemetry data...</div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={chartData} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                  <defs>
                    <linearGradient id="colorCpu" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#06b6d4" stopOpacity={0.2}/>
                      <stop offset="95%" stopColor="#06b6d4" stopOpacity={0}/>
                    </linearGradient>
                    <linearGradient id="colorRam" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#6366f1" stopOpacity={0.2}/>
                      <stop offset="95%" stopColor="#6366f1" stopOpacity={0}/>
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.03)" />
                  <XAxis dataKey="timestamp" stroke="rgba(255,255,255,0.3)" tick={{ fontSize: 10 }} />
                  <YAxis domain={[0, 100]} stroke="rgba(255,255,255,0.3)" tick={{ fontSize: 10 }} />
                  <Tooltip 
                    contentStyle={{ backgroundColor: '#0d111c', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '12px' }}
                    labelStyle={{ color: '#94a3b8', fontSize: 11, fontFamily: 'monospace' }}
                    itemStyle={{ fontSize: 12 }}
                  />
                  <Area type="monotone" dataKey="cpu_usage" name="CPU" stroke="#06b6d4" fillOpacity={1} fill="url(#colorCpu)" strokeWidth={2} />
                  <Area type="monotone" dataKey="ram_usage" name="RAM" stroke="#6366f1" fillOpacity={1} fill="url(#colorRam)" strokeWidth={2} />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        {/* Network Bandwidth Graph */}
        <div className="glass-panel p-6 rounded-3xl border border-slate-850 space-y-4">
          <div className="flex items-center justify-between">
            <h4 className="font-bold text-slate-200 text-base">Network Bandwidth In / Out (Bytes/s)</h4>
            <div className="flex items-center space-x-4 text-xs font-mono">
              <span className="flex items-center space-x-1.5"><span className="w-2 h-2 rounded bg-green-400"></span><span className="text-slate-400">Inbound</span></span>
              <span className="flex items-center space-x-1.5"><span className="w-2 h-2 rounded bg-purple-500"></span><span className="text-slate-400">Outbound</span></span>
            </div>
          </div>

          <div className="h-72 w-full">
            {chartData.length === 0 ? (
              <div className="h-full flex items-center justify-center text-slate-600 text-xs">Waiting for telemetry data...</div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={chartData} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.03)" />
                  <XAxis dataKey="timestamp" stroke="rgba(255,255,255,0.3)" tick={{ fontSize: 10 }} />
                  <YAxis 
                    stroke="rgba(255,255,255,0.3)" 
                    tick={{ fontSize: 10 }}
                    tickFormatter={(val) => {
                      if (val >= 1024 * 1024) return `${(val / (1024 * 1024)).toFixed(0)}M`;
                      if (val >= 1024) return `${(val / 1024).toFixed(0)}K`;
                      return val;
                    }}
                  />
                  <Tooltip 
                    contentStyle={{ backgroundColor: '#0d111c', border: '1px solid rgba(255,255,255,0.1)', borderRadius: '12px' }}
                    labelStyle={{ color: '#94a3b8', fontSize: 11, fontFamily: 'monospace' }}
                    itemStyle={{ fontSize: 12 }}
                  />
                  <Line type="monotone" dataKey="network_in" name="Inbound" stroke="#4ade80" strokeWidth={2} dot={false} />
                  <Line type="monotone" dataKey="network_out" name="Outbound" stroke="#a855f7" strokeWidth={2} dot={false} />
                </LineChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>
      </div>

      {/* Metadata & Interfaces Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Specs Panel */}
        <div className="glass-panel p-6 rounded-3xl border border-slate-850 space-y-4">
          <div className="flex items-center space-x-2 border-b border-slate-850/65 pb-3">
            <Info className="w-5 h-5 text-indigo-400" />
            <h4 className="font-bold text-slate-200">Host Profile</h4>
          </div>
          <div className="space-y-3.5 text-sm">
            <div className="flex justify-between"><span className="text-slate-500 font-semibold uppercase text-xs">Hostname</span><span className="text-slate-350">{machine.hostname}</span></div>
            <div className="flex justify-between"><span className="text-slate-500 font-semibold uppercase text-xs">Platform</span><span className="text-slate-350 uppercase">{machine.os_type}</span></div>
            <div className="flex justify-between"><span className="text-slate-500 font-semibold uppercase text-xs">OS Version</span><span className="text-slate-350 truncate max-w-[180px]">{machine.os_version || 'N/A'}</span></div>
            <div className="flex justify-between"><span className="text-slate-500 font-semibold uppercase text-xs">CPU Core Specs</span><span className="text-slate-350">{machine.cpu_cores || 'N/A'} vCPUs</span></div>
            <div className="flex justify-between"><span className="text-slate-500 font-semibold uppercase text-xs">RAM Capacity</span><span className="text-slate-350">{formatBytes(machine.ram_total)}</span></div>
            <div className="flex justify-between"><span className="text-slate-500 font-semibold uppercase text-xs">Disk Capacity</span><span className="text-slate-350">{formatBytes(machine.disk_total)}</span></div>
            <div className="flex justify-between"><span className="text-slate-500 font-semibold uppercase text-xs">Public/Local IP</span><span className="text-slate-350 font-mono text-xs">{machine.ip_address || 'N/A'}</span></div>
          </div>
        </div>

        {/* Network Interfaces Panel */}
        <div className="lg:col-span-2 glass-panel p-6 rounded-3xl border border-slate-850 flex flex-col justify-between">
          <div>
            <div className="flex items-center space-x-2 border-b border-slate-850/65 pb-3 mb-4">
              <Network className="w-5 h-5 text-indigo-400" />
              <h4 className="font-bold text-slate-200">Network Interfaces</h4>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-850 text-slate-500 text-xs font-semibold uppercase tracking-wider">
                    <th className="py-2.5">Interface</th>
                    <th className="py-2.5">IP Address</th>
                    <th className="py-2.5">MAC Address</th>
                    <th className="py-2.5 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-850/40">
                  {interfaces.map((iface, index) => (
                    <tr key={index} className="text-slate-300">
                      <td className="py-3 font-semibold">{iface.interface_name}</td>
                      <td className="py-3 font-mono text-xs">{iface.ip_address || '--'}</td>
                      <td className="py-3 font-mono text-xs">{iface.mac_address || '--'}</td>
                      <td className="py-3 text-right">
                        <span className={`inline-flex px-1.5 py-0.5 rounded text-[10px] font-bold uppercase font-mono ${
                          iface.is_up ? 'bg-green-950/20 text-green-400 border border-green-900/30' : 'bg-red-950/20 text-red-400 border border-red-900/30'
                        }`}>
                          {iface.is_up ? 'UP' : 'DOWN'}
                        </span>
                      </td>
                    </tr>
                  ))}
                  {interfaces.length === 0 && (
                    <tr>
                      <td colSpan={4} className="py-4 text-center text-slate-600 text-xs">No active interfaces reported</td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
          <span className="text-[10px] text-slate-500 block font-mono mt-4">Telemetry updates automatically every 5s</span>
        </div>
      </div>

      {/* Live Processes Panel */}
      <div className="glass-panel p-6 rounded-3xl border border-slate-850 space-y-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-slate-855 pb-4">
          <div className="flex items-center space-x-2">
            <Activity className="w-5 h-5 text-indigo-400" />
            <h4 className="font-bold text-slate-200">Active Host Processes</h4>
          </div>
          
          <div className="flex items-center space-x-4 bg-slate-950/50 px-3 py-1.5 rounded-xl border border-slate-850 max-w-xs w-full">
            <Search className="w-4 h-4 text-slate-500 shrink-0" />
            <input 
              type="text"
              value={procSearch}
              onChange={(e) => setProcSearch(e.target.value)}
              placeholder="Search by PID or process name..."
              className="bg-transparent border-none outline-none text-xs text-slate-200 placeholder-slate-600 w-full"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-850 text-slate-500 text-xs font-semibold uppercase tracking-wider">
                <th className="py-2.5">PID</th>
                <th className="py-2.5">Name</th>
                <th className="py-2.5">CPU (%)</th>
                <th className="py-2.5">Memory (%)</th>
                <th className="py-2.5 text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-850/40">
              {filteredProcesses.map((proc) => {
                const isHeavy = proc.pid !== 0 && (proc.cpu_percent > 20 || proc.memory_percent > 10);
                return (
                  <tr 
                    key={proc.pid} 
                    className={`text-slate-350 hover:bg-slate-900/20 transition-colors ${isHeavy ? 'bg-red-500/5' : ''}`}
                  >
                    <td className="py-2.5 font-mono text-xs">{proc.pid}</td>
                    <td className="py-2.5 font-semibold text-slate-200 truncate max-w-[200px]">{proc.name}</td>
                    <td className={`py-2.5 font-mono ${proc.pid !== 0 && proc.cpu_percent > 20 ? 'text-red-400 font-bold' : ''}`}>{proc.cpu_percent}%</td>
                    <td className={`py-2.5 font-mono ${proc.pid !== 0 && proc.memory_percent > 10 ? 'text-orange-400 font-bold' : ''}`}>{proc.memory_percent}%</td>
                    <td className="py-2.5 text-right font-mono text-xs capitalize text-slate-500">{proc.status || 'running'}</td>
                  </tr>
                );
              })}
              {filteredProcesses.length === 0 && (
                <tr>
                  <td colSpan={5} className="py-6 text-center text-slate-600 text-xs">No matching processes found</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
