import { Estrelas, Nuvem, Olhos, Pinheiro, sorteio, type Tema, type Variante } from "./base";

// ---------------------------------------------------------------- Rally das Dunas

const DUNAS: Record<Variante, readonly [string, string, string]> = {
  0: ["#e8a75a", "#d98b3a", "#c2702b"],
  1: ["#eab676", "#dc9650", "#c77a36"],
  2: ["#e39b4c", "#d2843a", "#b86628"],
  3: ["#8a4b3c", "#6e3a35", "#4c2a2e"],
};

const rallyDasDunas: Tema = {
  ceu: [
    ["#f97316", "#fde68a"],
    ["#fb923c", "#fef3c7"],
    ["#ea580c", "#fcd34d"],
    ["#4c1d95", "#f97316"],
  ],
  cenario: (v) => {
    const [longe, meio, perto] = DUNAS[v];
    return (
      <>
        <circle
          cx={v === 1 ? 80 : 225}
          cy={v === 3 ? 245 : 125}
          r={v === 2 ? 70 : 46}
          fill="#fff7d6"
          opacity={0.85}
        />
        <path d="M0 270 Q60 235 130 262 T300 250 V400 H0 Z" fill={longe} />
        <path d="M0 300 Q90 268 170 296 T300 288 V400 H0 Z" fill={meio} />
        <path d="M0 335 Q120 312 300 338 V400 H0 Z" fill={perto} />
        {v === 1 && (
          <path
            d="M0 372 Q90 352 205 322"
            stroke="#8a4b22"
            strokeWidth="3"
            strokeDasharray="6 5"
            fill="none"
            opacity="0.6"
          />
        )}
      </>
    );
  },
  heroi: (
    <g>
      <g fill="#fcd9a0" opacity="0.75">
        <circle cx="-118" cy="-22" r="20" />
        <circle cx="-146" cy="-34" r="16" />
        <circle cx="-170" cy="-20" r="13" />
        <circle cx="-136" cy="-10" r="14" />
      </g>
      <path d="M-95 -28 L-90 -60 L-40 -66 L-15 -96 L45 -96 L72 -66 L102 -58 L106 -28 Z" fill="#dc2626" />
      <path d="M-8 -88 L40 -88 L58 -67 L-30 -67 Z" fill="#bae6fd" />
      <line x1="16" y1="-88" x2="12" y2="-67" stroke="#dc2626" strokeWidth="4" />
      <rect x="-95" y="-50" width="201" height="8" fill="#ffffff" opacity="0.9" />
      <rect x="-10" y="-103" width="44" height="7" rx="2" fill="#1f2937" />
      <circle cx="-2" cy="-106" r="4" fill="#fde047" />
      <circle cx="12" cy="-106" r="4" fill="#fde047" />
      <circle cx="26" cy="-106" r="4" fill="#fde047" />
      <circle cx="104" cy="-46" r="5" fill="#fef9c3" />
      <circle cx="-30" cy="-36" r="13" fill="#ffffff" />
      <text x="-30" y="-31" fontSize="13" fontWeight="800" textAnchor="middle" fill="#111827">
        07
      </text>
      <circle cx="-55" cy="-20" r="22" fill="#111827" />
      <circle cx="-55" cy="-20" r="9" fill="#9ca3af" />
      <circle cx="62" cy="-20" r="22" fill="#111827" />
      <circle cx="62" cy="-20" r="9" fill="#9ca3af" />
    </g>
  ),
  pose: { 3: "translate(150 345) scale(0.9)" },
};

// ---------------------------------------------------------------- Arena de Gelo

const TORCIDA = ["#f87171", "#60a5fa", "#fbbf24", "#e5e7eb", "#34d399", "#a78bfa"];

function Taco({ espelho }: { espelho?: boolean }) {
  return (
    <g transform={`${espelho ? "scale(-1 1) " : ""}rotate(-24)`}>
      <rect x="-6" y="-200" width="12" height="182" rx="3" fill="#b45309" />
      <rect x="-7" y="-200" width="14" height="40" rx="3" fill="#111827" />
      <path d="M-6 -20 L-6 0 L46 0 Q56 -5 46 -14 L8 -20 Z" fill="#111827" />
      <rect x="-6" y="-112" width="12" height="6" fill="#fef3c7" />
    </g>
  );
}

