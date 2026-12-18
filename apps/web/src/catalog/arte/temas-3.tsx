import { Estrelas, Nuvem, Pinheiro, sorteio, type Tema } from "./base";

// ---------------------------------------------------------------- Império das Areias

const imperioDasAreias: Tema = {
  ceu: [
    ["#f59e0b", "#fde68a"],
    ["#fbbf24", "#fef3c7"],
    ["#d97706", "#fcd34d"],
    ["#7c2d12", "#fb923c"],
  ],
  cenario: (v) => (
    <>
      <circle cx={v === 1 ? 70 : 230} cy="80" r="30" fill="#fff7ed" opacity="0.9" />
      <path d="M0 300 Q80 280 150 296 T300 290 V400 H0 Z" fill="#d6a85c" />
      <path d="M0 318 Q100 306 160 322 T300 316 V346 Q150 334 0 350 Z" fill="#0ea5e9" />
      <path d="M0 340 Q150 330 300 342 V400 H0 Z" fill="#ca8a04" />
      <g fill="#15803d">
        {[30, 262].map((x) => (
          <g key={x}>
            <rect x={x - 2} y="262" width="4" height="40" fill="#78350f" />
            <path
              d={`M${x} 262 q-20 -2 -26 12 q14 -10 26 -12 q20 -2 26 12 q-14 -10 -26 -12 q-6 -18 -18 -20 q12 6 18 20 q8 -18 20 -20 q-14 6 -20 20 Z`}
            />
          </g>
        ))}
      </g>
      <g transform="translate(240 342)" fill="#78350f">
        <path d="M-20 0 Q0 10 22 0 L18 -6 H-16 Z" />
        <line x1="2" y1="-6" x2="2" y2="-32" stroke="#78350f" strokeWidth="2" />
        <path d="M3 -30 L18 -10 H3 Z" fill="#fef3c7" />
      </g>
    </>
  ),
  heroi: (
    <g>
      <polygon points="-130,0 -40,-150 50,0" fill="#eab308" />
      <polygon points="-40,-150 50,0 -10,0" fill="#a16207" />
      <polygon points="40,0 100,-96 160,0" fill="#facc15" />
      <polygon points="100,-96 160,0 120,0" fill="#a16207" />
      <g stroke="#a16207" strokeWidth="1.5" opacity="0.5">
        {[1, 2, 3, 4].map((i) => (
          <line key={i} x1={-130 + i * 18} y1={-i * 30} x2={50 - i * 18} y2={-i * 30} />
        ))}
      </g>
      <polygon points="-40,-150 -30,-134 -50,-134" fill="#fef9c3" />
      <path d="M-54 0 V-20 Q-40 -34 -26 -20 V0 Z" fill="#422006" />
    </g>
  ),
  pose: { 0: "translate(130 300)", 1: "translate(200 300) scale(0.5)", 2: "translate(150 310) scale(1.45)" },
};

// ---------------------------------------------------------------- Quebra-Cuca Estelar

const CONSTELACAO: readonly (readonly [number, number])[] = [
  [-100, -40],
  [-60, -110],
  [-10, -70],
  [40, -150],
  [90, -100],
  [110, -30],
  [30, -20],
];

