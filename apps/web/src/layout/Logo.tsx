/** Marca do GameBug: um besouro com casco de controle de videogame. Decorativa (o nome vem ao lado). */
export function Logo({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true" focusable="false" className={className}>
      <g stroke="#c4b5fd" strokeWidth="1.6" strokeLinecap="round" fill="none">
        <path d="M13 6.5 10.5 3M19 6.5 21.5 3" />
        <path d="M7 14H3.5M7 19 3.5 21M8.5 24 5.5 27.5M25 14h3.5M25 19l3.5 2M23.5 24l3 3.5" />
      </g>
      <circle cx="10.5" cy="3" r="1.3" fill="#c4b5fd" />
      <circle cx="21.5" cy="3" r="1.3" fill="#c4b5fd" />
      <ellipse cx="16" cy="8.5" rx="5" ry="3.6" fill="#7c3aed" />
      <ellipse cx="16" cy="18.5" rx="9.5" ry="10" fill="#a78bfa" />
      <path d="M16 8.8V28.4" stroke="#7c3aed" strokeWidth="1.2" />
      <path d="M10.6 16.2h1.6v-1.6h1.6v1.6h1.6v1.6h-1.6v1.6h-1.6v-1.6h-1.6Z" fill="#1e1b4b" />
      <circle cx="19.6" cy="15.6" r="1.25" fill="#f43f5e" />
      <circle cx="21.8" cy="18.4" r="1.25" fill="#facc15" />
      <circle cx="13" cy="23.2" r="1" fill="#1e1b4b" opacity="0.5" />
      <circle cx="19.5" cy="23.4" r="1" fill="#1e1b4b" opacity="0.5" />
    </svg>
  );
}
