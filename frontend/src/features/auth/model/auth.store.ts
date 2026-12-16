import { create } from 'zustand';
import type { AuthResponse, PublicUser } from '../auth.types';

type AuthState = {
  user: PublicUser | null;
  status: 'loading' | 'authenticated' | 'guest';
  setSession: (response: AuthResponse) => void;
  clear: () => void;
};

export const useAuthStore = create<AuthState>()((set) => ({
  user: null,
  status: 'loading',
  setSession: (response) => set({ user: response.user, status: 'authenticated' }),
  clear: () => set({ user: null, status: 'guest' }),
}));
