import { Navigate, Route, Routes } from "react-router-dom";
import { AdminAuthProvider } from "./AdminAuthProvider";
import { AdminLayout } from "./AdminLayout";
import { AdminLoginPage } from "./pages/AdminLoginPage";
import { AdminNotFoundPage } from "./pages/AdminNotFoundPage";
import { BugsPage } from "./pages/BugsPage";
import { PacksPage } from "./pages/PacksPage";
import { SchemaPage } from "./pages/SchemaPage";
import { ScreensPage } from "./pages/ScreensPage";
import { SessionDetailPage } from "./pages/SessionDetailPage";
import { SessionsPage } from "./pages/SessionsPage";
import { UsersPage } from "./pages/UsersPage";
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
          <Route path="pacotes" element={<PacksPage />} />
          <Route path="usuarios" element={<UsersPage />} />
          <Route path="telas" element={<ScreensPage />} />
          <Route path="banco" element={<SchemaPage />} />
          <Route path="*" element={<AdminNotFoundPage />} />
        </Route>
      </Routes>
    </AdminAuthProvider>
  );
}
