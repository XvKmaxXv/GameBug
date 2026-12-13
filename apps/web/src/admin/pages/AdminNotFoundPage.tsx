import { Link } from "react-router-dom";
import { t } from "@/i18n/pt-BR";

export function AdminNotFoundPage() {
  return (
    <div className="flex flex-col gap-4">
      <p className="text-slate-300">{t.admin.naoEncontrada}</p>
      <Link to="/admin/sessoes" className="text-violet-300 hover:underline">
        {t.admin.irParaSessoes}
      </Link>
    </div>
  );
}
