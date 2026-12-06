import type { PreferenceKey, Profile } from "@gamebug/shared";
import { useState } from "react";
import { Switch } from "@/components/Switch";
import { t } from "@/i18n/pt-BR";
import { updateProfile, useAfterProfileChange } from "./api";

type Chave = Exclude<PreferenceKey, "perfil_publico">;

const LINHAS: readonly { chave: Chave; rotulo: string }[] = [
  { chave: "ofertas_email", rotulo: t.perfil.prefOfertas },
  { chave: "avisos", rotulo: t.perfil.prefAvisos },
  { chave: "esconder_18", rotulo: t.perfil.prefEsconder18 },
];

/** Preferências: cada toggle grava na hora; se falhar, volta ao estado anterior e avisa. */
export function PreferenceToggles({ perfil }: { readonly perfil: Profile }) {
  const afterChange = useAfterProfileChange();
  const [valores, setValores] = useState(perfil.preferencias);
  const [erro, setErro] = useState(false);

  const alternar = async (chave: Chave, novo: boolean) => {
    const anterior = valores[chave];
    setErro(false);
    setValores((v) => ({ ...v, [chave]: novo }));
    try {
      await updateProfile({ preferencias: { [chave]: novo } });
      await afterChange();
    } catch {
      setValores((v) => ({ ...v, [chave]: anterior }));
      setErro(true);
    }
  };

  return (
    <section aria-labelledby="perfil-preferencias" className="flex flex-col gap-3">
      <h2 id="perfil-preferencias" className="text-lg font-semibold text-white">
        {t.perfil.preferencias}
      </h2>
      {LINHAS.map(({ chave, rotulo }) => (
        <Switch
          key={chave}
          rotulo={rotulo}
          ligado={valores[chave]}
          onAlternar={(v) => void alternar(chave, v)}
        />
      ))}
      {erro && (
        <p role="alert" className="text-sm text-red-300">
          {t.perfil.erroPreferencia}
        </p>
      )}
    </section>
  );
}
