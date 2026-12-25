import { create } from 'zustand';
import type { Actor } from '@looma/shared';
import { api, getStoredGuestToken, setStoredGuestToken } from '../lib/api';

interface AuthState {
  actor: Actor | null;
  oauthConfigured: boolean;
  guestToken: string | null;
  loading: boolean;
  fetchMe: () => Promise<Actor | null>;
  loginGuest: (nickname: string) => Promise<Actor>;
  logout: () => Promise<void>;
}

export const useAuthStore = create<AuthState>((set) => ({
  actor: null,
  oauthConfigured: false,
  guestToken: getStoredGuestToken(),
  loading: true,

  async fetchMe() {
    set({ loading: true });
    try {
      const res = await api.getMe();
      set({
        actor: res.actor,
        oauthConfigured: res.oauthConfigured,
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
