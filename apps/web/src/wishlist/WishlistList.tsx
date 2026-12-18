import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  TouchSensor,
  closestCenter,
  useSensor,
  useSensors,
  type Announcements,
  type DragEndEvent,
  type ScreenReaderInstructions,
} from "@dnd-kit/core";
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import type { Cart, WishlistItem } from "@gamebug/shared";
import { useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { errorMessage } from "@/api/errors";
import { formatBRL } from "@/catalog/Price";
import { GameCover } from "@/catalog/cover";
import { CART_KEY } from "@/commerce/api";
import { useCart } from "@/commerce/useCart";
import { Button } from "@/components/ui/button";
import { RetryButton } from "@/incidents/RetryButton";
import { useRetry } from "@/incidents/useRetry";
import { t } from "@/i18n/pt-BR";
import { formatDay } from "@/lib/dates";
import { cn } from "@/lib/utils";
import { HANDLE_PLAIN, ROW_NEXT } from "@/presentation/ids";
import { useVariant } from "@/presentation/useVariant";
import { removeFromWishlist, reorderWishlist, WISHLIST_KEY } from "./api";

const renumerar = (itens: WishlistItem[]) => itens.map((i, n) => ({ ...i, posicao: n + 1 }));

const instrucoes: ScreenReaderInstructions = { draggable: t.desejos.instrucoes };

function Linha({
  item,
  alvoRemover,
  semTeclado,
  noCarrinho,
  onCarrinho,
  onRemover,
}: {
  item: WishlistItem;
  alvoRemover: number;
  semTeclado: boolean;
  noCarrinho: boolean;
  onCarrinho: () => void;
  onRemover: (jogoId: number) => void;
}) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } =
    useSortable({ id: item.jogo_id });
  const id = `desejo-${item.slug}`;
  return (
    <li
      ref={setNodeRef}
      data-testid={id}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={cn(
        "flex flex-wrap items-center gap-3 rounded-lg border border-slate-800 bg-slate-950/60 p-3",
        isDragging && "relative z-10 border-violet-500 shadow-lg",
      )}
    >
      <button
        type="button"
        ref={setActivatorNodeRef}
        data-testid={`${id}-alca`}
        {...attributes}
        {...listeners}
        {...(semTeclado ? { tabIndex: -1 } : {})}
        aria-label={t.desejos.arrastar(item.nome)}
        style={{ touchAction: "none" }}
        className="flex h-10 w-8 shrink-0 cursor-grab items-center justify-center rounded text-slate-300 hover:bg-slate-800 focus-visible:outline focus-visible:outline-2 focus-visible:outline-violet-400"
      >
        <span aria-hidden="true">⠿</span>
      </button>
      <span data-testid={`${id}-posicao`} className="w-6 shrink-0 text-center font-semibold text-slate-300">
        {item.posicao}
      </span>
      <div className="h-16 w-12 shrink-0">
        <GameCover slug={item.slug} nome={item.nome} className="h-full w-full" />
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <h2 className="text-base font-semibold text-white">{item.nome}</h2>
        <div className="flex flex-wrap items-center gap-2">
          <p data-testid={`${id}-preco`} className="flex items-baseline gap-2">
            <span className="font-semibold text-white">{formatBRL(item.preco)}</span>
            {item.preco_original !== null && (
              <s className="text-xs text-slate-400">{formatBRL(item.preco_original)}</s>
            )}
          </p>
          {item.em_promocao && (
            <span
              data-testid={`${id}-promocao`}
              className="rounded bg-rose-600 px-2 py-0.5 text-xs font-semibold text-white"
            >
              {t.catalogo.emPromocao}
            </span>
          )}
        </div>
        <p className="text-xs text-slate-400">{t.desejos.adicionadoEm(formatDay(item.adicionado_em))}</p>
      </div>
      <div className="flex flex-wrap gap-2">
        <Button type="button" data-testid={`${id}-carrinho`} disabled={noCarrinho} onClick={onCarrinho}>
          {noCarrinho ? t.detalhe.noCarrinho : t.desejos.carrinho}
        </Button>
        <Button
          type="button"
          variant="outline"
          data-testid={`${id}-remover`}
          onClick={() => onRemover(alvoRemover)}
        >
          {t.desejos.remover}
        </Button>
      </div>
    </li>
  );
}

