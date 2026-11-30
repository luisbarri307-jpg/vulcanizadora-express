import { useEffect, useRef, useState, type PointerEvent, type ChangeEvent } from "react";
import { ArrowUpRight, Camera, MessageCircle, Send, Sparkles, X } from "lucide-react";
import type { answerWorkshop } from "./workshop-answers.mjs";
import { invalidText } from "./validation.mjs";
import "./workshop-assistant.css";

type Point = { x: number; y: number };
type Reply = Partial<ReturnType<typeof answerWorkshop>> & {
  text: string;
  user?: boolean;
  liveQuery?: { question: string; previous: string };
  model?: string;
};
type Message = Reply;
const positionKey = "taller-express:assistant-position";
const margin = 12;
const buttonSize = 56;

function clampPosition(point: Point) {
  return {
    x: Math.max(
      margin,
      Math.min(point.x, window.innerWidth - buttonSize - margin),
    ),
    y: Math.max(
      margin,
      Math.min(point.y, window.innerHeight - buttonSize - margin),
    ),
  };
}

function initialPosition() {
  try {
    const saved = JSON.parse(localStorage.getItem(positionKey) ?? "null");
    if (Number.isFinite(saved?.x) && Number.isFinite(saved?.y))
      return clampPosition(saved);
  } catch {
    // The launcher also works when storage is unavailable.
  }
  return null;
}

function persistPosition(point: Point) {
  try {
    localStorage.setItem(positionKey, JSON.stringify(point));
  } catch {
    // Keep the current position for the rest of this session.
  }
}

