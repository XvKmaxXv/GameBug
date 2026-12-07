export const PLAYER_CARD_TAG = "gb-cartao-jogador";

const ESTILO = `
  :host { display: block; max-width: 22rem; font-family: system-ui, sans-serif; color: #e2e8f0; }
  .cartao { border: 1px solid #334155; border-radius: 0.75rem; background: #0f172a; padding: 1.25rem; display: flex; flex-direction: column; gap: 1rem; }
  .topo { display: flex; align-items: center; gap: 0.75rem; }
  .foto { width: 64px; height: 64px; border-radius: 9999px; background: #6d28d9; color: #fff; display: flex; align-items: center; justify-content: center; font-size: 1.5rem; font-weight: 600; overflow: hidden; flex-shrink: 0; }
  .foto img { width: 100%; height: 100%; object-fit: cover; }
  .nome { margin: 0; font-size: 1.125rem; font-weight: 700; color: #fff; overflow-wrap: anywhere; }
  .desde { margin: 0; font-size: 0.8rem; color: #94a3b8; }
  .numeros { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(3, 1fr); gap: 0.5rem; text-align: center; }
  .numeros strong { display: block; font-size: 1.25rem; color: #fff; }
  .numeros span { font-size: 0.7rem; color: #94a3b8; }
  .perfil { display: flex; align-items: center; justify-content: space-between; gap: 1rem; font-size: 0.875rem; }
  [role="switch"] { position: relative; width: 2.75rem; height: 1.5rem; border: 0; border-radius: 9999px; background: #334155; cursor: pointer; padding: 0; }
  [role="switch"][aria-checked="true"] { background: #7c3aed; }
  [role="switch"]::after { content: ""; position: absolute; top: 2px; left: 2px; width: 1.25rem; height: 1.25rem; border-radius: 9999px; background: #fff; transition: transform 0.15s; }
  [role="switch"][aria-checked="true"]::after { transform: translateX(1.25rem); }
  [role="switch"]:focus-visible { outline: 2px solid #a78bfa; outline-offset: 2px; }
  [role="status"] { margin: 0; min-height: 1.1em; font-size: 0.8rem; color: #94a3b8; }
`;

const ESTADOS: Readonly<Record<string, string>> = { salvo: "Salvo", erro: "Não foi possível salvar." };

/**
 * Cartão do jogador: Custom Element com Shadow DOM aberto. Recebe os dados por atributos e não
 * guarda estado próprio: o switch "Perfil público" só dispara `gb-alterar`; quem o usa decide
 * o novo valor e o devolve pelo atributo `perfil-publico`.
 */
export class PlayerCardElement extends HTMLElement {
  static readonly observedAttributes = [
    "nome",
    "iniciais",
    "avatar",
    "membro-desde",
    "biblioteca",
    "lista-desejos",
    "pedidos",
    "perfil-publico",
    "estado",
  ];

  private readonly raiz: ShadowRoot;
  private readonly foto = document.createElement("div");
  private readonly nome = document.createElement("h2");
  private readonly desde = document.createElement("p");
  private readonly numeros = {
    biblioteca: document.createElement("strong"),
    "lista-desejos": document.createElement("strong"),
    pedidos: document.createElement("strong"),
  };
  private readonly interruptor = document.createElement("button");
  private readonly status = document.createElement("p");

  constructor() {
    super();
    this.raiz = this.attachShadow({ mode: "open" });
    const estilo = document.createElement("style");
    estilo.textContent = ESTILO;

    this.foto.className = "foto";
    this.nome.className = "nome";
    this.desde.className = "desde";
    const topo = document.createElement("div");
    topo.className = "topo";
    const identidade = document.createElement("div");
    identidade.append(this.nome, this.desde);
    topo.append(this.foto, identidade);

    const lista = document.createElement("ul");
    lista.className = "numeros";
    const rotulos: [keyof typeof this.numeros, string][] = [
      ["biblioteca", "Jogos na biblioteca"],
      ["lista-desejos", "Lista de desejos"],
      ["pedidos", "Pedidos"],
    ];
    for (const [chave, rotulo] of rotulos) {
      const item = document.createElement("li");
      const legenda = document.createElement("span");
      legenda.textContent = rotulo;
      item.append(this.numeros[chave], legenda);
      lista.append(item);
    }

    const perfil = document.createElement("div");
    perfil.className = "perfil";
    const rotuloSwitch = document.createElement("span");
    rotuloSwitch.id = "rotulo-perfil-publico";
    rotuloSwitch.textContent = "Perfil público";
    this.interruptor.type = "button";
    this.interruptor.setAttribute("role", "switch");
    this.interruptor.setAttribute("aria-labelledby", rotuloSwitch.id);
    this.interruptor.addEventListener("click", () => {
      const novo = this.interruptor.getAttribute("aria-checked") !== "true";
      this.dispatchEvent(
        new CustomEvent("gb-alterar", {
          detail: { perfil_publico: novo },
          bubbles: true,
          composed: true,
        }),
      );
    });
    perfil.append(rotuloSwitch, this.interruptor);

    this.status.setAttribute("role", "status");

    const cartao = document.createElement("article");
    cartao.className = "cartao";
    cartao.append(topo, lista, perfil, this.status);
    this.raiz.append(estilo, cartao);
    this.atualizar();
  }

  attributeChangedCallback(): void {
    this.atualizar();
  }

  private atualizar(): void {
    const attr = (n: string) => this.getAttribute(n) ?? "";
    this.nome.textContent = attr("nome");
    this.desde.textContent = `Membro desde ${attr("membro-desde")}`;
    const avatar = attr("avatar");
    if (avatar) {
      const img = this.foto.querySelector("img") ?? document.createElement("img");
      img.alt = "Foto de perfil";
      if (img.getAttribute("src") !== avatar) img.setAttribute("src", avatar);
      if (!img.isConnected) this.foto.replaceChildren(img);
    } else {
      this.foto.replaceChildren(document.createTextNode(attr("iniciais")));
    }
    for (const [chave, el] of Object.entries(this.numeros)) el.textContent = attr(chave);
    this.interruptor.setAttribute("aria-checked", String(attr("perfil-publico") === "true"));
    this.status.textContent = ESTADOS[attr("estado")] ?? "";
  }
}

/** Registra o elemento (uma vez só). */
export function definePlayerCard(): void {
  if (!customElements.get(PLAYER_CARD_TAG)) customElements.define(PLAYER_CARD_TAG, PlayerCardElement);
}
