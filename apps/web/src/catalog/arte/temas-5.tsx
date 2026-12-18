import { Estrelas, Nuvem, Olhos, Pinheiro, sorteio, type Tema } from "./base";

// ---------------------------------------------------------------- Casa dos Espelhos

function Espelho({ x, y, s, cor }: { x: number; y: number; s: number; cor: string }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <ellipse rx="34" ry="54" fill="#a16207" />
      <ellipse rx="28" ry="48" fill={cor} />
      <path d="M-14 -30 L4 -40 M-18 -16 L10 -30" stroke="#ffffff" strokeWidth="3" opacity="0.5" />
    </g>
  );
}

const casaDosEspelhos: Tema = {
  ceu: [
    ["#1e1b4b", "#be185d"],
    ["#0f172a", "#9d174d"],
    ["#2e1065", "#db2777"],
    ["#0c0a09", "#4c1d95"],
  ],
  cenario: (v) => (
    <>
      <Estrelas n={30} semente={171 + v} ate={140} />
      <g transform="translate(150 140)" opacity="0.6">
        <path d="M-110 0 L0 -80 L110 0 Z" fill="#ef4444" />
        <path d="M-110 0 L-55 -40 L-36 0 Z M0 -80 L18 0 H-18 Z M55 -40 L110 0 L36 0 Z" fill="#fef3c7" />
      </g>
      <g stroke="#facc15" strokeWidth="2" opacity="0.5">
        {Array.from({ length: 11 }, (_, i) => (
          <circle key={i} cx={20 + i * 26} cy="150" r="3" fill="#fde047" />
        ))}
      </g>
      <rect y="300" width="300" height="100" fill="#1e1b4b" />
      <g fill="#312e81">
        {Array.from({ length: 6 }, (_, i) =>
          Array.from({ length: 3 }, (_, j) =>
            (i + j) % 2 === 0 ? (
              <rect key={`${i}-${j}`} x={i * 50} y={300 + j * 34} width="50" height="34" />
            ) : null,
          ),
        )}
      </g>
      <Espelho x={40} y={240} s={0.7} cor="#a5b4fc" />
      <Espelho x={262} y={240} s={0.7} cor="#f9a8d4" />
    </>
  ),
  heroi: (
    <g>
      <ellipse cx="0" cy="-110" rx="62" ry="100" fill="#a16207" />
      <ellipse cx="0" cy="-110" rx="52" ry="90" fill="#c7d2fe" />
      <g fill="#1e1b4b">
        <circle cx="0" cy="-150" r="16" />
        <path d="M-24 -60 Q-24 -126 0 -128 Q24 -126 24 -60 Z" />
      </g>
      <g fill="#f472b6">
        <circle cx="-6" cy="-152" r="3" />
        <circle cx="6" cy="-152" r="3" />
      </g>
      <path d="M-8 -142 Q0 -136 8 -142" stroke="#f472b6" strokeWidth="2" fill="none" />
      <path
        d="M-30 -170 L10 -130 L-10 -100 L20 -70"
        stroke="#ffffff"
        strokeWidth="2"
        fill="none"
        opacity="0.8"
      />
      <path d="M-40 -190 L-10 -200 M-44 -176 L-4 -190" stroke="#ffffff" strokeWidth="4" opacity="0.4" />
      <rect x="-20" y="-12" width="40" height="12" fill="#a16207" />
    </g>
  ),
  pose: { 0: "translate(150 310)", 1: "translate(150 300) scale(0.5)", 2: "translate(150 340) scale(1.3)" },
};

// ---------------------------------------------------------------- Legião das Marés

function Navio({ vela, bandeira }: { vela: string; bandeira: string }) {
  return (
    <g>
      <path d="M-110 -40 H110 L84 0 H-90 Z" fill="#78350f" />
      <path d="M-110 -40 H110 L106 -32 H-106 Z" fill="#a16207" />
      {[-60, -20, 20, 60].map((x) => (
        <circle key={x} cx={x} cy="-20" r="5" fill="#1c1917" />
      ))}
      <line x1="-40" y1="-40" x2="-40" y2="-190" stroke="#422006" strokeWidth="6" />
      <line x1="40" y1="-40" x2="40" y2="-160" stroke="#422006" strokeWidth="6" />
      <path d="M-84 -176 Q-40 -150 4 -176 V-70 Q-40 -50 -84 -70 Z" fill={vela} />
      <path d="M4 -146 Q40 -126 76 -146 V-64 Q40 -48 4 -64 Z" fill={vela} />
      <path d="M-40 -190 L-4 -198 L-40 -206 Z" fill={bandeira} transform="translate(0 0)" />
      <circle cx="-40" cy="-122" r="12" fill="#1c1917" opacity="0.8" />
      <path
        d="M-48 -110 L-32 -110 M-46 -126 L-44 -122 M-34 -126 L-36 -122"
        stroke="#f5f5f4"
        strokeWidth="2"
      />
    </g>
  );
}

