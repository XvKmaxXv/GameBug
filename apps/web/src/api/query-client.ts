import { MutationCache, QueryClient } from "@tanstack/react-query";
import { NetworkError } from "./client";

/** O QueryClient do site. */
export function criarQueryClient(): QueryClient {
  const client: QueryClient = new QueryClient({
    // Sem resposta, a ação pode ter sido gravada: relê tudo antes que a pessoa tente de novo.
    mutationCache: new MutationCache({
      onError: (erro) => {
        if (erro instanceof NetworkError) void client.invalidateQueries();
      },
    }),
    defaultOptions: {
      queries: { staleTime: 30_000, retry: 1, refetchOnWindowFocus: false },
    },
  });
  return client;
}
