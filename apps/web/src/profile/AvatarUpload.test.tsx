import type { Profile } from "@gamebug/shared";
import { useQuery } from "@tanstack/react-query";
import { cleanup, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, test, vi } from "vitest";
import { logado, renderComAuth } from "@/catalog/test-utils";
import { mockApi, problem } from "@/test/api";
import { fetchProfile, PROFILE_KEY } from "./api";
import { AvatarUpload } from "./AvatarUpload";

const perfil = (over: Partial<Profile> = {}): Profile => ({
  usuario: "qa_user",
  email: null,
  nome_exibicao: "qa_user",
  bio: "",
  tem_avatar: false,
  membro_desde: "2026-01-10T12:00:00.000Z",
  preferencias: { ofertas_email: false, avisos: true, esconder_18: false, perfil_publico: false },
  contagem: { biblioteca: 0, lista_desejos: 0, pedidos: 0 },
  ...over,
});

const arquivo = () => new File([new Uint8Array([1, 2, 3])], "foto.png", { type: "image/png" });

beforeEach(() => {
  URL.createObjectURL = vi.fn(() => "blob:previa");
  URL.revokeObjectURL = vi.fn();
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("AvatarUpload", () => {
  test("o input tem rótulo e aceita só PNG, JPEG e WebP", () => {
    mockApi({});
    renderComAuth(<AvatarUpload perfil={perfil()} />, logado);
    const input = screen.getByLabelText("Enviar foto");
    expect(input).toHaveAttribute("type", "file");
    expect(input).toHaveAttribute("accept", "image/png,image/jpeg,image/webp");
  });

  test("escolher o arquivo mostra a prévia e Enviando..., e envia FormData com arquivo", async () => {
    let soltar: (r: Response) => void = () => undefined;
    const fetchMock = vi.fn(
      () =>
        new Promise<Response>((resolve) => {
          soltar = resolve;
        }),
    );
    vi.stubGlobal("fetch", fetchMock);
    renderComAuth(<AvatarUpload perfil={perfil()} />, logado);
    await userEvent.upload(screen.getByLabelText("Enviar foto"), arquivo());
    expect(await screen.findByText("Enviando...")).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "Prévia da foto" })).toHaveAttribute("src", "blob:previa");
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("/api/profile/avatar");
    expect(init.method).toBe("POST");
    const form = init.body as FormData;
    expect((form.get("arquivo") as File).name).toBe("foto.png");
    expect(new Headers(init.headers).has("Content-Type")).toBe(false);
    soltar(new Response(JSON.stringify(perfil({ tem_avatar: true })), { status: 200 }));
    await waitFor(() => expect(screen.queryByText("Enviando...")).toBeNull());
  });

  test.each([
    "A imagem deve ter no máximo 1 MB.",
    "Envie uma imagem PNG, JPEG ou WebP.",
    "Escolha uma imagem.",
  ])("422 mostra a mensagem de errors[arquivo]: %s", async (mensagem) => {
    mockApi({
      "POST /profile/avatar": problem(422, "Os dados enviados são inválidos.", [
        { campo: "arquivo", mensagem },
      ]),
    });
    renderComAuth(<AvatarUpload perfil={perfil()} />, logado);
    await userEvent.upload(screen.getByLabelText("Enviar foto"), arquivo());
    const alerta = await screen.findByRole("alert");
    expect(alerta).toHaveTextContent(mensagem);
    expect(alerta).not.toHaveTextContent("Os dados enviados são inválidos.");
  });

  test("413 mostra a mensagem do detail", async () => {
    mockApi({ "POST /profile/avatar": problem(413, "O arquivo passa do limite de envio (10 MB).") });
    renderComAuth(<AvatarUpload perfil={perfil()} />, logado);
    await userEvent.upload(screen.getByLabelText("Enviar foto"), arquivo());
    expect(await screen.findByRole("alert")).toHaveTextContent("O arquivo passa do limite de envio (10 MB).");
  });

  test("413 sem detail (resposta do proxy) mostra a mensagem do limite de 10 MB", async () => {
    mockApi({
      "POST /profile/avatar": {
        status: 413,
        body: { type: "about:blank", title: "Erro", status: 413, detail: "" },
      },
    });
    renderComAuth(<AvatarUpload perfil={perfil()} />, logado);
    await userEvent.upload(screen.getByLabelText("Enviar foto"), arquivo());
    expect(await screen.findByRole("alert")).toHaveTextContent("O arquivo passa do limite de envio (10 MB).");
  });

  test("não valida o arquivo no navegador: um .txt também vai ao servidor", async () => {
    const fetchMock = mockApi({
      "POST /profile/avatar": problem(422, "Os dados enviados são inválidos.", [
        { campo: "arquivo", mensagem: "Envie uma imagem PNG, JPEG ou WebP." },
      ]),
    });
    renderComAuth(<AvatarUpload perfil={perfil()} />, logado);
    const txt = new File(["oi"], "a.txt", { type: "text/plain" });
    await userEvent.upload(screen.getByLabelText("Enviar foto"), txt, { applyAccept: false });
    expect(await screen.findByRole("alert")).toHaveTextContent("Envie uma imagem PNG, JPEG ou WebP.");
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  test("Remover foto envia DELETE e as iniciais voltam", async () => {
    let tem = true;
    const fetchMock = mockApi({
      "DELETE /profile/avatar": () => {
        tem = false;
        return { status: 204 };
      },
      "GET /profile": () => ({ status: 200, body: perfil({ tem_avatar: tem }) }),
    });
    renderComAuth(<ConPerfil />, logado);
    expect(await screen.findByRole("img", { name: "Foto de perfil" })).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: "Remover foto" }));
    await waitFor(() => expect(screen.queryByRole("img", { name: "Foto de perfil" })).toBeNull());
    expect(screen.getByText("Q")).toBeInTheDocument();
    expect(fetchMock.mock.calls.some(([, i]) => i?.method === "DELETE")).toBe(true);
  });
});

function ConPerfil() {
  const { data } = useQuery({ queryKey: PROFILE_KEY, queryFn: fetchProfile });
  return data ? <AvatarUpload perfil={data} /> : null;
}
