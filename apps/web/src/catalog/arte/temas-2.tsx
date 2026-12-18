import { Estrelas, Nuvem, sorteio, type Tema } from "./base";

// ---------------------------------------------------------------- Estrela de Ferro

const estrelaDeFerro: Tema = {
  ceu: [
    ["#0b1026", "#155e75"],
    ["#020617", "#164e63"],
    ["#111827", "#0e7490"],
    ["#1e1b4b", "#9d174d"],
  ],
  cenario: (v) => {
    const r = sorteio(300 + v);
    return (
      <>
        <Estrelas n={70} semente={31 + v} ate={300} />
        <g transform={`translate(${v === 1 ? 80 : 228} ${v === 2 ? 80 : 108})`} opacity="0.75">
          <circle r="70" fill="none" stroke="#64748b" strokeWidth="10" />
          <circle r="18" fill="#475569" />
          {[0, 60, 120, 180, 240, 300].map((a) => (
            <line
              key={a}
              x1="0"
              y1="18"
              x2="0"
              y2="66"
              stroke="#475569"
              strokeWidth="4"
              transform={`rotate(${a})`}
            />
          ))}
        </g>
        <g fill="#64748b">
          {Array.from({ length: 8 }, (_, i) => (
            <rect
              key={i}
              x={r() * 290}
              y={140 + r() * 140}
              width={4 + r() * 8}
              height={3 + r() * 6}
              transform={`rotate(${r() * 90})`}
              opacity={0.6}
            />
          ))}
        </g>
        <rect y="310" width="300" height="90" fill="#1f2937" />
        <g stroke="#374151" strokeWidth="2">
          {[330, 352, 378].map((y) => (
            <line key={y} x1="0" y1={y} x2="300" y2={y} />
          ))}
          {[-60, 0, 60, 120, 180, 240, 300, 360].map((x) => (
            <line key={x} x1={150 + (x - 150) * 0.6} y1="310" x2={x} y2="400" />
          ))}
        </g>
        <rect y="306" width="300" height="6" fill="#facc15" opacity="0.8" />
      </>
    );
  },
  heroi: (
    <g>
      <rect x="-42" y="-72" width="26" height="72" fill="#64748b" />
      <rect x="16" y="-72" width="26" height="72" fill="#78716c" />
      <rect x="-50" y="-12" width="40" height="12" rx="3" fill="#334155" />
      <rect x="10" y="-12" width="40" height="12" rx="3" fill="#334155" />
      <rect x="-88" y="-156" width="26" height="72" rx="8" fill="#64748b" />
      <circle cx="-75" cy="-80" r="12" fill="#475569" />
      <rect x="-60" y="-162" width="120" height="94" rx="10" fill="#94a3b8" />
      <rect x="-48" y="-152" width="40" height="34" fill="#b45309" opacity="0.9" />
      <g fill="#1f2937">
        <circle cx="-44" cy="-148" r="2.5" />
        <circle cx="-12" cy="-148" r="2.5" />
        <circle cx="-44" cy="-122" r="2.5" />
        <circle cx="-12" cy="-122" r="2.5" />
      </g>
      <rect x="-40" y="-100" width="60" height="8" rx="2" fill="#475569" />
      <circle cx="24" cy="-128" r="13" fill="#22d3ee" />
      <circle cx="24" cy="-128" r="20" fill="#22d3ee" opacity="0.2" />
      <rect x="-30" y="-208" width="60" height="44" rx="8" fill="#cbd5e1" />
      <rect x="-22" y="-194" width="44" height="14" rx="7" fill="#22d3ee" />
      <line x1="18" y1="-208" x2="28" y2="-232" stroke="#94a3b8" strokeWidth="3" />
      <circle cx="28" cy="-234" r="5" fill="#f43f5e" />
      <rect x="58" y="-152" width="32" height="32" rx="6" fill="#475569" />
      <rect x="86" y="-146" width="54" height="18" rx="4" fill="#334155" />
      <circle cx="144" cy="-137" r="9" fill="#fb923c" />
      <circle cx="144" cy="-137" r="16" fill="#fb923c" opacity="0.25" />
    </g>
  ),
  pose: { 0: "translate(135 330)", 1: "translate(200 318) scale(0.5)", 2: "translate(120 330) scale(1.5)" },
};

