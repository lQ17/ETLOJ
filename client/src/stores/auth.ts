import { create } from "zustand";
import { authApi } from "../api/auth";
import { userApi } from "../api/user";

type User = { id: number; username: string; role: string; email?: string; phone?: string; avatar?: string; signature?: string };

interface AuthState {
  user: User | null;
  token: string | null;
  loading: boolean;
  registrationReminder: { total: number } | { error: true } | null;
  dismissRegistrationReminder: () => void;
  login: (account: string, password: string) => Promise<void>;
  logout: () => void;
  initFromStorage: () => Promise<void>;
}

export const useAuthStore = create<AuthState>((set, get) => ({
  user: null,
  token: localStorage.getItem("token"),
  loading: true,
  registrationReminder: null,
  dismissRegistrationReminder: () => set({ registrationReminder: null }),

  login: async (account, password) => {
    const res: any = await authApi.login(account, password);
    localStorage.setItem("token", res.access_token);
    set({ token: res.access_token });
    // Fetch profile metadata; avatar is now only a small, independently cached URL.
    const user: any = await authApi.getProfile();
    set({ user, registrationReminder: null });
    // Only an explicit login triggers this check; restoring a session does not.
    // Do not delay navigation or turn a reminder failure into a login failure.
    if (user.role === "ADMIN") {
      void userApi.list({ status: "PENDING", pageSize: 1 }).then((result) => {
        const { total } = result as unknown as { total: number };
        if (!Number.isInteger(total) || total < 0) throw new Error("Invalid pending count");
        if (get().user === user && total > 0) {
          set({ registrationReminder: { total } });
        }
      }).catch(() => {
        if (get().user === user) set({ registrationReminder: { error: true } });
      });
    }
  },

  logout: () => {
    localStorage.removeItem("token");
    set({ token: null, user: null, registrationReminder: null });
  },

  initFromStorage: async () => {
    const token = localStorage.getItem("token");
    if (!token) {
      set({ loading: false });
      return;
    }
    try {
      const user: any = await authApi.getProfile();
      set({ user, token, loading: false });
    } catch {
      localStorage.removeItem("token");
      set({ token: null, user: null, loading: false });
    }
  },
}));
