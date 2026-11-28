import React from 'react';
import { Outlet, NavLink } from 'react-router-dom';
import { Navbar } from './Navbar';
import { Sidebar } from './Sidebar';
import { LayoutDashboard, FileText, CheckSquare, Truck, Package } from 'lucide-react';

export const Layout: React.FC = () => {
  const mobileLinkClass = ({ isActive }: { isActive: boolean }) =>
    `flex flex-col items-center justify-center py-2 px-1 text-[10px] font-bold transition-colors ${
      isActive ? 'text-brand-600 font-extrabold' : 'text-slate-500 hover:text-slate-900'
    }`;

  return (
    <div className="min-h-screen bg-slate-50 flex flex-col font-sans pb-16 md:pb-0">
      <Navbar />
      <div className="flex-1 flex max-w-7xl w-full mx-auto">
        <Sidebar />
        <main className="flex-1 p-4 sm:p-6 md:p-8 overflow-y-auto">
          <Outlet />
        </main>
      </div>

      {/* Mobile Bottom Navigation Bar (< md screens) */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 z-40 bg-white border-t border-slate-200 shadow-lg grid grid-cols-5 py-1 px-2">
        <NavLink to="/dashboard" className={mobileLinkClass}>
          <LayoutDashboard className="w-5 h-5 mb-0.5" />
          <span>Dashboard</span>
        </NavLink>
        <NavLink to="/enquiries" className={mobileLinkClass}>
          <FileText className="w-5 h-5 mb-0.5" />
          <span>Enquiries</span>
        </NavLink>
        <NavLink to="/quotations" className={mobileLinkClass}>
          <CheckSquare className="w-5 h-5 mb-0.5" />
          <span>Quotes</span>
        </NavLink>
        <NavLink to="/sales-orders" className={mobileLinkClass}>
          <Truck className="w-5 h-5 mb-0.5" />
          <span>Orders</span>
        </NavLink>
        <NavLink to="/products" className={mobileLinkClass}>
          <Package className="w-5 h-5 mb-0.5" />
          <span>Catalog</span>
        </NavLink>
      </nav>
    </div>
  );
};

