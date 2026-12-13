import { Navigate, Route, Routes } from "react-router-dom";
import { AdminAuthProvider } from "./AdminAuthProvider";
import { AdminLayout } from "./AdminLayout";
import { AdminLoginPage } from "./pages/AdminLoginPage";
import { AdminNotFoundPage } from "./pages/AdminNotFoundPage";
import { BugsPage } from "./pages/BugsPage";
import { SessionDetailPage } from "./pages/SessionDetailPage";
import { SessionsPage } from "./pages/SessionsPage";
import { RequireAdmin } from "./RequireAdmin";
import { useNoIndex } from "./useNoIndex";

/** O painel admin em `/admin/*`: carregado sob demanda, fora dos providers do site. */
export default function AdminApp() {
  useNoIndex();
  return (
    <AdminAuthProvider>
      <Routes>
        <Route path="login" element={<AdminLoginPage />} />
        <Route
          element={
            <RequireAdmin>
              <AdminLayout />
            </RequireAdmin>
          }
        >
          <Route index element={<Navigate to="sessoes" replace />} />
          <Route path="sessoes" element={<SessionsPage />} />
          <Route path="sessoes/:id" element={<SessionDetailPage />} />
          <Route path="bugs" element={<BugsPage />} />
          <Route path="*" element={<AdminNotFoundPage />} />
        </Route>
      </Routes>
    </AdminAuthProvider>
  );
}
