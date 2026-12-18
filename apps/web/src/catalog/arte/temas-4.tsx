import { Estrelas, Nuvem, sorteio, type Tema } from "./base";

// ---------------------------------------------------------------- Eco do Oceano

const ecoDoOceano: Tema = {
  ceu: [
    ["#0891b2", "#1e3a8a"],
    ["#06b6d4", "#1e40af"],
    ["#0e7490", "#172554"],
    ["#7c3aed", "#0c4a6e"],
  ],
  cenario: (v) => {
    const r = sorteio(1200 + v);
    return (
      <>
        <rect width="300" height="24" fill="#a5f3fc" opacity="0.4" />
        <g fill="#ffffff" opacity="0.12">
          {[50, 140, 230].map((x) => (
            <polygon key={x} points={`${x - 12},0 ${x + 12},0 ${x + 40},260 ${x - 30},260`} />
          ))}
        </g>
        <g fill="#e0f2fe" opacity="0.6">
          {Array.from({ length: 12 }, (_, i) => (
            <circle key={i} cx={r() * 300} cy={40 + r() * 300} r={2 + r() * 3} fill="none" stroke="#e0f2fe" />
          ))}
        </g>
        <path d="M0 340 Q60 320 120 340 T240 336 T300 340 V400 H0 Z" fill="#fcd34d" opacity="0.7" />
        <g>
          <path
            d="M30 340 q-10 -30 4 -60 q10 20 -4 60 M50 340 q14 -24 4 -50"
            stroke="#f472b6"
            strokeWidth="6"
            fill="none"
            strokeLinecap="round"
          />
          <path
            d="M260 340 q-8 -26 6 -50 M278 340 q10 -20 0 -40"
            stroke="#fb923c"
            strokeWidth="6"
            fill="none"
            strokeLinecap="round"
          />
          <path d="M210 340 q-4 -40 6 -70" stroke="#22c55e" strokeWidth="4" fill="none" />
        </g>
        <g fill="#fb923c">
          <path d="M80 120 l12 -6 l0 12 Z" />
          <ellipse cx="72" cy="120" rx="10" ry="6" />
          <path d="M240 220 l10 -5 l0 10 Z" fill="#fde047" />
          <ellipse cx="233" cy="220" rx="8" ry="5" fill="#fde047" />
        </g>
      </>
    );
  },
  heroi: (
    <g>
      {[0, 1, 2].map((i) => (
        <path
          key={i}
          d={`M${84 + i * 18} ${-120 - i * 22} Q${110 + i * 26} -90 ${84 + i * 18} ${-60 + i * 22}`}
          stroke="#e0f2fe"
          strokeWidth="3"
          fill="none"
          opacity={0.8 - i * 0.22}
          strokeLinecap="round"
        />
      ))}
      <path d="M-110 -80 Q-130 -110 -150 -100 Q-130 -90 -138 -70 Q-120 -80 -110 -80 Z" fill="#60a5fa" />
      <path
        d="M-110 -80 Q-60 -140 20 -126 Q80 -116 80 -86 Q80 -56 20 -50 Q-60 -44 -110 -80 Z"
        fill="#60a5fa"
      />
      <path d="M-80 -66 Q-10 -40 60 -66 Q40 -50 20 -50 Q-40 -44 -80 -66 Z" fill="#dbeafe" />
      <path d="M-20 -60 Q-10 -36 -30 -30 Q-24 -44 -34 -58 Z" fill="#3b82f6" />
      <circle cx="44" cy="-92" r="5" fill="#0f172a" />
      <circle cx="46" cy="-94" r="1.5" fill="#ffffff" />
      <path d="M58 -74 Q66 -70 72 -76" stroke="#1e3a8a" strokeWidth="2" fill="none" />
    </g>
  ),
  pose: { 0: "translate(150 260)", 1: "translate(200 240) scale(0.5)", 2: "translate(150 270) scale(1.45)" },
};

// ---------------------------------------------------------------- Cesta Relâmpago