const quebraCucaEstelar: Tema = {
  ceu: [
    ["#020617", "#312e81"],
    ["#0f172a", "#1e3a8a"],
    ["#1e1b4b", "#4c1d95"],
    ["#020617", "#0f766e"],
  ],
  cenario: (v) => (
    <>
      <Estrelas n={110} semente={91 + v} ate={400} />
      <path d="M0 350 Q150 320 300 350 V400 H0 Z" fill="#020617" opacity="0.7" />
      <g stroke="#a5b4fc" strokeWidth="1" opacity="0.4" fill="none">
        <path d="M30 60 L60 40 L90 70" />
        <path d="M220 330 L250 300 L280 320" />
      </g>
    </>
  ),
  heroi: (
    <g>
      <polyline
        points={CONSTELACAO.slice(0, 5)
          .map((p) => p.join(","))
          .join(" ")}
        fill="none"
        stroke="#fde047"
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <line
        x1="90"
        y1="-100"
        x2="110"
        y2="-30"
        stroke="#fde047"
        strokeWidth="3"
        strokeDasharray="6 6"
        opacity="0.6"
      />
      {CONSTELACAO.map(([x, y], i) => (
        <g key={i} transform={`translate(${x} ${y})`}>
          <circle r="14" fill="#fde047" opacity="0.2" />
          <path d="M0 -9 L2.5 -2.5 L9 0 L2.5 2.5 L0 9 L-2.5 2.5 L-9 0 L-2.5 -2.5 Z" fill="#fefce8" />
        </g>
      ))}
      <g transform="translate(110 -30)">
        <circle r="22" fill="none" stroke="#f472b6" strokeWidth="2.5" />
      </g>
      <g transform="translate(-30 -10) rotate(-30)" fill="#e2e8f0">
        <path d="M0 0 L-10 -18 L-4 -16 L-6 -28 L4 -26 L2 -16 L10 -18 Z" />
      </g>
    </g>
  ),
  pose: { 0: "translate(150 300)", 1: "translate(150 280) scale(0.6)", 2: "translate(145 320) scale(1.5)" },
};

// ---------------------------------------------------------------- Tempestade de Aço

const tempestadeDeAco: Tema = {
  ceu: [
    ["#292524", "#f97316"],
    ["#1c1917", "#dc2626"],
    ["#44403c", "#fb923c"],
    ["#0c0a09", "#57534e"],
  ],
  cenario: (v) => {
    const r = sorteio(700 + v);
    return (
      <>
        {[0, 1, 2].map((i) => (
          <path
            key={i}
            d={`M${30 + i * 110} 260 q-20 -40 10 -70 q-10 -40 30 -60 q30 -20 40 20 q30 10 10 50 q20 40 -20 60 Z`}
            fill="#57534e"
            opacity={0.5}
          />
        ))}
        <g fill="#1c1917">
          <rect x="10" y="200" width="26" height="70" />
          <polygon points="36,270 36,214 48,226 54,270" />
          <rect x="250" y="190" width="34" height="80" />
          <polygon points="250,190 262,176 272,190" />
        </g>
        <rect y="268" width="300" height="132" fill="#44403c" />
        <g fill="#292524">
          {Array.from({ length: 7 }, (_, i) => (
            <ellipse key={i} cx={r() * 300} cy={290 + r() * 100} rx={14 + r() * 16} ry={4 + r() * 3} />
          ))}
        </g>
        <g transform={`translate(${v === 1 ? 70 : 240} 130)`}>
          <circle r="30" fill="#fde047" opacity="0.35" />
          <path d="M0 -26 L8 -8 L26 -10 L12 4 L20 22 L0 12 L-20 22 L-12 4 L-26 -10 L-8 -8 Z" fill="#fb923c" />
          <circle r="8" fill="#fef9c3" />
        </g>
      </>
    );
  },
  heroi: (
    <g>
      <rect x="-104" y="-36" width="208" height="36" rx="18" fill="#1c1917" />
      {[-80, -48, -16, 16, 48, 80].map((x) => (
        <circle key={x} cx={x} cy="-18" r="12" fill="#57534e" />
      ))}
      <path d="M-96 -36 L-82 -76 H70 L96 -36 Z" fill="#65a30d" />
      <path d="M-60 -76 L-50 -112 H30 L44 -76 Z" fill="#4d7c0f" />
      <rect x="40" y="-104" width="120" height="14" rx="3" fill="#3f6212" />
      <rect x="156" y="-108" width="12" height="22" fill="#1a2e05" />
      <circle cx="-10" cy="-94" r="9" fill="#365314" />
      <path d="M-90 -60 H86" stroke="#3f6212" strokeWidth="3" />
      <polygon points="-36,-100 -28,-86 -44,-86" fill="#fef08a" />
    </g>
  ),
  pose: { 0: "translate(130 320)", 1: "translate(190 300) scale(0.5)", 2: "translate(100 330) scale(1.45)" },
};