const legiaoDasMares: Tema = {
  ceu: [
    ["#1e3a8a", "#fca5a5"],
    ["#1e40af", "#fecaca"],
    ["#172554", "#f87171"],
    ["#0f172a", "#334155"],
  ],
  cenario: (v) => {
    const r = sorteio(1500 + v);
    return (
      <>
        <Nuvem x={60} y={70} cor="#ffffff" op={0.5} />
        <g transform="translate(240 230) scale(0.3)">
          <Navio vela="#e7e5e4" bandeira="#1c1917" />
        </g>
        <g fill="#57534e" opacity="0.6">
          <circle cx="210" cy="180" r="10" />
          <circle cx="226" cy="170" r="7" />
        </g>
        <path d="M30 240 Q60 210 90 240 Z" fill="#166534" />
        <rect y="236" width="300" height="164" fill="#1d4ed8" />
        <g stroke="#bfdbfe" strokeWidth="2" fill="none" opacity="0.6">
          {Array.from({ length: 10 }, (_, i) => {
            const x = r() * 280;
            const y = 260 + r() * 130;
            return <path key={i} d={`M${x} ${y} q10 -6 20 0 t20 0`} />;
          })}
        </g>
      </>
    );
  },
  heroi: <Navio vela="#f5f5f4" bandeira="#b91c1c" />,
  pose: {
    0: "translate(150 300)",
    1: "translate(120 270) scale(0.5)",
    2: "translate(160 330) scale(1.4)",
    3: "translate(150 300) scale(-0.9 0.9)",
  },
};

// ---------------------------------------------------------------- Coração de Golem

const coracaoDeGolem: Tema = {
  ceu: [
    ["#78350f", "#fed7aa"],
    ["#92400e", "#ffedd5"],
    ["#451a03", "#fdba74"],
    ["#1e1b4b", "#a16207"],
  ],
  cenario: (v) => (
    <>
      {v === 3 && <Estrelas n={40} semente={181} ate={200} />}
      <path d="M0 260 Q60 230 120 250 T240 240 T300 250 V400 H0 Z" fill="#b45309" opacity="0.6" />
      <path d="M0 300 Q150 280 300 304 V400 H0 Z" fill="#92400e" />
      <g transform="translate(250 300)">
        <rect x="-20" y="-40" width="40" height="40" fill="#78350f" />
        <polygon points="-26,-40 0,-62 26,-40" fill="#451a03" />
        <rect x="-6" y="-18" width="12" height="18" fill="#fde68a" />
      </g>
      <g fill="#a16207">
        <ellipse cx="40" cy="330" rx="18" ry="6" />
        <ellipse cx="80" cy="356" rx="12" ry="4" />
      </g>
    </>
  ),
  heroi: (
    <g>
      <rect x="-40" y="-70" width="30" height="70" rx="8" fill="#b45309" />
      <rect x="10" y="-70" width="30" height="70" rx="8" fill="#b45309" />
      <rect x="-60" y="-170" width="120" height="110" rx="24" fill="#c2410c" />
      <rect x="-96" y="-164" width="34" height="100" rx="16" fill="#b45309" />
      <rect x="62" y="-164" width="34" height="100" rx="16" fill="#b45309" />
      <rect x="-34" y="-222" width="68" height="56" rx="18" fill="#c2410c" />
      <circle cx="-14" cy="-196" r="6" fill="#fef3c7" />
      <circle cx="14" cy="-196" r="6" fill="#fef3c7" />
      <path d="M-30 -160 L-10 -140 L-24 -120 M30 -90 L14 -100" stroke="#7c2d12" strokeWidth="3" fill="none" />
      <g transform="translate(0 -120)">
        <circle r="26" fill="#f43f5e" opacity="0.3" />
        <path d="M0 14 L-18 -4 Q-24 -16 -12 -20 Q-4 -22 0 -12 Q4 -22 12 -20 Q24 -16 18 -4 Z" fill="#f43f5e" />
      </g>
    </g>
  ),
  pose: { 0: "translate(140 320)", 1: "translate(190 306) scale(0.5)", 2: "translate(150 360) scale(1.4)" },
};

