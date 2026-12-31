import { Component, useEffect, useState, lazy, Suspense, type ComponentType, type ErrorInfo, type ReactNode } from "react";
import { Routes, Route, useLocation, Navigate } from "react-router-dom";
import { Button, Layout, Result, Spin } from "@arco-design/web-react";
import AppHeader from "./components/AppHeader";
import AppFooter from "./components/AppFooter";
import ScrollToTop from "./components/ScrollToTop";
import RegistrationReminder from "./components/RegistrationReminder";
import HomePage from "./pages/home";
import { useAuthStore } from "./stores/auth";

const CHUNK_RETRY_STORAGE_KEY = "etloj_chunk_reload_at";

function isChunkLoadError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err ?? "");
  return (
    msg.includes("Failed to fetch dynamically imported module") ||
    msg.includes("Importing a module script failed") ||
    msg.includes("ChunkLoadError") ||
    msg.includes("Outdated Optimize Dep")
  );
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function lazyWithRetry<T extends ComponentType<any>>(
  factory: () => Promise<{ default: T }>,
) {
  return lazy(async () => {
    try {
      return await factory();
    } catch (err) {
      if (isChunkLoadError(err)) {
        try {
          const last = Number(sessionStorage.getItem(CHUNK_RETRY_STORAGE_KEY) || "0");
          if (Date.now() - last > 10_000) {
            sessionStorage.setItem(CHUNK_RETRY_STORAGE_KEY, String(Date.now()));
            window.location.reload();
            return new Promise<{ default: T }>(() => {});
          }
        } catch {
          // ignore storage errors and fall through to error boundary
        }
      }
      throw err;
    }
  });
}

class RouteErrorBoundary extends Component<
  { resetKey: string; children: ReactNode },
  { hasError: boolean }
> {
  state = { hasError: false };

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidUpdate(prevProps: { resetKey: string }) {
    if (prevProps.resetKey !== this.props.resetKey && this.state.hasError) {
      this.setState({ hasError: false });
    }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("Route render error:", error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div style={{ padding: "80px 24px" }}>
          <Result
            status="error"
            title="页面加载异常"
            subTitle="模块资源可能已更新或加载失败，请刷新页面重试。"
            extra={
              <Button type="primary" onClick={() => window.location.reload()}>
                刷新页面
              </Button>
            }
          />
        </div>
      );
    }
    return this.props.children;
  }
}

const ProblemListPage = lazyWithRetry(() => import("./pages/problems"));
const ProblemDetailPage = lazyWithRetry(() => import("./pages/problems/detail/index"));
const ProblemListsPage = lazyWithRetry(() => import("./pages/lists"));
const ProblemListDetailPage = lazyWithRetry(() => import("./pages/lists/detail"));
const AnnouncementsPage = lazyWithRetry(() => import("./pages/announcements"));
const RankingPage = lazyWithRetry(() => import("./pages/ranking"));
const LoginPage = lazyWithRetry(() => import("./pages/login"));
const RegisterPage = lazyWithRetry(() => import("./pages/register"));
const AdminPage = lazyWithRetry(() => import("./pages/admin"));
const RecordsPage = lazyWithRetry(() => import("./pages/records"));
const ProfilePage = lazyWithRetry(() => import("./pages/profile"));
const SettingsPage = lazyWithRetry(() => import("./pages/settings"));
const VisualizationPage = lazyWithRetry(() => import("./pages/visualization"));
const HardwareLabPage = lazyWithRetry(() => import("./pages/hardware-lab"));
const HardwareLabDetailPage = lazyWithRetry(() => import("./pages/hardware-lab/detail"));
const McpAuthorizePage = lazyWithRetry(() => import("./pages/mcp-authorize"));
const FeedbackPublicPage = lazyWithRetry(() => import("./pages/feedback/public"));
const FeedbackTokenEntryPage = lazyWithRetry(() =>
  import("./pages/feedback/public").then((m) => ({
    default: m.FeedbackTokenEntryPage,
  })),
);

const { Content } = Layout;

function AuthGuard({ children }: { children: React.ReactNode }) {
  const user = useAuthStore((s) => s.user);
  const location = useLocation();
  if (!user)
    return (
      <Navigate
        to={`/login?next=${encodeURIComponent(location.pathname + location.search)}`}
        replace
      />
    );
  return <>{children}</>;
}

function AdminGuard({ children }: { children: React.ReactNode }) {
  const user = useAuthStore((s) => s.user);
  if (!user || (user.role !== "ADMIN" && user.role !== "TEACHER")) {
    return <Navigate to="/" replace />;
  }
  return <>{children}</>;
}