// ---------------------------------------------------------------- Jardim das Runas

function Flor({ x, y, cor }: { x: number; y: number; cor: string }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <line x1="0" y1="0" x2="0" y2="22" stroke="#15803d" strokeWidth="2" />
      {[0, 72, 144, 216, 288].map((a) => (
        <ellipse key={a} cx="0" cy="-6" rx="4" ry="7" fill={cor} transform={`rotate(${a})`} />
      ))}
      <circle r="3" fill="#fef08a" />
    </g>
  );
}

const jardimDasRunas: Tema = {
  ceu: [
    ["#0f766e", "#a7f3d0"],
    ["#065f46", "#d9f99d"],
    ["#134e4a", "#99f6e4"],
    ["#1e3a8a", "#e0f2fe"],
  ],
  cenario: (v) => {
    const r = sorteio(800 + v);
    return (
      <>
        {v === 3 && (
          <g fill="#ffffff">
            {Array.from({ length: 30 }, (_, i) => (
              <circle key={i} cx={r() * 300} cy={r() * 400} r={1.5 + r() * 2} opacity="0.8" />
            ))}
          </g>
        )}
        <path d="M0 250 Q80 220 160 246 T300 236 V400 H0 Z" fill={v === 3 ? "#cbd5e1" : "#4ade80"} />
        <path d="M0 300 Q150 280 300 304 V400 H0 Z" fill={v === 3 ? "#e2e8f0" : "#16a34a"} />
        <g transform="translate(40 248)">
          <rect x="-16" y="-24" width="32" height="24" fill="#a16207" />
          <polygon points="-22,-24 0,-44 22,-24" fill="#7c2d12" />
          <rect x="-4" y="-12" width="8" height="12" fill="#422006" />
        </g>
        {v !== 3 && (
          <>
            <Flor x={30} y={330} cor="#f472b6" />
            <Flor x={70} y={350} cor="#a78bfa" />
            <Flor x={250} y={340} cor="#fb923c" />
            <Flor x={280} y={360} cor="#f472b6" />
          </>
        )}
      </>
    );
  },
  heroi: (
    <g>
      <path d="M0 0 C-6 -40 6 -70 0 -110" stroke="#15803d" strokeWidth="6" fill="none" />
      <path d="M0 -40 Q-40 -50 -54 -24 Q-20 -18 0 -40 Z" fill="#22c55e" />
      <path d="M0 -70 Q40 -86 56 -58 Q20 -50 0 -70 Z" fill="#22c55e" />
      <g transform="translate(0 -150)">
        <circle r="46" fill="#a7f3d0" opacity="0.3" />
        {[0, 45, 90, 135, 180, 225, 270, 315].map((a) => (
          <ellipse key={a} cx="0" cy="-24" rx="12" ry="24" fill="#c084fc" transform={`rotate(${a})`} />
        ))}
        <circle r="20" fill="#faf5ff" />
        <path
          d="M-6 -10 V10 M-6 -10 L6 -2 L-6 4 M6 -2 V10"
          stroke="#7e22ce"
          strokeWidth="3"
          fill="none"
          strokeLinecap="round"
        />
      </g>
      <g fill="#fef08a">
        <circle cx="-60" cy="-160" r="3" />
        <circle cx="66" cy="-190" r="2.5" />
        <circle cx="54" cy="-120" r="2" />
      </g>
    </g>
  ),
  pose: { 0: "translate(150 300)", 1: "translate(200 300) scale(0.5)", 2: "translate(150 320) scale(1.4)" },
};

// ---------------------------------------------------------------- Navegantes do Abismo

