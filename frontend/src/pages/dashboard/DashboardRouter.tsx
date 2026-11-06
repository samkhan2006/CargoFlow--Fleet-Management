import React from 'react';
import { useAuth } from '../../context/AuthContext';
import { CompanyDashboard } from './CompanyDashboard';
import { DispatcherDashboard } from './DispatcherDashboard';
import { DriverDashboard } from './DriverDashboard';
import { AccountantDashboard } from './AccountantDashboard';
import { MaintenanceDashboard } from './MaintenanceDashboard';
import { SuperAdminDashboard } from './SuperAdminDashboard';

export const DashboardRouter: React.FC = () => {
  const { role, isLoading } = useAuth();

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-accent-primary" />
      </div>
    );
  }

  switch (role) {
    case 'superadmin':
      return <SuperAdminDashboard />;
    case 'driver':
      return <DriverDashboard />;
    case 'dispatcher':
      return <DispatcherDashboard />;
    case 'accountant':
      return <AccountantDashboard />;
    case 'maintenance':
      return <MaintenanceDashboard />;
    default:
      return <CompanyDashboard />;
  }
};
