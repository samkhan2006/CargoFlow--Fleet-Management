import React, { createContext, useContext, useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { authApi } from '../api/services';
import type { User, Company, RoleType } from '../types';
import i18n from '../i18n';

interface AuthContextType {
  user: User | null;
  role: RoleType | null;
  company: Company | null;
  subscription: any;
  isAuthenticated: boolean;
  isLoading: boolean;
  login: (credentials: { email: string; password: string }) => Promise<void>;
  logout: () => void;
  refreshMe: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const navigate = useNavigate();
  const [user, setUser] = useState<User | null>(null);
  const [role, setRole] = useState<RoleType | null>(null);
  const [company, setCompany] = useState<Company | null>(null);
  const [subscription, setSubscription] = useState<any>(null);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  const fetchCurrentUser = async () => {
    const token = localStorage.getItem('fleetora_access_token');
    if (!token) {
      setIsLoading(false);
      return;
    }

    try {
      const data = await authApi.getMe();
      setUser(data.user);
      setRole(data.role);
      setCompany(data.company);
      setSubscription(data.subscription);
      if (data.company?.id) {
        localStorage.setItem('fleetora_active_company_id', data.company.id);
      }
      if (data.user?.preferred_language && data.user.preferred_language !== i18n.language) {
        i18n.changeLanguage(data.user.preferred_language);
        localStorage.setItem('fleetora_language', data.user.preferred_language);
      }
    } catch {
      localStorage.removeItem('fleetora_access_token');
      localStorage.removeItem('fleetora_refresh_token');
      localStorage.removeItem('fleetora_active_company_id');
      setUser(null);
      setRole(null);
      setCompany(null);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchCurrentUser();
  }, []);

  useEffect(() => {
    const handleForceLogout = () => {
      localStorage.removeItem('fleetora_access_token');
      localStorage.removeItem('fleetora_refresh_token');
      localStorage.removeItem('fleetora_active_company_id');
      setUser(null);
      setRole(null);
      setCompany(null);
      setSubscription(null);

      // Do not interrupt users on public invitation or tracking flows
      const publicPaths = ['/accept-invite', '/track', '/login', '/register', '/forgot-password'];
      const isCurrentlyOnPublicPage = publicPaths.some((p) => window.location.pathname.startsWith(p));
      if (!isCurrentlyOnPublicPage) {
        navigate('/login', { replace: true });
      }
    };
    window.addEventListener('fleetora:auth:logout', handleForceLogout);
    return () => window.removeEventListener('fleetora:auth:logout', handleForceLogout);
  }, [navigate]);

  const login = async (credentials: { email: string; password: string }) => {
    setIsLoading(true);
    try {
      const res = await authApi.login(credentials);
      localStorage.setItem('fleetora_access_token', res.tokens.access);
      localStorage.setItem('fleetora_refresh_token', res.tokens.refresh);
      if (res.company?.id) {
        localStorage.setItem('fleetora_active_company_id', res.company.id);
      } else {
        localStorage.removeItem('fleetora_active_company_id');
      }
      setUser(res.user);
      setRole(res.role);
      setCompany(res.company);
      setSubscription(res.subscription);
      if (res.user?.preferred_language && res.user.preferred_language !== i18n.language) {
        i18n.changeLanguage(res.user.preferred_language);
        localStorage.setItem('fleetora_language', res.user.preferred_language);
      }
    } finally {
      setIsLoading(false);
    }
  };

  const logout = async () => {
    const refreshToken = localStorage.getItem('fleetora_refresh_token');
    if (refreshToken) {
      try {
        await authApi.logout(refreshToken);
      } catch {
        // Silently catch server/network error during session termination
      }
    }
    localStorage.removeItem('fleetora_access_token');
    localStorage.removeItem('fleetora_refresh_token');
    localStorage.removeItem('fleetora_active_company_id');
    setUser(null);
    setRole(null);
    setCompany(null);
    setSubscription(null);
    navigate('/login', { replace: true });
  };

  const refreshMe = async () => {
    await fetchCurrentUser();
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        role,
        company,
        subscription,
        isAuthenticated: !!user,
        isLoading,
        login,
        logout,
        refreshMe,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