// ---------------------------------------------------------------- Vale dos Ecos

function Nota({ x, y, s = 1 }: { x: number; y: number; s?: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`} fill="#fef3c7">
      <ellipse cx="0" cy="0" rx="8" ry="6" transform="rotate(-20)" />
      <rect x="5" y="-30" width="3" height="30" />
      <path d="M8 -30 Q22 -24 18 -10 Q16 -20 8 -22 Z" />
    </g>
  );
}

const valeDosEcos: Tema = {
  ceu: [
    ["#0f766e", "#fbcfe8"],
    ["#155e75", "#fde68a"],
    ["#134e4a", "#f9a8d4"],
    ["#1e1b4b", "#5eead4"],
  ],
  cenario: (v) => (
    <>
      {v === 3 && <Estrelas n={50} semente={77} ate={180} />}
      <path
        d="M0 230 L60 170 L110 210 L150 150 L200 212 L250 172 L300 225 V330 H0 Z"
        fill="#14b8a6"
        opacity="0.55"
      />
      <path d="M0 120 L60 80 L120 170 L150 330 L0 330 Z" fill="#115e59" />
      <path d="M300 100 L240 70 L185 160 L150 330 L300 330 Z" fill="#134e4a" />
      <path d="M60 80 L75 98 L50 100 Z M240 70 L255 90 L228 88 Z" fill="#f0fdfa" opacity="0.8" />
      <rect y="328" width="300" height="72" fill="#0f3d3a" />
      <path d="M128 328 Q150 360 128 400 H176 Q194 360 172 328 Z" fill="#67e8f9" opacity="0.85" />
      <ellipse cx="150" cy="300" rx="190" ry="18" fill="#ffffff" opacity="0.14" />
    </>
  ),
  heroi: (
    <g>
      {[0, 1, 2].map((i) => (
        <path
          key={i}
          d={`M${-130 + i * 14} -92 Q0 ${-196 + i * 22} ${130 - i * 14} -92`}
          stroke="#fef3c7"
          strokeWidth={6 - i * 1.5}
          fill="none"
          opacity={0.95 - i * 0.28}
          strokeLinecap="round"
        />
      ))}
      <Nota x={-60} y={-188} />
      <Nota x={34} y={-206} s={1.2} />
      <Nota x={92} y={-168} s={0.8} />
      <g fill="#0f172a">
        <circle cx="-104" cy="-118" r="6" />
        <path d="M-110 -112 L-98 -112 L-96 -96 L-112 -96 Z" />
      </g>
    </g>
  ),
  pose: { 1: "translate(150 300) scale(0.6)", 2: "translate(150 330) scale(1.4)" },
};

// ---------------------------------------------------------------- Cidadela Sombria

function Morcego({ x, y, s = 1 }: { x: number; y: number; s?: number }) {
  return (
    <path
      transform={`translate(${x} ${y}) scale(${s})`}
      d="M0 0 Q6 -8 12 -2 Q15 -6 18 -2 Q24 -8 30 0 Q22 0 18 6 Q15 2 12 6 Q8 0 0 0 Z"
      fill="#000000"
    />
  );
}

function Torreao({ x, w, h }: { x: number; w: number; h: number }) {
  const ameias = Math.floor(w / 10);
  return (
    <g fill="#0b0f19">
      <rect x={x} y={-h} width={w} height={h} />
      {Array.from({ length: ameias }, (_, i) =>
        i % 2 === 0 ? <rect key={i} x={x + i * 10} y={-h - 10} width="10" height="10" /> : null,
      )}
    </g>
  );
}

const cidadelaSombria: Tema = {
  ceu: [
    ["#030712", "#1f2937"],
    ["#0a0a0a", "#14532d"],
    ["#030712", "#374151"],
    ["#1c1917", "#7f1d1d"],
  ],
  cenario: (v) => {
    const topo = ["#030712", "#0a0a0a", "#030712", "#1c1917"][v];
    return (
      <>
        <Estrelas n={30} semente={51 + v} ate={160} />
        <circle cx="70" cy="80" r="26" fill="#e5e7eb" opacity="0.85" />
        <circle cx="82" cy="72" r="24" fill={topo} />
        <Morcego x={180} y={70} />
        <Morcego x={225} y={95} s={0.7} />
        <Morcego x={120} y={120} s={0.6} />
        <path d="M0 320 Q80 290 150 300 T300 312 V400 H0 Z" fill="#111827" />
        <ellipse cx="150" cy="320" rx="200" ry="20" fill="#9ca3af" opacity="0.12" />
      </>
    );
  },
  heroi: (
    <g>
      <Torreao x={-110} w={44} h={140} />
      <Torreao x={66} w={44} h={155} />
      <Torreao x={-62} w={124} h={175} />
      <polygon points="-110,-150 -88,-196 -66,-150" fill="#0b0f19" />
      <polygon points="66,-165 88,-214 110,-165" fill="#0b0f19" />
      <path d="M-22 0 V-40 Q0 -64 22 -40 V0 Z" fill="#000000" />
      <rect x="22" y="-128" width="12" height="18" fill="#fde047" />
      <rect x="16" y="-134" width="24" height="30" rx="4" fill="#fde047" opacity="0.25" />
      <g fill="#1f2937">
        <rect x="-34" y="-128" width="10" height="16" />
        <rect x="-92" y="-100" width="8" height="14" />
        <rect x="84" y="-110" width="8" height="14" />
      </g>
      <path d="M-50 -170 L-40 -140 L-48 -120" stroke="#1f2937" strokeWidth="2" fill="none" />
    </g>
  ),
  pose: { 0: "translate(150 325)", 1: "translate(215 312) scale(0.5)", 2: "translate(150 330) scale(1.5)" },
};

// ---------------------------------------------------------------- Copa das Nuvens

function IlhaPequena({ x, y, s }: { x: number; y: number; s: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`}>
      <polygon points="-40,0 40,0 10,40 -12,32" fill="#78716c" />
      <ellipse cx="0" cy="0" rx="42" ry="9" fill="#4ade80" />
    </g>
  );
}