const cestaRelampago: Tema = {
  ceu: [
    ["#7c2d12", "#fb923c"],
    ["#9a3412", "#fdba74"],
    ["#431407", "#f97316"],
    ["#1e1b4b", "#a855f7"],
  ],
  cenario: (v) => (
    <>
      {v === 3 && <Estrelas n={30} semente={131} ate={160} />}
      <g fill="#292524" opacity="0.5">
        <rect x="0" y="150" width="70" height="140" />
        <rect x="230" y="120" width="70" height="170" />
      </g>
      <g stroke="#a8a29e" strokeWidth="1.5" opacity="0.5">
        {Array.from({ length: 14 }, (_, i) => (
          <line key={i} x1={i * 22} y1="170" x2={i * 22 + 40} y2="290" />
        ))}
      </g>
      <rect y="288" width="300" height="112" fill="#ea580c" />
      <path d="M0 330 H300 M150 288 V400" stroke="#fff7ed" strokeWidth="3" opacity="0.7" />
      <ellipse cx="150" cy="360" rx="60" ry="18" fill="none" stroke="#fff7ed" strokeWidth="3" opacity="0.7" />
      <g transform="translate(250 40)">
        <path d="M0 0 L-16 34 H-2 L-12 64 L18 24 H4 L14 0 Z" fill="#fde047" />
      </g>
      <g transform="translate(270 288)">
        <rect x="-4" y="-150" width="8" height="150" fill="#1c1917" />
        <rect x="-50" y="-180" width="60" height="40" fill="#f8fafc" stroke="#1c1917" strokeWidth="3" />
        <rect x="-30" y="-166" width="20" height="16" fill="none" stroke="#ef4444" strokeWidth="2" />
        <ellipse cx="-40" cy="-142" rx="16" ry="4" fill="none" stroke="#ef4444" strokeWidth="3" />
        <path d="M-56 -142 L-50 -120 H-30 L-24 -142" stroke="#ffffff" strokeWidth="1.5" fill="none" />
      </g>
    </>
  ),
  heroi: (
    <g>
      <g stroke="#fde047" strokeWidth="3" fill="none" opacity="0.8" strokeLinecap="round">
        <path d="M-80 -40 q-20 -20 -10 -50" />
        <path d="M-60 -20 q-30 -10 -40 -40" />
      </g>
      <circle cx="0" cy="-60" r="54" fill="#ea580c" />
      <g stroke="#1c1917" strokeWidth="4" fill="none">
        <path d="M-54 -60 H54" />
        <path d="M0 -114 V-6" />
        <path d="M-38 -98 Q-16 -60 -38 -22" />
        <path d="M38 -98 Q16 -60 38 -22" />
      </g>
      <path
        d="M-30 -96 Q-20 -104 -6 -106"
        stroke="#fdba74"
        strokeWidth="6"
        fill="none"
        strokeLinecap="round"
      />
      <path d="M50 -150 L34 -116 H48 L38 -86 L68 -126 H54 L64 -150 Z" fill="#fde047" />
    </g>
  ),
  pose: { 0: "translate(120 290)", 1: "translate(150 250) scale(0.5)", 2: "translate(120 300) scale(1.5)" },
};

// ---------------------------------------------------------------- Máscara de Cinzas

