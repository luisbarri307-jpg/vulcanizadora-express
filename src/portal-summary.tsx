import { useState, type ReactNode } from "react";
import {
  ArrowUpRight,
  CarFront,
  CheckCircle2,
  Flag,
  Search,
  Wrench,
} from "lucide-react";
import "./portal-summary.css";

const steps = [
  { label: "Recepción", icon: CarFront },
  { label: "Diagnóstico", icon: Search },
  { label: "Reparación", icon: Wrench },
  { label: "Listo", icon: Flag },
];

function VehiclePhoto({ photo }: { photo?: string }) {
  const [failed, setFailed] = useState(false);
  const reference = !photo || failed;
  return (
    <span className="garage-media">
      <img
        src={reference ? "/photos/deportivo-exterior.webp" : photo}
        alt={reference ? "" : "Foto del vehículo para este servicio"}
        onError={reference ? undefined : () => setFailed(true)}
      />
      {reference && (
        <small className="garage-reference">Imagen de referencia</small>
      )}
    </span>
  );
}

export function PortalSummary({
  caption,
  emptyVehicle,
  vehicle,
  plate,
  photo,
  service,
  actions,
  onVehicle,
}: {
  caption: string;
  emptyVehicle: string;
  vehicle?: string;
  plate?: string;
  photo?: string;
  service?: { name: string; state: string; step: number; open: () => void };
  actions: ReactNode;
  onVehicle?: () => void;
}) {
  return (
    <div className="garage-summary">
      <section className="garage-hero" aria-labelledby="garage-vehicle">
        <VehiclePhoto key={photo} photo={photo} />
        <div className="garage-identity">
          <p className="garage-caption">{caption}</p>
          <h2 id="garage-vehicle">{vehicle || emptyVehicle}</h2>
          {plate && <p className="garage-plate">{plate}</p>}
          {service && <p className="garage-state">{service.state}</p>}
          {onVehicle && (
            <button
              type="button"
              className="outline glass-control"
              onClick={onVehicle}
            >
              Ver vehículo en 3D <ArrowUpRight size={16} />
            </button>
          )}
        </div>
      </section>
      <section
        className="garage-progress"
        aria-labelledby="garage-progress-title"
      >
        <div className="garage-progress-heading">
          <div>
            <h2 id="garage-progress-title">Estado del servicio</h2>
            <p>
              {service?.name || "Aquí verás el avance cuando haya un servicio."}
            </p>
          </div>
          {service && (
            <button
              type="button"
              className="text-button"
              onClick={service.open}
            >
              Ver ficha <ArrowUpRight size={15} />
            </button>
          )}
        </div>
        {service && service.step >= 0 && (
          <>
            <progress
              aria-label="Etapa del servicio"
              aria-valuetext={service.state}
              max={steps.length}
              value={service.step + 1}
            />
            <ol className="garage-steps">
              {steps.map(({ label, icon: Icon }, index) => (
                <li
                  key={label}
                  data-complete={index < service.step}
                  aria-current={index === service.step ? "step" : undefined}
                >
                  {index < service.step ? (
                    <CheckCircle2 aria-hidden="true" />
                  ) : (
                    <Icon aria-hidden="true" />
                  )}
                  <span>{label}</span>
                </li>
              ))}
            </ol>
          </>
        )}
      </section>
      <nav className="garage-actions" aria-label="Accesos rápidos">
        {actions}
      </nav>
    </div>
  );
}