function App() {
  const initFromStorage = useAuthStore((s) => s.initFromStorage);
  const loading = useAuthStore((s) => s.loading);
  const location = useLocation();
  const isDetailPage =
    /^\/problems\/[^/]+/.test(location.pathname) ||
    /^\/hardware-lab\/[^/]+/.test(location.pathname);
  const isVisualizationPage = location.pathname === "/visualization";
  /** 公开反馈短链页（/f/:token） */
  const isFeedbackSharePage = /^\/f\/[^/]+/.test(location.pathname);
  /** 窄屏：短链页贴边无页脚；宽屏：正常留白 + 页脚 */
  const [isNarrowViewport, setIsNarrowViewport] = useState(
    () =>
      typeof window !== "undefined" &&
      window.matchMedia("(max-width: 767px)").matches,
  );
  const feedbackCompact = isFeedbackSharePage && isNarrowViewport;

  useEffect(() => {
    const mq = window.matchMedia("(max-width: 767px)");
    const onChange = (e: MediaQueryListEvent | MediaQueryList) => {
      setIsNarrowViewport(e.matches);
    };
    onChange(mq);
    if (mq.addEventListener) {
      mq.addEventListener(
        "change",
        onChange as (e: MediaQueryListEvent) => void,
      );
    } else {
      mq.addListener(
        onChange as (this: MediaQueryList, ev: MediaQueryListEvent) => void,
      );
    }
    return () => {
      if (mq.removeEventListener) {
        mq.removeEventListener(
          "change",
          onChange as (e: MediaQueryListEvent) => void,
        );
      } else {
        mq.removeListener(
          onChange as (this: MediaQueryList, ev: MediaQueryListEvent) => void,
        );
      }
    };
  }, []);

  useEffect(() => {
    initFromStorage();

    const applyTheme = (mode: string) => {
      if (mode === "dark") {
        document.body.setAttribute("arco-theme", "dark");
        document.body.setAttribute("data-color-mode", "dark");
      } else {
        document.body.removeAttribute("arco-theme");
        document.body.setAttribute("data-color-mode", "light");
      }
      window.dispatchEvent(new Event("theme-change"));
    };

    const mediaQuery = window.matchMedia("(prefers-color-scheme: dark)");

    const handleSystemThemeChange = (
      e: MediaQueryListEvent | MediaQueryList,
    ) => {
      const followSystem =
        localStorage.getItem("theme_follow_system") !== "false";
      if (followSystem) {
        applyTheme(e.matches ? "dark" : "light");
      }
    };

    const followSystem =
      localStorage.getItem("theme_follow_system") !== "false";
    if (followSystem) {
      applyTheme(mediaQuery.matches ? "dark" : "light");
    } else {
      const savedTheme = localStorage.getItem("theme") || "light";
      applyTheme(savedTheme);
    }

    if (mediaQuery.addEventListener) {
      mediaQuery.addEventListener("change", handleSystemThemeChange);
    } else {
      mediaQuery.addListener(handleSystemThemeChange);
    }

    return () => {
      if (mediaQuery.removeEventListener) {
        mediaQuery.removeEventListener("change", handleSystemThemeChange);
      } else {
        mediaQuery.removeListener(handleSystemThemeChange);
      }
    };
  }, [initFromStorage]);

  if (loading) {
    return (
      <div
        style={{
          display: "flex",
          justifyContent: "center",
          alignItems: "center",
          height: "100vh",
        }}
      >
        <Spin />
      </div>
    );
  }

  return (
    <Layout style={{ minHeight: "100vh" }}>
      <ScrollToTop />
      <RegistrationReminder />
      <AppHeader />
      <Content
        className={`page-main-content ${isDetailPage ? "is-detail-page" : ""} ${feedbackCompact ? "is-feedback-share" : ""}`}
        style={{
          maxWidth: feedbackCompact
            ? "100%"
            : isVisualizationPage
              ? "90%"
              : isDetailPage
                ? "100%"
                : 1200,
          padding: feedbackCompact
            ? "0"
            : isDetailPage
              ? "24px 32px"
              : "96px 32px",
        }}
      >
        <RouteErrorBoundary resetKey={location.pathname}>
        <Suspense
          fallback={
            <div
              style={{ display: "flex", justifyContent: "center", padding: 80 }}
            >
              <Spin />
            </div>
          }
        >
          <div key={location.pathname} className="page-transition-wrapper">
            <Routes>
              <Route path="/" element={<HomePage />} />
              <Route path="/login" element={<LoginPage />} />
              <Route path="/register" element={<RegisterPage />} />
              <Route path="/problems" element={<ProblemListPage />} />
              <Route path="/problems/:id" element={<ProblemDetailPage />} />
              <Route path="/lists" element={<ProblemListsPage />} />
              <Route path="/lists/:id" element={<ProblemListDetailPage />} />
              <Route path="/records" element={<RecordsPage />} />
              <Route path="/ranking" element={<RankingPage />} />
              <Route path="/visualization" element={<VisualizationPage />} />
              <Route path="/hardware-lab" element={<HardwareLabPage />} />
              <Route path="/hardware-lab/:key" element={<HardwareLabDetailPage />} />
              <Route
                path="/oauth/mcp/authorize"
                element={
                  <AuthGuard>
                    <McpAuthorizePage />
                  </AuthGuard>
                }
              />
              {/* 兼容修复前已生成或缓存的授权确认页地址。 */}
              <Route
                path="/mcp-authorize"
                element={
                  <AuthGuard>
                    <McpAuthorizePage />
                  </AuthGuard>
                }
              />
              <Route path="/announcements" element={<AnnouncementsPage />} />
              <Route path="/f" element={<FeedbackTokenEntryPage />} />
              <Route path="/f/:token" element={<FeedbackPublicPage />} />
              <Route
                path="/admin"
                element={
                  <AdminGuard>
                    <AdminPage />
                  </AdminGuard>
                }
              />
              <Route path="/profile/:username" element={<ProfilePage />} />
              <Route
                path="/settings/*"
                element={
                  <AuthGuard>
                    <SettingsPage />
                  </AuthGuard>
                }
              />
            </Routes>
          </div>
        </Suspense>
        </RouteErrorBoundary>
      </Content>
      {!isDetailPage && !feedbackCompact && <AppFooter />}
    </Layout>
  );
}

export default App;