const copaDasNuvens: Tema = {
  ceu: [
    ["#0284c7", "#bae6fd"],
    ["#0ea5e9", "#e0f2fe"],
    ["#0369a1", "#7dd3fc"],
    ["#7c3aed", "#fda4af"],
  ],
  cenario: (v) => (
    <>
      <Nuvem x={60} y={70} s={1.2} cor="#ffffff" op={0.9} />
      <Nuvem x={250} y={150} s={0.9} cor="#ffffff" op={0.8} />
      <IlhaPequena x={v === 1 ? 70 : 240} y={70} s={0.7} />
      <IlhaPequena x={50} y={210} s={0.5} />
      <g stroke="#ffffff" strokeWidth="3" fill="none" opacity="0.6" strokeLinecap="round">
        <path d="M10 130 q30 -12 60 0 t60 0" />
        <path d="M180 250 q30 -12 60 0 t50 0" />
      </g>
      <Nuvem x={40} y={380} s={1.6} cor="#ffffff" op={0.95} />
      <Nuvem x={250} y={390} s={1.8} cor="#ffffff" op={0.95} />
    </>
  ),
  heroi: (
    <g>
      <polygon points="-120,-40 120,-40 72,28 22,84 -30,62 -82,22" fill="#78716c" />
      <polygon points="-120,-40 120,-40 100,-20 -100,-20" fill="#92400e" />
      <ellipse cx="0" cy="-44" rx="126" ry="22" fill="#4ade80" />
      <ellipse cx="0" cy="-44" rx="70" ry="10" fill="none" stroke="#ffffff" strokeWidth="2.5" opacity="0.8" />
      <g stroke="#ffffff" strokeWidth="4" fill="none">
        <path d="M62 -48 V-108 H110 V-58" />
      </g>
      <g stroke="#ffffff" strokeWidth="1" opacity="0.6">
        {[72, 82, 92, 102].map((x) => (
          <line key={x} x1={x} y1="-106" x2={x} y2="-56" />
        ))}
        {[-96, -86, -76, -66].map((y) => (
          <line key={y} x1="64" y1={y} x2="108" y2={y} />
        ))}
      </g>
      <path d="M-40 -94 Q-62 -118 -50 -92 Q-64 -100 -44 -84 Z" fill="#ffffff" />
      <path d="M-2 -94 Q20 -118 8 -92 Q22 -100 2 -84 Z" fill="#ffffff" />
      <circle cx="-20" cy="-86" r="15" fill="#ffffff" />
      <polygon points="-20,-94 -13,-89 -16,-81 -24,-81 -27,-89" fill="#111827" />
    </g>
  ),
  pose: {
    0: "translate(150 280)",
    1: "translate(215 270) scale(0.5)",
    2: "translate(150 255) scale(1.6)",
    3: "translate(140 285) scale(-0.9 0.9)",
  },
};