// ---------------------------------------------------------------- Fuga do Laboratório

const fugaDoLaboratorio: Tema = {
  ceu: [
    ["#e2e8f0", "#94a3b8"],
    ["#f1f5f9", "#cbd5e1"],
    ["#cbd5e1", "#64748b"],
    ["#0f172a", "#334155"],
  ],
  cenario: (v) => (
    <>
      <g fill="#cbd5e1" opacity={v === 3 ? 0.15 : 0.6}>
        {Array.from({ length: 6 }, (_, i) => (
          <rect key={i} x={i * 52} y="0" width="2" height="300" fill="#94a3b8" />
        ))}
      </g>
      <path
        d="M20 60 H120 Q140 60 140 80 V140 Q140 160 160 160 H300"
        stroke="#7dd3fc"
        strokeWidth="22"
        fill="none"
        opacity="0.7"
      />
      <path
        d="M20 60 H120 Q140 60 140 80 V140 Q140 160 160 160 H300"
        stroke="#e0f2fe"
        strokeWidth="14"
        fill="none"
        opacity="0.5"
      />
      <g transform="translate(250 280)">
        <rect x="-36" y="-150" width="72" height="150" fill="#475569" />
        <rect x="-30" y="-144" width="60" height="144" fill="#94a3b8" />
        <circle cx="20" cy="-70" r="4" fill="#facc15" />
        <rect x="-18" y="-136" width="36" height="12" fill="#22c55e" />
      </g>
      <rect y="280" width="300" height="120" fill="#475569" />
      <rect y="280" width="300" height="6" fill="#facc15" />
      <g transform="translate(40 280)">
        <rect x="-10" y="-30" width="20" height="30" rx="2" fill="#e2e8f0" />
        <circle cx="0" cy="-20" r="6" fill="#ef4444" />
      </g>
    </>
  ),
  heroi: (
    <g>
      <g stroke="#94a3b8" strokeWidth="3" strokeLinecap="round" opacity="0.8">
        <line x1="-90" y1="-30" x2="-60" y2="-30" />
        <line x1="-96" y1="-16" x2="-64" y2="-16" />
      </g>
      <ellipse cx="0" cy="-30" rx="54" ry="34" fill="#f59e0b" />
      <ellipse cx="10" cy="-18" rx="34" ry="18" fill="#fef3c7" />
      <circle cx="46" cy="-56" r="26" fill="#f59e0b" />
      <circle cx="34" cy="-82" r="10" fill="#fbcfe8" />
      <circle cx="34" cy="-82" r="14" fill="none" stroke="#f59e0b" strokeWidth="4" />
      <circle cx="56" cy="-62" r="5" fill="#0f172a" />
      <circle cx="57" cy="-64" r="1.5" fill="#ffffff" />
      <circle cx="72" cy="-50" r="4" fill="#f472b6" />
      <path d="M-54 -30 Q-74 -40 -80 -24" stroke="#fbcfe8" strokeWidth="4" fill="none" />
      <ellipse cx="-24" cy="2" rx="10" ry="5" fill="#fbcfe8" />
      <ellipse cx="30" cy="2" rx="10" ry="5" fill="#fbcfe8" />
      <g transform="translate(40 -102)">
        <rect x="-16" y="-6" width="32" height="10" rx="3" fill="#ffffff" stroke="#0f172a" strokeWidth="2" />
        <circle cx="-8" cy="-1" r="6" fill="#bae6fd" stroke="#0f172a" strokeWidth="2" />
        <circle cx="8" cy="-1" r="6" fill="#bae6fd" stroke="#0f172a" strokeWidth="2" />
      </g>
    </g>
  ),
  pose: { 0: "translate(130 280)", 1: "translate(180 280) scale(0.5)", 2: "translate(120 290) scale(1.6)" },
};

// ---------------------------------------------------------------- Asas de Papel

