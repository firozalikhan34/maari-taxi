import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { adminApi, AdminStatusResponse, AdminUser } from '../services/adminApi';

interface AdminAuthContextType {
  token: string | null;
  admin: AdminUser | null;
  isAuthenticated: boolean;
  status: AdminStatusResponse | null;
  loadingStatus: boolean;
  refreshStatus: () => Promise<void>;
  claimAdmin: (payload: { name: string; email: string; password: string }) => Promise<void>;
  login: (payload: { email: string; password: string }) => Promise<void>;
  logout: () => void;
}

const AdminAuthContext = createContext<AdminAuthContextType | undefined>(undefined);

export const AdminAuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  // Security policy: Keep Admin Bearer token strictly in memory (never localStorage/sessionStorage)
  const [token, setToken] = useState<string | null>(null);
  const [admin, setAdmin] = useState<AdminUser | null>(null);
  const [status, setStatus] = useState<AdminStatusResponse | null>(null);
  const [loadingStatus, setLoadingStatus] = useState<boolean>(true);

  const refreshStatus = useCallback(async () => {
    setLoadingStatus(true);
    try {
      const res = await adminApi.getStatus();
      setStatus(res);
    } catch (err) {
      console.error('Failed to check admin status:', err);
    } finally {
      setLoadingStatus(false);
    }
  }, []);

  useEffect(() => {
    refreshStatus();
  }, [refreshStatus]);

  const claimAdmin = async (payload: { name: string; email: string; password: string }) => {
    const res = await adminApi.bootstrap(payload);
    setToken(res.token);
    setAdmin(res.admin);
    await refreshStatus();
  };

  const login = async (payload: { email: string; password: string }) => {
    const res = await adminApi.login(payload);
    setToken(res.token);
    setAdmin(res.admin);
  };

  const logout = useCallback(() => {
    setToken(null);
    setAdmin(null);
  }, []);

  return (
    <AdminAuthContext.Provider
      value={{
        token,
        admin,
        isAuthenticated: Boolean(token && admin),
        status,
        loadingStatus,
        refreshStatus,
        claimAdmin,
        login,
        logout,
      }}
    >
      {children}
    </AdminAuthContext.Provider>
  );
};

export const useAdminAuth = () => {
  const ctx = useContext(AdminAuthContext);
  if (!ctx) {
    throw new Error('useAdminAuth must be used within AdminAuthProvider');
  }
  return ctx;
};