// ---------------------------------------------------------------- Reino de Quartzo

function Cristal({ x, h, w, cor, luz }: { x: number; h: number; w: number; cor: string; luz: string }) {
  return (
    <g>
      <polygon
        points={`${x - w},0 ${x - w},${-h} ${x},${-h - w * 1.3} ${x + w},${-h} ${x + w},0`}
        fill={cor}
      />
      <polygon points={`${x - w},0 ${x - w},${-h} ${x},${-h - w * 1.3} ${x},0`} fill={luz} opacity="0.5" />
    </g>
  );
}

const reinoDeQuartzo: Tema = {
  ceu: [
    ["#4c1d95", "#f5d0fe"],
    ["#581c87", "#fbcfe8"],
    ["#3b0764", "#e9d5ff"],
    ["#0f172a", "#7e22ce"],
  ],
  cenario: (v) => (
    <>
      {v === 3 && <Estrelas n={50} semente={61} ate={200} />}
      <path d="M0 270 Q70 230 150 262 T300 250 V400 H0 Z" fill="#a855f7" opacity="0.6" />
      <path d="M0 322 Q150 300 300 324 V400 H0 Z" fill="#6b21a8" />
      <g transform="translate(40 322)">
        <path d="M-30 0 V-30 Q0 -58 30 -30 V0 Z" fill="#2e1065" />
        <line x1="-14" y1="0" x2="-40" y2="78" stroke="#a8a29e" strokeWidth="3" />
        <line x1="14" y1="0" x2="40" y2="78" stroke="#a8a29e" strokeWidth="3" />
      </g>
      <Cristal x={250} h={20} w={7} cor="#67e8f9" luz="#ffffff" />
      <g transform="translate(0 340)">
        <Cristal x={260} h={22} w={8} cor="#67e8f9" luz="#ffffff" />
        <Cristal x={280} h={14} w={6} cor="#f472b6" luz="#ffffff" />
        <Cristal x={95} h={16} w={6} cor="#c084fc" luz="#ffffff" />
      </g>
    </>
  ),
  heroi: (
    <g>
      <Cristal x={-82} h={80} w={16} cor="#67e8f9" luz="#ffffff" />
      <Cristal x={82} h={80} w={16} cor="#67e8f9" luz="#ffffff" />
      <Cristal x={-44} h={122} w={20} cor="#c084fc" luz="#ffffff" />
      <Cristal x={44} h={122} w={20} cor="#c084fc" luz="#ffffff" />
      <Cristal x={0} h={170} w={26} cor="#f472b6" luz="#ffffff" />
      <rect x="-104" y="-40" width="208" height="40" fill="#7e22ce" />
      <path d="M-14 0 V-22 Q0 -36 14 -22 V0 Z" fill="#2e1065" />
      <g fill="#ffffff">
        <path d="M-60 -170 l3 8 l8 3 l-8 3 l-3 8 l-3 -8 l-8 -3 l8 -3 Z" />
        <path d="M70 -150 l2 6 l6 2 l-6 2 l-2 6 l-2 -6 l-6 -2 l6 -2 Z" />
      </g>
    </g>
  ),
  pose: { 0: "translate(150 330)" },
};

