import { useState } from "react";
import "./service-customer.css";

export type ServiceCustomerProfile = {
  id: string;
  full_name: string;
  avatar_version?: string | null;
};

function CustomerPhoto({ url, name }: { url?: string; name: string }) {
  const [failed, setFailed] = useState(false);
  const initials = name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => Array.from(word)[0])
    .join("")
    .toLocaleUpperCase("es");
  return (
    <span className="service-customer-photo" aria-hidden="true">
      {url && !failed ? (
        <img src={url} alt="" loading="lazy" onError={() => setFailed(true)} />
      ) : (
        initials
      )}
    </span>
  );
}

export function ServiceCustomer({
  person,
  serviceId,
  channel,
  fallback = "Cliente",
}: {
  person?: ServiceCustomerProfile;
  serviceId: string;
  channel: "administrador" | "trabajador";
  fallback?: string;
}) {
  const name = person?.full_name || fallback;
  const url = person?.avatar_version
    ? "/api/avatar?" +
      new URLSearchParams({
        id: person.id,
        request_id: serviceId,
        channel,
        v: person.avatar_version,
      })
    : undefined;
  return (
    <div className="service-customer">
      <CustomerPhoto key={url} url={url} name={name} />
      <div>
        <strong>{name}</strong>
        <small>Cliente</small>
      </div>
    </div>
  );
}
