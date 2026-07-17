'use client';

import React, { useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { 
  Server, 
  Cpu, 
  Database, 
  Search, 
  ArrowUpRight, 
  Activity, 
  CheckCircle2, 
  XCircle, 
  RefreshCw,
  LayoutGrid
} from 'lucide-react';
import { api, authStorage, getWsUrl } from '@/lib/api-client';

interface Machine {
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
  created_at: string;
  cpu_usage?: number;
  ram_usage?: number;
  disk_usage?: number;
}

export default function DashboardPage() {
  const [machines, setMachines] = useState<Machine[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const wsRef = useRef<WebSocket | null>(null);

  const fetchMachines = async (showRefreshIndicator = false) => {
    if (showRefreshIndicator) setRefreshing(true);
    try {
      const data = await api.getMachines();
      // Initialize with default metric fields
      const formatted: Machine[] = data.map(m => ({
        ...m,
        cpu_usage: 0,
        ram_usage: 0,
        disk_usage: 0
      }));
      setMachines(formatted);
    } catch (err) {
      console.error('Error fetching machines:', err);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    fetchMachines();

    // Hook up real-time dashboard WebSocket
    const token = authStorage.getToken();
    if (!token) return;

    const wsUrl = getWsUrl(`/dashboard/ws?token=${token}`);
    const ws = new WebSocket(wsUrl);
    wsRef.current = ws;

    ws.onopen = () => {
      console.log('[WebSocket Dashboard] Connection established.');
    };

    ws.onmessage = (event) => {
      try {
        const payload = JSON.parse(event.data);
        const { event: eventName, data } = payload;

        if (eventName === 'machine_telemetry_tick') {
          setMachines(prev => prev.map(m => {
            if (m.id === data.machine_id) {
              return {
                ...m,
                status: 'online',
                cpu_usage: data.cpu_usage,
                ram_usage: data.ram_usage,
                disk_usage: data.disk_usage
              };
            }
            return m;
          }));
        } else if (eventName === 'machine_status_change') {
          setMachines(prev => prev.map(m => {
            if (m.id === data.machine_id) {
              return {
                ...m,
                status: data.status,
                cpu_usage: data.status === 'offline' ? 0 : m.cpu_usage,
                ram_usage: data.status === 'offline' ? 0 : m.ram_usage,
                disk_usage: data.status === 'offline' ? 0 : m.disk_usage
              };
            }
            return m;
          }));
        }
      } catch (err) {
        console.error('[WebSocket Dashboard] Payload parsing error:', err);
      }
    };

    ws.onerror = (e) => {
      console.warn('[WebSocket Dashboard] Error:', e);
    };

    ws.onclose = () => {
      console.log('[WebSocket Dashboard] Socket closed.');
    };

    return () => {
      if (wsRef.current) {
        wsRef.current.close();
      }
    };
  }, []);

  // Filter machines based on search query
  const filteredMachines = machines.filter(m => 
    m.hostname.toLowerCase().includes(search.toLowerCase()) ||
    m.os_type.toLowerCase().includes(search.toLowerCase()) ||
    (m.ip_address && m.ip_address.includes(search))
  );

  // Statistics summaries
  const totalCount = machines.length;
  const onlineCount = machines.filter(m => m.status === 'online').length;
  const offlineCount = totalCount - onlineCount;

  const avgCpu = onlineCount > 0 
    ? Math.round(machines.reduce((acc, m) => acc + (m.cpu_usage || 0), 0) / onlineCount) 
    : 0;

  const avgRam = onlineCount > 0 
    ? Math.round(machines.reduce((acc, m) => acc + (m.ram_usage || 0), 0) / onlineCount) 
    : 0;

  const formatBytes = (bytes?: number) => {
    if (!bytes) return 'N/A';
    const gb = bytes / (1024 * 1024 * 1024);
    return `${gb.toFixed(1)} GB`;
  };

  return (
    <div className="space-y-8">
      {/* Header Panel */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between space-y-4 md:space-y-0">
        <div>
          <h2 className="text-3xl font-extrabold text-slate-100 tracking-tight">
            Infrastructure Overview
          </h2>
          <p className="text-slate-400 text-sm mt-1">
            Real-time status, health telemetry, and connected agents.
          </p>
        </div>
        <button
          onClick={() => fetchMachines(true)}
          className="flex items-center space-x-2 px-4 py-2 rounded-xl bg-slate-900 border border-slate-800 text-slate-350 hover:text-white hover:bg-slate-800 transition-colors text-sm font-medium"
        >
          <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      {/* Summary Widget Panel */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
        {/* Total Hosts */}
        <div className="glass-card p-6 rounded-2xl flex items-center justify-between">
          <div className="space-y-1">
            <span className="text-xs text-slate-450 uppercase font-mono tracking-wider font-semibold">Total Host Nodes</span>
            <p className="text-3xl font-bold text-slate-100">{totalCount}</p>
          </div>
          <div className="w-12 h-12 rounded-xl bg-slate-950/50 border border-slate-850 flex items-center justify-center text-indigo-400">
            <Server className="w-6 h-6" />
          </div>
        </div>

        {/* Online Status */}
        <div className="glass-card p-6 rounded-2xl flex items-center justify-between">
          <div className="space-y-1">
            <span className="text-xs text-slate-450 uppercase font-mono tracking-wider font-semibold">Nodes Active</span>
            <div className="flex items-baseline space-x-2">
              <p className="text-3xl font-bold text-green-400">{onlineCount}</p>
              <span className="text-xs text-slate-500">/ {totalCount} total</span>
            </div>
          </div>
          <div className="w-12 h-12 rounded-xl bg-slate-950/50 border border-slate-850 flex items-center justify-center text-green-400">
            <CheckCircle2 className="w-6 h-6" />
          </div>
        </div>

        {/* Average CPU */}
        <div className="glass-card p-6 rounded-2xl flex items-center justify-between">
          <div className="space-y-1">
            <span className="text-xs text-slate-450 uppercase font-mono tracking-wider font-semibold">Avg Cluster CPU</span>
            <p className="text-3xl font-bold text-cyan-400">{avgCpu}%</p>
          </div>
          <div className="w-12 h-12 rounded-xl bg-slate-950/50 border border-slate-850 flex items-center justify-center text-cyan-400">
            <Cpu className="w-6 h-6 animate-pulse-slow" />
          </div>
        </div>

        {/* Average RAM */}
        <div className="glass-card p-6 rounded-2xl flex items-center justify-between">
          <div className="space-y-1">
            <span className="text-xs text-slate-450 uppercase font-mono tracking-wider font-semibold">Avg Cluster RAM</span>
            <p className="text-3xl font-bold text-indigo-400">{avgRam}%</p>
          </div>
          <div className="w-12 h-12 rounded-xl bg-slate-950/50 border border-slate-850 flex items-center justify-center text-indigo-400">
            <Database className="w-6 h-6" />
          </div>
        </div>
      </div>

      {/* Search and Filters */}
      <div className="flex items-center space-x-4 bg-slate-950/40 p-2 rounded-2xl border border-slate-850 max-w-md">
        <Search className="w-5 h-5 text-slate-500 ml-3 shrink-0" />
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Filter by hostname, IP address, OS..."
          className="w-full pr-4 py-2 bg-transparent text-slate-200 placeholder-slate-550 outline-none text-sm"
        />
      </div>

      {/* Grid of Machines */}
      {loading ? (
        <div className="h-64 flex items-center justify-center">
          <div className="w-8 h-8 rounded-full border-2 border-cyan-400 border-t-transparent animate-spin"></div>
        </div>
      ) : filteredMachines.length === 0 ? (
        <div className="glass-card p-12 text-center rounded-3xl border border-dashed border-slate-800">
          <Server className="w-12 h-12 text-slate-600 mx-auto mb-4" />
          <h3 className="text-lg font-semibold text-slate-350">No systems monitored</h3>
          <p className="text-slate-500 text-sm mt-1 max-w-sm mx-auto">
            To view performance, register an agent locally on your machine with the pre-shared registration token.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredMachines.map((machine) => {
            const isOnline = machine.status === 'online';
            return (
              <div 
                key={machine.id}
                className="glass-card rounded-2xl border border-slate-850 p-6 flex flex-col justify-between space-y-6"
              >
                {/* Hostname & OS */}
                <div className="flex items-start justify-between">
                  <div className="space-y-1">
                    <div className="flex items-center space-x-2">
                      <span className={`w-2 h-2 rounded-full ${isOnline ? 'bg-green-400 cyan-glow animate-pulse' : 'bg-slate-650'}`}></span>
                      <h4 className="text-lg font-bold text-slate-100 truncate max-w-[180px]">{machine.hostname}</h4>
                    </div>
                    <p className="text-xs text-slate-500 font-mono tracking-wide">{machine.ip_address || 'Unknown IP'}</p>
                  </div>
                  <span className="text-[10px] font-semibold font-mono px-2 py-0.5 rounded bg-slate-800 border border-slate-700 text-slate-450 uppercase">
                    {machine.os_type}
                  </span>
                </div>

                {/* Performance indicators */}
                <div className="grid grid-cols-3 gap-4 border-y border-slate-850/60 py-4">
                  {/* CPU Widget */}
                  <div className="text-center">
                    <span className="text-[10px] text-slate-500 font-semibold uppercase tracking-wider">CPU</span>
                    <p className={`text-lg font-bold mt-1 ${isOnline ? 'text-cyan-400' : 'text-slate-500'}`}>
                      {isOnline ? `${machine.cpu_usage || 0}%` : '--'}
                    </p>
                  </div>
                  {/* RAM Widget */}
                  <div className="text-center border-x border-slate-850/50">
                    <span className="text-[10px] text-slate-500 font-semibold uppercase tracking-wider">RAM</span>
                    <p className={`text-lg font-bold mt-1 ${isOnline ? 'text-indigo-400' : 'text-slate-500'}`}>
                      {isOnline ? `${machine.ram_usage || 0}%` : '--'}
                    </p>
                  </div>
                  {/* Disk Widget */}
                  <div className="text-center">
                    <span className="text-[10px] text-slate-500 font-semibold uppercase tracking-wider">Disk</span>
                    <p className={`text-lg font-bold mt-1 ${isOnline ? 'text-slate-300' : 'text-slate-500'}`}>
                      {isOnline ? `${machine.disk_usage || 0}%` : '--'}
                    </p>
                  </div>
                </div>

                {/* Specs Summary & Link */}
                <div className="flex items-center justify-between">
                  <div className="text-[11px] text-slate-500 space-y-0.5">
                    <p>CPU: {machine.cpu_cores || 'N/A'} cores</p>
                    <p>RAM: {formatBytes(machine.ram_total)}</p>
                  </div>
                  
                  <Link 
                    href={`/machines/${machine.id}`}
                    className="flex items-center space-x-1.5 px-3.5 py-2 rounded-xl bg-slate-900 border border-slate-800 text-xs font-semibold text-slate-350 hover:text-white hover:bg-indigo-600/25 hover:border-indigo-500/50 transition-all duration-200 cursor-pointer"
                  >
                    <span>Inspect</span>
                    <ArrowUpRight className="w-3.5 h-3.5" />
                  </Link>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
