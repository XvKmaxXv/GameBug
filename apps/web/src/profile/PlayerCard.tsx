import type { Profile } from "@gamebug/shared";
import { useEffect, useRef, useState } from "react";
import { formatDay } from "@/lib/dates";
import { avatarUrl, currentAvatarVersion, updateProfile, useAfterProfileChange } from "./api";
import { initials } from "./initials";
import { definePlayerCard } from "./player-card-element";

definePlayerCard();

declare module "react" {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace JSX {
    interface IntrinsicElements {
      "gb-cartao-jogador": React.DetailedHTMLProps<React.HTMLAttributes<HTMLElement>, HTMLElement> & {
        nome?: string;
        iniciais?: string;
        avatar?: string;
        "membro-desde"?: string;
        biblioteca?: string;
        "lista-desejos"?: string;
        pedidos?: string;
        "perfil-publico"?: string;
        estado?: string;
      };
    }
  }
}

/** Cartão do jogador: passa os dados por atributos e grava `perfil_publico` ao ouvir `gb-alterar`. */
export function PlayerCard({ perfil }: { readonly perfil: Profile }) {
  const ref = useRef<HTMLElement>(null);
  const afterChange = useAfterProfileChange();
  const [publico, setPublico] = useState(perfil.preferencias.perfil_publico);
  const [estado, setEstado] = useState<"" | "salvo" | "erro">("");
  const publicoRef = useRef(publico);
  publicoRef.current = publico;

  useEffect(() => setPublico(perfil.preferencias.perfil_publico), [perfil.preferencias.perfil_publico]);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ouvir = (e: Event) => {
      const novo = (e as CustomEvent<{ perfil_publico: boolean }>).detail.perfil_publico;
      const anterior = publicoRef.current;
      setPublico(novo);
      setEstado("");
      updateProfile({ preferencias: { perfil_publico: novo } }).then(
        () => {
          setEstado("salvo");
          // O servidor já gravou: se só reler o perfil falhar, o switch não volta.
          afterChange().catch(() => undefined);
        },
        () => {
          setPublico(anterior);
          setEstado("erro");
        },
      );
    };
    el.addEventListener("gb-alterar", ouvir);
    return () => el.removeEventListener("gb-alterar", ouvir);
  }, [afterChange]);

  return (
    <gb-cartao-jogador
      ref={ref}
      nome={perfil.nome_exibicao}
      iniciais={initials(perfil.nome_exibicao)}
      avatar={perfil.tem_avatar ? avatarUrl(currentAvatarVersion()) : ""}
      membro-desde={formatDay(perfil.membro_desde)}
      biblioteca={String(perfil.contagem.biblioteca)}
      lista-desejos={String(perfil.contagem.lista_desejos)}
      pedidos={String(perfil.contagem.pedidos)}
      perfil-publico={String(publico)}
      estado={estado}
    />
  );
}
