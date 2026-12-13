import { MutationCache, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { NetworkError } from "./api/client";
import { App } from "./App";
import "./index.css";

const queryClient: QueryClient = new QueryClient({
  // Sem resposta, a ação pode ter sido gravada: relê tudo antes que a pessoa tente de novo.
  mutationCache: new MutationCache({
    onError: (erro) => {
      if (erro instanceof NetworkError) void queryClient.invalidateQueries();
    },
  }),
  defaultOptions: {
    queries: { staleTime: 30_000, retry: 1, refetchOnWindowFocus: false },
  },
});

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
        <App />
      </BrowserRouter>
    </QueryClientProvider>
  </StrictMode>,
);