const mascaraDeCinzas: Tema = {
  ceu: [
    ["#0c0a09", "#7f1d1d"],
    ["#1c1917", "#9a3412"],
    ["#000000", "#450a0a"],
    ["#0c0a09", "#c2410c"],
  ],
  cenario: (v) => {
    const r = sorteio(1300 + v);
    return (
      <>
        <g transform="translate(150 300)">
          <rect x="-130" y="-120" width="260" height="120" fill="#1c1917" />
          <polygon points="-140,-120 0,-180 140,-120" fill="#0c0a09" />
          {[-100, -50, 30, 80].map((x) => (
            <g key={x}>
              <rect x={x} y="-100" width="22" height="34" fill="#f97316" />
              <rect x={x + 10} y="-100" width="2" height="34" fill="#1c1917" />
            </g>
          ))}
          <path d="M-20 0 V-50 Q0 -66 20 -50 V0 Z" fill="#0c0a09" />
        </g>
        <g fill="#f97316">
          {Array.from({ length: 26 }, (_, i) => (
            <circle key={i} cx={r() * 300} cy={r() * 300} r={1 + r() * 2} opacity={0.4 + r() * 0.6} />
          ))}
        </g>
        <path
          d="M0 180 q20 -40 0 -80 q30 30 20 80 Z M290 200 q-20 -50 4 -90 q20 40 -4 90 Z"
          fill="#fb923c"
          opacity="0.4"
        />
        <rect y="298" width="300" height="102" fill="#0c0a09" />
      </>
    );
  },
  heroi: (
    <g>
      <path d="M-20 -60 Q-60 -40 -56 0 Q-36 -30 -20 -40 Z" fill="#7f1d1d" />
      <path
        d="M-90 -170 Q-90 -230 0 -230 Q90 -230 90 -170 Q90 -110 30 -90 Q0 -80 -30 -90 Q-90 -110 -90 -170 Z"
        fill="#f5f5f4"
      />
      <path
        d="M-90 -170 Q-90 -230 0 -230 L0 -86 Q-30 -82 -30 -90 Q-90 -110 -90 -170 Z"
        fill="#a8a29e"
        opacity="0.5"
      />
      <path d="M-64 -170 Q-44 -186 -20 -170 Q-44 -154 -64 -170 Z" fill="#0c0a09" />
      <path d="M20 -170 Q44 -186 64 -170 Q44 -154 20 -170 Z" fill="#0c0a09" />
      <circle cx="-42" cy="-170" r="3" fill="#f97316" />
      <circle cx="42" cy="-170" r="3" fill="#f97316" />
      <path d="M-24 -120 Q0 -110 24 -120" stroke="#0c0a09" strokeWidth="3" fill="none" />
      <path
        d="M-50 -210 Q-20 -200 10 -214 M40 -200 L54 -150 L44 -130"
        stroke="#57534e"
        strokeWidth="2"
        fill="none"
      />
      <path d="M86 -180 Q120 -200 130 -170 Q110 -180 90 -166 Z" fill="#b91c1c" />
      <path d="M86 -166 Q126 -160 124 -130 Q110 -150 88 -154 Z" fill="#991b1b" />
    </g>
  ),
  pose: { 0: "translate(150 330)", 1: "translate(150 300) scale(0.5)", 2: "translate(150 380) scale(1.45)" },
};

// ---------------------------------------------------------------- Piloto das Estrelas

function Asteroide({ x, y, r }: { x: number; y: number; r: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <path
        d={`M${-r} 0 Q${-r} ${-r} 0 ${-r} Q${r * 0.9} ${-r * 1.1} ${r} 0 Q${r * 1.1} ${r} 0 ${r} Q${-r * 1.1} ${r * 0.9} ${-r} 0 Z`}
        fill="#78716c"
      />
      <circle cx={-r * 0.3} cy={-r * 0.2} r={r * 0.25} fill="#57534e" />
      <circle cx={r * 0.35} cy={r * 0.3} r={r * 0.18} fill="#57534e" />
    </g>
  );
}

const pilotoDasEstrelas: Tema = {
  ceu: [
    ["#020617", "#3b0764"],
    ["#0f172a", "#1e1b4b"],
    ["#1e1b4b", "#701a75"],
    ["#020617", "#7f1d1d"],
  ],
  cenario: (v) => (
    <>
      <Estrelas n={90} semente={141 + v} ate={400} />
      <circle cx={v === 1 ? 60 : 250} cy="330" r="70" fill="#f97316" opacity="0.8" />
      <ellipse
        cx={v === 1 ? 60 : 250}
        cy="330"
        rx="100"
        ry="14"
        fill="none"
        stroke="#fde68a"
        strokeWidth="3"
        opacity="0.6"
      />
      <Asteroide x={50} y={70} r={20} />
      <Asteroide x={250} y={150} r={14} />
      <Asteroide x={90} y={300} r={26} />
      <Asteroide x={200} y={40} r={9} />
      <g transform="translate(220 260)">
        <path d="M0 0 L24 -6 L24 6 Z" fill="#22d3ee" />
        <rect x="-16" y="-2" width="12" height="4" fill="#f97316" />
      </g>
    </>
  ),
  heroi: (
    <g>
      <g stroke="#f472b6" strokeWidth="3" strokeLinecap="round">
        <line x1="110" y1="-110" x2="160" y2="-130" />
        <line x1="110" y1="-70" x2="160" y2="-90" />
      </g>
      <path d="M-100 -60 Q-130 -54 -170 -40 Q-130 -40 -100 -40 Z" fill="#fb923c" />
      <path d="M-100 -70 Q-120 -50 -100 -30" fill="#fde047" />
      <polygon points="-40,-90 -100,-140 -70,-90" fill="#be123c" />
      <polygon points="-40,-10 -100,40 -70,-10" fill="#be123c" />
      <path d="M-100 -76 L60 -76 Q110 -60 110 -50 Q110 -40 60 -24 L-100 -24 Z" fill="#e2e8f0" />
      <path d="M-100 -50 H110" stroke="#be123c" strokeWidth="6" />
      <path d="M10 -74 Q40 -96 70 -70 Z" fill="#22d3ee" />
      <rect x="-4" y="-104" width="10" height="20" fill="#94a3b8" />
      <rect x="-6" y="-110" width="50" height="6" rx="3" fill="#475569" />
      <rect x="-6" y="4" width="50" height="6" rx="3" fill="#475569" />
    </g>
  ),
  pose: {
    0: "translate(150 220) rotate(-12)",
    1: "translate(170 190) scale(0.5) rotate(-12)",
    2: "translate(140 230) scale(1.35) rotate(-12)",
    3: "translate(150 230) scale(-0.9 0.9) rotate(-12)",
  },
};