const asasDePapel: Tema = {
  ceu: [
    ["#38bdf8", "#e0f2fe"],
    ["#7dd3fc", "#f0f9ff"],
    ["#0ea5e9", "#bae6fd"],
    ["#64748b", "#cbd5e1"],
  ],
  cenario: (v) => {
    const r = sorteio(1700 + v);
    return (
      <>
        <Nuvem x={60} y={80} cor="#ffffff" op={0.9} />
        <Nuvem x={240} y={140} s={0.8} cor="#ffffff" op={0.8} />
        {v === 3 && (
          <g stroke="#e2e8f0" strokeWidth="2" opacity="0.7">
            {Array.from({ length: 30 }, (_, i) => {
              const x = r() * 300;
              const y = r() * 400;
              return <line key={i} x1={x} y1={y} x2={x - 6} y2={y + 14} />;
            })}
          </g>
        )}
        {Array.from({ length: 9 }, (_, i) => {
          const h = 60 + r() * 100;
          const x = i * 34;
          return (
            <g key={i}>
              <rect
                x={x}
                y={340 - h}
                width="32"
                height={h}
                fill={["#fca5a5", "#fde68a", "#a7f3d0", "#c4b5fd"][i % 4]}
              />
              <rect x={x + 8} y={340 - h + 14} width="8" height="10" fill="#ffffff" opacity="0.7" />
              <rect x={x + 18} y={340 - h + 14} width="8" height="10" fill="#ffffff" opacity="0.7" />
              <polygon
                points={`${x},${340 - h} ${x + 16},${328 - h} ${x + 32},${340 - h}`}
                fill="#b91c1c"
                opacity="0.7"
              />
            </g>
          );
        })}
        <rect y="338" width="300" height="62" fill="#64748b" />
        <g transform="translate(60 230)">
          <path d="M-14 0 Q-20 -14 -10 -18 L-6 -26 L-2 -18 H2 L6 -26 L10 -18 Q20 -14 14 0 Z" fill="#1e293b" />
          <circle cx="-5" cy="-10" r="2" fill="#fde047" />
          <circle cx="5" cy="-10" r="2" fill="#fde047" />
        </g>
      </>
    );
  },
  heroi: (
    <g>
      <path
        d="M-160 -10 Q-100 -40 -60 -60 Q-20 -80 10 -70"
        stroke="#ffffff"
        strokeWidth="3"
        strokeDasharray="8 8"
        fill="none"
        opacity="0.8"
      />
      <polygon points="20,-100 120,-60 -40,-40" fill="#f8fafc" />
      <polygon points="20,-100 120,-60 30,-50" fill="#e2e8f0" />
      <polygon points="30,-50 120,-60 -10,-20" fill="#cbd5e1" />
      <line x1="20" y1="-100" x2="120" y2="-60" stroke="#94a3b8" strokeWidth="1.5" />
      <g transform="translate(40 -74) rotate(18)">
        <rect x="-12" y="-7" width="24" height="14" fill="#fef3c7" stroke="#b45309" strokeWidth="1.5" />
        <path d="M-12 -7 L0 2 L12 -7" stroke="#b45309" strokeWidth="1.5" fill="none" />
        <circle cx="0" cy="3" r="3" fill="#dc2626" />
      </g>
    </g>
  ),
  pose: {
    0: "translate(150 230)",
    1: "translate(160 200) scale(0.55)",
    2: "translate(130 250) scale(1.6)",
    3: "translate(150 230) scale(-0.9 0.9)",
  },
};

// ---------------------------------------------------------------- Sombras de Ébano

