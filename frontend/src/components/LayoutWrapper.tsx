'use client';

import React, { useEffect, useState } from 'react';
import { usePathname, useRouter } from 'next/navigation';
import Sidebar from './Sidebar';
import { authStorage } from '@/lib/api-client';

export default function LayoutWrapper({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [loading, setLoading] = useState(true);

  const isAuthPage = pathname === '/login' || pathname === '/register';

  useEffect(() => {
    const token = authStorage.getToken();
    
    if (!token && !isAuthPage) {
      // Force redirect to login page if unauthenticated
      router.push('/login');
    } else if (token && isAuthPage) {
      // If already logged in, skip auth pages and route to dashboard
      router.push('/');
    } else {
      setLoading(false);
    }
  }, [pathname, isAuthPage, router]);

  // Loading skeleton during auth checks
  if (loading) {
    return (
      <div className="w-full min-h-screen bg-[#090a0f] flex items-center justify-center">
        <div className="flex flex-col items-center space-y-4">
          <div className="w-12 h-12 rounded-full border-t-2 border-cyan-400 border-r-2 border-r-transparent animate-spin cyan-glow"></div>
          <span className="text-sm font-mono text-slate-500 tracking-wider">Syncing InfraMind session...</span>
        </div>
      </div>
    );
  }

  if (isAuthPage) {
    return <main className="w-full min-h-screen">{children}</main>;
  }

  return (
    <div className="flex min-h-screen bg-[#090a0f] text-slate-100">
      <Sidebar />
      <main className="flex-1 pl-64 min-h-screen relative">
        {/* Futuristic Background Blur Nodes */}
        <div className="absolute top-0 right-0 w-[500px] h-[500px] bg-indigo-500/5 rounded-full filter blur-[120px] pointer-events-none -z-10 animate-pulse-slow"></div>
        <div className="absolute bottom-0 left-0 w-[500px] h-[500px] bg-cyan-500/5 rounded-full filter blur-[120px] pointer-events-none -z-10 animate-pulse-slow" style={{ animationDelay: '1.5s' }}></div>
        
        <div className="p-8 max-w-7xl mx-auto w-full relative z-10">
          {children}
        </div>
      </main>
    </div>
  );
}