// ---------------------------------------------------------------- Labirinto de Vidro

type Ponto = readonly [number, number];
const iso = ([i, j]: Ponto): Ponto => [(i - j) * 17, (i + j) * 9 - 150];
const CHAO: readonly Ponto[] = [
  [0, 0],
  [8, 0],
  [8, 8],
  [0, 8],
];
const PAREDES: readonly (readonly [Ponto, Ponto])[] = [
  [
    [0, 0],
    [8, 0],
  ],
  [
    [0, 0],
    [0, 8],
  ],
  [
    [2, 0],
    [2, 4],
  ],
  [
    [0, 6],
    [2, 6],
  ],
  [
    [2, 4],
    [4, 4],
  ],
  [
    [4, 2],
    [6, 2],
  ],
  [
    [6, 2],
    [6, 6],
  ],
  [
    [8, 0],
    [8, 6],
  ],
  [
    [4, 4],
    [4, 8],
  ],
  [
    [4, 6],
    [6, 6],
  ],
  [
    [0, 8],
    [2, 8],
  ],
  [
    [6, 8],
    [8, 8],
  ],
];

function Parede({ a, b }: { a: Ponto; b: Ponto }) {
  const [x1, y1] = iso(a);
  const [x2, y2] = iso(b);
  const alt = 18;
  return (
    <g>
      <polygon
        points={`${x1},${y1} ${x2},${y2} ${x2},${y2 - alt} ${x1},${y1 - alt}`}
        fill="#e0f2fe"
        opacity="0.35"
      />
      <line x1={x1} y1={y1 - alt} x2={x2} y2={y2 - alt} stroke="#ffffff" strokeWidth="2.5" />
      <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="#ffffff" strokeWidth="1" opacity="0.6" />
    </g>
  );
}

const labirintoDeVidro: Tema = {
  ceu: [
    ["#0e7490", "#cffafe"],
    ["#155e75", "#ecfeff"],
    ["#164e63", "#a5f3fc"],
    ["#312e81", "#67e8f9"],
  ],
  cenario: () => (
    <>
      <rect y="248" width="300" height="152" fill="#a5f3fc" opacity="0.35" />
      <line x1="0" y1="248" x2="300" y2="248" stroke="#ffffff" strokeWidth="2" opacity="0.6" />
      <g fill="#ffffff" opacity="0.7">
        <path d="M40 90 l3 9 l9 3 l-9 3 l-3 9 l-3 -9 l-9 -3 l9 -3 Z" />
        <path d="M250 60 l2 6 l6 2 l-6 2 l-2 6 l-2 -6 l-6 -2 l6 -2 Z" />
      </g>
    </>
  ),
  heroi: (
    <g>
      <polygon points={CHAO.map((p) => iso(p).join(",")).join(" ")} fill="#0e7490" opacity="0.35" />
      {[...PAREDES]
        .sort((p, q) => p[0][0] + p[0][1] + p[1][0] + p[1][1] - (q[0][0] + q[0][1] + q[1][0] + q[1][1]))
        .map(([a, b], i) => (
          <Parede key={i} a={a} b={b} />
        ))}
      <circle cx={iso([1, 7])[0]} cy={iso([1, 7])[1] - 8} r="7" fill="#f43f5e" />
      <g transform={`translate(${iso([7, 7])[0]} ${iso([7, 7])[1] - 14})`}>
        <circle r="16" fill="#fde047" opacity="0.3" />
        <polygon points="0,-10 8,0 0,10 -8,0" fill="#fde047" />
      </g>
    </g>
  ),
  pose: { 0: "translate(150 320)", 1: "translate(150 300) scale(0.6)", 2: "translate(130 330) scale(1.6)" },
};