const navegantesDoAbismo: Tema = {
  ceu: [
    ["#0e7490", "#020617"],
    ["#155e75", "#030712"],
    ["#0c4a6e", "#020617"],
    ["#164e63", "#0b1026"],
  ],
  cenario: (v) => {
    const r = sorteio(900 + v);
    return (
      <>
        <g fill="#ffffff" opacity="0.15">
          {[40, 110, 180, 250].map((x) => (
            <polygon key={x} points={`${x - 10},0 ${x + 10},0 ${x + 40},220 ${x - 20},220`} />
          ))}
        </g>
        <g fill="#67e8f9">
          {Array.from({ length: 18 }, (_, i) => (
            <circle key={i} cx={r() * 300} cy={60 + r() * 300} r={1 + r() * 2.5} opacity={0.4 + r() * 0.4} />
          ))}
        </g>
        <path d="M0 330 L40 300 L80 340 L130 310 L190 350 L240 300 L300 330 V400 H0 Z" fill="#020617" />
        <g transform="translate(240 120)">
          <path d="M-18 0 Q0 -26 18 0 Z" fill="#e879f9" opacity="0.7" />
          {[-12, -4, 4, 12].map((x) => (
            <path
              key={x}
              d={`M${x} 0 q4 14 -2 28`}
              stroke="#e879f9"
              strokeWidth="2"
              fill="none"
              opacity="0.6"
            />
          ))}
        </g>
        <g transform="translate(50 360)" fill="#f472b6">
          <path
            d="M0 0 q-6 -20 0 -34 M0 0 q8 -14 14 -24 M0 0 q-12 -10 -18 -20"
            stroke="#f472b6"
            strokeWidth="3"
            fill="none"
          />
        </g>
      </>
    );
  },
  heroi: (
    <g>
      <polygon points="40,-60 170,-30 170,-90" fill="#fde047" opacity="0.18" />
      <path
        d="M-110 -60 Q-110 -100 -40 -104 H40 Q100 -100 100 -60 Q100 -20 40 -16 H-40 Q-110 -20 -110 -60 Z"
        fill="#92400e"
      />
      <g stroke="#78350f" strokeWidth="2">
        <line x1="-100" y1="-74" x2="94" y2="-74" />
        <line x1="-106" y1="-48" x2="96" y2="-48" />
      </g>
      <rect x="-30" y="-134" width="44" height="32" rx="6" fill="#78350f" />
      <line x1="-4" y1="-134" x2="-4" y2="-160" stroke="#a16207" strokeWidth="4" />
      <line x1="-4" y1="-160" x2="10" y2="-160" stroke="#a16207" strokeWidth="4" />
      {[-70, -30, 10, 50].map((x) => (
        <g key={x}>
          <circle cx={x} cy="-60" r="11" fill="#facc15" stroke="#a16207" strokeWidth="3" />
          <circle cx={x - 3} cy="-63" r="3" fill="#fef9c3" />
        </g>
      ))}
      <g transform="translate(-112 -60)">
        <rect x="-8" y="-8" width="10" height="16" fill="#78350f" />
        {[0, 90, 180, 270].map((a) => (
          <ellipse key={a} cx="-12" cy="0" rx="4" ry="12" fill="#a16207" transform={`rotate(${a} -12 0)`} />
        ))}
      </g>
      <rect x="92" y="-66" width="10" height="12" fill="#fde047" />
      <g fill="#a5f3fc" opacity="0.7">
        <circle cx="-20" cy="-150" r="4" />
        <circle cx="-14" cy="-170" r="3" />
        <circle cx="-22" cy="-188" r="2" />
      </g>
    </g>
  ),
  pose: {
    0: "translate(140 230)",
    1: "translate(190 200) scale(0.5)",
    2: "translate(120 250) scale(1.4)",
    3: "translate(160 240) scale(-0.9 0.9)",
  },
};

// ---------------------------------------------------------------- Colmeia Mecânica

function Hexagono({ x, y, r, cor, traco }: { x: number; y: number; r: number; cor: string; traco: string }) {
  const pts = [0, 60, 120, 180, 240, 300]
    .map((a) => {
      const rad = (a * Math.PI) / 180;
      return `${(x + r * Math.cos(rad)).toFixed(1)},${(y + r * Math.sin(rad)).toFixed(1)}`;
    })
    .join(" ");
  return <polygon points={pts} fill={cor} stroke={traco} strokeWidth="3" />;
}