/** A lista em si: arrastar por mouse, toque ou teclado grava a nova ordem; o erro volta à ordem anterior. */
export function WishlistList({ itens }: { itens: WishlistItem[] }) {
  const client = useQueryClient();
  const carrinho = useCart();
  const semTeclado = useVariant(HANDLE_PLAIN);
  const proximo = useVariant(ROW_NEXT);
  const [erro, setErro] = useState<string | null>(null);
  const retry = useRetry();
  const filaOrdem = useRef<Promise<void>>(Promise.resolve());
  const ultimaOrdem = useRef(0);
  const lista = () => client.getQueryData<WishlistItem[]>(WISHLIST_KEY);

  const sensores = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 5 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 150, tolerance: 5 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );
  // Sem o teclado, o sensor sai da lista (a alça fica fora da ordem de foco).
  const ativos = semTeclado ? sensores.filter((s) => s.sensor !== KeyboardSensor) : sensores;

  const nome = (id: string | number) => itens.find((i) => i.jogo_id === id)?.nome ?? "";
  const pos = (id: string | number) => itens.findIndex((i) => i.jogo_id === id) + 1;
  const total = itens.length;
  const anuncios: Announcements = {
    onDragStart: ({ active }) => t.desejos.pegou(nome(active.id), pos(active.id), total),
    onDragOver: ({ active, over }) =>
      // Ao pegar, o item "está sobre" si mesmo: não sobrescreve o aviso de "Pegou".
      over && over.id !== active.id ? t.desejos.moveu(nome(active.id), pos(over.id), total) : undefined,
    onDragEnd: ({ active, over }) =>
      t.desejos.soltou(nome(active.id), pos(over ? over.id : active.id), total),
    onDragCancel: ({ active }) => t.desejos.cancelou(nome(active.id), pos(active.id)),
  };

  const soltar = async ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return;
    const de = itens.findIndex((i) => i.jogo_id === active.id);
    const para = itens.findIndex((i) => i.jogo_id === over.id);
    if (de < 0 || para < 0) return;
    await ordenar(renumerar(arrayMove(itens, de, para)));
  };

  const ordenar = async (nova: WishlistItem[]): Promise<void> => {
    setErro(null);
    retry.limpar();
    client.setQueryData(WISHLIST_KEY, nova);
    const ids = nova.map((i) => i.jogo_id);
    // Um PUT por vez, na ordem dos arrastes: em paralelo, o servidor poderia gravar o mais velho por último.
    const minha = ++ultimaOrdem.current;
    const vez = filaOrdem.current.then(() => reorderWishlist(ids));
    filaOrdem.current = vez.then(
      () => undefined,
      () => undefined,
    );
    try {
      await vez;
    } catch (e) {
      // Um arraste seguinte já grava a ordem nova: a falha deste não tem mais o que desfazer.
      if (minha !== ultimaOrdem.current) return;
      // A ordem certa é a do servidor: reler em vez de restaurar um retrato que pode já estar velho
      // (um item removido nesse meio tempo não pode voltar, nem um arraste seguinte ser desfeito).
      setErro(errorMessage(e));
      void client.invalidateQueries({ queryKey: WISHLIST_KEY });
      retry.falhou(e, async () => {
        const atual = lista()?.map((i) => i.jogo_id) ?? [];
        const mesmos = atual.length === ids.length && ids.every((id) => atual.includes(id));
        // Relida a lista: a ordem que já valeu não é gravada de novo; com outros itens, não vale mais.
        if (mesmos && atual.some((id, n) => id !== ids[n])) await ordenar(nova);
        else setErro(null);
      });
    }
  };

  const remover = async (jogoId: number): Promise<void> => {
    setErro(null);
    retry.limpar();
    try {
      await removeFromWishlist(jogoId);
      client.setQueryData<WishlistItem[]>(WISHLIST_KEY, (atual) =>
        renumerar((atual ?? itens).filter((i) => i.jogo_id !== jogoId)),
      );
    } catch (e) {
      setErro(errorMessage(e));
      retry.falhou(e, async () => {
        // Relida a lista, o jogo que já saiu não é removido de novo.
        if (lista()?.some((i) => i.jogo_id === jogoId) ?? true) await remover(jogoId);
        else setErro(null);
      });
    }
  };

  const adicionarAoCarrinho = async (jogoId: number): Promise<void> => {
    setErro(null);
    retry.limpar();
    try {
      await carrinho.adicionar(jogoId);
    } catch (e) {
      setErro(errorMessage(e));
      retry.falhou(e, async () => {
        // Relido o carrinho, o jogo que já entrou não é adicionado de novo.
        if (client.getQueryData<Cart>(CART_KEY)?.itens.some((i) => i.jogo_id === jogoId)) setErro(null);
        else await adicionarAoCarrinho(jogoId);
      });
    }
  };

  return (
    <div className="flex flex-col gap-3">
      {erro && (
        <p role="alert" className="text-sm text-red-300">
          {erro}
        </p>
      )}
      {erro && <RetryButton retry={retry} />}
      <DndContext
        sensors={ativos}
        collisionDetection={closestCenter}
        accessibility={{ screenReaderInstructions: instrucoes, announcements: anuncios }}
        onDragEnd={(e) => void soltar(e)}
      >
        <SortableContext items={itens.map((i) => i.jogo_id)} strategy={verticalListSortingStrategy}>
          <ol data-testid="lista-desejos" className="flex flex-col gap-3">
            {itens.map((item, i) => (
              <Linha
                key={item.jogo_id}
                item={item}
                alvoRemover={proximo ? itens[(i + 1) % itens.length]!.jogo_id : item.jogo_id}
                semTeclado={semTeclado}
                noCarrinho={carrinho.data?.itens.some((c) => c.jogo_id === item.jogo_id) ?? false}
                onCarrinho={() => void adicionarAoCarrinho(item.jogo_id)}
                onRemover={(id) => void remover(id)}
              />
            ))}
          </ol>
        </SortableContext>
      </DndContext>
    </div>
  );
}
