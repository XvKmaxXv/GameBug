import { AREAS } from "../areas/areas";

/** Consultas prontas da tela "Banco" do admin (um teste roda cada uma no banco de teste). */
export const SCHEMA_EXAMPLES: readonly { titulo: string; sql: string }[] = [
  {
    titulo: "Bugs ativos das sessões de uma seed",
    sql: "SELECT id, username, started_at, active_bugs FROM test_sessions WHERE seed = 'cat-0005' ORDER BY started_at DESC;",
  },
  {
    titulo: "Áreas exercitadas por sessão",
    sql: "SELECT session_id, area, real_at FROM session_events WHERE kind = 'area' ORDER BY session_id, real_at;",
  },
  {
    titulo: "Áreas que nenhuma sessão de um usuário exercitou",
    sql:
      `SELECT a.area FROM unnest(ARRAY[${AREAS.map((a) => `'${a}'`).join(", ")}]) AS a(area) ` +
      "WHERE NOT EXISTS (SELECT 1 FROM session_events e JOIN test_sessions s ON s.id = e.session_id " +
      "WHERE s.username = 'chaos_user' AND e.kind = 'area' AND e.area = a.area) ORDER BY a.area;",
  },
];
