import { vehiclePreview } from "./vehicle-preview.mjs";
import { ServiceCustomer } from "./service-customer";
import { PlateField } from "./plate-field";
import { PortalSummary } from "./portal-summary";
import { LoadingSkeleton, useDebouncedSearch } from "./loading";
import { inFlightRequests } from "./in-flight.mjs";
import {
  registrationInput,
  validateLogin,
  validateVehicle,
  validateRequest,
  validateEmail,
  validateDirectory,
  validateMessage,
  VEHICLE_PHOTO_NOTICE,
  validateServiceProgress,
  SERVICES,
  UUID,
} from "./validation.mjs";
import {
  hasSpecificModel,
  repairZones,
  searchVehicles,
} from "./vehicle-catalog.mjs";
import {
  useMemo,
  useEffect,
  useRef,
  useState,
  lazy,
  Suspense,
  FormEvent,
} from "react";
import { createRoot } from "react-dom/client";
import { googleReturnUrl, serviceEmailTarget } from "./google-return.mjs";
import { addEntryParents } from "./back-navigation.mjs";
import { answerPortal, portalAssistant } from "./workshop-answers.mjs";
import {
  ArrowUpRight,
  ArrowRight,
  CalendarDays,
  CarFront,
  Wrench,
  ShieldCheck,
  Menu,
  X,
  LogOut,
  CheckCircle2,
  MessageCircle,
  Paperclip,
  Send,
  Clock3,
  LayoutDashboard,
  Users,
  BookOpen,
  Plus,
  FileText,
  Sparkles,
} from "lucide-react";
import "@fontsource/barlow/latin-400.css";
import "@fontsource/barlow/latin-500.css";
import "@fontsource/barlow/latin-600.css";
import "@fontsource/barlow-condensed/latin-700.css";
import "./public.css";
import "./interior-depth.css";
const CarStage = lazy(() => import("./CarStage"));
const PortalAssistant = lazy(() =>
  import("./workshop-assistant").then(({ WorkshopAssistant }) => ({
    default: WorkshopAssistant,
  })),
);
type Role = "cliente" | "trabajador" | "administrador";
type Profile = {
  id: string;
  full_name: string;
  role: Role;
  avatar_version?: string | null;
  created_at?: string;
};
type Vehicle = {
  id: string;
  make: string;
  model: string;
  plate: string;
  customer_id?: string;
};
const serviceStates = {
  recibida: "Recibida",
  diagnostico: "En diagnóstico",
  reparacion: "En reparación",
  listo: "Listo",
};
type ServiceState = keyof typeof serviceStates;
type Request = {
  id: string;
  service: string;
  description: string;
  status: ServiceState;
  customer_id: string;
  assigned_worker: string | null;
  created_at: string;
  vehicle_id: string;
  has_photo?: boolean;
  photo_state?: "pendiente" | "aprobada" | "rechazada" | "fallida";
};
type PhotoReview = Pick<Request, "photo_state" | "created_at">;
function photoStatus(request: PhotoReview) {
  if (request.photo_state === "pendiente") {
    return photoPending(request)
      ? "Foto en revisión"
      : "La revisión de la foto venció.";
  }
  if (request.photo_state === "rechazada") return VEHICLE_PHOTO_NOTICE;
  if (request.photo_state === "fallida") return "No se pudo revisar la foto.";
  return "";
}
function photoPending(request: PhotoReview) {
  return (
    request.photo_state === "pendiente" &&
    Date.now() - Date.parse(request.created_at) < 3600000
  );
}
type Records = {
  vehicles: Vehicle[];
  requests: Request[];
  people: Profile[];
  customers?: Profile[];
};
type DirectoryEntry = {
  id: string;
  make: string;
  model: string;
  notes: string;
};
type Message = {
  id: number;
  sender_id: string;
  content: string;
  photo_state?: Request["photo_state"];
  created_at: string;
};
const names = {
  cliente: "Cliente",
  trabajador: "Trabajador",
  administrador: "Administrador",
};
const roleIntro = {
  cliente: {
    title: "Tu auto, a la vista.",
    description: "Consulta tus vehículos y el avance de tus servicios.",
  },
  trabajador: {
    title: "Tu bahía de trabajo.",
    description: "Revisa tus servicios asignados y registra su avance.",
  },
  administrador: {
    title: "El taller, bajo control.",
    description: "Coordina al equipo y da seguimiento a las solicitudes.",
  },
};
const pendingGets = inFlightRequests();
function api(path: string, data?: unknown): ReturnType<typeof callApi> {
  if (data === undefined) return pendingGets.get(path, () => callApi(path));
  return callApi(path, data).finally(() => pendingGets.clear());
}
async function callApi(path: string, data?: unknown) {
  const deadline = AbortSignal.timeout(65000);
  try {
    const r = await fetch("/api/" + path, {
      method: data ? "POST" : "GET",
      credentials: "same-origin",
      headers: data ? { "Content-Type": "application/json" } : {},
      body: data ? JSON.stringify(data) : undefined,
      signal: deadline,
    });
    const result = await r.json();
    if (!r.ok)
      throw Object.assign(
        new Error(result.error || "No fue posible completar la operación."),
        { code: result.code },
      );
    return result;
  } catch (error) {
    if (deadline.aborted)
      throw new Error(
        "La conexión tardó demasiado. Revisa si el cambio se guardó antes de volver a intentarlo.",
      );
    throw error;
  }
}
function Brand() {
  return (
    <a className="brand" href="/">
      <span className="brand-symbol">
        TE<span>↗</span>
      </span>
      <span>
        TALLER<span>EXPRESS</span>
      </span>
    </a>
  );
}
function App() {
  const [hash, setHash] = useState(location.hash),
    [menu, setMenu] = useState(false),
    [profile, setProfile] = useState<Profile | null>(null),
    [loading, setLoading] = useState(true),
    [sessionError, setSessionError] = useState("");
  const sessionRevision = useRef(0);
  const refresh = () => {
    const revision = ++sessionRevision.current;
    return api("session")
      .then((x) => {
        if (sessionRevision.current !== revision) return;
        setProfile(x.profile);
        setSessionError("");
      })
      .catch(() => {
        if (sessionRevision.current === revision)
          setSessionError(
            "No se pudo comprobar la sesión. Reintenta en unos momentos.",
          );
      })
      .finally(() => {
        if (sessionRevision.current === revision) setLoading(false);
      });
  };
  useEffect(() => {
    refresh();
    const h = () => {
      setHash(location.hash);
      setMenu(false);
      window.scrollTo(0, 0);
    };
    window.addEventListener("hashchange", h);
    return () => window.removeEventListener("hashchange", h);
  }, []);
  useEffect(() => {
    if (["#servicios", "#accesos", "#como-empezar"].includes(hash))
      requestAnimationFrame(() =>
        document.getElementById(hash.slice(1))?.scrollIntoView(),
      );
  }, [hash]);
  const isAccess = hash.startsWith("#acceso/"),
    isPortal = hash === "#mi-taller" || hash.startsWith("#mi-taller/");
  const requestedRole = hash.split("/")[1];
  const emailParams = new URLSearchParams(location.search);
  const emailTarget = serviceEmailTarget(
    emailParams.get("servicio"),
    emailParams.get("canal"),
  );
  const role: Role = ["cliente", "trabajador", "administrador"].includes(
    requestedRole,
  )
    ? (requestedRole as Role)
    : "cliente";
  return (
    <>
      <a
        className="skip"
        href="#contenido"
        onClick={(event) => {
          const target = document.getElementById("contenido");
          if (!target) return;
          event.preventDefault();
          target.focus();
          target.scrollIntoView({ block: "start" });
        }}
      >
        Saltar al contenido
      </a>
      <header className="site-header">
        <Brand />
        <button
          className="menu-toggle glass-control"
          aria-label={menu ? "Cerrar menú" : "Abrir menú"}
          aria-expanded={menu}
          aria-controls="site-navigation"
          onClick={() => setMenu(!menu)}
        >
          {menu ? <X /> : <Menu />}
        </button>
        <nav
          id="site-navigation"
          className={menu ? "open" : ""}
          aria-label="Navegación principal"
          onClick={() => setMenu(false)}
        >
          <a
            href="/#servicios"
            aria-current={hash === "#servicios" ? "location" : undefined}
          >
            Servicios
          </a>
          <a
            href="/#accesos"
            aria-current={hash === "#accesos" ? "location" : undefined}
          >
            Accesos por perfil
          </a>
          <a
            href="/#como-empezar"
            aria-current={hash === "#como-empezar" ? "location" : undefined}
          >
            Cómo empezar
          </a>
          <a
            className="nav-cta glass-control"
            href={profile ? "#mi-taller" : "#acceso/cliente"}
          >
            {profile ? "Mi taller" : "Ingresar"} <ArrowUpRight size={17} />
          </a>
        </nav>
      </header>
      {isAccess ? (
        <Access
          key={role}
          role={Object.hasOwn(names, role) ? role : "cliente"}
          register={role === "cliente" && hash === "#acceso/cliente/registro"}
          onLogin={async () => {
            await refresh();
            if (emailTarget) location.assign(emailTarget);
            else location.hash = "mi-taller";
          }}
        />
      ) : isPortal ? (
        loading ? (
          <main className="access-page">
            <LoadingSkeleton label="Cargando tu espacio" />
          </main>
        ) : profile ? (
          <Portal
            key={profile.id + ":" + profile.role}
            profile={profile}
            onLogout={async () => {
              await api("logout", {});
              setProfile(null);
              location.hash = "";
            }}
          />
        ) : emailTarget ? (
          <main className="access-page" id="contenido">
            <section className="access-form">
              <h2>Entra para ver tu aviso</h2>
              <p>Elige el perfil con el que usas Taller Express.</p>
              <div className="portal-quick-actions">
                {Object.entries(names).map(([key, name]) => (
                  <a className="outline glass-control" key={key} href={"#acceso/" + key}>
                    {name} <ArrowUpRight size={16} />
                  </a>
                ))}
              </div>
            </section>
          </main>
        ) : (
          <Access
            role="cliente"
            register={false}
            onLogin={async () => {
              await refresh();
              location.hash = "mi-taller";
            }}
          />
        )
      ) : (
        <Home signedIn={Boolean(profile)} />
      )}
      {sessionError && (
        <div className="session-notice" role="status">
          {sessionError}
          <button onClick={refresh}>Reintentar</button>
        </div>
      )}
      <footer>
        <Brand />
        <p>Precisión en cada detalle.</p>
        <a href="/demo.html">Explorar panel de demostración ↗</a>
        <small>
          Taller Express · Proyecto independiente. Fotografías de referencia:{" "}
          <a
            href="https://www.pexels.com/photo/black-sports-car-parked-inside-a-garage-8664298/"
            target="_blank"
            rel="noreferrer"
          >
            Jae Park
          </a>{" "}
          y{" "}
          <a
            href="https://www.pexels.com/photo/a-black-sports-car-parked-in-front-of-a-garage-27258919/"
            target="_blank"
            rel="noreferrer"
          >
            Erik Mclean
          </a>{" "}
          / Pexels.
        </small>
      </footer>
    </>
  );
}
function Home({ signedIn }: { signedIn: boolean }) {
  return (
    <main id="contenido" tabIndex={-1}>
      <section className="hero" aria-labelledby="hero-title">
        <picture>
          <source
            media="(max-width: 650px)"
            srcSet="/photos/inicio-taller-720.webp"
          />
          <img
            className="hero-image"
            src="/photos/inicio-taller-1440.webp"
            width={1440}
            height={960}
            alt="Fotografía de un deportivo negro en un garaje, por Jae Park"
            fetchPriority="high"
          />
        </picture>
        <div className="hero-shade" />
        <div className="hero-copy">
          <p className="eyebrow">PRECISIÓN. CARÁCTER. CONFIANZA.</p>
          <h1 id="hero-title">
            TALLER <span>EXPRESS</span>
          </h1>
        </div>
        <div className="hero-bottom">
          <div>
            <span className="tiny-label">TU AUTO MERECE MÁS</span>
            <p>
              Pasión por los motores.
              <br />
              Control en cada servicio.
            </p>
          </div>
          <a
            className="primary glass-control glass-control-accent"
            href={signedIn ? "#mi-taller" : "#accesos"}
          >
            {signedIn ? "Ir a Mi taller" : "Elegir mi perfil"} <ArrowUpRight />
          </a>
        </div>
      </section>
      <section className="services section" id="servicios">
        <div className="section-top">
          <p className="eyebrow">01 — CUIDAMOS LO QUE TE MUEVE</p>
          <h2>
            Tu vehículo.
            <br />
            <em>Nuestra atención.</em>
          </h2>
          <p>
            Un espacio para registrar tu auto, solicitar atención y seguir el
            avance de tu servicio.
          </p>
        </div>
        <div className="service-list">
          {[
            [
              "01",
              "Diagnóstico",
              "Cuéntanos qué sucede. El equipo revisará tu solicitud para definir el siguiente paso.",
            ],
            [
              "02",
              "Mantenimiento",
              "Solicita atención preventiva y conserva tus vehículos en un solo lugar.",
            ],
            [
              "03",
              "Seguimiento",
              "Consulta el estado de tu solicitud desde tu cuenta, sin perder el hilo.",
            ],
          ].map(([n, title, copy]) => (
            <a
              href={signedIn ? "#mi-taller/solicitudes" : "#acceso/cliente"}
              key={n}
            >
              <span>{n}</span>
              <h3>{title}</h3>
              <p>{copy}</p>
              <ArrowUpRight />
            </a>
          ))}
        </div>
      </section>
      <section className="accesses section" id="accesos">
        <div className="section-top">
          <p className="eyebrow">03 — CADA PERSONA, SU ESPACIO</p>
          <h2>
            Conectados.
            <br />
            <em>En el mismo taller.</em>
          </h2>
          <p>
            Elige tu acceso. Cada cuenta tiene herramientas y permisos propios.
          </p>
        </div>
        <div className="role-grid">
          {(
            [
              {
                role: "cliente",
                icon: CarFront,
                title: "Tu auto, a la vista.",
                copy: "Registra tus vehículos, solicita un servicio y consulta su avance.",
                action: "Entrar como cliente",
              },
              {
                role: "trabajador",
                icon: Wrench,
                title: "Todo para tu trabajo.",
                copy: "Revisa los servicios que te asignaron y actualiza su estado.",
                action: "Acceso de trabajador",
              },
              {
                role: "administrador",
                icon: ShieldCheck,
                title: "El taller, bajo control.",
                copy: "Consulta clientes y solicitudes, y coordina al equipo de trabajo.",
                action: "Acceso de administrador",
              },
            ] as const
          ).map(({ role, icon: Icon, title, copy, action }) => (
            <article key={role} data-role={role}>
              <div className="role-top">
                <Icon aria-hidden="true" />
              </div>
              <p className="eyebrow">{names[role]}</p>
              <h3>{title}</h3>
              <p>{copy}</p>
              <a className="glass-control" href={"#acceso/" + role}>
                {action}
                <ArrowUpRight size={20} />
              </a>
            </article>
          ))}
        </div>
      </section>
      <section className="section public-start-guide" id="como-empezar">
        <div className="section-top">
          <h2>Cómo empezar</h2>
          <p>Elige tu espacio y completa tu primer paso en Taller Express.</p>
        </div>
        <div className="role-grid">
          <article>
            <h3>Cliente</h3>
            <p>
              Entra o crea tu cuenta. En Mi taller, agrega un vehículo y
              solicita tu primer servicio. Desde la ficha puedes seguir el
              avance y escribir al taller.
            </p>
            <a className="glass-control" href="#acceso/cliente">
              Entrar como cliente <ArrowUpRight size={20} />
            </a>
          </article>
          <article>
            <h3>Trabajador</h3>
            <p>
              Entra con la cuenta que registró el taller. Abre un servicio
              asignado, revisa la información del vehículo y actualiza su
              avance.
            </p>
            <a className="glass-control" href="#acceso/trabajador">
              Entrar como trabajador <ArrowUpRight size={20} />
            </a>
          </article>
          <article>
            <h3>Administrador</h3>
            <p>
              Entra con tu cuenta de administrador y abre el Centro de control.
              Allí encontrarás los pendientes del taller y una guía para
              configurar la operación.
            </p>
            <a className="glass-control" href="#acceso/administrador">
              Entrar como administrador <ArrowUpRight size={20} />
            </a>
          </article>
        </div>
      </section>
    </main>
  );
}
function Access({
  role,
  onLogin,
  register,
}: {
  role: Role;
  onLogin: () => void | Promise<void>;
  register: boolean;
}) {
  const [busy, setBusy] = useState(false),
    [googleBusy, setGoogleBusy] = useState(false),
    [error, setError] = useState(""),
    [message, setMessage] = useState(""),
    [googleStatus, setGoogleStatus] = useState<
      "loading" | "enabled" | "disabled" | "unavailable"
    >("loading"),
    [googleMessage, setGoogleMessage] = useState("");
  useEffect(() => {
    setError("");
    const reason = new URLSearchParams(location.search).get("google");
    const messages = new Map([
      [
        "configuracion",
        "Google rechazó la configuración del taller. Mientras se corrige, puedes entrar con correo y contraseña.",
      ],
      [
        "cancelado",
        "Se canceló el acceso con Google. Puedes volver a intentarlo.",
      ],
      [
        "expirado",
        "El acceso con Google caducó. Pulsa el botón y termina el proceso en esta pestaña.",
      ],
      ["error", "No se completó el acceso con Google. Inténtalo de nuevo."],
      [
        "perfil",
        "Elegiste una cuenta de otro perfil. Selecciona otra cuenta de Google o cambia de apartado.",
      ],
    ]);
    setGoogleMessage(reason ? messages.get(reason) || "" : "");
    setMessage("");
  }, [role]);
  useEffect(() => {
    let active = true;
    function checkGoogle() {
      api("google-status")
        .then(
          ({ enabled }) =>
            active && setGoogleStatus(enabled ? "enabled" : "disabled"),
        )
        .catch(() => active && setGoogleStatus("unavailable"));
    }
    checkGoogle();
    window.addEventListener("focus", checkGoogle);
    return () => {
      active = false;
      window.removeEventListener("focus", checkGoogle);
    };
  }, []);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const form = e.currentTarget;
    const data = Object.fromEntries(new FormData(form));
    setBusy(true);
    setError("");
    setMessage("");
    try {
      let r;
      if (register) {
        r = await api("register", registrationInput(data));
      } else {
        r = await api("login", validateLogin({ ...data, role }));
      }
      if (!register || r.active) await onLogin();
      else {
        setMessage(
          "Cuenta creada. Revisa tu correo si hay confirmación pendiente y luego inicia sesión.",
        );
        form.reset();
        location.replace("#acceso/cliente");
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function googleLogin() {
    if (googleBusy || googleStatus === "disabled") return;
    setGoogleBusy(true);
    setGoogleMessage("");
    try {
      const params = new URLSearchParams(location.search);
      const result = await api("google", {
        role,
        service: params.get("servicio"),
        channel: params.get("canal"),
      });
      location.assign(result.url);
    } catch (e) {
      setGoogleMessage((e as Error).message);
    } finally {
      setGoogleBusy(false);
    }
  }
  return (
    <main className="access-page" id="contenido" tabIndex={-1} data-role={role}>
      <div className="access-art">
        <div>
          <p className="eyebrow">TALLER EXPRESS</p>
          <h1>{roleIntro[role].title}</h1>
        </div>
      </div>
      <section className="access-form">
        <a href={new URLSearchParams(location.search).has("servicio") ? "#accesos" : "/#accesos"} className="back-link">
          ← Cambiar de perfil
        </a>
        <p className="eyebrow">ACCESO · {names[role]}</p>
        <h2>{register ? "Crea tu cuenta." : "Qué bueno verte."}</h2>
        <p>
          {register
            ? "Tus vehículos y solicitudes, en un solo lugar."
            : role === "cliente"
              ? "Entra para ver tus vehículos y servicios."
              : "Usa la cuenta autorizada por la administración."}
        </p>
        <form onSubmit={submit}>
          {register && (
            <>
              <label>
                Nombre
                <input
                  name="first_name"
                  autoComplete="given-name"
                  required
                  maxLength={50}
                />
              </label>
              <label>
                Apellidos
                <input
                  name="last_name"
                  autoComplete="family-name"
                  required
                  maxLength={50}
                />
              </label>
            </>
          )}
          <label>
            Correo electrónico
            <input
              name="email"
              type="email"
              autoComplete="email"
              required
              maxLength={254}
            />
          </label>
          <label>
            Contraseña
            <input
              name="password"
              type="password"
              autoComplete={register ? "new-password" : "current-password"}
              minLength={register ? 12 : 1}
              maxLength={128}
              required
            />
          </label>
          {register && (
            <small>
              Usa 12 caracteres o más. Te pediremos confirmar tu correo.
            </small>
          )}
          {error && (
            <p className="form-error" role="alert">
              {error}
            </p>
          )}
          {message && (
            <p className="form-success" role="status">
              <CheckCircle2 />
              {message}
            </p>
          )}
          <button className="primary" disabled={busy}>
            {busy
              ? "Procesando…"
              : register
                ? "Crear cuenta de cliente"
                : "Entrar a mi espacio"}
            <ArrowRight size={20} />
          </button>
        </form>
        <button
          className="google-access"
          disabled={googleBusy || googleStatus === "disabled"}
          aria-describedby="google-status"
          onClick={googleLogin}
        >
          <img src="/google-g.png" width={20} height={20} alt="" />
          {googleBusy ? "Abriendo Google…" : "Continuar con Google"}
        </button>
        <p className="google-status" id="google-status" role="status">
          {googleMessage ||
            {
              loading: "Comprobando si Google está disponible…",
              enabled: "",
              disabled:
                "Google aún está pendiente de configuración. Puedes entrar con correo y contraseña.",
              unavailable:
                "Puedes intentar continuar con Google o entrar con correo y contraseña.",
            }[googleStatus]}
        </p>
        {role === "cliente" && (
          <button
            className="text-button"
            onClick={() => {
              location.hash = register
                ? "#acceso/cliente"
                : "#acceso/cliente/registro";
              setError("");
              setMessage("");
            }}
          >
            {register
              ? "Ya tengo cuenta. Iniciar sesión"
              : "¿Primera vez? Crear una cuenta"}
          </button>
        )}
        <p className="access-note">
          {role === "cliente"
            ? "El taller activa los perfiles de trabajador y administración por correo verificado."
            : "Este apartado no permite registrarse ni asignarse permisos."}
        </p>
      </section>
    </main>
  );
}
type RepairZone = keyof typeof repairZones;
type Progress = {
  id: string;
  phase: ServiceState;
  zone: RepairZone;
  title: string;
  note: string;
  created_at: string;
};

function VehicleCatalog({
  selectable = false,
  onPreview,
}: {
  selectable?: boolean;
  onPreview?: (car: Pick<Vehicle, "make" | "model">) => void;
}) {
  const [query, setQuery] = useState("");
  const debounced = useDebouncedSearch(query);
  const cars = useMemo(() => searchVehicles(debounced), [debounced]);
  return (
    <details className="catalog wide" open={!selectable || undefined}>
      <summary>
        {selectable
          ? "Buscar un modelo para autocompletar"
          : "Catálogo de vehículos"}
      </summary>
      <label>
        Buscar marca o modelo
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Ej. Nissan Versa"
        />
      </label>
      <p className="muted" role="status">
        {cars.length}{" "}
        {cars.length === 1 ? "modelo encontrado" : "modelos encontrados"}
      </p>
      <ul>
        {cars.map((car) => {
          const title = car.make + " " + car.model;
          return (
            <li key={title}>
              {selectable ? (
                <button
                  type="button"
                  className="outline"
                  onClick={(e) => {
                    const catalog = e.currentTarget.closest("details");
                    const fields = catalog?.closest("form")?.elements;
                    const makeField = fields?.namedItem("make");
                    const modelField = fields?.namedItem("model");
                    if (catalog) catalog.open = false;
                    if (modelField instanceof HTMLInputElement)
                      modelField.value = car.model;
                    if (makeField instanceof HTMLInputElement) {
                      makeField.value = car.make;
                      makeField.focus();
                    }
                  }}
                >
                  {title}
                </button>
              ) : onPreview ? (
                <button
                  type="button"
                  className="outline"
                  onClick={() => onPreview(car)}
                  aria-label={title + " en 3D"}
                >
                  {title} <ArrowUpRight size={14} />
                </button>
              ) : (
                <span>{title}</span>
              )}
              {hasSpecificModel(car) && <small>Modelo 3D disponible</small>}
            </li>
          );
        })}
      </ul>
    </details>
  );
}

function VehicleViewer({
  vehicle,
  zone = "general",
}: {
  vehicle?: Pick<Vehicle, "make" | "model"> | null;
  zone?: RepairZone;
}) {
  const preview = useMemo(() => vehiclePreview(vehicle), [vehicle]);
  const specific = preview?.kind === "exact";
  return (
    <div className="service-viewer">
      <h3>
        {vehicle
          ? vehicle.make + " " + vehicle.model
          : "Deportivo de referencia"}
      </h3>
      <p className="muted">
        {specific
          ? "Modelo 3D del Dodge Challenger R/T."
          : preview?.kind === "reference"
            ? "Representación 3D con proporciones aproximadas del modelo."
            : preview
              ? "Modelo 3D ilustrativo. Este auto no tiene una ficha de proporciones en el catálogo."
              : "Modelo de referencia para ubicar las zonas del servicio."}
        {(specific || !preview) && (
          <>
            {" "}
            <a
              href={
                "/models/" +
                (specific ? "CHALLENGER-LICENSE.md" : "LICENCIA.md")
              }
              target="_blank"
              rel="noreferrer"
            >
              Créditos del modelo
            </a>
          </>
        )}
      </p>
      <div className="service-stage">
        <Suspense fallback={<LoadingSkeleton label="Cargando el visor 3D" />}>
          <CarStage
            key={preview?.id ?? "demo"}
            specific={specific}
            preview={preview}
            zone={zone}
          />
        </Suspense>
      </div>
    </div>
  );
}

function checkVehiclePhoto(file: File) {
  if (
    !["image/jpeg", "image/png", "image/webp"].includes(file.type) ||
    !file.size ||
    file.size > 10_000_000
  )
    throw new Error("Elige un archivo JPG, PNG o WebP de hasta 10 MB.");
}

function PhotoPreview({
  file,
  disabled,
  onRemove,
}: {
  file: File;
  disabled: boolean;
  onRemove: () => void;
}) {
  const [url, setUrl] = useState("");
  const [imageError, setImageError] = useState(false);
  useEffect(() => {
    const preview = URL.createObjectURL(file);
    setImageError(false);
    setUrl(preview);
    return () => URL.revokeObjectURL(preview);
  }, [file]);
  return (
    <div className="thread-attachment photo-preview">
      {imageError ? (
        <p role="status">No se pudo mostrar la foto. Elige otra imagen.</p>
      ) : (
        url && (
          <a
            href={url}
            target="_blank"
            rel="noreferrer"
            aria-label="Ampliar vista previa de la foto"
          >
            <img
              src={url}
              alt="Vista previa de la foto adjunta"
              onError={() => setImageError(true)}
            />
          </a>
        )
      )}
      <span>{file.name}</span>
      <button
        type="button"
        aria-label="Quitar foto adjunta"
        disabled={disabled}
        onClick={onRemove}
      >
        <X size={16} />
      </button>
    </div>
  );
}

async function encodePhoto(file: File, maxSide = 1280) {
  checkVehiclePhoto(file);
  const bitmap = await createImageBitmap(file).catch(() => {
    throw new Error("No se pudo abrir la imagen. Elige una foto válida.");
  });
  try {
    const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("No se pudo preparar la foto.");
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL("image/jpeg", 0.82).split(",")[1];
  } finally {
    bitmap.close();
  }
}

function Avatar({
  person,
  url,
}: {
  person: Pick<Profile, "full_name" | "role">;
  url?: string;
}) {
  const [failed, setFailed] = useState(false);
  const initials = person.full_name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => Array.from(word)[0])
    .join("")
    .toLocaleUpperCase("es");
  return (
    <span className="avatar" data-person-role={person.role} aria-hidden="true">
      {url && !failed ? (
        <img src={url} alt="" onError={() => setFailed(true)} />
      ) : (
        initials
      )}
    </span>
  );
}

function ProfileSettings({
  profile,
  version,
  onSaved,
}: {
  profile: Profile;
  version: string | null;
  onSaved: (version: string | null) => void;
}) {
  const [file, setFile] = useState<File | null>(null);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const input = useRef<HTMLInputElement>(null);
  function clearFile() {
    if (input.current) input.current.value = "";
    setFile(null);
  }
  async function save(remove: boolean) {
    if (saving || (!remove && !file)) return;
    setSaving(true);
    setNotice("");
    setError("");
    try {
      const payload = remove
        ? { remove: true }
        : { photo: await encodePhoto(file!, 384) };
      const result = await api("profile", payload);
      clearFile();
      onSaved(result.avatar_version);
      setNotice(
        remove ? "Foto de perfil retirada." : "Foto de perfil guardada.",
      );
    } catch (failure) {
      setError((failure as Error).message);
    } finally {
      setSaving(false);
    }
  }
  const url = version
    ? "/api/avatar?" + new URLSearchParams({ v: version })
    : undefined;
  return (
    <section className="portal-block profile-settings">
      <h2>Mi perfil</h2>
      <div className="profile-identity">
        <Avatar key={url} person={profile} url={url} />
        <div>
          <h3>{profile.full_name}</h3>
          <span className="profile-role" data-person-role={profile.role}>
            {names[profile.role]}
          </span>
        </div>
      </div>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          void save(false);
        }}
      >
        <label>
          Foto de perfil (opcional)
          <input
            ref={input}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            disabled={saving}
            aria-describedby="avatar-help"
            onChange={(event) => {
              const chosen = event.currentTarget.files?.[0];
              if (!chosen) return;
              setNotice("");
              setError("");
              try {
                checkVehiclePhoto(chosen);
                setFile(chosen);
              } catch (failure) {
                clearFile();
                setError((failure as Error).message);
              }
            }}
          />
        </label>
        <p id="avatar-help" className="muted">
          Se muestra a quienes participan contigo en el chat.
        </p>
        {file && (
          <PhotoPreview file={file} disabled={saving} onRemove={clearFile} />
        )}
        <div className="profile-actions">
          <button className="primary" disabled={saving || !file}>
            {saving ? "Guardando…" : "Guardar foto"}
          </button>
          {version && (
            <button
              type="button"
              className="outline"
              disabled={saving}
              onClick={() => void save(true)}
            >
              Quitar foto de perfil
            </button>
          )}
        </div>
      </form>
      {notice && (
        <p className="form-success" role="status">
          {notice}
        </p>
      )}
      {error && (
        <p className="form-error" role="alert">
          {error}
        </p>
      )}
    </section>
  );
}