// ---------------------------------------------------------------- Fronteira Carmesim

const fronteiraCarmesim: Tema = {
  ceu: [
    ["#7f1d1d", "#fb923c"],
    ["#991b1b", "#fdba74"],
    ["#450a0a", "#f97316"],
    ["#1c1917", "#b91c1c"],
  ],
  cenario: (v) => {
    const r = sorteio(410 + v);
    return (
      <>
        <circle cx={v === 1 ? 70 : 220} cy="70" r="18" fill="#fed7aa" opacity="0.85" />
        <circle cx={v === 1 ? 110 : 256} cy="110" r="9" fill="#fecaca" opacity="0.8" />
        <path
          d="M0 250 H40 L50 200 H110 L120 250 H180 L188 220 H240 L250 250 H300 V330 H0 Z"
          fill="#9a3412"
        />
        <path d="M0 290 H70 L78 262 H130 L140 290 H300 V330 H0 Z" fill="#7c2d12" />
        <g transform="translate(262 250)">
          <line x1="0" y1="0" x2="0" y2="-60" stroke="#292524" strokeWidth="3" />
          <path d="M-10 0 L0 -60 L10 0" stroke="#292524" strokeWidth="2" fill="none" />
          <circle cx="0" cy="-62" r="4" fill="#22d3ee" />
        </g>
        <rect y="318" width="300" height="82" fill="#c2410c" />
        <g stroke="#fed7aa" strokeWidth="2" opacity="0.25" strokeLinecap="round">
          {Array.from({ length: 16 }, (_, i) => {
            const x = r() * 300;
            const y = 180 + r() * 200;
            return <line key={i} x1={x} y1={y} x2={x + 40 + r() * 30} y2={y - 4} />;
          })}
        </g>
      </>
    );
  },
  heroi: (
    <g>
      <path d="M-18 -138 C-62 -120 -84 -70 -76 -40 L-10 -70 Z" fill="#b91c1c" />
      <rect x="-17" y="-72" width="13" height="72" fill="#1f2937" />
      <rect x="4" y="-72" width="13" height="72" fill="#1f2937" />
      <rect x="-20" y="-6" width="18" height="6" fill="#111827" />
      <rect x="2" y="-6" width="18" height="6" fill="#111827" />
      <rect x="-22" y="-142" width="44" height="76" rx="8" fill="#374151" />
      <rect x="-22" y="-84" width="44" height="6" fill="#78350f" />
      <path d="M-20 -140 Q0 -128 20 -140 L18 -126 Q0 -118 -18 -126 Z" fill="#fbbf24" />
      <circle cx="0" cy="-160" r="19" fill="#e5e7eb" />
      <path d="M-4 -168 H17 Q20 -160 14 -152 H-4 Z" fill="#0ea5e9" />
      <g transform="rotate(-14 20 -112)">
        <rect x="14" y="-118" width="76" height="9" rx="2" fill="#111827" />
        <rect x="30" y="-110" width="10" height="16" fill="#111827" />
      </g>
      <rect x="-30" y="-130" width="10" height="44" rx="4" fill="#374151" />
    </g>
  ),
  pose: { 0: "translate(140 335)", 1: "translate(210 322) scale(0.45)", 2: "translate(140 360) scale(1.55)" },
};