function Engrenagem({ x, y, r, cor }: { x: number; y: number; r: number; cor: string }) {
  return (
    <g transform={`translate(${x} ${y})`} fill={cor}>
      {Array.from({ length: 8 }, (_, i) => (
        <rect
          key={i}
          x={-r * 0.18}
          y={-r * 1.2}
          width={r * 0.36}
          height={r * 0.4}
          transform={`rotate(${i * 45})`}
        />
      ))}
      <circle r={r} />
      <circle r={r * 0.4} fill="#000000" opacity="0.35" />
    </g>
  );
}

const colmeiaMecanica: Tema = {
  ceu: [
    ["#78350f", "#fcd34d"],
    ["#92400e", "#fde68a"],
    ["#451a03", "#fbbf24"],
    ["#1c1917", "#b45309"],
  ],
  cenario: () => (
    <>
      <g opacity="0.25">
        {Array.from({ length: 5 }, (_, l) =>
          Array.from({ length: 6 }, (_, c) => (
            <Hexagono
              key={`${l}-${c}`}
              x={c * 54 + (l % 2) * 27}
              y={l * 46 + 20}
              r={28}
              cor="none"
              traco="#fef3c7"
            />
          )),
        )}
      </g>
      <Engrenagem x={30} y={360} r={30} cor="#57534e" />
      <Engrenagem x={276} y={330} r={22} cor="#78716c" />
      <rect y="350" width="300" height="50" fill="#292524" opacity="0.7" />
    </>
  ),
  heroi: (
    <g>
      <Hexagono x={-46} y={-40} r={30} cor="#f59e0b" traco="#78350f" />
      <Hexagono x={0} y={-66} r={30} cor="#fbbf24" traco="#78350f" />
      <Hexagono x={46} y={-40} r={30} cor="#f59e0b" traco="#78350f" />
      <path d="M-6 -70 l10 -14 l-4 12 l8 -2 l-10 14 l4 -12 Z" fill="#fef9c3" />
      <g transform="translate(20 -170)">
        <ellipse
          cx="-22"
          cy="-24"
          rx="22"
          ry="14"
          fill="#e0f2fe"
          opacity="0.8"
          transform="rotate(-25 -22 -24)"
        />
        <ellipse
          cx="22"
          cy="-24"
          rx="22"
          ry="14"
          fill="#e0f2fe"
          opacity="0.8"
          transform="rotate(25 22 -24)"
        />
        <ellipse cx="0" cy="0" rx="38" ry="24" fill="#facc15" />
        <rect x="-14" y="-22" width="8" height="44" fill="#1c1917" />
        <rect x="8" y="-22" width="8" height="44" fill="#1c1917" />
        <circle cx="38" cy="-6" r="16" fill="#94a3b8" />
        <circle cx="44" cy="-8" r="6" fill="#22d3ee" />
        <line x1="44" y1="-20" x2="54" y2="-36" stroke="#475569" strokeWidth="3" />
        <circle cx="54" cy="-38" r="4" fill="#ef4444" />
        <polygon points="-38,0 -54,-4 -54,4" fill="#475569" />
      </g>
    </g>
  ),
  pose: { 0: "translate(150 310)", 1: "translate(200 300) scale(0.5)", 2: "translate(140 330) scale(1.45)" },
};

// ---------------------------------------------------------------- Drift Urbano