// ---------------------------------------------------------------- Senhores do Vento

function Balao({ cor, faixa }: { cor: string; faixa: string }) {
  return (
    <g>
      <path d="M0 -120 Q-60 -120 -60 -64 Q-60 -26 -14 0 H14 Q60 -26 60 -64 Q60 -120 0 -120 Z" fill={cor} />
      <path d="M0 -120 Q-24 -110 -24 -64 Q-24 -26 -6 0 H6 Q24 -26 24 -64 Q24 -110 0 -120 Z" fill={faixa} />
      <line x1="-14" y1="0" x2="-12" y2="20" stroke="#78350f" strokeWidth="2" />
      <line x1="14" y1="0" x2="12" y2="20" stroke="#78350f" strokeWidth="2" />
      <rect x="-16" y="20" width="32" height="20" rx="3" fill="#92400e" />
    </g>
  );
}

const senhoresDoVento: Tema = {
  ceu: [
    ["#0284c7", "#fde68a"],
    ["#0ea5e9", "#fef3c7"],
    ["#0369a1", "#fcd34d"],
    ["#7c3aed", "#f9a8d4"],
  ],
  cenario: () => (
    <>
      <Nuvem x={60} y={300} s={1.4} cor="#ffffff" op={0.9} />
      <Nuvem x={250} y={330} s={1.6} cor="#ffffff" op={0.9} />
      <g transform="translate(60 260)">
        <polygon points="-40,0 40,0 14,40 -10,30" fill="#78716c" />
        <ellipse rx="42" ry="8" fill="#4ade80" />
        <rect x="-10" y="-24" width="20" height="24" fill="#f5f5f4" />
        <polygon points="-14,-24 0,-36 14,-24" fill="#b91c1c" />
      </g>
      <g stroke="#ffffff" strokeWidth="3" fill="none" opacity="0.7" strokeLinecap="round">
        <path d="M120 80 q30 -16 60 0 t60 0" />
        <path d="M10 160 q30 -12 60 0" />
        <path d="M200 200 q24 -10 48 0 t40 -4" />
      </g>
      <g transform="translate(240 120) scale(0.35)">
        <Balao cor="#16a34a" faixa="#fde047" />
      </g>
    </>
  ),
  heroi: (
    <g>
      <Balao cor="#dc2626" faixa="#fef3c7" />
      <g transform="translate(10 40)">
        <line x1="0" y1="0" x2="0" y2="-26" stroke="#78350f" strokeWidth="2" transform="translate(-26 -20)" />
        <path d="M-26 -46 L0 -40 L-26 -34 Z" fill="#2563eb" />
      </g>
    </g>
  ),
  pose: { 0: "translate(160 200)", 1: "translate(170 180) scale(0.55)", 2: "translate(150 230) scale(1.5)" },
};

// ---------------------------------------------------------------- O Pequeno Alquimista