const arenaDeGelo: Tema = {
  ceu: [
    ["#020617", "#1e3a8a"],
    ["#0f172a", "#1d4ed8"],
    ["#020617", "#312e81"],
    ["#1e1b4b", "#0e7490"],
  ],
  cenario: (v) => {
    const r = sorteio(42 + v);
    return (
      <>
        <g fill="#e0f2fe" opacity="0.12">
          <polygon points="40,0 70,0 150,250 60,250" />
          <polygon points="230,0 260,0 240,250 150,250" />
        </g>
        <rect y="125" width="300" height="110" fill="#0b1120" />
        {Array.from({ length: 6 }, (_, linha) =>
          Array.from({ length: 25 }, (_, col) => (
            <circle
              key={`${linha}-${col}`}
              cx={6 + col * 12 + (linha % 2) * 6}
              cy={138 + linha * 16}
              r="4.5"
              fill={TORCIDA[Math.floor(r() * TORCIDA.length)]}
              opacity={0.55 + r() * 0.35}
            />
          )),
        )}
        <rect y="232" width="300" height="20" fill="#f8fafc" />
        <rect y="238" width="300" height="5" fill="#dc2626" />
        <rect y="252" width="300" height="148" fill="#e0f2fe" />
        <rect y="300" width="300" height="6" fill="#2563eb" opacity="0.8" />
        <ellipse cx="150" cy="345" rx="70" ry="18" fill="none" stroke="#dc2626" strokeWidth="4" />
        <circle cx="150" cy="345" r="4" fill="#dc2626" />
        <g stroke="#ffffff" strokeWidth="2" opacity="0.7">
          <line x1="20" y1="380" x2="70" y2="360" />
          <line x1="230" y1="270" x2="290" y2="262" />
        </g>
      </>
    );
  },
  heroi: (
    <g>
      <Taco />
      <Taco espelho />
      <ellipse cx="0" cy="10" rx="24" ry="9" fill="#111827" />
      <ellipse cx="0" cy="6" rx="24" ry="8" fill="#374151" />
    </g>
  ),
  pose: { 0: "translate(150 360)", 1: "translate(150 335) scale(0.45)", 3: "translate(150 365) scale(0.95)" },
};

// ---------------------------------------------------------------- Noite sem Lua

const noiteSemLua: Tema = {
  ceu: [
    ["#020617", "#1e1b4b"],
    ["#000000", "#172554"],
    ["#020617", "#312e81"],
    ["#0a0a0a", "#3f1d38"],
  ],
  cenario: (v) => {
    const r = sorteio(7 + v);
    return (
      <>
        <Estrelas n={55} semente={11 + v} ate={200} />
        <circle cx="222" cy="88" r="44" fill="none" stroke="#94a3b8" strokeWidth="6" opacity="0.12" />
        <circle cx="222" cy="88" r="34" fill="#020617" stroke="#64748b" strokeWidth="2" opacity="0.9" />
        {Array.from({ length: 9 }, (_, i) => (
          <Pinheiro key={i} x={i * 38 + r() * 14} base={300} h={90 + r() * 60} cor="#0b1120" />
        ))}
        <ellipse cx="150" cy="300" rx="220" ry="26" fill="#94a3b8" opacity="0.1" />
        {Array.from({ length: 7 }, (_, i) => (
          <Pinheiro key={`p${i}`} x={i * 50 + r() * 20} base={345} h={110 + r() * 70} cor="#030712" />
        ))}
        <Olhos x={62} y={292} s={0.8} />
        {v !== 2 && <Olhos x={262} y={282} s={0.7} />}
        <rect y="340" width="300" height="60" fill="#020617" />
      </>
    );
  },
  heroi: (
    <g>
      <ellipse cx="0" cy="2" rx="62" ry="10" fill="#000000" />
      <path d="M-28 0 C-20 -60 -32 -110 -10 -172 L8 -172 C-2 -110 16 -60 24 0 Z" fill="#000000" />
      <g stroke="#000000" fill="none" strokeLinecap="round">
        <path d="M-8 -150 C-40 -172 -62 -190 -92 -184" strokeWidth="8" />
        <path d="M0 -166 C20 -196 42 -206 72 -216" strokeWidth="8" />
        <path d="M-14 -100 C-46 -110 -72 -104 -96 -122" strokeWidth="7" />
        <path d="M10 -122 C40 -126 62 -142 88 -136" strokeWidth="7" />
        <path
          d="M-60 -182 L-70 -205 M40 -205 L36 -232 M-70 -108 L-82 -90 M60 -136 L70 -158"
          strokeWidth="3"
        />
      </g>
      <ellipse cx="0" cy="-88" rx="13" ry="17" fill="#111827" />
      <Olhos x={0} y={-90} />
    </g>
  ),
  pose: {
    0: "translate(130 345)",
    1: "translate(215 342) scale(0.5)",
    3: "translate(110 345) scale(-0.9 0.9)",
  },
};