export function WorkshopAssistant({
  open,
  setOpen,
  answer,
  intro,
  subtitle,
  questions,
  go,
  reviewActions,
}: {
  open: boolean;
  setOpen: (open: boolean) => void;
  answer: (question: string, previous: string) => Reply & { live?: boolean };
  intro: string;
  subtitle: string;
  questions: readonly string[];
  go: (route: string) => void;
  reviewActions?: {
    draft: string;
    saveDraft: (text: string) => void;
    openOrder: (notes: string) => void;
    saving: boolean;
  };
}) {
  const [position, setPosition] = useState(initialPosition);
  const [input, setInput] = useState("");
  const [inputError, setInputError] = useState("");
  const [messages, setMessages] = useState<Message[]>([
    { text: intro },
  ]);
  const [review, setReview] = useState<{ question: string; answer: string }>();
  const [agendaContext, setAgendaContext] = useState("");
  const [loadingAi, setLoadingAi] = useState(false);
  const drag = useRef<{
    id: number;
    start: Point;
    origin: Point;
    moved: boolean;
  } | null>(null);
  const blockClick = useRef(false);
  const launcher = useRef<HTMLButtonElement>(null);
  const close = useRef<HTMLButtonElement>(null);
  const log = useRef<HTMLDivElement>(null);
  const composer = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const resize = () => setPosition((point) => point && clampPosition(point));
    window.addEventListener("resize", resize);
    return () => window.removeEventListener("resize", resize);
  }, []);
  useEffect(() => {
    if (open) close.current?.focus();
  }, [open]);
  useEffect(() => {
    if (open && log.current) log.current.scrollTop = log.current.scrollHeight;
  }, [messages, open, loadingAi]);

  function dismiss() {
    setOpen(false);
    requestAnimationFrame(() => launcher.current?.focus());
  }

  async function askGemini(question: string, photoBase64?: string) {
    setLoadingAi(true);
    try {
      const payload = photoBase64
        ? { action: "analisis_foto", imageBase64: photoBase64 }
        : { action: "chat", mensaje: question };

      const res = await fetch("/api/asistente", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const json = await res.json();
      if (json.ok && json.data?.text) {
        setMessages((prev) => [
          ...prev,
          { text: json.data.text, model: json.data.modelUsed },
        ]);
      } else {
        setMessages((prev) => [
          ...prev,
          { text: json.error || "No se pudo obtener respuesta del asistente Gemini." },
        ]);
      }
    } catch {
      setMessages((prev) => [
        ...prev,
        { text: "Error de conexión al consultar con el asistente Gemini." },
      ]);
    } finally {
      setLoadingAi(false);
    }
  }

  function handlePhotoUpload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (e) => {
      const base64 = e.target?.result as string;
      setMessages((prev) => [
        ...prev,
        { text: `📷 Foto enviada para análisis: ${file.name}`, user: true },
      ]);
      askGemini("Inspecciona esta foto del vehículo", base64);
    };
    reader.readAsDataURL(file);
    event.target.value = "";
  }

  function send(value: string) {
    const question = value.trim();
    if (!question) return;
    if (question.length > 1000 || invalidText.test(value)) {
      setInputError(
        "Revisa la pregunta. Usa texto de hasta 1000 caracteres sin signos de etiqueta.",
      );
      return;
    }
    setInputError("");
    const reply = answer(question, agendaContext);
    const isGenericFallback =
      !reply.route &&
      !reply.review &&
      !reply.live;

    if (isGenericFallback) {
      setMessages((previous) => [...previous, { text: question, user: true }]);
      setInput("");
      askGemini(question);
      return;
    }

    setAgendaContext(reply.agendaContext ?? "");
    setMessages((previous) => [
      ...previous,
      { text: question, user: true },
      reply.live || reply.route === "agenda"
        ? { ...reply, liveQuery: { question, previous: agendaContext } }
        : reply,
    ]);
    if (reply.review) setReview({ question, answer: reply.text });
    setInput("");
  }
  function endDrag(event: PointerEvent<HTMLButtonElement>) {
    if (drag.current?.id !== event.pointerId) return;
    blockClick.current = drag.current.moved;
    if (drag.current.moved) {
      const bounds = event.currentTarget.getBoundingClientRect();
      persistPosition(clampPosition({ x: bounds.left, y: bounds.top }));
    }
    drag.current = null;
  }

  return (
    <div className="workshop-assistant">
      <span className="assistant-sr-only" id="assistant-move">
        Arrastra para mover el botón. Con el teclado, usa las flechas para
        moverlo y Enter para abrirlo.
      </span>
      {!open ? (
        <button
          type="button"
          ref={launcher}
          className="assistant-launcher"
          aria-label="Abrir asistente del taller"
          aria-describedby="assistant-move"
          title="Asistente del taller · arrastra para mover"
          style={
            position
              ? {
                  left: position.x,
                  top: position.y,
                  right: "auto",
                  bottom: "auto",
                }
              : undefined
          }
          onClick={(event) => {
            if (!blockClick.current || event.detail === 0) setOpen(true);
            blockClick.current = false;
          }}
          onPointerDown={(event) => {
            if (!event.isPrimary || event.button !== 0) return;
            const bounds = event.currentTarget.getBoundingClientRect();
            blockClick.current = false;
            drag.current = {
              id: event.pointerId,
              start: { x: event.clientX, y: event.clientY },
              origin: { x: bounds.left, y: bounds.top },
              moved: false,
            };
            event.currentTarget.setPointerCapture(event.pointerId);
          }}
          onPointerMove={(event) => {
            const state = drag.current;
            if (state?.id !== event.pointerId) return;
            const dx = event.clientX - state.start.x;
            const dy = event.clientY - state.start.y;
            if (!state.moved && Math.hypot(dx, dy) < 6) return;
            state.moved = true;
            setPosition(
              clampPosition({ x: state.origin.x + dx, y: state.origin.y + dy }),
            );
          }}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
          onKeyDown={(event) => {
            const direction = {
              ArrowLeft: [-1, 0],
              ArrowRight: [1, 0],
              ArrowUp: [0, -1],
              ArrowDown: [0, 1],
            }[event.key];
            if (!direction) return;
            event.preventDefault();
            const bounds = event.currentTarget.getBoundingClientRect();
            const next = clampPosition({
              x: bounds.left + direction[0] * 24,
              y: bounds.top + direction[1] * 24,
            });
            setPosition(next);
            persistPosition(next);
          }}
        >
          <MessageCircle aria-hidden="true" size={26} />
        </button>
      ) : (
        <section
          className={`assistant-chat${position && position.x < window.innerWidth / 2 ? " assistant-chat-left" : ""}`}
          aria-labelledby="assistant-title"
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              event.stopPropagation();
              dismiss();
            }
          }}
        >
          <header className="assistant-header">
            <span className="assistant-avatar">
              <Sparkles size={20} aria-hidden="true" />
            </span>
            <div>
              <h2 id="assistant-title">Asistente del taller</h2>
              <p>{subtitle}</p>
            </div>
            <button
              ref={close}
              type="button"
              className="assistant-icon"
              aria-label="Cerrar asistente"
              onClick={dismiss}
            >
              <X size={21} />
            </button>
          </header>
          <div
            className="assistant-log"
            role="log"
            aria-label="Conversación con el asistente"
            ref={log}
          >
            {messages.map((entry, index) => {
              const message: Message =
                entry.liveQuery && index === messages.length - 1
                  ? answer(entry.liveQuery.question, entry.liveQuery.previous)
                  : entry;
              return (
                <div
                  className={`assistant-bubble ${message.user ? "assistant-bubble-sent" : ""}`}
                  key={index}
                >
                  <span className="assistant-sr-only">
                    {message.user ? "Tú" : "Asistente"}
                  </span>
                  <p>{message.text}</p>
                  {message.route && (
                    <button
                      type="button"
                      className="assistant-route"
                      onClick={() => {
                        go(message.route!);
                        dismiss();
                      }}
                    >
                      {message.label} <ArrowUpRight size={15} />
                    </button>
                  )}
                </div>
              );
            })}
            {loadingAi && (
              <div className="assistant-loading-indicator">
                <Sparkles size={16} /> Consultando con IA Gemini...
              </div>
            )}
          </div>
          {messages.length === 1 && (
            <div
              className="assistant-suggestions"
              aria-label="Preguntas sugeridas"
            >
              {questions.map((question) => (
                <button
                  type="button"
                  key={question}
                  onClick={() => {
                    send(question);
                    composer.current?.focus();
                  }}
                >
                  {question}
                </button>
              ))}
              {reviewActions?.draft && (
                <button
                  type="button"
                  onClick={() => {
                    setInput(reviewActions.draft);
                    composer.current?.focus();
                  }}
                >
                  Recuperar borrador
                </button>
              )}
            </div>
          )}
          {review && reviewActions && (
            <div
              className="assistant-suggestions"
              aria-label="Acciones de revisión"
            >
              <button
                type="button"
                disabled={reviewActions.saving}
                onClick={() => reviewActions.saveDraft(review.question)}
              >
                Guardar borrador
              </button>
              <button
                type="button"
                onClick={() =>
                  reviewActions.openOrder(
                    [review.question.slice(0, 450), review.answer]
                      .join("\n\n")
                      .slice(0, 1000),
                  )
                }
              >
                Abrir orden de revisión
              </button>
            </div>
          )}
          {inputError && (
            <p className="form-error" role="alert">
              {inputError}
            </p>
          )}
          <form
            className="assistant-compose"
            onSubmit={(event) => {
              event.preventDefault();
              send(input);
            }}
          >
            <input
              ref={composer}
              aria-label="Escribe tu pregunta"
              placeholder="Escribe tu pregunta o falla mecánica…"
              value={input}
              onChange={(event) => {
                setInput(event.target.value);
                setInputError("");
              }}
              maxLength={1000}
            />
            <label
              className="assistant-icon assistant-camera"
              title="Subir foto de vehículo o tablero para análisis multimodal"
              aria-label="Subir foto para análisis"
            >
              <Camera size={19} />
              <input
                type="file"
                accept="image/*"
                onChange={handlePhotoUpload}
                style={{ display: "none" }}
              />
            </label>
            <button
              className="assistant-icon assistant-send"
              type="submit"
              aria-label="Enviar pregunta"
              disabled={!input.trim() || loadingAi}
            >
              <Send size={19} />
            </button>
          </form>
        </section>
      )}
    </div>
  );
}