function mergeMessages(first: Message[], second: Message[]) {
  const byId = new Map(
    [...first, ...second].map((message) => [message.id, message]),
  );
  return [...byId.values()].sort((a, b) => a.id - b.id).slice(-100);
}

function Conversation({
  profile,
  request,
  channel,
  onRefreshServices,
}: {
  profile: Profile;
  request: Request;
  channel: "trabajador" | "administrador";
  onRefreshServices: () => void;
}) {
  const thread = { request_id: request.id, channel };
  const query = "messages?" + new URLSearchParams({ ...thread, people: "1" });
  const [messages, setMessages] = useState<Message[]>([]);
  const [people, setPeople] = useState<Profile[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [unavailable, setUnavailable] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const attachment = useRef<HTMLInputElement>(null);
  const log = useRef<HTMLDivElement>(null);
  const sending = useRef(false);
  const followLatest = useRef(true);
  const newest = messages.at(-1)?.id;
  const waiting = messages.some(photoPending);
  useEffect(() => {
    if (unavailable) return;
    let active = true;
    let timer: number;
    let loadingMessages = false;
    async function load() {
      if (loadingMessages || document.visibilityState !== "visible") return;
      window.clearTimeout(timer);
      loadingMessages = true;
      try {
        const result: { messages: Message[]; people: Profile[] } =
          await api(query);
        if (active) {
          setPeople(result.people);
          setMessages((current) => mergeMessages(current, result.messages));
        }
      } catch (e) {
        if (active) {
          if ((e as { code?: string }).code === "thread_unavailable")
            setUnavailable(true);
          setError((e as Error).message);
        }
      } finally {
        loadingMessages = false;
        if (active) {
          setLoading(false);
          timer = window.setTimeout(load, waiting ? 1800 : 8000);
        }
      }
    }
    load();
    document.addEventListener("visibilitychange", load);
    return () => {
      active = false;
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", load);
    };
  }, [query, waiting, unavailable]);
  useEffect(() => {
    if (log.current && followLatest.current)
      log.current.scrollTop = log.current.scrollHeight;
  }, [newest, waiting]);
  function clearFile() {
    setFile(null);
    if (attachment.current) attachment.current.value = "";
  }
  async function send(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (sending.current || unavailable) return;
    const form = e.currentTarget;
    sending.current = true;
    setBusy(true);
    setError("");
    try {
      const input = validateMessage(
        {
          ...thread,
          content: new FormData(form).get("content"),
        },
        Boolean(file),
      );
      const payload = file
        ? { ...input, photo: await encodePhoto(file) }
        : input;
      const saved: Message[] = await api("messages", payload);
      form.reset();
      clearFile();
      followLatest.current = true;
      setMessages((current) => mergeMessages(current, saved));
    } catch (e) {
      if ((e as { code?: string }).code === "thread_unavailable")
        setUnavailable(true);
      setError((e as Error).message);
    } finally {
      sending.current = false;
      setBusy(false);
    }
  }
  const canWrite =
    channel === "administrador" || Boolean(request.assigned_worker);
  const peopleById = new Map(people.map((person) => [person.id, person]));
  const otherId =
    profile.role !== "cliente"
      ? request.customer_id
      : channel === "trabajador"
        ? request.assigned_worker
        : messages.filter((message) => message.sender_id !== profile.id).at(-1)
            ?.sender_id;
  const other = otherId ? peopleById.get(otherId) : undefined;
  const avatarUrl = (person: Profile) =>
    person.avatar_version
      ? "/api/avatar?" +
        new URLSearchParams({
          ...thread,
          id: person.id,
          v: person.avatar_version,
        })
      : undefined;
  return (
    <div className="thread">
      <header className="thread-heading">
        {other ? (
          <Avatar
            key={avatarUrl(other)}
            person={other}
            url={avatarUrl(other)}
          />
        ) : (
          <span className="thread-icon">
            <MessageCircle size={19} aria-hidden="true" />
          </span>
        )}
        <div>
          <h3>
            {other?.full_name ??
              (profile.role !== "cliente"
                ? "Cliente"
                : channel === "administrador"
                  ? "Administración"
                  : "Trabajador asignado")}
          </h3>
          {other && (
            <span className="profile-role" data-person-role={other.role}>
              {names[other.role]}
            </span>
          )}
          <p>{request.service}</p>
        </div>
      </header>
      <div
        className="thread-log"
        ref={log}
        onScroll={(e) => {
          const pane = e.currentTarget;
          followLatest.current =
            pane.scrollHeight - pane.clientHeight - pane.scrollTop < 72;
        }}
        role="log"
        tabIndex={0}
        aria-label="Conversación del servicio"
      >
        {loading ? (
          <LoadingSkeleton label="Cargando mensajes" />
        ) : messages.length ? (
          messages.map((m, index) => {
            const date = new Date(m.created_at);
            const day = date.toLocaleDateString("es-MX");
            const previous =
              index > 0
                ? new Date(messages[index - 1].created_at).toLocaleDateString(
                    "es-MX",
                  )
                : null;
            const mine = m.sender_id === profile.id;
            const sender =
              peopleById.get(m.sender_id) || (mine ? profile : undefined);
            const senderRole =
              sender?.role ??
              (profile.role === "cliente" ? channel : "cliente");
            const senderUrl = sender && avatarUrl(sender);
            const imageUrl = "/api/message-photo?id=" + m.id;
            const photoMessage = photoStatus(m);
            return (
              <div className="thread-entry" key={m.id}>
                {day !== previous && <div className="thread-day">{day}</div>}
                <article className={mine ? "mine" : ""}>
                  <div className="thread-author">
                    <Avatar
                      key={senderUrl}
                      person={
                        sender ?? {
                          full_name: names[senderRole],
                          role: senderRole,
                        }
                      }
                      url={senderUrl}
                    />
                    <span className="thread-sender">
                      {sender?.full_name ?? names[senderRole]}
                      {mine && " (tú)"}
                      <span
                        className="profile-role"
                        data-person-role={senderRole}
                      >
                        {names[senderRole]}
                      </span>
                    </span>
                  </div>
                  {m.photo_state === "aprobada" && (
                    <a
                      className="thread-photo"
                      href={imageUrl}
                      target="_blank"
                      rel="noreferrer"
                      aria-label="Abrir foto del auto"
                    >
                      <img
                        src={imageUrl}
                        alt="Foto del auto compartida en el chat"
                        loading="lazy"
                        onLoad={() => {
                          if (log.current && followLatest.current)
                            log.current.scrollTop = log.current.scrollHeight;
                        }}
                      />
                    </a>
                  )}
                  {m.content && <p>{m.content}</p>}
                  {mine && photoMessage && (
                    <p
                      className={
                        m.photo_state === "rechazada"
                          ? "photo-review-note rejected"
                          : "photo-review-note"
                      }
                      role="status"
                    >
                      {photoMessage}
                    </p>
                  )}
                  <small className="thread-time">
                    <time dateTime={m.created_at}>
                      {date.toLocaleTimeString("es-MX", {
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </time>
                    {mine &&
                      (photoPending(m) ? (
                        <Clock3 size={13} aria-label="En revisión" />
                      ) : (
                        (!m.photo_state || m.photo_state === "aprobada") && (
                          <CheckCircle2 size={13} aria-label="Enviado" />
                        )
                      ))}
                  </small>
                </article>
              </div>
            );
          })
        ) : (
          <p className="thread-empty">
            Aún no hay mensajes en esta conversación.
          </p>
        )}
      </div>
      {error && (
        <p className="thread-feedback form-error" role="alert">
          {error}
        </p>
      )}
      {unavailable && (
        <div className="thread-feedback">
          <button type="button" className="outline" onClick={onRefreshServices}>
            Actualizar lista de servicios
          </button>
        </div>
      )}
      {canWrite ? (
        <form className="thread-composer" onSubmit={send}>
          <input
            type="file"
            hidden
            ref={attachment}
            accept="image/jpeg,image/png,image/webp"
            onChange={(e) => {
              const selected = e.currentTarget.files?.[0];
              if (!selected) return;
              try {
                checkVehiclePhoto(selected);
                setFile(selected);
                setError("");
              } catch (e) {
                clearFile();
                setError((e as Error).message);
              }
            }}
          />
          {file && (
            <PhotoPreview file={file} disabled={busy} onRemove={clearFile} />
          )}
          <div className="thread-controls">
            <button
              className="thread-attach-button"
              type="button"
              disabled={busy || unavailable}
              onClick={() => attachment.current?.click()}
              title="Adjuntar foto de un auto"
              aria-label="Adjuntar foto de un auto"
            >
              <Paperclip size={20} />
            </button>
            <textarea
              name="content"
              rows={1}
              aria-label="Mensaje"
              placeholder="Escribe un mensaje"
              maxLength={2000}
            />
            <button
              className="thread-send-button"
              disabled={busy || unavailable}
              aria-label={busy ? "Enviando mensaje" : "Enviar mensaje"}
              title={busy ? "Enviando mensaje" : "Enviar mensaje"}
            >
              <Send size={18} />
            </button>
          </div>
          <small className="thread-photo-help">{VEHICLE_PHOTO_NOTICE}</small>
        </form>
      ) : (
        <p className="thread-feedback">
          Podrás escribir cuando el taller asigne un trabajador.
        </p>
      )}
    </div>
  );
}

function Messages({
  profile,
  data,
  initialRequest,
  initialChannel,
  onDetail,
  refresh,
}: {
  profile: Profile;
  data: Records;
  initialRequest: string;
  initialChannel: "trabajador" | "administrador";
  onDetail: (id: string) => void;
  refresh: () => Promise<void>;
}) {
  const [requestId, setRequestId] = useState(initialRequest);
  const [chooseService, setChooseService] = useState(false);
  const [channel, setChannel] = useState<"trabajador" | "administrador">(
    initialChannel,
  );
  const request = requestId
    ? data.requests.find((r) => r.id === requestId)
    : chooseService
      ? undefined
      : data.requests[0];
  const selected = profile.role === "cliente" ? channel : profile.role;
  const customers = useMemo(
    () =>
      new Map(
        (data.customers ?? data.people).map((person) => [person.id, person]),
      ),
    [data.customers, data.people],
  );
  return (
    <section className="portal-block">
      <h2>Mensajes</h2>
      {data.requests.length ? (
        <>
          <div className="record-form">
            <label>
              Servicio
              <select
                value={request?.id ?? ""}
                onChange={(e) => {
                  setRequestId(e.target.value);
                  setChooseService(false);
                }}
              >
                <option value="" disabled>
                  Selecciona un servicio
                </option>
                {data.requests.map((r) => (
                  <option key={r.id} value={r.id}>
                    {customers.get(r.customer_id)?.full_name ??
                      (r.customer_id === profile.id
                        ? profile.full_name
                        : "Cliente")}{" "}
                    · {r.service} ·{" "}
                    {new Date(r.created_at).toLocaleDateString("es-MX")} ·{" "}
                    {r.id.slice(0, 8).toUpperCase()}
                  </option>
                ))}
              </select>
            </label>
            {profile.role === "cliente" && (
              <label>
                Conversación
                <select
                  value={channel}
                  onChange={(e) => setChannel(e.target.value as typeof channel)}
                >
                  <option value="administrador">Administración</option>
                  <option value="trabajador">Trabajador asignado</option>
                </select>
              </label>
            )}
          </div>
          {request && profile.role !== "cliente" && (
            <button
              className="text-button"
              onClick={() => onDetail(request.id)}
            >
              Ver ficha del servicio <ArrowUpRight size={16} />
            </button>
          )}
          {request && (
            <Conversation
              key={request.id + selected}
              request={request}
              profile={profile}
              channel={selected}
              onRefreshServices={() => {
                setChooseService(true);
                setRequestId("");
                void refresh();
              }}
            />
          )}
        </>
      ) : (
        <p>Las conversaciones aparecen cuando hay un servicio disponible.</p>
      )}
    </section>
  );
}

type ServiceDetailData = {
  customer?: Profile | null;
  request: Request;
  vehicle: Vehicle | null;
  contacts: { customer_name: string; worker_name: string | null };
  progress: Progress[];
  activity: {
    id: number;
    kind: "status" | "assignment";
    value: string;
    happened_at: string;
  }[];
};
const assignmentEvents: Record<string, string> = {
  asignado: "Trabajador asignado",
  reasignado: "Cambio de trabajador",
  retirado: "Asignación retirada",
};
const formatServiceTime = (iso: string) =>
  new Date(iso).toLocaleString("es-MX", {
    dateStyle: "medium",
    timeStyle: "short",
  });
const vehicleTitle = (vehicle?: Vehicle | null) =>
  vehicle ? `${vehicle.make} ${vehicle.model}` : "Vehículo no disponible";

function ServiceDetail({
  id,
  revision,
  profile,
  workers,
  busy,
  onBack,
  startWithViewer,
  onMessages,
  onUpdate,
}: {
  id: string;
  revision: number;
  profile: Profile;
  workers: Profile[];
  busy: boolean;
  onBack: () => void;
  startWithViewer: boolean;
  onMessages: () => void;
  onUpdate: (change: {
    status?: ServiceState;
    assigned_worker?: string | null;
  }) => void;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  const [detail, setDetail] = useState<ServiceDetailData | null>(null);
  const [error, setError] = useState("");
  const [photoError, setPhotoError] = useState(false);
  const [showViewer, setShowViewer] = useState(startWithViewer);
  const [selectedProgress, setSelectedProgress] = useState("");
  const [savingProgress, setSavingProgress] = useState(false);
  const [progressError, setProgressError] = useState("");
  const progressForm = useRef(false);
  const viewer = useRef<HTMLElement>(null);
  const staff = profile.role !== "cliente";
  const observation = detail?.progress.find(
    ({ id }) => id === selectedProgress,
  );
  const showObservation = (entry: string) => {
    setSelectedProgress(entry);
    setShowViewer(true);
    requestAnimationFrame(() => viewer.current?.focus());
  };
  async function publishProgress(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (progressForm.current) return;
    const form = e.currentTarget;
    progressForm.current = true;
    setSavingProgress(true);
    setProgressError("");
    try {
      const input = validateServiceProgress(
        Object.fromEntries(new FormData(form)),
      );
      const entry: Progress = await api(
        "service-detail?" + new URLSearchParams({ id }),
        input,
      );
      setDetail(
        (current) =>
          current && {
            ...current,
            progress: [
              entry,
              ...current.progress.filter((item) => item.id !== entry.id),
            ],
          },
      );
      form.reset();
    } catch (e) {
      setProgressError((e as Error).message);
    } finally {
      progressForm.current = false;
      setSavingProgress(false);
    }
  }
  useEffect(() => {
    heading.current?.focus();
  }, []);
  useEffect(() => {
    let active = true;
    api("service-detail?" + new URLSearchParams({ id }))
      .then((result) => {
        if (active) {
          setDetail(result);
          setError("");
        }
      })
      .catch((failure: Error) => {
        if (active) {
          setDetail(null);
          setError(failure.message);
        }
      });
    return () => {
      active = false;
    };
  }, [id, revision]);
  const photoUrl = "/api/photo?" + new URLSearchParams({ id });
  const jumpTo = (section: string) => {
    const target = document.getElementById("service-section-" + section);
    target?.focus({ preventScroll: true });
    target?.scrollIntoView({ block: "start" });
  };
  return (
    <section
      className="portal-block service-detail"
      aria-labelledby="service-detail-title"
    >
      <button className="text-button detail-back" onClick={onBack}>
        ← Volver a servicios
      </button>
      {detail && (
        <div className="dossier-customer">
          <ServiceCustomer
            person={detail.customer ?? undefined}
            fallback={detail.contacts.customer_name}
            serviceId={id}
            channel={profile.role === "trabajador" ? "trabajador" : "administrador"}
          />
        </div>
      )}
      <div className="detail-heading dossier-heading">
        <div>
          <h2 id="service-detail-title" tabIndex={-1} ref={heading}>
            {detail ? vehicleTitle(detail.vehicle) : "Ficha del servicio"}
          </h2>
          <p className="muted">{detail?.request.service && detail.request.service + " · "}Folio {id.slice(0, 8).toUpperCase()}</p>
        </div>
        {detail && (
          <button type="button" className="outline glass-control" onClick={() => jumpTo("seguimiento")}>
            {staff ? "Editar seguimiento" : "Ver seguimiento"}
          </button>
        )}
      </div>
      {error ? (
        <p className="form-error" role="alert">
          {error}
        </p>
      ) : !detail ? (
        <LoadingSkeleton label="Cargando la ficha del servicio" />
      ) : (
        <>
          <nav className="dossier-nav" aria-label="Secciones de la ficha">
            <button type="button" onClick={() => jumpTo("resumen")}>Resumen</button>
            <button type="button" onClick={() => jumpTo("proceso")}>Proceso</button>
            <button type="button" onClick={() => jumpTo("fotos")}>Fotos</button>
            <button type="button" onClick={onMessages}>Mensajes</button>
            <button type="button" onClick={() => showObservation("")}>Visor 3D</button>
            {staff && <button type="button" onClick={() => jumpTo("historial")}>Historial</button>}
          </nav>
          <section className="dossier-vehicle" id="service-section-resumen" tabIndex={-1} aria-label="Resumen del vehículo">
            <div className="dossier-banner">
              <div className="dossier-photo">
                <img
                  src={detail.request.has_photo && !photoError ? photoUrl : "/photos/deportivo-exterior.webp"}
                  alt={detail.request.has_photo && !photoError ? "Foto del vehículo del servicio" : ""}
                  onError={detail.request.has_photo && !photoError ? () => setPhotoError(true) : undefined}
                />
                {(!detail.request.has_photo || photoError) && <small>Imagen de referencia</small>}
              </div>
              <dl className="dossier-facts">
                <div><dt>Estado</dt><dd>{serviceStates[detail.request.status]}</dd></div>
                <div><dt>Solicitud</dt><dd>{formatServiceTime(detail.request.created_at)}</dd></div>
                {staff && <div><dt>Trabajador asignado</dt><dd>{detail.contacts.worker_name || "Sin asignar"}</dd></div>}
              </dl>
            </div>
            <div className="dossier-identity">
              <span className="dossier-icon"><CarFront aria-hidden="true" /></span>
              <div><strong>{vehicleTitle(detail.vehicle)}</strong><p>{detail.request.service}</p></div>
              {detail.vehicle?.plate && (
                <div className="dossier-plate"><small>Placa</small><strong>{detail.vehicle.plate}</strong></div>
              )}
            </div>
          </section>
          <section className="detail-card progress-card" id="service-section-proceso" tabIndex={-1}>
            <div className="detail-heading">
              <h3>Proceso del servicio</h3>
              <button type="button" className="outline glass-control" onClick={() => showObservation("")}>
                Ver servicio en 3D <ArrowUpRight size={16} />
              </button>
            </div>
            <ol className="service-phases" aria-label="Etapas del servicio">
              {Object.entries(serviceStates).map(([value, label]) => (
                <li
                  key={value}
                  aria-current={
                    value === detail.request.status ? "step" : undefined
                  }
                >
                  {label}
                </li>
              ))}
            </ol>
            {detail.progress.length ? (
              <ol className="progress-timeline">
                {detail.progress.map((entry) => (
                  <li key={entry.id}>
                    <div>
                      <time dateTime={entry.created_at}>
                        {formatServiceTime(entry.created_at)}
                      </time>
                      <p className="muted">
                        {serviceStates[entry.phase]} · {repairZones[entry.zone]}
                      </p>
                      <strong>{entry.title}</strong>
                      <p className="service-description">{entry.note}</p>
                    </div>
                    <button
                      type="button"
                      className="outline glass-control"
                      onClick={() => showObservation(entry.id)}
                    >
                      Ver en 3D
                    </button>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="muted">
                El equipo todavía no ha publicado avances.
              </p>
            )}
            {staff && (
              <details>
                <summary className="glass-control">Publicar un avance</summary>
                <form className="record-form" onSubmit={publishProgress}>
                  <label>
                    Etapa
                    <select
                      name="phase"
                      key={detail.request.status}
                      defaultValue={detail.request.status}
                    >
                      {Object.entries(serviceStates).map(([value, label]) => (
                        <option key={value} value={value}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Zona del vehículo
                    <select name="zone">
                      {Object.entries(repairZones).map(([value, label]) => (
                        <option key={value} value={value}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="wide">
                    Título del avance
                    <input name="title" maxLength={100} required />
                  </label>
                  <label className="wide">
                    Detalles visibles para el cliente
                    <textarea name="note" maxLength={2000} required />
                  </label>
                  {progressError && (
                    <p className="form-error wide" role="alert">
                      {progressError}
                    </p>
                  )}
                  <button className="primary glass-control glass-control-accent" disabled={savingProgress}>
                    {savingProgress ? "Publicando…" : "Publicar avance"}
                  </button>
                </form>
              </details>
            )}
          </section>
          {showViewer && (
            <section
              className="detail-card progress-card"
              ref={viewer}
              tabIndex={-1}
              aria-label="Detalle del servicio en 3D"
            >
              <div className="detail-heading">
                <h3>Detalle en 3D</h3>
                <button
                  type="button"
                  className="outline glass-control"
                  onClick={() => setShowViewer(false)}
                >
                  Cerrar visor
                </button>
              </div>
              <label>
                Detalle que quieres ver
                <select
                  value={selectedProgress}
                  onChange={(e) => setSelectedProgress(e.target.value)}
                >
                  <option value="">Solicitud del cliente</option>
                  {detail.progress.map((entry) => (
                    <option key={entry.id} value={entry.id}>
                      {entry.title} · {repairZones[entry.zone]}
                    </option>
                  ))}
                </select>
              </label>
              <p className="service-description">
                {observation?.note ?? detail.request.description}
              </p>
              {observation && (
                <p className="muted">
                  <span className="zone-swatch" aria-hidden="true" /> Zona
                  resaltada · {repairZones[observation.zone]}
                </p>
              )}
              <VehicleViewer
                vehicle={detail.vehicle}
                zone={observation?.zone}
              />
            </section>
          )}
          <div className="service-detail-grid">
            <div>
              <section className="detail-card">
                <h3>Descripción del cliente</h3>
                <p className="service-description">
                  {detail.request.description}
                </p>
              </section>
              <section className="detail-card" id="service-section-fotos" tabIndex={-1}>
                <h3>Foto del cliente</h3>
                {detail.request.has_photo ? (
                  photoError ? (
                    <p role="status">
                      No se pudo cargar la foto.{" "}
                      <a href={photoUrl} target="_blank" rel="noreferrer">
                        Abrir foto
                      </a>
                    </p>
                  ) : (
                    <a
                      className="detail-photo"
                      href={photoUrl}
                      target="_blank"
                      rel="noreferrer"
                    >
                      <img
                        src={photoUrl}
                        alt={
                          "Foto del cliente para " +
                          vehicleTitle(detail.vehicle)
                        }
                        onError={() => setPhotoError(true)}
                      />
                      <span className="glass-control">
                        Ampliar foto <ArrowUpRight size={16} />
                      </span>
                    </a>
                  )
                ) : (
                  <p>
                    {photoStatus(detail.request) ||
                      "Este servicio se guardó sin foto."}
                  </p>
                )}
              </section>
            </div>
            <div>
              <section className="detail-card detail-controls" id="service-section-seguimiento" tabIndex={-1}>
                <h3>Seguimiento</h3>
                {staff && (
                  <label>
                    Estado
                    <select
                      value={detail.request.status}
                      disabled={busy}
                      onChange={(e) =>
                        onUpdate({ status: e.target.value as ServiceState })
                      }
                    >
                      {Object.entries(serviceStates).map(([value, text]) => (
                        <option key={value} value={value}>
                          {text}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                {profile.role === "administrador" && (
                  <label>
                    Asignar trabajador
                    <select
                      value={detail.request.assigned_worker || ""}
                      disabled={busy}
                      onChange={(e) =>
                        onUpdate({ assigned_worker: e.target.value || null })
                      }
                    >
                      <option value="">Sin asignar</option>
                      {detail.request.assigned_worker &&
                        !workers.some(
                          (worker) =>
                            worker.id === detail.request.assigned_worker,
                        ) && (
                          <option value={detail.request.assigned_worker}>
                            Asignación anterior
                          </option>
                        )}
                      {workers.map((worker) => (
                        <option value={worker.id} key={worker.id}>
                          {worker.full_name}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                <button type="button" className="outline glass-control" onClick={onMessages}>
                  Abrir conversación <ArrowUpRight size={16} />
                </button>
              </section>
              {staff && (
                <section className="detail-card" id="service-section-historial" tabIndex={-1}>
                  <h3>Historial reciente</h3>
                  <ol className="service-activity">
                    {detail.activity.map((event) => (
                      <li key={event.id}>
                        <strong>
                          {event.kind === "status"
                            ? serviceStates[event.value as ServiceState]
                            : assignmentEvents[event.value]}
                        </strong>
                        <time dateTime={event.happened_at}>
                          {formatServiceTime(event.happened_at)}
                        </time>
                      </li>
                    ))}
                    <li>
                      <strong>Solicitud registrada</strong>
                      <time dateTime={detail.request.created_at}>
                        {formatServiceTime(detail.request.created_at)}
                      </time>
                    </li>
                  </ol>
                </section>
              )}
            </div>
          </div>
        </>
      )}
    </section>
  );
}

function RelatedServices({
  requests,
  vehiclesById,
  onDetail,
}: {
  requests: Request[];
  vehiclesById: Map<string, Vehicle>;
  onDetail: (id: string) => void;
}) {
  return requests.length ? (
    <ul className="related-services">
      {requests.map((request) => (
        <li key={request.id}>
          <button className="text-button" onClick={() => onDetail(request.id)}>
            {request.service} ?{" "}
            {vehiclesById.get(request.vehicle_id)?.plate ||
              request.id.slice(0, 8)}
            <ArrowUpRight size={15} />
          </button>
          <span>{serviceStates[request.status]}</span>
        </li>
      ))}
    </ul>
  ) : (
    <p>Sin servicios relacionados.</p>
  );
}

function Portal({
  profile,
  onLogout,
}: {
  profile: Profile;
  onLogout: () => void;
}) {
  const [catalogCar, setCatalogCar] = useState<Pick<
    Vehicle,
    "make" | "model"
  > | null>(null);
  const [avatarVersion, setAvatarVersion] = useState<string | null>(null);
  const avatar = avatarVersion
    ? "/api/avatar?" + new URLSearchParams({ v: avatarVersion })
    : undefined;
  useEffect(() => {
    let active = true;
    api("profile")
      .then((result) => {
        if (active) setAvatarVersion(result.avatar_version);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [profile.id]);
  const [servicePhoto, setServicePhoto] = useState<File | null>(null);
  const [servicePhotoError, setServicePhotoError] = useState("");
  const servicePhotoInput = useRef<HTMLInputElement>(null);
  function clearServicePhoto() {
    setServicePhoto(null);
    setServicePhotoError("");
    if (servicePhotoInput.current) servicePhotoInput.current.value = "";
  }
  const emailParams = new URLSearchParams(location.search);
  const linkService = emailParams.get("servicio") || "";
  const initialService = UUID.test(linkService) ? linkService : "";
  const [, tabRoute, serviceRoute] = location.hash.split("/");
  const portalTabs = [
    "resumen",
    "solicitudes",
    "mensajes",
    "visor",
    "perfil",
    ...(profile.role === "cliente" ? ["vehiculos"] : []),
    ...(profile.role === "administrador" ? ["personas", "directorio"] : []),
  ];
  const urlTab = portalTabs.includes(tabRoute)
    ? tabRoute
    : location.hash === "#mi-taller" && initialService
      ? "solicitudes"
      : "resumen";
  const linkedService =
    location.hash === "#mi-taller"
      ? initialService
      : UUID.test(serviceRoute || "")
        ? serviceRoute
        : "";
  const [data, setData] = useState<Records>({
      vehicles: [],
      requests: [],
      people: [],
    }),
    [busy, setBusy] = useState(false),
    [recordsLoading, setRecordsLoading] = useState(true),
    [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [pending, setPending] = useState<{ email: string }[]>([]),
    [directory, setDirectory] = useState<DirectoryEntry[]>([]),
    [messageService, setMessageService] = useState(""),
    [revision, setRevision] = useState(0),
    [serviceSearch, setServiceSearch] = useState(""),
    [serviceFilter, setServiceFilter] = useState(""),
    [peopleSearch, setPeopleSearch] = useState(""),
    [viewerCar, setViewerCar] = useState(""),
    [detail3d, setDetail3d] = useState(false);
  const tab = urlTab;
  const selectedService = tab === "solicitudes" ? linkedService : "";
  const [portalMenu, setPortalMenu] = useState(false);
  const [assistantOpen, setAssistantOpen] = useState(false);
  const assistantProfile =
    profile.role === "administrador"
      ? null
      : { id: profile.id, role: profile.role };
  const formDestination = useRef("");
  const sections = [
    { id: "resumen", label: "Resumen", icon: LayoutDashboard },
    ...(profile.role === "cliente"
      ? [{ id: "vehiculos", label: "Mis vehículos", icon: CarFront }]
      : []),
    {
      id: "solicitudes",
      label:
        profile.role === "administrador"
          ? "Solicitudes"
          : profile.role === "trabajador"
            ? "Servicios asignados"
            : "Mis servicios",
      icon: Wrench,
    },
    { id: "mensajes", label: "Mensajes", icon: MessageCircle },
    { id: "visor", label: "Visor 3D", icon: CarFront },
    ...(profile.role === "administrador"
      ? [
          { id: "personas", label: "Clientes y equipo", icon: Users },
          { id: "directorio", label: "Directorio de autos", icon: BookOpen },
        ]
      : []),
  ];
  const currentSection =
    tab === "perfil"
      ? "Mi perfil"
      : (sections.find((section) => section.id === tab)?.label ?? "Resumen");
  function focusForm(id: string) {
    const target = document.getElementById(id);
    if (!target) return false;
    target.scrollIntoView({ block: "start" });
    target.focus({ preventScroll: true });
    return true;
  }
  function openForm(id: string, nextTab: string) {
    if (focusForm(id)) return;
    formDestination.current = id;
    setTab(nextTab);
  }
  useEffect(() => {
    setPortalMenu(false);
  }, [tab, selectedService]);
  useEffect(() => {
    if (!formDestination.current || recordsLoading) return;
    if (focusForm(formDestination.current)) formDestination.current = "";
  }, [tab, recordsLoading]);
  function setTab(next: string, id = "") {
    setPortalMenu(false);
    const nextUrl = "#mi-taller/" + next + (id ? "/" + id : "");
    if (location.hash !== nextUrl) location.hash = nextUrl;
  }
  const refreshVersion = useRef(0);
  const refreshing = useRef(false);
  const staff = profile.role !== "cliente";
  const workers = data.people.filter((person) => person.role === "trabajador");
  const vehiclesById = useMemo(
    () => new Map(data.vehicles.map((vehicle) => [vehicle.id, vehicle])),
    [data.vehicles],
  );
  const summaryService =
    data.requests.find((request) => request.status !== "listo") ?? data.requests[0];
  const summaryVehicle = summaryService
    ? vehiclesById.get(summaryService.vehicle_id)
    : data.vehicles[0];
  const requestsByPerson = useMemo(() => {
    const groups = new Map<string, Request[]>();
    for (const request of data.requests) {
      for (const id of new Set([
        request.customer_id,
        request.assigned_worker,
      ])) {
        if (!id) continue;
        if (!groups.has(id)) groups.set(id, []);
        groups.get(id)!.push(request);
      }
    }
    return groups;
  }, [data.requests]);
  const vehiclesByOwner = useMemo(() => {
    const groups = new Map<string, Vehicle[]>();
    for (const vehicle of data.vehicles) {
      if (!vehicle.customer_id) continue;
      if (!groups.has(vehicle.customer_id)) groups.set(vehicle.customer_id, []);
      groups.get(vehicle.customer_id)!.push(vehicle);
    }
    return groups;
  }, [data.vehicles]);
  const serviceQuery = useDebouncedSearch(serviceSearch);
  const personQuery = useDebouncedSearch(peopleSearch);
  const searchText = (text: string) =>
    text.normalize("NFD").replace(/\p{M}/gu, "").trim().toLowerCase();
  const matches = (query: string, ...values: (string | undefined)[]) =>
    searchText(values.join(" ")).includes(searchText(query));
  const customerProfiles = useMemo(
    () =>
      new Map(
        (data.customers ?? data.people).map((person) => [person.id, person]),
      ),
    [data.customers, data.people],
  );
  const visibleServices = data.requests.filter((request) => {
    const vehicle = vehiclesById.get(request.vehicle_id);
    return (
      (serviceFilter === "" || request.status === serviceFilter) &&
      matches(
        serviceQuery,
        request.service,
        request.id,
        request.description,
        vehicle?.make,
        vehicle?.model,
        vehicle?.plate,
        customerProfiles.get(request.customer_id)?.full_name,
      )
    );
  });
  function openDetail(id: string, in3d = false) {
    setDetail3d(in3d);
    setTab("solicitudes", id);
  }
  async function refresh(quiet = false) {
    if (quiet && refreshing.current) return;
    const version = ++refreshVersion.current;
    refreshing.current = true;
    const extras =
      !quiet && profile.role === "administrador"
        ? tab === "personas"
          ? "staff"
          : tab === "directorio"
            ? "directory"
            : null
        : null;
    const optional = extras
      ? api(extras)
          .then((result) => {
            if (refreshVersion.current !== version) return;
            if (extras === "staff") setPending(result);
            if (extras === "directory") setDirectory(result);
          })
          .catch((failure: Error) => {
            if (refreshVersion.current === version) setError(failure.message);
          })
      : null;
    try {
      if (!quiet) setError("");
      const records: Records = await api("records");
      if (refreshVersion.current !== version) return;
      setData(records);
      if (!quiet) setRevision((current) => current + 1);
    } catch (e) {
      if (!quiet && refreshVersion.current === version)
        setError((e as Error).message);
    } finally {
      if (refreshVersion.current === version) {
        refreshing.current = false;
        setRecordsLoading(false);
      }
    }
    await optional;
  }
  useEffect(() => {
    refresh();
  }, []);
  useEffect(() => {
    if (
      profile.role !== "administrador" ||
      !["personas", "directorio"].includes(tab)
    )
      return;
    let active = true;
    const people = tab === "personas";
    api(people ? "staff" : "directory")
      .then((result) => {
        if (active) people ? setPending(result) : setDirectory(result);
      })
      .catch((failure: Error) => {
        if (active) setError(failure.message);
      });
    return () => {
      active = false;
    };
  }, [profile.role, tab]);
  const pendingPhoto = data.requests.some(photoPending);
  useEffect(() => {
    const watchingList =
      profile.role === "administrador" &&
      ["resumen", "solicitudes"].includes(tab);
    if (!watchingList && !pendingPhoto && !assistantOpen) return;
    const refreshVisible = () => {
      if (document.visibilityState !== "visible") return;
      if (selectedService && pendingPhoto) refresh();
      else if (assistantOpen || !selectedService) refresh(true);
    };
    if (assistantOpen) refreshVisible();
    const timer = window.setInterval(
      refreshVisible,
      pendingPhoto ? 3000 : assistantOpen ? 10000 : 30000,
    );
    document.addEventListener("visibilitychange", refreshVisible);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refreshVisible);
    };
  }, [profile.role, tab, selectedService, pendingPhoto, assistantOpen]);
  async function save(e: FormEvent<HTMLFormElement>, route: string) {
    e.preventDefault();
    if (busy) return;
    const form = e.currentTarget;
    setBusy(true);
    setError("");
    setNotice("");
    try {
      const input = Object.fromEntries(new FormData(form));
      const checked =
        route === "vehicles"
          ? validateVehicle(input)
          : route === "directory"
            ? validateDirectory(input)
            : route === "staff"
              ? { email: validateEmail(input) }
              : validateRequest(input);
      const file = servicePhoto;
      const payload =
        route === "requests" && file instanceof File && file.size
          ? { ...checked, photo: await encodePhoto(file) }
          : checked;
      const result = await api(route, payload);
      form.reset();
      if (route === "requests") clearServicePhoto();
      await refresh();
      setNotice(
        route === "staff"
          ? result.status === "pendiente"
            ? "Trabajador pendiente de verificar su correo."
            : "Trabajador agregado."
          : result?.photo_state === "pendiente"
            ? "Solicitud guardada. La foto está en revisión."
            : result?.photo_state === "fallida"
              ? "Solicitud guardada. No se pudo iniciar la revisión de la foto."
              : "Registro guardado.",
      );
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function removeDirectoryEntry(id: string) {
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await api("directory", { remove: id });
      setDirectory((cars) => cars.filter((car) => car.id !== id));
      setNotice("Vehículo retirado del directorio.");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function changeRole(p: Profile, role: string) {
    setBusy(true);
    setError("");
    try {
      await api("person-role", { id: p.id, role });
      await refresh();
      setNotice("Perfil actualizado.");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function update(id: string, change: Record<string, unknown>) {
    setBusy(true);
    setError("");
    try {
      await api("request-status", { id, ...change });
      await refresh();
      setNotice("Solicitud actualizada.");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <main
      className="portal"
      id="contenido"
      tabIndex={-1}
      data-role={profile.role}
      data-section={tab}
    >
      <div className="portal-navigation">
        <div className="portal-mobile-nav">
          <span>{currentSection}</span>
          <button
            type="button"
            className="outline glass-control"
            aria-expanded={portalMenu}
            aria-controls="portal-navigation"
            onClick={() => setPortalMenu(!portalMenu)}
          >
            {portalMenu ? <X size={17} /> : <Menu size={17} />}{" "}
            {portalMenu ? "Cerrar" : "Secciones"}
          </button>
        </div>
        <nav
          className="portal-nav"
          id="portal-navigation"
          data-open={portalMenu}
          aria-label="Secciones de Mi taller"
        >
          <button
            type="button"
            className={
              tab === "perfil"
                ? "portal-profile glass-control selected"
                : "portal-profile glass-control"
            }
            aria-current={tab === "perfil" ? "page" : undefined}
            onClick={() => {
              setTab("perfil");
            }}
          >
            <Avatar key={avatar} person={profile} url={avatar} />
            <span>
              <strong>{profile.full_name}</strong>
              <small>{names[profile.role]}</small>
            </span>
          </button>
          {profile.role === "administrador" && (
            <a
              className="portal-operation-link glass-control"
              href="/operacion.html"
            >
              Centro de operación <ArrowUpRight size={16} />
            </a>
          )}
          {sections.map(({ id: x, label, icon: Icon }) => (
            <button
              className={tab === x ? "selected glass-control" : ""}
              aria-current={tab === x ? "page" : undefined}
              key={x}
              onClick={() => {
                setTab(x);
              }}
            >
              <span className="portal-nav-label">
                <Icon size={17} aria-hidden="true" /> {label}
              </span>
              <ArrowUpRight size={16} />
            </button>
          ))}
          <button onClick={onLogout}>
            <LogOut size={16} />
            Cerrar sesión
          </button>
        </nav>
      </div>
      <section className="portal-content">
        <div className="portal-heading" data-summary={tab === "resumen"}>
          <div>
            <p className="eyebrow">
              {tab === "resumen" ? (
                "MI TALLER / " + names[profile.role]
              ) : (
                <>
                  <a href="#mi-taller/resumen">Mi taller</a> /{" "}
                  {selectedService ? currentSection : names[profile.role]}
                </>
              )}
            </p>
            <h1>
              {tab === "resumen"
                ? {
                    cliente: "Bienvenido a tu garaje",
                    trabajador: "Tu banco de trabajo",
                    administrador: "Resumen del taller",
                  }[profile.role]
                : selectedService
                  ? "Detalle del servicio"
                  : currentSection}
            </h1>
            {tab === "resumen" && (
              <p className="portal-intro">
                {roleIntro[profile.role].description}
              </p>
            )}
          </div>
          <button type="button" className="outline glass-control workspace-refresh" onClick={() => refresh()}>
            Actualizar
          </button>
        </div>
        {error && (
          <p role="alert" className="form-error">
            {error}
          </p>
        )}
        {notice && (
          <p role="status" className="form-success">
            {notice}
          </p>
        )}
        {tab === "perfil" && (
          <ProfileSettings
            profile={profile}
            version={avatarVersion}
            onSaved={setAvatarVersion}
          />
        )}
        {recordsLoading && !selectedService && tab !== "perfil" && (
          <LoadingSkeleton label="Cargando registros del taller" rows={5} />
        )}
        {tab === "solicitudes" && selectedService && (
          <ServiceDetail
            key={selectedService}
            id={selectedService}
            revision={revision}
            profile={profile}
            workers={workers}
            busy={busy}
            startWithViewer={detail3d}
            onBack={() => setTab("solicitudes")}
            onUpdate={(change) => update(selectedService, change)}
            onMessages={() => {
              setMessageService(selectedService);
              setTab("mensajes");
            }}
          />
        )}
        {!recordsLoading && (
          <>
            {tab === "resumen" && (
              <PortalSummary
                caption={profile.role === "cliente" ? "Mi vehículo" : "Vehículo en seguimiento"}
                emptyVehicle={summaryService ? "Vehículo no disponible" : profile.role === "cliente" ? "Tu garaje" : "Vehículos del taller"}
                vehicle={summaryVehicle && vehicleTitle(summaryVehicle)}
                plate={summaryVehicle?.plate}
                photo={summaryService?.has_photo ? "/api/photo?id=" + summaryService.id : undefined}
                onVehicle={summaryVehicle ? () => {
                  setViewerCar(summaryVehicle.id);
                  setTab("visor");
                } : undefined}
                service={summaryService && {
                  name: summaryService.service,
                  state: serviceStates[summaryService.status],
                  step: Object.keys(serviceStates).indexOf(summaryService.status),
                  open: () => openDetail(summaryService.id),
                }}
                actions={<>
                {profile.role === "cliente" ? (
                  <button type="button" className="garage-primary"
                    onClick={() =>
                      data.vehicles.length
                        ? openForm("form-new-service", "solicitudes")
                        : openForm("form-new-vehicle", "vehiculos")
                    }
                  >
                    <Plus size={22} aria-hidden="true" />
                    {data.vehicles.length
                      ? "Solicitar servicio"
                      : "Agregar mi primer vehículo"}
                  </button>
                ) : profile.role === "administrador" ? (
                  <>
                    <a className="garage-primary" href="/operacion.html#inicio"><LayoutDashboard aria-hidden="true" /> Centro de operación</a>
                    <a href="/operacion.html#agenda"><CalendarDays aria-hidden="true" /> Agenda</a>
                    <a href="/operacion.html#cotizaciones"><FileText aria-hidden="true" /> Cotizaciones</a>
                  </>
                ) : (
                  <button
                    type="button"
                    className="garage-primary"
                    onClick={() => setTab("solicitudes")}
                  >
                    <Wrench aria-hidden="true" /> Servicios asignados
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setTab("mensajes")}
                >
                  <MessageCircle aria-hidden="true" /> Mensajes
                </button>
                {profile.role === "cliente" && (
                  <>
                    <button type="button" onClick={() => setTab("solicitudes")}><Wrench aria-hidden="true" /> Mis servicios</button>
                    <button type="button" onClick={() => setTab("vehiculos")}><CarFront aria-hidden="true" /> Mi garaje</button>
                  </>
                )}
                {profile.role === "administrador" ? (
                  <>
                    <button type="button" onClick={() => setTab("solicitudes")}><Wrench aria-hidden="true" /> Solicitudes</button>
                    <a href="/operacion.html#asistente"><Sparkles aria-hidden="true" /> Asistente</a>
                  </>
                ) : (
                  <button type="button" onClick={() => setAssistantOpen(true)}><Sparkles aria-hidden="true" /> Asistente</button>
                )}
                {profile.role !== "administrador" && (
                  <button type="button" onClick={() => setTab("visor")}><CarFront aria-hidden="true" /> Visor 3D</button>
                )}
                </>}
              />
            )}
            {tab === "resumen" && (
              <div className="stats workspace-metrics" aria-label="Indicadores de tu espacio">
                <article>
                  <span>{profile.role === "cliente" ? "Mis vehículos" : "Vehículos visibles"}</span>
                  <strong>{data.vehicles.length}</strong>
                </article>
                <article>
                  <span>Servicios en proceso</span>
                  <strong>
                    {data.requests.filter((r) => r.status !== "listo").length}
                  </strong>
                </article>
                <article>
                  <span>Servicios listos</span>
                  <strong>
                    {data.requests.filter((r) => r.status === "listo").length}
                  </strong>
                </article>
              </div>
            )}
            {tab === "vehiculos" && (
              <section className="portal-block">
                <div className="detail-heading">
                  <h2>Vehículos registrados</h2>
                  <button
                    type="button"
                    className="outline glass-control"
                    onClick={() => openForm("form-new-vehicle", "vehiculos")}
                  >
                    <Plus size={16} /> Agregar vehículo
                  </button>
                </div>
                {data.vehicles.length ? (
                  <div className="vehicle-grid">
                    {data.vehicles.map((v) => (
                      <article key={v.id}>
                        <CarFront />
                        <h3>
                          {v.make} {v.model}
                        </h3>
                        <p>{v.plate}</p>
                        <button
                          className="outline"
                          onClick={() => {
                            setViewerCar(v.id);
                            setTab("visor");
                          }}
                        >
                          Ver auto en 3D
                        </button>
                      </article>
                    ))}
                  </div>
                ) : (
                  <p className="empty">
                    Tu garaje está listo. Agrega tu primer vehículo.
                  </p>
                )}
                <form
                  className="record-form"
                  id="form-new-vehicle"
                  tabIndex={-1}
                  onSubmit={(e) => save(e, "vehicles")}
                >
                  <VehicleCatalog selectable />
                  <label>
                    Marca
                    <input name="make" maxLength={50} required />
                  </label>
                  <label>
                    Modelo
                    <input name="model" maxLength={80} required />
                  </label>
                  <PlateField />
                  <button className="primary" disabled={busy}>
                    Guardar vehículo <ArrowRight size={18} />
                  </button>
                </form>
              </section>
            )}
            {(tab === "resumen" ||
              (tab === "solicitudes" && !selectedService)) && (
              <section className="portal-block">
                <div className="detail-heading">
                  <h2>
                    {profile.role === "trabajador"
                      ? "Servicios asignados"
                      : "Solicitudes de servicio"}
                  </h2>
                  {tab === "resumen" && (
                    <button
                      className="text-button"
                      onClick={() => setTab("solicitudes")}
                    >
                      Ver todos los servicios <ArrowUpRight size={16} />
                    </button>
                  )}
                  {tab === "solicitudes" &&
                    profile.role === "cliente" &&
                    data.vehicles.length > 0 && (
                      <button
                        type="button"
                        className="outline glass-control"
                        onClick={() =>
                          openForm("form-new-service", "solicitudes")
                        }
                      >
                        <Plus size={16} /> Solicitar servicio
                      </button>
                    )}
                </div>
                {tab === "solicitudes" && staff && (
                  <div className="service-filters">
                    <label>
                      Buscar servicio
                      <input
                        type="search"
                        value={serviceSearch}
                        onChange={(e) => setServiceSearch(e.target.value)}
                        placeholder="Servicio, vehículo, placa o folio"
                      />
                    </label>
                    <label>
                      Filtrar por estado
                      <select
                        value={serviceFilter}
                        onChange={(e) => setServiceFilter(e.target.value)}
                      >
                        <option value="">Todos</option>
                        {Object.entries(serviceStates).map(([value, text]) => (
                          <option key={value} value={value}>
                            {text}
                          </option>
                        ))}
                      </select>
                    </label>
                  </div>
                )}
                {(tab === "resumen"
                  ? data.requests.slice(0, 3)
                  : visibleServices
                ).map((request) => {
                  const vehicle = vehiclesById.get(request.vehicle_id);
                  const customer =
                    customerProfiles.get(request.customer_id) ??
                    (request.customer_id === profile.id
                      ? { ...profile, avatar_version: avatarVersion }
                      : undefined);
                  return (
                    <article key={request.id} className="service-row">
                      <div>
                        <ServiceCustomer
                          person={customer}
                          serviceId={request.id}
                          channel={
                            profile.role === "trabajador"
                              ? "trabajador"
                              : "administrador"
                          }
                        />
                        <span className="tiny-label">
                          {new Date(request.created_at).toLocaleDateString(
                            "es-MX",
                          )}{" "}
                          · {request.id.slice(0, 8).toUpperCase()}
                        </span>
                        <h3>{request.service}</h3>
                        <p>
                          {vehicleTitle(vehicle)}
                          {vehicle && " · " + vehicle.plate}
                        </p>
                        {!staff && (
                          <p className="service-description">
                            {request.description}
                          </p>
                        )}
                        <div className="service-tags">
                          <span className="status">
                            {serviceStates[request.status]}
                          </span>
                          {!request.has_photo && photoStatus(request) && (
                            <span
                              role={
                                request.photo_state === "rechazada"
                                  ? "status"
                                  : undefined
                              }
                              className={
                                request.photo_state === "rechazada"
                                  ? "photo-review-note rejected"
                                  : undefined
                              }
                            >
                              {photoStatus(request)}
                            </span>
                          )}
                          {staff && request.has_photo && (
                            <span className="photo-label">Con foto</span>
                          )}
                        </div>
                        {!staff && request.has_photo && (
                          <a
                            href={"/api/photo?id=" + request.id}
                            target="_blank"
                            rel="noreferrer"
                          >
                            <img
                              className="service-photo"
                              src={"/api/photo?id=" + request.id}
                              alt="Foto del auto para este servicio"
                              loading="lazy"
                            />
                          </a>
                        )}
                      </div>
                      <button
                        className="outline"
                        onClick={() => openDetail(request.id)}
                      >
                        Ver detalle <ArrowUpRight size={16} />
                      </button>
                    </article>
                  );
                })}
                {!(tab === "resumen"
                  ? data.requests.length
                  : visibleServices.length) && (
                  <p className="empty">
                    {data.requests.length
                      ? "No hay servicios con esos filtros."
                      : profile.role === "trabajador"
                        ? "Todavía no tienes servicios asignados."
                        : "Todavía no hay solicitudes."}
                  </p>
                )}
                {profile.role === "cliente" &&
                  tab === "solicitudes" &&
                  !data.vehicles.length && (
                    <p>
                      Para solicitar un servicio, primero{" "}
                      <a className="text-button" href="#mi-taller/vehiculos">
                        registra tu vehículo
                      </a>
                      .
                    </p>
                  )}
                {profile.role === "cliente" &&
                  tab === "solicitudes" &&
                  data.vehicles.length > 0 && (
                    <form
                      className="record-form"
                      id="form-new-service"
                      tabIndex={-1}
                      onSubmit={(e) => save(e, "requests")}
                    >
                      <label>
                        Vehículo
                        <select name="vehicle_id" required defaultValue="">
                          <option value="" disabled>
                            Selecciona tu vehículo
                          </option>
                          {data.vehicles.map((v) => (
                            <option key={v.id} value={v.id}>
                              {v.make} {v.model} · {v.plate}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label>
                        Servicio
                        <select name="service">
                          {SERVICES.map((service) => (
                            <option key={service}>{service}</option>
                          ))}
                        </select>
                      </label>
                      <label className="wide">
                        ¿Qué necesita tu auto?
                        <textarea
                          name="description"
                          required
                          maxLength={2000}
                        />
                      </label>
                      <label className="wide">
                        Foto del auto (opcional)
                        <input
                          ref={servicePhotoInput}
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          disabled={busy}
                          aria-describedby="photo-help"
                          onChange={(event) => {
                            const selected = event.currentTarget.files?.[0];
                            if (!selected) return;
                            try {
                              checkVehiclePhoto(selected);
                              setServicePhoto(selected);
                              setServicePhotoError("");
                            } catch (error) {
                              clearServicePhoto();
                              setServicePhotoError((error as Error).message);
                            }
                          }}
                        />
                        <small id="photo-help">
                          {VEHICLE_PHOTO_NOTICE} También puedes adjuntar fotos
                          de autos dañados. JPG, PNG o WebP.
                        </small>
                      </label>
                      {servicePhotoError && (
                        <p className="form-error wide" role="alert">
                          {servicePhotoError}
                        </p>
                      )}
                      {servicePhoto && (
                        <PhotoPreview
                          file={servicePhoto}
                          disabled={busy}
                          onRemove={clearServicePhoto}
                        />
                      )}
                      <button
                        className="primary"
                        disabled={busy || !data.vehicles.length}
                      >
                        Solicitar servicio <ArrowRight size={18} />
                      </button>
                    </form>
                  )}
              </section>
            )}
            {tab === "visor" && (
              <section className="portal-block">
                <h2>Visor de vehículos</h2>
                {data.vehicles.length > 0 && (
                  <div className="record-form">
                    <label>
                      Vehículo
                      <select
                        value={viewerCar}
                        onChange={(e) => setViewerCar(e.target.value)}
                      >
                        <option value="">Deportivo de referencia</option>
                        {data.vehicles.map((car) => (
                          <option key={car.id} value={car.id}>
                            {vehicleTitle(car)} · {car.plate}
                          </option>
                        ))}
                      </select>
                    </label>
                    {data.requests.some(
                      (request) => request.vehicle_id === viewerCar,
                    ) && (
                      <label>
                        Abrir servicio en 3D
                        <select
                          value=""
                          onChange={(e) => openDetail(e.target.value, true)}
                        >
                          <option value="" disabled>
                            Seleccionar servicio
                          </option>
                          {data.requests
                            .filter(
                              (request) => request.vehicle_id === viewerCar,
                            )
                            .map((request) => (
                              <option key={request.id} value={request.id}>
                                {request.service} ·{" "}
                                {formatServiceTime(request.created_at)}
                              </option>
                            ))}
                        </select>
                      </label>
                    )}
                  </div>
                )}
                <VehicleViewer vehicle={vehiclesById.get(viewerCar)} />
              </section>
            )}
            {tab === "mensajes" && (
              <Messages
                profile={profile}
                data={data}
                initialRequest={messageService || initialService}
                initialChannel={!messageService && emailParams.get("canal") === "trabajador" ? "trabajador" : "administrador"}
                onDetail={openDetail}
                refresh={refresh}
              />
            )}
            {tab === "directorio" && profile.role === "administrador" && (
              <section className="portal-block">
                <h2>Directorio de autos que reparamos</h2>
                <VehicleCatalog onPreview={setCatalogCar} />
                {catalogCar && (
                  <section className="catalog-preview">
                    <button
                      type="button"
                      className="outline"
                      onClick={() => setCatalogCar(null)}
                    >
                      Cerrar vista 3D
                    </button>
                    <VehicleViewer vehicle={catalogCar} />
                  </section>
                )}
                <form
                  className="record-form"
                  onSubmit={(e) => save(e, "directory")}
                >
                  <label>
                    Marca
                    <input name="make" maxLength={50} required />
                  </label>
                  <label>
                    Modelo
                    <input name="model" maxLength={80} required />
                  </label>
                  <label className="wide">
                    Notas de servicio (opcional)
                    <textarea name="notes" maxLength={300} />
                  </label>
                  <button className="primary" disabled={busy}>
                    Agregar al directorio <ArrowRight size={18} />
                  </button>
                </form>
                <div className="request-list">
                  {directory.length ? (
                    directory.map((car) => (
                      <article key={car.id}>
                        <div>
                          <h3>
                            {car.make} {car.model}
                          </h3>
                          {car.notes && <p>{car.notes}</p>}
                          <button
                            type="button"
                            className="text-button"
                            onClick={() => setCatalogCar(car)}
                          >
                            Ver en 3D
                          </button>
                        </div>
                        <button
                          className="outline"
                          disabled={busy}
                          onClick={() => removeDirectoryEntry(car.id)}
                        >
                          Retirar
                        </button>
                      </article>
                    ))
                  ) : (
                    <p>Todavía no hay autos en el directorio.</p>
                  )}
                </div>
              </section>
            )}
            {tab === "personas" && profile.role === "administrador" && (
              <section className="portal-block">
                <h2>Clientes y equipo</h2>
                <form
                  className="record-form"
                  onSubmit={(e) => save(e, "staff")}
                >
                  <label>
                    Correo del trabajador
                    <input name="email" type="email" maxLength={254} required />
                  </label>
                  <button className="primary" disabled={busy}>
                    Agregar trabajador <ArrowRight size={18} />
                  </button>
                </form>
                <p>
                  Si aún no tiene cuenta, el trabajador debe registrarse con ese
                  correo y verificarlo.
                </p>
                {pending.map(({ email }) => (
                  <div className="person" key={email}>
                    <strong>{email}</strong>
                    <span>Por verificar</span>
                  </div>
                ))}
                <label className="section-search">
                  Buscar a una persona
                  <input
                    type="search"
                    value={peopleSearch}
                    onChange={(e) => setPeopleSearch(e.target.value)}
                    placeholder="Nombre o perfil"
                  />
                </label>
                {data.people
                  .filter((person) =>
                    matches(personQuery, person.full_name, names[person.role]),
                  )
                  .map((person) => {
                    const services = requestsByPerson.get(person.id) || [];
                    const vehicles = vehiclesByOwner.get(person.id) || [];
                    return (
                      <details className="portal-disclosure" key={person.id}>
                        <summary>
                          <strong>{person.full_name}</strong>
                          <span>
                            {names[person.role]} ? {services.length} servicios
                          </span>
                        </summary>
                        <div className="disclosure-content">
                          {person.created_at && (
                            <p>
                              Cuenta registrada el{" "}
                              {new Date(person.created_at).toLocaleDateString(
                                "es-MX",
                              )}
                            </p>
                          )}
                          {person.role !== "administrador" && (
                            <label className="role-picker">
                              Perfil de {person.full_name}
                              <select
                                disabled={busy}
                                value={person.role}
                                onChange={(e) =>
                                  changeRole(person, e.target.value)
                                }
                              >
                                <option value="cliente">Cliente</option>
                                <option value="trabajador">Trabajador</option>
                              </select>
                            </label>
                          )}
                          {vehicles.length > 0 && (
                            <section>
                              <h3>Vehículos registrados</h3>
                              <ul className="related-services">
                                {vehicles.map((vehicle) => (
                                  <li key={vehicle.id}>
                                    {vehicleTitle(vehicle)} ? {vehicle.plate}
                                  </li>
                                ))}
                              </ul>
                            </section>
                          )}
                          <section>
                            <h3>Servicios relacionados</h3>
                            <RelatedServices
                              requests={services}
                              vehiclesById={vehiclesById}
                              onDetail={openDetail}
                            />
                          </section>
                        </div>
                      </details>
                    );
                  })}
              </section>
            )}
          </>
        )}
      </section>
      {assistantProfile && (
        <Suspense fallback={null}>
          <PortalAssistant
            {...portalAssistant[assistantProfile.role]}
            open={assistantOpen}
            setOpen={setAssistantOpen}
            answer={(question) =>
              answerPortal(question, assistantProfile, data, serviceStates, recordsLoading)
            }
            go={(route) => {
              const [section, serviceId] = route.split("/");
              if (!portalTabs.includes(section)) return;
              if (section === "solicitudes" && serviceId) openDetail(serviceId);
              else setTab(section);
            }}
          />
        </Suspense>
      )}
    </main>
  );
}
const callback = googleReturnUrl(location.search, location.hash);
if (callback) location.replace(callback);
else {
  const hash = location.hash;
  if (hash === "#acceso/cliente/registro")
    addEntryParents(["/#accesos", "/#acceso/cliente"]);
  else if (hash.startsWith("#acceso/")) addEntryParents(["/#accesos"]);
  else if (
    hash.startsWith("#mi-taller/") ||
    (hash === "#mi-taller" &&
      new URLSearchParams(location.search).has("servicio"))
  )
    addEntryParents(["/#mi-taller"]);
  else if (hash === "#mi-taller") addEntryParents(["/#accesos"]);
  createRoot(document.getElementById("root")!).render(<App />);
}