// ---------------------------------------------------------------- O Último Farol

/** Torre listrada: meia-largura vai de 30 (base) a 20 (topo, a 170 de altura). */
function Torre() {
  const faixa = (i: number) => {
    const y0 = -i * 34;
    const y1 = y0 - 34;
    const m = (y: number) => 30 + (y / 170) * 10;
    return `${-m(y0)},${y0} ${m(y0)},${y0} ${m(y1)},${y1} ${-m(y1)},${y1}`;
  };
  return (
    <g>
      {[0, 1, 2, 3, 4].map((i) => (
        <polygon key={i} points={faixa(i)} fill={i % 2 ? "#f8fafc" : "#dc2626"} />
      ))}
    </g>
  );
}

const ultimoFarol: Tema = {
  ceu: [
    ["#0f172a", "#475569"],
    ["#111827", "#374151"],
    ["#0b1120", "#334155"],
    ["#1e1b4b", "#f59e0b"],
  ],
  cenario: (v) => {
    const r = sorteio(99 + v);
    const tempestade = v !== 3;
    return (
      <>
        <Nuvem x={70} y={60} s={1.4} cor={tempestade ? "#1f2937" : "#7c2d12"} op={0.9} />
        <Nuvem x={230} y={40} s={1.1} cor={tempestade ? "#111827" : "#9a3412"} op={0.8} />
        {tempestade && (
          <polyline
            points="88,70 70,125 96,125 74,190"
            stroke="#fde047"
            strokeWidth="3.5"
            fill="none"
            strokeLinejoin="round"
          />
        )}
        {tempestade && (
          <g stroke="#cbd5e1" strokeWidth="1.5" opacity="0.28">
            {Array.from({ length: 34 }, (_, i) => {
              const x = r() * 320;
              const y = r() * 300;
              return <line key={i} x1={x} y1={y} x2={x - 10} y2={y + 26} />;
            })}
          </g>
        )}
        <path d="M0 292 Q40 282 80 292 T160 292 T240 292 T320 292 V400 H0 Z" fill="#1e3a5f" />
        <g stroke="#e2e8f0" strokeWidth="2" fill="none" opacity="0.5">
          <path d="M20 300 q10 -6 20 0" />
          <path d="M210 308 q10 -6 20 0" />
          <path d="M120 318 q10 -6 20 0" />
        </g>
      </>
    );
  },
  heroi: (
    <g>
      <polygon points="0,-190 -280,-238 -280,-142" fill="#fde68a" opacity="0.3" />
      <polygon points="0,-190 280,-226 280,-160" fill="#fde68a" opacity="0.18" />
      <path d="M-75 20 Q-70 -10 -40 -14 L40 -16 Q78 -8 82 20 Z" fill="#334155" />
      <path d="M-40 -14 L40 -16 Q50 -6 30 0 L-30 2 Z" fill="#475569" />
      <Torre />
      <rect x="-31" y="-174" width="62" height="5" fill="#111827" />
      <rect x="-22" y="-200" width="44" height="26" fill="#fde047" />
      <line x1="-8" y1="-200" x2="-8" y2="-174" stroke="#111827" strokeWidth="2" />
      <line x1="8" y1="-200" x2="8" y2="-174" stroke="#111827" strokeWidth="2" />
      <polygon points="-30,-200 30,-200 0,-226" fill="#111827" />
      <rect x="-6" y="-80" width="12" height="18" rx="6" fill="#1f2937" />
    </g>
  ),
  frente: () => <path d="M0 345 Q50 332 100 345 T200 345 T300 345 V400 H0 Z" fill="#172554" opacity="0.92" />,
  pose: { 0: "translate(150 330)", 1: "translate(225 306) scale(0.5)", 2: "translate(150 345) scale(1.45)" },
};

