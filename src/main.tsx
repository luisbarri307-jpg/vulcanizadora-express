import {
  validateAccount,
  validateVehicle,
  validateRequest,
} from "./validation.mjs";
import { useEffect, useState, lazy, Suspense, FormEvent } from "react";
import { createRoot } from "react-dom/client";
import {
  ArrowUpRight,
  ArrowRight,
  CarFront,
  Wrench,
  ShieldCheck,
  Menu,
  X,
  LogOut,
  CheckCircle2,
} from "lucide-react";
import "@fontsource/barlow/latin-400.css";
import "@fontsource/barlow/latin-500.css";
import "@fontsource/barlow/latin-600.css";
import "@fontsource/barlow-condensed/latin-700.css";
import "./public.css";
const CarStage = lazy(() => import("./CarStage"));
type Role = "cliente" | "trabajador" | "administrador";
type Profile = { id: string; full_name: string; role: Role };
type Vehicle = { id: string; make: string; model: string; plate: string };
type Request = {
  id: string;
  service: string;
  description: string;
  status: string;
  assigned_worker: string | null;
  created_at: string;
  vehicle_id: string;
};
type Records = { vehicles: Vehicle[]; requests: Request[]; people: Profile[] };
const names = {
  cliente: "Cliente",
  trabajador: "Trabajador",
  administrador: "Administrador",
};
async function api(path: string, data?: unknown) {
  const r = await fetch("/api/" + path, {
    method: data ? "POST" : "GET",
    credentials: "same-origin",
    headers: data ? { "Content-Type": "application/json" } : {},
    body: data ? JSON.stringify(data) : undefined,
  });
  const result = await r.json();
  if (!r.ok)
    throw Object.assign(
      new Error(result.error || "No fue posible completar la operación."),
      { code: result.code },
    );
  return result;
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
  const refresh = () =>
    api("session")
      .then((x) => {
        setProfile(x.profile);
        setSessionError("");
      })
      .catch(() =>
        setSessionError(
          "No se pudo comprobar la sesión. Reintenta en unos momentos.",
        ),
      )
      .finally(() => setLoading(false));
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
    if (["#servicios", "#experiencia", "#accesos"].includes(hash))
      requestAnimationFrame(() =>
        document.getElementById(hash.slice(1))?.scrollIntoView(),
      );
  }, [hash]);
  const isAccess = hash.startsWith("#acceso/"),
    isPortal = hash === "#mi-taller";
  const requestedRole = hash.split("/")[1];
  const role: Role = ["cliente", "trabajador", "administrador"].includes(
    requestedRole,
  )
    ? (requestedRole as Role)
    : "cliente";
  return (
    <>
      <a className="skip" href="#contenido">
        Saltar al contenido
      </a>
      <header className="site-header">
        <Brand />
        <button
          className="menu-toggle"
          aria-label={menu ? "Cerrar menú" : "Abrir menú"}
          aria-expanded={menu}
          onClick={() => setMenu(!menu)}
        >
          {menu ? <X /> : <Menu />}
        </button>
        <nav className={menu ? "open" : ""} aria-label="Navegación principal">
          <a href="/#servicios">Servicios</a>
          <a href="/#experiencia">Experiencia 3D</a>
          <a href="/#accesos">Tu espacio</a>
          <a
            className="nav-cta"
            href={profile ? "#mi-taller" : "#acceso/cliente"}
          >
            {profile ? "Mi taller" : "Ingresar"} <ArrowUpRight size={17} />
          </a>
        </nav>
      </header>
      {isAccess ? (
        <Access
          role={Object.hasOwn(names, role) ? role : "cliente"}
          onLogin={async () => {
            await refresh();
            location.hash = "mi-taller";
          }}
        />
      ) : isPortal ? (
        loading ? (
          <main className="access-page">Cargando tu espacio…</main>
        ) : profile ? (
          <Portal
            profile={profile}
            onLogout={async () => {
              await api("logout", {});
              setProfile(null);
              location.hash = "";
            }}
          />
        ) : (
          <Access
            role="cliente"
            onLogin={async () => {
              await refresh();
              location.hash = "mi-taller";
            }}
          />
        )
      ) : (
        <Home />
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
function Home() {
  const [show3d, setShow3d] = useState(false);
  return (
    <main id="contenido">
      <section className="hero" aria-labelledby="hero-title">
        <img
          className="hero-image"
          src="/photos/inicio-taller.png"
          alt="Fotografía de un deportivo negro en un garaje, por Jae Park"
          fetchPriority="high"
        />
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
          <a className="primary" href="#acceso/cliente">
            Comienza tu experiencia <ArrowUpRight />
          </a>
          <span className="hero-index">
            01 / 03
            <br />
            <small>DISEÑADO PARA AVANZAR</small>
          </span>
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
            <a href="#acceso/cliente" key={n}>
              <span>{n}</span>
              <h3>{title}</h3>
              <p>{copy}</p>
              <ArrowUpRight />
            </a>
          ))}
        </div>
      </section>
      <section className="experience section" id="experiencia">
        <div>
          <p className="eyebrow">02 — OTRA PERSPECTIVA</p>
          <h2>
            Los detalles
            <br />
            hacen <em>la diferencia.</em>
          </h2>
          <p>Explora el exterior y entra al habitáculo del deportivo.</p>
          <p className="muted">
            Cambia de vista para ver los asientos, el volante y el tablero.
            También puedes abrir las puertas.
          </p>
          <p className="muted">
            Modelo ilustrativo. No representa un vehículo de cliente. Car
            Concept de Eric Chadwick / Darmstadt Graphics Group, CC BY 4.0.{" "}
            <a
              href="https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/CarConcept"
              target="_blank"
              rel="noreferrer"
            >
              Créditos del modelo ↗
            </a>
          </p>
          <button className="outline" onClick={() => setShow3d(!show3d)}>
            {show3d ? "Cerrar exploración" : "Explorar en 3D"} <ArrowUpRight />
          </button>
        </div>
        <div className="experience-stage">
          {show3d ? (
            <Suspense fallback={<p>Cargando experiencia…</p>}>
              <CarStage />
            </Suspense>
          ) : (
            <>
              <img
                src="/photos/deportivo-exterior.webp"
                alt="Fotografía de un deportivo frente a un garaje, por Erik Mclean"
                loading="lazy"
              />
              <span className="stage-caption">INTERIOR / EXTERIOR</span>
            </>
          )}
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
          ).map(({ role, icon: Icon, title, copy, action }, i) => (
            <article key={role}>
              <div className="role-top">
                <Icon />
                <span>0{i + 1}</span>
              </div>
              <p className="eyebrow">{names[role]}</p>
              <h3>{title}</h3>
              <p>{copy}</p>
              <a href={"#acceso/" + role}>
                {action}
                <ArrowUpRight size={20} />
              </a>
            </article>
          ))}
        </div>
      </section>
    </main>
  );
}
function Access({ role, onLogin }: { role: Role; onLogin: () => void }) {
  const [register, setRegister] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [message, setMessage] = useState("");
  useEffect(() => {
    setRegister(false);
    setError("");
    setMessage("");
  }, [role]);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const form = e.currentTarget;
    const data = Object.fromEntries(new FormData(form));
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const checked = register ? validateAccount(data) : data;
      const r = await api(register ? "register" : "login", {
        ...checked,
        role,
      });
      if (!register || r.active) onLogin();
      else {
        setRegister(false);
        setMessage(
          "Cuenta creada. Revisa tu correo si hay confirmación pendiente y luego inicia sesión.",
        );
        form.reset();
      }
    } catch (e) {
      const error = e as Error & { code?: string };
      if (
        register &&
        (
          [
            "over_email_send_rate_limit",
            "over_request_rate_limit",
            "user_already_exists",
          ].includes(error.code || "") ||
          /correo|iniciar sesión|espera/i.test(error.message)
        )
      ) {
        setRegister(false);
        setError(
          "Tu cuenta ya puede usar el acceso con contraseña. Inicia sesión a continuación.",
        );
      } else {
        setError(error.message);
      }
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="access-page" id="contenido">
      <div className="access-art">
        <img
          src="/photos/inicio-taller.png"
          alt="Fotografía de un deportivo negro en un garaje"
        />
        <div>
          <p className="eyebrow">BIENVENIDO A TU ESPACIO</p>
          <h1>
            El siguiente
            <br />
            <em>nivel empieza aquí.</em>
          </h1>
        </div>
      </div>
      <section className="access-form">
        <a href="/#accesos" className="back-link">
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
        {role === "cliente" && (
          <button
            className="text-button"
            onClick={() => {
              setRegister(!register);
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
            ? "El registro público crea exclusivamente cuentas de cliente."
            : "Este apartado no permite registrarse ni asignarse permisos."}
        </p>
      </section>
    </main>
  );
}
function Portal({
  profile,
  onLogout,
}: {
  profile: Profile;
  onLogout: () => void;
}) {
  const [data, setData] = useState<Records>({
      vehicles: [],
      requests: [],
      people: [],
    }),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [notice, setNotice] = useState(""),
    [tab, setTab] = useState("resumen");
  async function refresh() {
    try {
      setData(await api("records"));
      setError("");
    } catch (e) {
      setError((e as Error).message);
    }
  }
  useEffect(() => {
    refresh();
  }, []);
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
        route === "vehicles" ? validateVehicle(input) : validateRequest(input);
      await api(route, checked);
      form.reset();
      await refresh();
      setNotice("Registro guardado en la base de datos.");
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
  async function update(r: Request, change: Record<string, unknown>) {
    setBusy(true);
    setError("");
    try {
      await api("request-status", { id: r.id, status: r.status, ...change });
      await refresh();
      setNotice("Solicitud actualizada.");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <main className="portal" id="contenido">
      <aside className="portal-nav">
        <p className="eyebrow">{names[profile.role]}</p>
        {[
          "resumen",
          "solicitudes",
          ...(profile.role === "cliente" ? ["vehiculos"] : []),
          ...(profile.role === "administrador" ? ["personas"] : []),
        ].map((x) => (
          <button
            className={tab === x ? "selected" : ""}
            key={x}
            onClick={() => setTab(x)}
          >
            {x === "vehiculos"
              ? "Mis vehículos"
              : x === "personas"
                ? "Clientes y equipo"
                : x === "solicitudes"
                  ? "Servicios"
                  : "Resumen"}
            <ArrowUpRight size={16} />
          </button>
        ))}
        <button onClick={onLogout}>
          <LogOut size={16} />
          Cerrar sesión
        </button>
      </aside>
      <section className="portal-content">
        <div className="portal-heading">
          <div>
            <p className="eyebrow">MI TALLER / {names[profile.role]}</p>
            <h1>Hola, {profile.full_name.split(" ")[0]}.</h1>
          </div>
          <button className="outline" onClick={refresh}>
            Actualizar
          </button>
        </div>
        <p>Los registros de este espacio se guardan en Taller Express.</p>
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
        {tab === "resumen" && (
          <div className="stats">
            <article>
              <CarFront />
              <span>Vehículos visibles</span>
              <strong>{data.vehicles.length}</strong>
            </article>
            <article>
              <Wrench />
              <span>Servicios en proceso</span>
              <strong>
                {data.requests.filter((r) => r.status !== "listo").length}
              </strong>
            </article>
            <article>
              <CheckCircle2 />
              <span>Servicios listos</span>
              <strong>
                {data.requests.filter((r) => r.status === "listo").length}
              </strong>
            </article>
          </div>
        )}
        {(tab === "vehiculos" ||
          (tab === "resumen" && profile.role === "cliente")) && (
          <section className="portal-block">
            <h2>Mis vehículos</h2>
            {data.vehicles.length ? (
              <div className="vehicle-grid">
                {data.vehicles.map((v) => (
                  <article key={v.id}>
                    <CarFront />
                    <h3>
                      {v.make} {v.model}
                    </h3>
                    <p>{v.plate}</p>
                  </article>
                ))}
              </div>
            ) : (
              <p className="empty">
                Tu garaje está listo. Agrega tu primer vehículo.
              </p>
            )}
            <form className="record-form" onSubmit={(e) => save(e, "vehicles")}>
              <label>
                Marca
                <input name="make" maxLength={50} required />
              </label>
              <label>
                Modelo
                <input name="model" maxLength={80} required />
              </label>
              <label>
                Placa
                <input name="plate" maxLength={20} required />
              </label>
              <button className="primary" disabled={busy}>
                Guardar vehículo <ArrowRight size={18} />
              </button>
            </form>
          </section>
        )}
        {(tab === "solicitudes" || tab === "resumen") && (
          <section className="portal-block">
            <h2>
              {profile.role === "trabajador"
                ? "Servicios asignados"
                : "Solicitudes de servicio"}
            </h2>
            {data.requests.length ? (
              <div className="request-list">
                {data.requests.map((r) => (
                  <article key={r.id}>
                    <div>
                      <span className="tiny-label">
                        {new Date(r.created_at).toLocaleDateString("es-MX")} ·{" "}
                        {r.id.slice(0, 8)}
                      </span>
                      <h3>{r.service}</h3>
                      <p className="request-vehicle">
                        {data.vehicles.find((v) => v.id === r.vehicle_id)
                          ? [
                              data.vehicles.find((v) => v.id === r.vehicle_id)
                                ?.make,
                              data.vehicles.find((v) => v.id === r.vehicle_id)
                                ?.model,
                              data.vehicles.find((v) => v.id === r.vehicle_id)
                                ?.plate,
                            ].join(" · ")
                          : "Vehículo no disponible"}
                      </p>
                      <p>{r.description}</p>
                      <span className="status">{r.status}</span>
                    </div>
                    {profile.role !== "cliente" && (
                      <div>
                        <label>
                          Estado
                          <select
                            value={r.status}
                            disabled={busy}
                            onChange={(e) =>
                              update(r, { status: e.target.value })
                            }
                          >
                            {[
                              "recibida",
                              "diagnostico",
                              "reparacion",
                              "listo",
                            ].map((s) => (
                              <option key={s}>{s}</option>
                            ))}
                          </select>
                        </label>
                        {profile.role === "administrador" && (
                          <label>
                            Asignar trabajador
                            <select
                              value={r.assigned_worker || ""}
                              disabled={busy}
                              onChange={(e) =>
                                update(r, {
                                  assigned_worker: e.target.value || null,
                                })
                              }
                            >
                              <option value="">Sin asignar</option>
                              {data.people
                                .filter((p) => p.role === "trabajador")
                                .map((p) => (
                                  <option key={p.id} value={p.id}>
                                    {p.full_name}
                                  </option>
                                ))}
                            </select>
                          </label>
                        )}
                      </div>
                    )}
                  </article>
                ))}
              </div>
            ) : (
              <p className="empty">
                {profile.role === "trabajador"
                  ? "Todavía no tienes servicios asignados."
                  : "Todavía no hay solicitudes. Las nuevas aparecerán aquí."}
              </p>
            )}
            {profile.role === "cliente" && (
              <form
                className="record-form"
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
                    <option>Diagnóstico</option>
                    <option>Mantenimiento</option>
                    <option>Revisión general</option>
                  </select>
                </label>
                <label className="wide">
                  ¿Qué necesita tu auto?
                  <textarea name="description" required maxLength={2000} />
                </label>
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
        {tab === "personas" && (
          <section className="portal-block">
            <h2>Clientes y equipo</h2>
            <p>Las cuentas nuevas aparecen aquí con su perfil asignado.</p>
            {data.people.map((p) => (
              <div className="person" key={p.id}>
                <strong>{p.full_name}</strong>
                {p.role === "administrador" ? (
                  <span>{names[p.role]}</span>
                ) : (
                  <label className="role-picker">
                    Perfil de {p.full_name}
                    <select
                      disabled={busy}
                      value={p.role}
                      onChange={(e) => changeRole(p, e.target.value)}
                    >
                      <option value="cliente">Cliente</option>
                      <option value="trabajador">Trabajador</option>
                    </select>
                  </label>
                )}
              </div>
            ))}
          </section>
        )}
      </section>
    </main>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