const sombrasDeEbano: Tema = {
  ceu: [
    ["#020617", "#1e293b"],
    ["#000000", "#14532d"],
    ["#020617", "#312e81"],
    ["#0c0a09", "#1c1917"],
  ],
  cenario: (v) => (
    <>
      <Estrelas n={20} semente={191 + v} ate={120} />
      {[10, 50, 90, 200, 240, 280].map((x, i) => (
        <Pinheiro key={x} x={x} base={330} h={160 + (i % 3) * 30} cor="#020617" />
      ))}
      <path d="M0 320 Q150 300 300 322 V400 H0 Z" fill="#020617" />
      <Olhos x={40} y={250} />
      <Olhos x={260} y={230} s={0.8} />
      <Olhos x={230} y={290} s={0.6} />
    </>
  ),
  heroi: (
    <g>
      <ellipse cx="0" cy="-60" rx="130" ry="110" fill="#fde68a" opacity="0.12" />
      <ellipse cx="0" cy="-60" rx="70" ry="60" fill="#fde68a" opacity="0.15" />
      <g fill="#000000">
        <path d="M-100 0 Q-120 -80 -80 -140 Q-70 -100 -60 -60 Q-70 -30 -60 0 Z" opacity="0.9" />
        <path d="M80 0 Q130 -60 100 -150 Q76 -100 66 -60 Q76 -30 66 0 Z" opacity="0.9" />
        <path d="M-110 -100 l-20 -30 M-84 -140 l-10 -20 M100 -150 l12 -22" stroke="#000000" strokeWidth="5" />
      </g>
      <Olhos x={-86} y={-110} s={0.9} />
      <Olhos x={96} y={-120} s={0.9} />
      <rect x="-3" y="-60" width="6" height="60" fill="#78350f" />
      <rect x="-14" y="-100" width="28" height="40" rx="4" fill="#1c1917" />
      <rect x="-10" y="-96" width="20" height="32" fill="#fde68a" />
      <path d="M0 -92 q-5 10 0 18 q5 -8 0 -18 Z" fill="#f97316" />
      <rect x="-16" y="-106" width="32" height="8" rx="2" fill="#1c1917" />
      <path d="M-6 -106 Q0 -122 6 -106" stroke="#1c1917" strokeWidth="3" fill="none" />
    </g>
  ),
  pose: { 0: "translate(150 320)", 1: "translate(150 300) scale(0.5)", 2: "translate(150 340) scale(1.4)" },
};

// ---------------------------------------------------------------- Conquista Celeste

function Planeta({ x, y, r, cor, anel }: { x: number; y: number; r: number; cor: string; anel?: string }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <circle r={r} fill={cor} />
      <path d={`M${-r} 0 A${r} ${r} 0 0 0 ${r} 0 Z`} fill="#000000" opacity="0.2" />
      {anel && (
        <ellipse
          rx={r * 1.7}
          ry={r * 0.35}
          fill="none"
          stroke={anel}
          strokeWidth={r * 0.12}
          transform="rotate(-18)"
        />
      )}
    </g>
  );
}

const conquistaCeleste: Tema = {
  ceu: [
    ["#020617", "#1e3a8a"],
    ["#0f172a", "#312e81"],
    ["#1e1b4b", "#155e75"],
    ["#020617", "#581c87"],
  ],
  cenario: (v) => (
    <>
      <Estrelas n={100} semente={201 + v} ate={400} />
      <Planeta x={50} y={70} r={18} cor="#f472b6" />
      <Planeta x={250} y={320} r={28} cor="#a78bfa" anel="#e9d5ff" />
      <Planeta x={40} y={330} r={12} cor="#facc15" />
      <g stroke="#38bdf8" strokeWidth="1.5" strokeDasharray="4 6" fill="none" opacity="0.6">
        <path d="M50 70 Q150 120 150 190" />
        <path d="M250 320 Q200 260 150 220" />
        <path d="M40 330 Q90 280 130 230" />
      </g>
    </>
  ),
  heroi: (
    <g>
      <Planeta x={0} y={-90} r={70} cor="#22c55e" />
      <path
        d="M-50 -120 Q-20 -140 10 -120 Q0 -100 -30 -104 Z M10 -70 Q40 -80 50 -50 Q30 -40 14 -54 Z"
        fill="#15803d"
      />
      <ellipse cx="0" cy="-90" rx="78" ry="78" fill="none" stroke="#86efac" strokeWidth="4" opacity="0.3" />
      <g transform="translate(-6 -160)">
        <line x1="0" y1="0" x2="0" y2="-40" stroke="#e2e8f0" strokeWidth="3" />
        <path d="M2 -40 H34 L26 -30 L34 -20 H2 Z" fill="#38bdf8" />
      </g>
      <g transform="translate(90 -170) rotate(30)">
        <path d="M0 -20 Q10 -6 8 14 H-8 Q-10 -6 0 -20 Z" fill="#e2e8f0" />
        <path d="M-8 6 L-14 16 H-8 Z M8 6 L14 16 H8 Z" fill="#ef4444" />
        <path d="M-5 14 Q0 28 5 14 Z" fill="#fb923c" />
        <circle cx="0" cy="-6" r="3" fill="#38bdf8" />
      </g>
    </g>
  ),
  pose: { 0: "translate(150 300)", 1: "translate(170 280) scale(0.5)", 2: "translate(150 330) scale(1.4)" },
};