// ---------------------------------------------------------------- Tênis Galáctico

function Raquete() {
  const cordas = [-30, -20, -10, 0, 10, 20, 30];
  return (
    <g transform="rotate(-18)">
      <rect x="-7" y="-72" width="14" height="72" rx="4" fill="#7c3aed" />
      <rect x="-8" y="-32" width="16" height="32" rx="4" fill="#111827" />
      <path d="M-7 -72 L-30 -102 M7 -72 L30 -102" stroke="#e5e7eb" strokeWidth="6" strokeLinecap="round" />
      <ellipse cx="0" cy="-152" rx="42" ry="55" fill="#ffffff" fillOpacity="0.06" />
      <g stroke="#e5e7eb" strokeWidth="1.5" opacity="0.8">
        {cordas.map((x) => {
          const h = 55 * Math.sqrt(1 - (x / 42) ** 2);
          return <line key={`v${x}`} x1={x} y1={-152 - h} x2={x} y2={-152 + h} />;
        })}
        {[-40, -26, -13, 0, 13, 26, 40].map((y) => {
          const w = 42 * Math.sqrt(1 - (y / 55) ** 2);
          return <line key={`h${y}`} x1={-w} y1={-152 + y} x2={w} y2={-152 + y} />;
        })}
      </g>
      <ellipse cx="0" cy="-152" rx="42" ry="55" fill="none" stroke="#e5e7eb" strokeWidth="8" />
    </g>
  );
}

const tenisGalactico: Tema = {
  ceu: [
    ["#0b1026", "#4c1d95"],
    ["#020617", "#1e1b4b"],
    ["#1e1b4b", "#7e22ce"],
    ["#030712", "#0f766e"],
  ],
  cenario: (v) => (
    <>
      <Estrelas n={90} semente={5 + v} ate={260} />
      <g transform={`translate(${v === 1 ? 70 : 232} ${v === 2 ? 70 : 92})`}>
        <circle r="28" fill="#f472b6" />
        <ellipse rx="50" ry="10" fill="none" stroke="#fbcfe8" strokeWidth="4" transform="rotate(-20)" />
      </g>
      <circle cx={v === 1 ? 250 : 58} cy="150" r="12" fill="#38bdf8" />
      <circle cx="200" cy="200" r="5" fill="#fde68a" />
      <polygon points="60,250 240,250 300,400 0,400" fill="#1d4ed8" opacity="0.95" />
      <g stroke="#ffffff" strokeWidth="3" fill="none" opacity="0.9">
        <polygon points="60,250 240,250 300,400 0,400" />
        <line x1="150" y1="250" x2="150" y2="400" />
        <line x1="44" y1="290" x2="256" y2="290" />
      </g>
      <rect x="30" y="302" width="240" height="16" fill="#ffffff" opacity="0.15" />
      <line x1="30" y1="302" x2="270" y2="302" stroke="#ffffff" strokeWidth="3" />
      <g stroke="#ffffff" strokeWidth="1" opacity="0.5">
        {Array.from({ length: 24 }, (_, i) => (
          <line key={i} x1={30 + i * 10} y1="302" x2={30 + i * 10} y2="318" />
        ))}
      </g>
    </>
  ),
  heroi: (
    <g>
      <g fill="#d9f99d">
        <circle cx="52" cy="-196" r="7" opacity="0.2" />
        <circle cx="62" cy="-204" r="10" opacity="0.35" />
      </g>
      <Raquete />
      <circle cx="78" cy="-216" r="16" fill="#d9f99d" />
      <path
        d="M64 -224 Q78 -214 92 -224 M64 -208 Q78 -218 92 -208"
        stroke="#ffffff"
        strokeWidth="2"
        fill="none"
      />
    </g>
  ),
  pose: { 0: "translate(140 350)", 1: "translate(200 330) scale(0.5)" },
};