const driftUrbano: Tema = {
  ceu: [
    ["#0f172a", "#f97316"],
    ["#1e293b", "#fb923c"],
    ["#020617", "#ea580c"],
    ["#172554", "#38bdf8"],
  ],
  cenario: (v) => {
    const r = sorteio(1000 + v);
    return (
      <>
        {Array.from({ length: 10 }, (_, i) => {
          const h = 90 + r() * 110;
          const x = i * 32 - 6;
          return (
            <g key={i}>
              <rect x={x} y={270 - h} width="30" height={h} fill="#1e293b" />
              {Array.from({ length: Math.floor(h / 22) }, (_, j) =>
                r() > 0.55 ? (
                  <rect
                    key={j}
                    x={x + 6 + (j % 2) * 12}
                    y={270 - h + 10 + j * 20}
                    width="6"
                    height="8"
                    fill="#fde68a"
                    opacity="0.8"
                  />
                ) : null,
              )}
            </g>
          );
        })}
        <rect y="268" width="300" height="132" fill="#334155" />
        <g stroke="#f8fafc" strokeWidth="4" strokeDasharray="20 16" opacity="0.6">
          <line x1="0" y1="330" x2="300" y2="330" />
        </g>
        <g stroke="#0f172a" strokeWidth="5" fill="none" opacity="0.6" strokeLinecap="round">
          <path d="M20 390 Q90 340 180 356" />
          <path d="M30 400 Q100 356 190 372" />
        </g>
      </>
    );
  },
  heroi: (
    <g>
      <g fill="#e2e8f0" opacity="0.8">
        <circle cx="-120" cy="-14" r="20" />
        <circle cx="-140" cy="-30" r="16" />
        <circle cx="-150" cy="-6" r="14" />
        <circle cx="-104" cy="-34" r="12" />
      </g>
      <g transform="rotate(-6)">
        <path d="M-100 -22 L-96 -46 L-44 -52 L-18 -76 L42 -76 L76 -50 L104 -44 L106 -22 Z" fill="#facc15" />
        <path d="M-10 -70 L36 -70 L60 -52 L-30 -52 Z" fill="#1e293b" />
        <path d="M-100 -34 H106" stroke="#0f172a" strokeWidth="5" />
        <rect x="-106" y="-58" width="20" height="6" fill="#0f172a" />
        <circle cx="-58" cy="-20" r="20" fill="#0f172a" />
        <circle cx="-58" cy="-20" r="8" fill="#94a3b8" />
        <circle cx="64" cy="-20" r="20" fill="#0f172a" />
        <circle cx="64" cy="-20" r="8" fill="#94a3b8" />
        <rect x="98" y="-46" width="10" height="8" fill="#fef9c3" />
      </g>
    </g>
  ),
  pose: { 0: "translate(160 335)", 1: "translate(200 320) scale(0.5)", 2: "translate(170 340) scale(1.45)" },
};

// ---------------------------------------------------------------- Lenda do Lobo Branco

const lendaDoLoboBranco: Tema = {
  ceu: [
    ["#0f172a", "#475569"],
    ["#1e293b", "#94a3b8"],
    ["#020617", "#334155"],
    ["#1e1b4b", "#0e7490"],
  ],
  cenario: (v) => {
    const r = sorteio(1100 + v);
    return (
      <>
        <Estrelas n={40} semente={111 + v} ate={180} />
        <circle cx={v === 1 ? 80 : 210} cy="100" r="44" fill="#f1f5f9" />
        <circle cx={v === 1 ? 70 : 200} cy="92" r="6" fill="#cbd5e1" />
        <path d="M0 250 L50 190 L100 240 L160 170 L220 230 L300 180 V400 H0 Z" fill="#475569" />
        <path d="M50 190 L64 206 L36 206 Z M160 170 L176 188 L144 188 Z" fill="#f8fafc" />
        <Pinheiro x={20} base={300} h={80} cor="#1e293b" />
        <Pinheiro x={270} base={300} h={90} cor="#1e293b" />
        <path d="M0 296 Q150 270 300 300 V400 H0 Z" fill="#e2e8f0" />
        <g fill="#ffffff">
          {Array.from({ length: 40 }, (_, i) => (
            <circle key={i} cx={r() * 300} cy={r() * 400} r={1 + r() * 1.6} opacity="0.8" />
          ))}
        </g>
      </>
    );
  },
  heroi: (
    <g>
      <path d="M-80 -16 Q-110 -40 -116 -10 Q-104 -20 -86 -4 Z" fill="#e2e8f0" />
      <path
        d="M-84 0 L-70 -60 Q-40 -86 10 -80 L34 -110 L40 -96 L50 -112 L54 -90 Q76 -76 86 -60 L70 -54 L50 -60 L36 -40 L40 0 H24 L20 -34 L-36 -36 L-44 0 H-58 L-60 -40 Z"
        fill="#f8fafc"
      />
      <path d="M-70 -60 Q-40 -86 10 -80 L20 -60 Q-30 -66 -60 -40 Z" fill="#cbd5e1" />
      <circle cx="56" cy="-78" r="3" fill="#0ea5e9" />
      <circle cx="56" cy="-78" r="8" fill="#38bdf8" opacity="0.3" />
      <path d="M84 -60 L90 -56 L80 -54 Z" fill="#1e293b" />
    </g>
  ),
  pose: {
    0: "translate(150 310)",
    1: "translate(210 300) scale(0.5)",
    2: "translate(140 330) scale(1.6)",
    3: "translate(150 310) scale(-0.95 0.95)",
  },
};