// ---------------------------------------------------------------- Crônicas de Âmbar

const LOMBADAS = ["#7f1d1d", "#1e3a8a", "#14532d", "#78350f", "#581c87", "#9a3412", "#0f766e"];

const cronicasDeAmbar: Tema = {
  ceu: [
    ["#451a03", "#b45309"],
    ["#3f1d0b", "#92400e"],
    ["#292524", "#d97706"],
    ["#1e1b4b", "#78350f"],
  ],
  cenario: (v) => {
    const r = sorteio(520 + v);
    return (
      <>
        {[70, 150, 230].map((base) => (
          <g key={base}>
            {(() => {
              let x = 4;
              const livros = [];
              while (x < 296) {
                const w = 9 + r() * 10;
                const h = 44 + r() * 22;
                livros.push(
                  <rect
                    key={x}
                    x={x}
                    y={base - h}
                    width={w - 2}
                    height={h}
                    fill={LOMBADAS[Math.floor(r() * LOMBADAS.length)]}
                    opacity={0.75}
                  />,
                );
                x += w;
              }
              return livros;
            })()}
            <rect x="0" y={base} width="300" height="8" fill="#3f1d0b" />
          </g>
        ))}
        <rect y="300" width="300" height="100" fill="#292524" />
        <g fill="#fde68a">
          {Array.from({ length: 14 }, (_, i) => (
            <circle key={i} cx={r() * 300} cy={r() * 300} r={1 + r()} opacity={0.4} />
          ))}
        </g>
      </>
    );
  },
  heroi: (
    <g>
      <polygon points="-46,0 46,0 32,-40 -32,-40" fill="#3f1d0b" />
      <g transform="translate(0 -40)">
        <path d="M0 -60 Q-64 -82 -126 -66 L-126 0 Q-64 -16 0 6 Z" fill="#7c2d12" />
        <path d="M0 -60 Q64 -82 126 -66 L126 0 Q64 -16 0 6 Z" fill="#7c2d12" />
        <path d="M0 -64 Q-60 -84 -118 -70 L-118 -6 Q-60 -20 0 0 Z" fill="#fef3c7" />
        <path d="M0 -64 Q60 -84 118 -70 L118 -6 Q60 -20 0 0 Z" fill="#fde68a" />
        <g stroke="#78350f" strokeWidth="2">
          {[0, 1, 2, 3, 4].map((i) => (
            <line key={`e${i}`} x1="-104" y1={-58 + i * 11} x2="-16" y2={-52 + i * 11} opacity="0.65" />
          ))}
          {[0, 1, 2, 3, 4].map((i) => (
            <line
              key={`d${i}`}
              x1="16"
              y1={-52 + i * 11}
              x2={104 - i * 18}
              y2={-58 + i * 11}
              opacity={0.6 - i * 0.12}
            />
          ))}
        </g>
      </g>
      <g transform="translate(0 -170)">
        <circle r="34" fill="#f59e0b" opacity="0.25" />
        <polygon points="0,-24 20,-12 20,12 0,24 -20,12 -20,-12" fill="#f59e0b" />
        <polygon points="0,-24 20,-12 0,0 -20,-12" fill="#fde68a" opacity="0.7" />
      </g>
    </g>
  ),
  pose: { 0: "translate(150 335)", 1: "translate(200 318) scale(0.5)", 2: "translate(150 320) scale(1.35)" },
};

// ---------------------------------------------------------------- Pista Neon