const pequenoAlquimista: Tema = {
  ceu: [
    ["#4c1d95", "#f0abfc"],
    ["#581c87", "#fbcfe8"],
    ["#3b0764", "#c084fc"],
    ["#1e1b4b", "#6d28d9"],
  ],
  cenario: (v) => (
    <>
      {v === 3 && <Estrelas n={40} semente={151} ate={200} />}
      <g fill="#2e1065" opacity="0.6">
        <rect x="0" y="80" width="70" height="8" />
        <rect x="230" y="110" width="70" height="8" />
      </g>
      <g>
        <rect x="14" y="56" width="14" height="24" rx="4" fill="#22c55e" opacity="0.8" />
        <circle cx="46" cy="70" r="10" fill="#f472b6" opacity="0.8" />
        <rect x="244" y="86" width="12" height="24" rx="3" fill="#38bdf8" opacity="0.8" />
        <rect x="268" y="80" width="16" height="30" rx="4" fill="#facc15" opacity="0.8" />
      </g>
      <rect y="300" width="300" height="100" fill="#78350f" />
      <rect y="300" width="300" height="10" fill="#92400e" />
      <g transform="translate(40 300)">
        <rect x="-14" y="-30" width="28" height="30" fill="#f5f5f4" />
        <path d="M-14 -24 H14 M-14 -16 H14 M-14 -8 H10" stroke="#a8a29e" strokeWidth="1.5" />
      </g>
      <g transform="translate(262 300)">
        <rect x="-6" y="-26" width="12" height="26" fill="#fef3c7" />
        <path d="M0 -26 q-6 -10 0 -18 q6 8 0 18 Z" fill="#fbbf24" />
      </g>
    </>
  ),
  heroi: (
    <g>
      <path
        d="M-46 0 Q-70 -60 -18 -96 V-150 H18 V-96 Q70 -60 46 0 Z"
        fill="#e0f2fe"
        opacity="0.8"
        stroke="#ffffff"
        strokeWidth="4"
      />
      <path d="M-58 -40 Q-60 -20 -46 0 H46 Q60 -20 58 -40 Q0 -54 -58 -40 Z" fill="#22c55e" />
      <rect x="-24" y="-164" width="48" height="16" rx="4" fill="#92400e" />
      <g fill="#86efac">
        <circle cx="-10" cy="-190" r="12" />
        <circle cx="16" cy="-218" r="16" />
        <circle cx="-14" cy="-250" r="10" />
        <circle cx="8" cy="-274" r="6" />
      </g>
      <g fill="#bbf7d0" opacity="0.8">
        <circle cx="-20" cy="-30" r="5" />
        <circle cx="14" cy="-20" r="4" />
        <circle cx="0" cy="-36" r="3" />
      </g>
      <g fill="#fef08a">
        <path d="M-70 -200 l3 8 l8 3 l-8 3 l-3 8 l-3 -8 l-8 -3 l8 -3 Z" />
        <path d="M60 -170 l2 6 l6 2 l-6 2 l-2 6 l-2 -6 l-6 -2 l6 -2 Z" />
      </g>
    </g>
  ),
  pose: { 0: "translate(150 300)", 1: "translate(190 300) scale(0.5)", 2: "translate(150 320) scale(1.1)" },
};

// ---------------------------------------------------------------- Ruínas do Norte

const ruinasDoNorte: Tema = {
  ceu: [
    ["#334155", "#e2e8f0"],
    ["#475569", "#f1f5f9"],
    ["#1e293b", "#cbd5e1"],
    ["#0f172a", "#14b8a6"],
  ],
  cenario: (v) => (
    <>
      {v === 3 && (
        <>
          <Estrelas n={40} semente={161} ate={180} />
          <path
            d="M0 110 Q80 60 160 100 T300 80"
            stroke="#5eead4"
            strokeWidth="16"
            fill="none"
            opacity="0.4"
          />
        </>
      )}
      <path d="M0 230 L60 160 L110 210 L170 140 L230 200 L300 150 V400 H0 Z" fill="#94a3b8" />
      <path
        d="M60 160 L76 178 L44 178 Z M170 140 L188 160 L152 160 Z M300 150 L300 172 L278 168 Z"
        fill="#f8fafc"
      />
      <g fill="#64748b">
        <rect x="18" y="220" width="20" height="90" />
        <rect x="14" y="214" width="28" height="8" />
        <rect x="262" y="250" width="18" height="60" />
        <rect x="60" y="250" width="16" height="60" />
        <rect x="56" y="244" width="70" height="8" transform="rotate(8 56 244)" />
      </g>
      <path d="M0 300 Q150 280 300 302 V400 H0 Z" fill="#f1f5f9" />
    </>
  ),
  heroi: (
    <g>
      <rect x="-46" y="-40" width="92" height="40" fill="#64748b" />
      <rect x="-40" y="-110" width="80" height="72" rx="6" fill="#78716c" />
      <rect x="-74" y="-104" width="32" height="70" rx="10" fill="#57534e" />
      <rect x="42" y="-104" width="32" height="70" rx="10" fill="#57534e" />
      <rect x="-28" y="-156" width="56" height="48" rx="6" fill="#a8a29e" />
      <rect x="-20" y="-140" width="14" height="6" fill="#22d3ee" />
      <rect x="6" y="-140" width="14" height="6" fill="#22d3ee" />
      <rect x="-20" y="-140" width="40" height="12" fill="#22d3ee" opacity="0.2" />
      <g stroke="#22d3ee" strokeWidth="2.5" fill="none" opacity="0.9">
        <path d="M-12 -94 V-60 M-12 -80 L4 -94 M-12 -76 L4 -60" />
        <path d="M14 -94 L24 -60 L14 -60" />
      </g>
      <g fill="#e2e8f0">
        <rect x="-40" y="-110" width="80" height="6" />
        <rect x="-74" y="-104" width="32" height="5" />
        <rect x="42" y="-104" width="32" height="5" />
      </g>
    </g>
  ),
  pose: { 0: "translate(150 320)", 1: "translate(200 306) scale(0.5)", 2: "translate(150 340) scale(1.5)" },
};

