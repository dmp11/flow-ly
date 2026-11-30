import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import type { AuthResult, AuthUser, ProjectDTO } from '@flowly/shared';
import { apiRequest, setAccessToken } from '../lib/api.ts';

interface AuthState {
  user: AuthUser | null;
  accessToken: string | null;
  projects: ProjectDTO[];
  loading: boolean;
  error: string | null;
}

interface AuthContextValue extends AuthState {
  login: (email: string, password: string) => Promise<void>;
  register: (name: string, email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  refreshMe: () => Promise<void>;
  refreshProjects: () => Promise<void>;
  setError: (value: string | null) => void;
  isReady: boolean;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>({
    user: null,
    accessToken: null,
    projects: [],
    loading: true,
    error: null,
  });

  const refreshProjects = useCallback(async () => {
    try {
      const projects = await apiRequest<ProjectDTO[]>('/api/projects');
      setState((prev) => ({ ...prev, projects }));
    } catch {
      setState((prev) => ({ ...prev, projects: [] }));
    }
  }, []);

  const refreshMe = useCallback(async () => {
    try {
      const user = await apiRequest<AuthUser>('/api/auth/me');
      setState((prev) => ({ ...prev, user }));
      await refreshProjects();
    } catch {
      setAccessToken(null);
      setState((prev) => ({ ...prev, user: null, projects: [], accessToken: null }));
    }
  }, [refreshProjects]);

  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const payload = await apiRequest<{ accessToken: string }>('/api/auth/refresh', {
          method: 'POST',
          body: {},
          retry: false,
        });
        if (!active) return;
        setAccessToken(payload.accessToken);
        setState((prev) => ({ ...prev, accessToken: payload.accessToken }));
        await refreshMe();
      } catch {
        setAccessToken(null);
      } finally {
        if (active) setState((prev) => ({ ...prev, loading: false }));
      }
    })();
    return () => {
      active = false;
    };
  }, [refreshMe]);

  const login = useCallback(async (email: string, password: string) => {
    setState((prev) => ({ ...prev, loading: true, error: null }));
    try {
      const payload = await apiRequest<AuthResult>('/api/auth/login', {
        method: 'POST',
        body: { email, password },
      });
      setAccessToken(payload.accessToken);
      setState((prev) => ({ ...prev, accessToken: payload.accessToken, user: payload.user, loading: false }));
      await refreshProjects();
    } catch (error) {
      setState((prev) => ({ ...prev, loading: false }));
      throw error;
    }
  }, [refreshProjects]);

  const register = useCallback(async (name: string, email: string, password: string) => {
    setState((prev) => ({ ...prev, loading: true, error: null }));
    try {
      const payload = await apiRequest<AuthResult>('/api/auth/register', {
        method: 'POST',
        body: { email, password, name },
      });
      setAccessToken(payload.accessToken);
      setState((prev) => ({ ...prev, accessToken: payload.accessToken, user: payload.user, loading: false }));
      await refreshProjects();
    } catch (error) {
      setState((prev) => ({ ...prev, loading: false }));
      throw error;
    }
  }, [refreshProjects]);

  const logout = useCallback(async () => {
    try {
      await apiRequest('/api/auth/logout', { method: 'POST', body: {}, retry: false });
    } finally {
      setAccessToken(null);
      setState({
        user: null,
        accessToken: null,
        projects: [],
        loading: false,
        error: null,
      });
    }
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      ...state,
      login,
      register,
      logout,
      refreshMe,
      refreshProjects,
      setError: (error) => setState((prev) => ({ ...prev, error })),
      isReady: !state.loading,
    }),
    [state, login, register, logout, refreshMe, refreshProjects],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth должен использоваться внутри AuthProvider');
  return context;
}
