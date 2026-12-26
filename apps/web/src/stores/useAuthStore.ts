import { create } from 'zustand';
import type { Actor } from '@looma/shared';
import { api, getStoredGuestToken, setStoredGuestToken } from '../lib/api';

interface AuthState {
  actor: Actor | null;
  googleConfigured: boolean;
  googleClientId: string | null;
  guestToken: string | null;
  loading: boolean;
  fetchMe: () => Promise<Actor | null>;
  loginGuest: (nickname: string) => Promise<Actor>;
  logout: () => Promise<void>;
}

export const useAuthStore = create<AuthState>((set) => ({
  actor: null,
  googleConfigured: false,
  googleClientId: null,
  guestToken: getStoredGuestToken(),
  loading: true,

  async fetchMe() {
    set({ loading: true });
    try {
      const res = await api.getMe();
      set({
        actor: res.actor,
        googleConfigured: res.googleConfigured,
        googleClientId: res.googleClientId,
        loading: false,
      });
      return res.actor;
    } catch {
      set({ actor: null, loading: false });
      return null;
    }
  },

  async loginGuest(nickname: string) {
    const res = await api.loginGuest(nickname);
    setStoredGuestToken(res.token);
    set({ actor: res.actor, guestToken: res.token });
    return res.actor;
  },

  async logout() {
    await api.logout().catch(() => {});
    setStoredGuestToken(null);
    set({ actor: null, guestToken: null });
  },
}));