// ---------------------------------------------------------------- Kart dos Ventos

const kartDosVentos: Tema = {
  ceu: [
    ["#0ea5e9", "#bae6fd"],
    ["#38bdf8", "#e0f2fe"],
    ["#0284c7", "#7dd3fc"],
    ["#f97316", "#fde68a"],
  ],
  cenario: (v) => (
    <>
      <circle cx={v === 1 ? 70 : 240} cy="70" r="26" fill="#fef9c3" />
      <Nuvem x={90} y={100} cor="#ffffff" op={0.9} />
      <rect y="220" width="300" height="50" fill="#0284c7" />
      <g stroke="#e0f2fe" strokeWidth="2" opacity="0.7" fill="none">
        <path d="M10 236 q10 -6 20 0 t20 0" />
        <path d="M180 250 q10 -6 20 0 t20 0" />
      </g>
      <g transform="translate(250 232)">
        <path d="M-14 0 H14 L10 6 H-10 Z" fill="#78350f" />
        <path d="M0 0 V-20 L12 -2 Z" fill="#f8fafc" />
      </g>
      <rect y="266" width="300" height="134" fill="#fde68a" />
      <path d="M0 300 Q150 290 300 310 V350 Q150 330 0 344 Z" fill="#78716c" />
      <g fill="#ef4444">
        {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((i) =>
          i % 2 === 0 ? <rect key={i} x={i * 30} y={294 + i * 1.4} width="30" height="6" /> : null,
        )}
      </g>
    </>
  ),
  heroi: (
    <g>
      <g stroke="#ffffff" strokeWidth="3" opacity="0.8" strokeLinecap="round">
        <path d="M-150 -120 q20 -8 40 0" fill="none" />
        <path d="M-140 -90 q20 -8 40 0" fill="none" />
      </g>
      <line x1="0" y1="-30" x2="0" y2="-170" stroke="#78350f" strokeWidth="5" />
      <path d="M4 -168 Q70 -120 60 -40 L4 -40 Z" fill="#f8fafc" />
      <path d="M4 -168 Q50 -130 44 -80 L4 -80 Z" fill="#ef4444" opacity="0.8" />
      <path d="M-4 -150 Q-50 -110 -40 -50 L-4 -50 Z" fill="#fde047" />
      <path d="M-90 -14 L-80 -34 H76 L96 -14 Z" fill="#2563eb" />
      <circle cx="-10" cy="-44" r="12" fill="#facc15" />
      <rect x="-18" y="-50" width="16" height="6" fill="#0f172a" />
      <circle cx="-62" cy="-10" r="14" fill="#1e293b" />
      <circle cx="-62" cy="-10" r="5" fill="#94a3b8" />
      <circle cx="66" cy="-10" r="14" fill="#1e293b" />
      <circle cx="66" cy="-10" r="5" fill="#94a3b8" />
    </g>
  ),
  pose: { 0: "translate(150 330)", 1: "translate(200 320) scale(0.5)", 2: "translate(150 345) scale(1.35)" },
};

export const TEMAS_4: Readonly<Record<string, Tema>> = {
  "eco-do-oceano": ecoDoOceano,
  "cesta-relampago": cestaRelampago,
  "mascara-de-cinzas": mascaraDeCinzas,
  "piloto-das-estrelas": pilotoDasEstrelas,
  "senhores-do-vento": senhoresDoVento,
  "pequeno-alquimista": pequenoAlquimista,
  "ruinas-do-norte": ruinasDoNorte,
  "kart-dos-ventos": kartDosVentos,
};
