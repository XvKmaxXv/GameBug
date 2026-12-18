import { useAuth } from "@/auth/AuthProvider";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { t } from "@/i18n/pt-BR";
import { fetchProfile, PROFILE_KEY } from "@/profile/api";
import { AvatarUpload } from "@/profile/AvatarUpload";
import { PlayerCard } from "@/profile/PlayerCard";
import { PreferenceToggles } from "@/profile/PreferenceToggles";
import { HistoryTable } from "@/profile/HistoryTable";
import { ProfileForm } from "@/profile/ProfileForm";

/** Perfil: dados, preferências, foto e o cartão do jogador. */
export function ProfilePage() {
  const { me } = useAuth();
  const {
    data: perfil,
    isError,
    isFetchedAfterMount,
  } = useQuery({ queryKey: PROFILE_KEY, queryFn: fetchProfile, staleTime: 0 });

  const [acaoFoto, setAcaoFoto] = useState(0);
  const [acaoPerfil, setAcaoPerfil] = useState(0);
  const sessao = me?.sessao.id ?? "";
  if (isError) return <p role="alert">{t.perfil.erroCarregar}</p>;
  // Só mostra o formulário com o perfil lido agora: ele guarda o valor inicial em estado local.
  if (!perfil || !isFetchedAfterMount) return <p>{t.perfil.carregando}</p>;

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-8">
      <h1 className="text-2xl font-bold text-white">{t.perfil.titulo}</h1>
      <div className="grid gap-8 md:grid-cols-[1fr_22rem]">
        <div className="flex flex-col gap-8">
          <ProfileForm
            key={sessao}
            perfil={perfil}
            limparAviso={acaoFoto}
            aoIniciar={() => setAcaoPerfil((n) => n + 1)}
          />
          <PreferenceToggles key={sessao} perfil={perfil} />
          <AvatarUpload perfil={perfil} aoIniciar={() => setAcaoFoto((n) => n + 1)} limparErro={acaoPerfil} />
        </div>
        <PlayerCard perfil={perfil} />
      </div>
      <HistoryTable />
    </div>
  );
}
