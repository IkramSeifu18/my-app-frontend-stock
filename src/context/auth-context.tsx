import {
  createContext,
  useEffect,
  useState,
  type Dispatch,
  type ReactNode,
  type SetStateAction,
} from 'react';

import {
  apiRequest,
  clearAuthTokens,
  getAccessToken,
  restoreAuthTokens,
} from '@/constants/api';

export type UserMetadata = Record<string, unknown>;

type AuthContextType = {
  user: UserMetadata | null;
  setUser: Dispatch<SetStateAction<UserMetadata | null>>;
  isLoading: boolean;
  refreshUser: () => Promise<UserMetadata | null>;
  logout: () => Promise<void>;
};

export const AuthContext = createContext<AuthContextType | undefined>(
  undefined
);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<UserMetadata | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  const refreshUser = async (): Promise<UserMetadata | null> => {
    try {
      const response = await apiRequest('/me', 'GET');
      const metadata = response?.data ?? response;

      if (
        !metadata ||
        typeof metadata !== 'object' ||
        Array.isArray(metadata)
      ) {
        throw new Error('Invalid user information received.');
      }

      const userData = metadata as UserMetadata;
      setUser(userData);
      return userData;
    } catch (error) {
      setUser(null);
      throw error;
    }
  };

  const logout = async () => {
    try {
      await apiRequest('/logout', 'POST');
    } catch (error) {
      console.log('Server logout failed:', error);
    } finally {
      await clearAuthTokens();
      setUser(null);
    }
  };

  useEffect(() => {
    const restoreSession = async () => {
      try {
        await restoreAuthTokens();
        const hasToken = !!getAccessToken();

        if (hasToken) {
          await refreshUser();
        }
      } catch (error) {
        console.log(
          'Session restoration failed:',
          error instanceof Error ? error.message : String(error)
        );
        await clearAuthTokens();
        setUser(null);
      } finally {
        setIsLoading(false);
      }
    };

    restoreSession();
  }, []);

  return (
    <AuthContext.Provider
      value={{
        user,
        setUser,
        isLoading,
        refreshUser,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}