// ---------------------------------------------------------------- Cavaleiros da Aurora

const cavaleirosDaAurora: Tema = {
  ceu: [
    ["#1e3a8a", "#fb923c"],
    ["#312e81", "#f9a8d4"],
    ["#1e40af", "#fdba74"],
    ["#020617", "#1e1b4b"],
  ],
  cenario: (v) => (
    <>
      {v === 3 ? (
        <>
          <Estrelas n={60} semente={23} ate={220} />
          <path
            d="M-10 120 Q80 60 160 110 T320 80"
            stroke="#4ade80"
            strokeWidth="26"
            fill="none"
            opacity="0.3"
          />
          <path
            d="M-10 160 Q90 100 170 150 T320 120"
            stroke="#22d3ee"
            strokeWidth="16"
            fill="none"
            opacity="0.25"
          />
        </>
      ) : (
        <circle cx={v === 1 ? 90 : 150} cy="252" r="62" fill="#fde68a" opacity="0.9" />
      )}
      <path
        d="M0 262 L50 202 L90 242 L140 182 L200 246 L250 206 L300 250 V400 H0 Z"
        fill="#4c1d95"
        opacity="0.85"
      />
      <g fill="#312e81" transform={`translate(${v === 1 ? 60 : 220} 0)`}>
        <rect x="-26" y="222" width="52" height="40" />
        <rect x="-36" y="204" width="14" height="58" />
        <rect x="22" y="204" width="14" height="58" />
        <polygon points="-36,204 -29,190 -22,204" />
        <polygon points="22,204 29,190 36,204" />
        <rect x="-8" y="196" width="16" height="30" />
        <polygon points="-8,196 0,180 8,196" />
      </g>
      <path d="M0 320 Q150 288 300 320 V400 H0 Z" fill="#166534" />
      <path d="M0 355 Q150 335 300 358 V400 H0 Z" fill="#14532d" />
    </>
  ),
  heroi: (
    <g>
      <polygon points="-6,0 6,0 6,-150 -6,-150" fill="#e5e7eb" />
      <line x1="0" y1="-4" x2="0" y2="-146" stroke="#94a3b8" strokeWidth="2" />
      <rect x="-30" y="-158" width="60" height="9" rx="3" fill="#fbbf24" />
      <rect x="-5" y="-190" width="10" height="32" rx="2" fill="#78350f" />
      <circle cx="0" cy="-196" r="8" fill="#fbbf24" />
      <line x1="62" y1="4" x2="62" y2="-206" stroke="#78350f" strokeWidth="5" />
      <path d="M64 -204 L126 -194 L110 -174 L126 -154 L64 -164 Z" fill="#dc2626" />
      <circle cx="90" cy="-182" r="7" fill="#fbbf24" />
      <path
        d="M-88 -112 H2 V-62 Q2 -16 -43 6 Q-88 -16 -88 -62 Z"
        fill="#1d4ed8"
        stroke="#fbbf24"
        strokeWidth="5"
      />
      <g stroke="#fbbf24" strokeWidth="4" strokeLinecap="round">
        {[0, 45, 90, 135, 180, 225, 270, 315].map((a) => (
          <line key={a} x1="0" y1="-18" x2="0" y2="-26" transform={`translate(-43 -62) rotate(${a})`} />
        ))}
      </g>
      <circle cx="-43" cy="-62" r="12" fill="#fbbf24" />
    </g>
  ),
  pose: { 0: "translate(160 340)", 1: "translate(215 330) scale(0.5)" },
};

export const TEMAS_1: Readonly<Record<string, Tema>> = {
  "rally-das-dunas": rallyDasDunas,
  "arena-de-gelo": arenaDeGelo,
  "noite-sem-lua": noiteSemLua,
  "ultimo-farol": ultimoFarol,
  "tenis-galactico": tenisGalactico,
  "cavaleiros-da-aurora": cavaleirosDaAurora,
};
