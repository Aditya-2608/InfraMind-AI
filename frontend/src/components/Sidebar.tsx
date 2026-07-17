'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { 
  Activity, 
  LayoutDashboard, 
  Server, 
  Settings, 
  Terminal, 
  LogOut, 
  User, 
  AlertCircle,
  HelpCircle,
  Network
} from 'lucide-react';
import { api, authStorage } from '@/lib/api-client';

export default function Sidebar() {
  const pathname = usePathname();
  const router = useRouter();
  const [user, setUser] = useState<{ email: string; full_name?: string } | null>(null);

  useEffect(() => {
    // Fetch profile details
    api.getMe()
      .then(setUser)
      .catch(() => {
        // Handled globally if token invalid, but fallback here
        authStorage.clearToken();
      });
  }, []);

  const handleLogout = () => {
    authStorage.clearToken();
    router.push('/login');
  };

  const navItems = [
    { name: 'Dashboard', icon: LayoutDashboard, path: '/' },
    { name: 'Infrastructure', icon: Server, path: '/' }, // Standard routing to home lists machines
    { name: 'Topology', icon: Network, path: '#', badge: 'Soon' },
    { name: 'Alerts', icon: AlertCircle, path: '#', badge: 'Soon' },
    { name: 'AI Copilot', icon: Terminal, path: '#', badge: 'Soon' },
  ];

  return (
    <aside className="w-64 glass-panel border-r border-slate-800 flex flex-col h-screen fixed left-0 top-0 z-30">
      {/* Brand Header */}
      <div className="p-6 border-b border-slate-800/60 flex items-center space-x-3">
        <div className="w-8 h-8 rounded-lg bg-gradient-to-tr from-indigo-500 to-cyan-400 flex items-center justify-center cyan-glow">
          <Activity className="w-5 h-5 text-white" />
        </div>
        <div>
          <h1 className="font-bold text-lg leading-tight tracking-wider bg-clip-text text-transparent bg-gradient-to-r from-white to-slate-400">
            InfraMind <span className="text-cyan-400">AI</span>
          </h1>
          <span className="text-[10px] text-slate-500 font-mono tracking-widest uppercase">
            v1.0.0 (Phase 1)
          </span>
        </div>
      </div>

      {/* Main Navigation */}
      <nav className="flex-1 px-4 py-6 space-y-1.5 overflow-y-auto">
        {navItems.map((item, idx) => {
          const isActive = pathname === item.path && item.path !== '#';
          return (
            <Link 
              key={idx} 
              href={item.path}
              className={`flex items-center justify-between px-4 py-3 rounded-xl transition-all duration-200 group ${
                isActive 
                  ? 'bg-gradient-to-r from-indigo-600/35 to-cyan-500/10 text-white border-l-2 border-cyan-400 font-medium' 
                  : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/35 border-l-2 border-transparent'
              }`}
            >
              <div className="flex items-center space-x-3">
                <item.icon className={`w-5 h-5 transition-transform duration-200 group-hover:scale-110 ${
                  isActive ? 'text-cyan-400' : 'text-slate-400 group-hover:text-slate-350'
                }`} />
                <span className="text-sm">{item.name}</span>
              </div>
              {item.badge && (
                <span className="text-[9px] font-mono px-1.5 py-0.5 rounded-md bg-slate-800 text-slate-500 border border-slate-700/50 uppercase">
                  {item.badge}
                </span>
              )}
            </Link>
          );
        })}
      </nav>

      {/* Profile & Footer */}
      <div className="p-4 border-t border-slate-800/60 bg-slate-900/15">
        {user ? (
          <div className="flex items-center space-x-3 mb-4 px-2">
            <div className="w-9 h-9 rounded-full bg-slate-800 border border-slate-700 flex items-center justify-center text-indigo-400 font-bold font-mono">
              {user.full_name ? user.full_name.charAt(0).toUpperCase() : user.email.charAt(0).toUpperCase()}
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-semibold text-slate-200 truncate leading-snug">
                {user.full_name || 'Admin User'}
              </p>
              <p className="text-[11px] text-slate-500 truncate leading-none">
                {user.email}
              </p>
            </div>
          </div>
        ) : (
          <div className="flex items-center space-x-3 mb-4 px-2 animate-pulse">
            <div className="w-9 h-9 rounded-full bg-slate-800"></div>
            <div className="flex-1 space-y-2">
              <div className="h-3 bg-slate-800 rounded w-3/4"></div>
              <div className="h-2 bg-slate-800 rounded w-1/2"></div>
            </div>
          </div>
        )}

        <button 
          onClick={handleLogout}
          className="w-full flex items-center justify-center space-x-2 px-4 py-2.5 rounded-xl border border-slate-800 hover:border-red-900/50 text-slate-400 hover:text-red-400 bg-slate-950/20 hover:bg-red-950/10 transition-all duration-200 text-sm font-medium"
        >
          <LogOut className="w-4 h-4" />
          <span>Logout Session</span>
        </button>
      </div>
    </aside>
  );
}