const pistaNeon: Tema = {
  ceu: [
    ["#1e1b4b", "#db2777"],
    ["#0f172a", "#7c3aed"],
    ["#2e1065", "#f472b6"],
    ["#020617", "#0891b2"],
  ],
  cenario: (v) => {
    const r = sorteio(610 + v);
    const faixa = ["#1e1b4b", "#0f172a", "#2e1065", "#020617"][v];
    return (
      <>
        <Estrelas n={30} semente={63 + v} ate={120} />
        <circle cx="150" cy="190" r="62" fill="#fbbf24" />
        {[0, 1, 2, 3, 4].map((i) => (
          <rect key={i} x="80" y={196 + i * 11} width="140" height={2 + i * 1.5} fill={faixa} />
        ))}
        {Array.from({ length: 14 }, (_, i) => {
          const h = 40 + r() * 90;
          const x = i * 22 - 4;
          return (
            <g key={i}>
              <rect x={x} y={240 - h} width="20" height={h} fill="#0f0a1e" />
              {r() > 0.45 && (
                <rect
                  x={x + 4}
                  y={240 - h + 10}
                  width="12"
                  height="4"
                  fill={r() > 0.5 ? "#22d3ee" : "#f472b6"}
                />
              )}
            </g>
          );
        })}
        <rect y="238" width="300" height="162" fill="#0b0618" />
        <polygon points="126,240 174,240 300,400 0,400" fill="#111827" />
        <line x1="126" y1="240" x2="0" y2="400" stroke="#22d3ee" strokeWidth="3" />
        <line x1="174" y1="240" x2="300" y2="400" stroke="#f472b6" strokeWidth="3" />
        <g stroke="#fde047" strokeWidth="3">
          <line x1="150" y1="250" x2="150" y2="262" />
          <line x1="150" y1="280" x2="150" y2="298" />
          <line x1="150" y1="322" x2="150" y2="348" />
          <line x1="150" y1="376" x2="150" y2="400" />
        </g>
      </>
    );
  },
  heroi: (
    <g>
      <g stroke="#22d3ee" strokeWidth="2" opacity="0.6" strokeLinecap="round">
        <line x1="-170" y1="-40" x2="-124" y2="-40" />
        <line x1="-160" y1="-26" x2="-122" y2="-26" />
        <line x1="-176" y1="-54" x2="-140" y2="-54" />
      </g>
      <ellipse cx="0" cy="2" rx="112" ry="8" fill="#22d3ee" opacity="0.5" />
      <path
        d="M-110 -22 L-104 -44 L-50 -52 L-20 -74 L40 -74 L80 -50 L112 -42 L114 -22 Z"
        fill="#0f172a"
        stroke="#22d3ee"
        strokeWidth="3"
      />
      <path d="M-12 -68 L36 -68 L62 -51 L-38 -51 Z" fill="#a5b4fc" opacity="0.6" />
      <line x1="-100" y1="-34" x2="110" y2="-34" stroke="#f472b6" strokeWidth="3" />
      <rect x="-112" y="-42" width="8" height="8" fill="#ef4444" />
      <circle cx="-60" cy="-20" r="20" fill="#000000" />
      <circle cx="-60" cy="-20" r="9" fill="none" stroke="#e879f9" strokeWidth="3" />
      <circle cx="64" cy="-20" r="20" fill="#000000" />
      <circle cx="64" cy="-20" r="9" fill="none" stroke="#e879f9" strokeWidth="3" />
    </g>
  ),
  pose: {
    0: "translate(150 340)",
    1: "translate(150 290) scale(0.45)",
    3: "translate(150 345) scale(-0.9 0.9)",
  },
};

export const TEMAS_2: Readonly<Record<string, Tema>> = {
  "estrela-de-ferro": estrelaDeFerro,
  "vale-dos-ecos": valeDosEcos,
  "cidadela-sombria": cidadelaSombria,
  "copa-das-nuvens": copaDasNuvens,
  "reino-de-quartzo": reinoDeQuartzo,
  "labirinto-de-vidro": labirintoDeVidro,
  "fronteira-carmesim": fronteiraCarmesim,
  "cronicas-de-ambar": cronicasDeAmbar,
  "pista-neon": pistaNeon,
};