// ---------------------------------------------------------------- Turbo Cometa

const turboCometa: Tema = {
  ceu: [
    ["#7c3aed", "#fbcfe8"],
    ["#6d28d9", "#fce7f3"],
    ["#4c1d95", "#f9a8d4"],
    ["#0f172a", "#7c3aed"],
  ],
  cenario: (v) => (
    <>
      {v === 3 && <Estrelas n={40} semente={211} ate={200} />}
      <Nuvem x={50} y={340} s={1.6} cor="#ffffff" op={0.9} />
      <Nuvem x={250} y={360} s={1.8} cor="#ffffff" op={0.9} />
      <g transform="translate(240 240)">
        <ellipse cx="0" cy="20" rx="50" ry="12" fill="#ffffff" opacity="0.9" />
        <rect x="-30" y="-60" width="16" height="80" fill="#c4b5fd" />
        <rect x="-10" y="-90" width="18" height="110" fill="#a78bfa" />
        <rect x="12" y="-50" width="16" height="70" fill="#c4b5fd" />
      </g>
      <g transform="translate(60 200)">
        <ellipse cx="0" cy="10" rx="40" ry="10" fill="#ffffff" opacity="0.9" />
        <rect x="-20" y="-40" width="14" height="50" fill="#a78bfa" />
        <rect x="0" y="-60" width="16" height="70" fill="#c4b5fd" />
      </g>
      <path d="M-10 300 Q150 220 310 270" stroke="#f472b6" strokeWidth="6" fill="none" />
      <path d="M-10 300 Q150 220 310 270" stroke="#fdf2f8" strokeWidth="2" fill="none" />
    </>
  ),
  heroi: (
    <g>
      <path d="M-60 -20 Q-140 -30 -200 0 Q-140 -10 -60 0 Z" fill="#fde047" opacity="0.9" />
      <path d="M-60 -16 Q-120 -20 -170 -4 Q-120 -8 -60 -4 Z" fill="#fb923c" />
      <path
        d="M-70 -14 H70 Q84 -14 84 -24"
        stroke="#0f172a"
        strokeWidth="8"
        fill="none"
        strokeLinecap="round"
      />
      <rect x="-80" y="-12" width="30" height="16" rx="4" fill="#475569" />
      <path d="M-80 -4 L-94 -10 L-94 2 Z" fill="#fde047" />
      <circle cx="-46" cy="6" r="7" fill="#f472b6" />
      <circle cx="50" cy="6" r="7" fill="#f472b6" />
      <path
        d="M-20 -20 L-30 -70 L0 -110 L24 -70 L20 -20"
        stroke="#1e293b"
        strokeWidth="10"
        fill="none"
        strokeLinejoin="round"
      />
      <path d="M0 -110 L40 -90 M0 -110 L-40 -130" stroke="#1e293b" strokeWidth="8" strokeLinecap="round" />
      <rect x="-16" y="-130" width="34" height="48" rx="10" fill="#22d3ee" />
      <circle cx="4" cy="-150" r="16" fill="#fde68a" />
      <path d="M-14 -152 Q4 -176 22 -152 Z" fill="#ef4444" />
      <rect x="0" y="-152" width="20" height="6" rx="2" fill="#0f172a" />
    </g>
  ),
  pose: {
    0: "translate(160 250) rotate(-10)",
    1: "translate(180 230) scale(0.5) rotate(-10)",
    2: "translate(150 280) scale(1.3) rotate(-10)",
    3: "translate(150 250) scale(-0.9 0.9) rotate(-10)",
  },
};

export const TEMAS_5: Readonly<Record<string, Tema>> = {
  "casa-dos-espelhos": casaDosEspelhos,
  "legiao-das-mares": legiaoDasMares,
  "coracao-de-golem": coracaoDeGolem,
  "fuga-do-laboratorio": fugaDoLaboratorio,
  "asas-de-papel": asasDePapel,
  "sombras-de-ebano": sombrasDeEbano,
  "conquista-celeste": conquistaCeleste,
  "turbo-cometa": turboCometa,
};