// ---------------------------------------------------------------- Torres de Cristal

const torresDeCristal: Tema = {
  ceu: [
    ["#1e3a8a", "#c7d2fe"],
    ["#1e40af", "#e0e7ff"],
    ["#172554", "#a5b4fc"],
    ["#0f172a", "#6366f1"],
  ],
  cenario: (v) => (
    <>
      {v === 3 && <Estrelas n={40} semente={121} ate={200} />}
      <Nuvem x={60} y={80} cor="#ffffff" op={0.5} />
      <path d="M0 290 Q70 260 150 280 T300 276 V400 H0 Z" fill="#65a30d" />
      <path d="M0 320 Q150 300 300 322 V400 H0 Z" fill="#4d7c0f" />
      <path d="M120 400 Q150 340 140 300 Q160 290 170 300 Q190 340 180 400 Z" fill="#a16207" opacity="0.5" />
      <g fill="#7f1d1d">
        {[0, 1, 2].map((i) => (
          <g key={i} transform={`translate(${150 + i * 14} ${294 - i * 4})`}>
            <circle r="5" />
          </g>
        ))}
      </g>
    </>
  ),
  heroi: (
    <g>
      <line x1="-70" y1="-150" x2="70" y2="-120" stroke="#fef08a" strokeWidth="4" opacity="0.9" />
      <line x1="70" y1="-120" x2="20" y2="-30" stroke="#fef08a" strokeWidth="4" opacity="0.9" />
      <line x1="-70" y1="-150" x2="-140" y2="-60" stroke="#fef08a" strokeWidth="3" opacity="0.6" />
      {(
        [
          [-70, 150],
          [70, 120],
        ] as const
      ).map(([x, h]) => (
        <g key={x}>
          <rect x={x - 16} y={-h + 20} width="32" height={h - 20} fill="#64748b" />
          <rect x={x - 22} y="-20" width="44" height="20" fill="#475569" />
          <polygon points={`${x - 18},${-h + 20} ${x},${-h - 24} ${x + 18},${-h + 20}`} fill="#a5f3fc" />
          <polygon
            points={`${x - 18},${-h + 20} ${x},${-h - 24} ${x},${-h + 20}`}
            fill="#ffffff"
            opacity="0.5"
          />
          <circle cx={x} cy={-h} r="18" fill="#a5f3fc" opacity="0.3" />
        </g>
      ))}
    </g>
  ),
  pose: { 0: "translate(150 310)", 1: "translate(190 300) scale(0.5)", 2: "translate(150 330) scale(1.35)" },
};

export const TEMAS_3: Readonly<Record<string, Tema>> = {
  "imperio-das-areias": imperioDasAreias,
  "quebra-cuca-estelar": quebraCucaEstelar,
  "tempestade-de-aco": tempestadeDeAco,
  "jardim-das-runas": jardimDasRunas,
  "navegantes-do-abismo": navegantesDoAbismo,
  "colmeia-mecanica": colmeiaMecanica,
  "drift-urbano": driftUrbano,
  "lenda-do-lobo-branco": lendaDoLoboBranco,
  "torres-de-cristal": torresDeCristal,
};
