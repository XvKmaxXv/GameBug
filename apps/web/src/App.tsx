import { Route, Routes } from "react-router-dom";
import { AuthProvider } from "./auth/AuthProvider";
import { RequireAuth } from "./auth/RequireAuth";
import { AppLayout } from "./layout/AppLayout";
import { NotificationsProvider } from "./realtime/NotificationsProvider";
import { ToastProvider } from "./realtime/Toaster";
import { useResetCommerce } from "./commerce/useCart";
import { CartPage } from "./pages/CartPage";
import { CheckoutPage } from "./pages/CheckoutPage";
import { ConfirmPage } from "./pages/ConfirmPage";
import { DocsPage } from "./pages/DocsPage";
import { ForgotPasswordPage } from "./pages/ForgotPasswordPage";
import { GameDetailPage } from "./pages/GameDetailPage";
import { GamesPage } from "./pages/GamesPage";
import { HomePage } from "./pages/HomePage";
import { InboxMessagePage } from "./pages/InboxMessagePage";
import { InboxPage } from "./pages/InboxPage";
import { LibraryPage } from "./pages/LibraryPage";
import { LoginPage } from "./pages/LoginPage";
import { PlayPage } from "./pages/PlayPage";
import { MySessionPage } from "./pages/MySessionPage";
import { NotFoundPage } from "./pages/NotFoundPage";
import { OrderPage } from "./pages/OrderPage";
import { OrdersPage } from "./pages/OrdersPage";
import { ProfilePage } from "./pages/ProfilePage";
import { WishlistPage } from "./pages/WishlistPage";
import { SubscriptionPage } from "./pages/SubscriptionPage";
import { RegisterPage } from "./pages/RegisterPage";
import { ResetPasswordPage } from "./pages/ResetPasswordPage";

/** Fica dentro do AuthProvider: limpa o cache de compras quando a sessão muda. */
function CommerceReset() {
  useResetCommerce();
  return null;
}

export function App() {
  return (
    <AuthProvider>
      <ToastProvider>
        <NotificationsProvider>
          <CommerceReset />
          <Routes>
            <Route element={<AppLayout />}>
              <Route index element={<HomePage />} />
              <Route path="jogos" element={<GamesPage />} />
              <Route path="jogos/:slug" element={<GameDetailPage />} />
              <Route path="assinatura" element={<SubscriptionPage />} />
              <Route path="docs" element={<DocsPage />} />
              <Route path="docs/:slug" element={<DocsPage />} />
              <Route path="login" element={<LoginPage />} />
              <Route path="cadastro" element={<RegisterPage />} />
              <Route path="confirmar" element={<ConfirmPage />} />
              <Route path="esqueci-senha" element={<ForgotPasswordPage />} />
              <Route path="redefinir-senha" element={<ResetPasswordPage />} />
              <Route path="inbox" element={<InboxPage />} />
              <Route path="inbox/:id" element={<InboxMessagePage />} />
              <Route
                path="carrinho"
                element={
                  <RequireAuth>
                    <CartPage />
                  </RequireAuth>
                }
              />
              <Route
                path="checkout"
                element={
                  <RequireAuth>
                    <CheckoutPage />
                  </RequireAuth>
                }
              />
              <Route
                path="pedidos"
                element={
                  <RequireAuth>
                    <OrdersPage />
                  </RequireAuth>
                }
              />
              <Route
                path="pedidos/:id"
                element={
                  <RequireAuth>
                    <OrderPage />
                  </RequireAuth>
                }
              />
              <Route
                path="biblioteca"
                element={
                  <RequireAuth>
                    <LibraryPage />
                  </RequireAuth>
                }
              />
              <Route
                path="jogar/:slug"
                element={
                  <RequireAuth>
                    <PlayPage />
                  </RequireAuth>
                }
              />
              <Route
                path="minha-sessao"
                element={
                  <RequireAuth>
                    <MySessionPage />
                  </RequireAuth>
                }
              />
              <Route
                path="perfil"
                element={
                  <RequireAuth>
                    <ProfilePage />
                  </RequireAuth>
                }
              />
              <Route
                path="lista-de-desejos"
                element={
                  <RequireAuth>
                    <WishlistPage />
                  </RequireAuth>
                }
              />
              <Route path="*" element={<NotFoundPage />} />
            </Route>
          </Routes>
        </NotificationsProvider>
      </ToastProvider>
    </AuthProvider>
  );
}
