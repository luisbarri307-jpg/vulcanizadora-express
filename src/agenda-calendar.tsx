import { useMemo, useState } from "react";
import {
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  UserRound,
  Users,
} from "lucide-react";
import { calendarMonth, shiftWorkshopDay } from "./workshop-calendar.mjs";
import type { seed } from "./domain.mjs";
import "./agenda-booking.css";

type Data = ReturnType<typeof seed>;
const weekdays = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"];
const format = new Intl.DateTimeFormat("es-MX", {
  dateStyle: "full",
  timeZone: "UTC",
});
const slots = Array.from(
  { length: 18 },
  (_, index) =>
    `${String(9 + Math.floor(index / 2)).padStart(2, "0")}:${index % 2 ? "30" : "00"}`,
);
const bays = ["Bahía 01", "Bahía 02"];
const minutes = (time: string) =>
  Number(time.slice(0, 2)) * 60 + Number(time.slice(3));

export function AgendaCalendar({
  day,
  today,
  appointments,
  events,
  onDay,
  vehicles,
  onBook,
  onViewBooking,
}: {
  day: string;
  today: string;
  appointments: Data["appointments"];
  events: Data["agendaEvents"];
  onDay: (date: string) => void;
  vehicles: Data["vehicles"];
  onBook: (time: string, bay: string) => void;
  onViewBooking: (date: string) => void;
}) {
  const [view, setView] = useState<{ month: string; selected: string }>();
  const calendar = calendarMonth(
    view?.selected === day ? view.month : day.slice(0, 7),
  );
  const entries = useMemo(() => {
    const byDate = new Map<
      string,
      { appointments: number; events: number; closed: boolean }
    >();
    for (const entry of [
      ...appointments.filter((item) => item.status === "Confirmada"),
      ...events,
    ]) {
      const count = byDate.get(entry.date) ?? {
        appointments: 0,
        events: 0,
        closed: false,
      };
      if ("kind" in entry) {
        count.events++;
        count.closed ||= entry.kind === "Día ocupado";
      } else count.appointments++;
      byDate.set(entry.date, count);
    }
    return byDate;
  }, [appointments, events]);
  const [choice, setChoice] = useState<{ day: string; time: string }>();
  const confirmed = appointments.filter((item) => item.status === "Confirmada");
  const dayBookings = confirmed
    .filter((item) => item.date === day)
    .sort((a, b) => a.time.localeCompare(b.time));
  const latest = confirmed.at(-1);
  const [bookingId, setBookingId] = useState("");
  const booking =
    dayBookings.find((item) => item.id === bookingId) ?? dayBookings[0];
  const car = vehicles.find((item) => item.id === booking?.vehicle);
  const newestCar = vehicles.find((item) => item.id === latest?.vehicle);
  const todayWeekday = (new Date(today + "T12:00:00Z").getUTCDay() + 6) % 7;
  const week = Array.from({ length: 7 }, (_, index) =>
    shiftWorkshopDay(today, index - todayWeekday),
  );
  const weekCounts = week.map((date) => entries.get(date)?.appointments ?? 0);
  const weekTotal = weekCounts.reduce((total, count) => total + count, 0);
  const bookable =
    day >= today && !entries.get(day)?.closed && vehicles.length > 0;
  const times = bookable
    ? slots.flatMap((time) => {
        const bay = bays.find(
          (resource) =>
            !dayBookings.some(
              (item) =>
                item.resource === resource &&
                Math.abs(minutes(item.time) - minutes(time)) < 30,
            ),
        );
        return bay ? [{ time, bay }] : [];
      })
    : [];
  const chosen =
    (choice?.day === day && times.find((item) => item.time === choice.time)) ||
    times[0];

  return (
    <div className="booking-layout">
      <section
        className="panel workshop-calendar"
        aria-labelledby="calendar-title"
      >
        <div className="calendar-toolbar">
          <h2 id="calendar-title">
            <CalendarDays size={21} aria-hidden="true" /> {calendar.label}
          </h2>
          <div>
            <button
              className="secondary"
              aria-label="Mes anterior"
              onClick={() =>
                setView({
                  selected: day,
                  month: calendarMonth(calendar.key, -1).key,
                })
              }
            >
              <ChevronLeft size={17} />
            </button>
            <button
              className="secondary"
              onClick={() => {
                setView(undefined);
                onDay(today);
              }}
            >
              Hoy
            </button>
            <button
              className="secondary"
              aria-label="Mes siguiente"
              onClick={() =>
                setView({
                  selected: day,
                  month: calendarMonth(calendar.key, 1).key,
                })
              }
            >
              <ChevronRight size={17} />
            </button>
          </div>
        </div>
        <div className="calendar-grid">
          {weekdays.map((label) => (
            <span className="calendar-weekday" key={label}>
              {label}
            </span>
          ))}
          {calendar.days.map((date) => {
            const count = entries.get(date);
            const summary = count
              ? [
                  count.closed && "Día ocupado",
                  count.appointments && `${count.appointments} citas`,
                  count.events && `${count.events} eventos`,
                ]
                  .filter(Boolean)
                  .join(" · ")
              : "";
            return (
              <button
                type="button"
                key={date}
                className="calendar-day"
                data-outside={!date.startsWith(calendar.key) || undefined}
                data-closed={count?.closed || undefined}
                data-marked={Boolean(count) || undefined}
                aria-current={date === today ? "date" : undefined}
                aria-pressed={date === day}
                aria-label={[
                  format.format(new Date(date + "T12:00:00Z")),
                  summary,
                ]
                  .filter(Boolean)
                  .join(", ")}
                onClick={() => {
                  setView(undefined);
                  onDay(date);
                }}
              >
                <strong>{Number(date.slice(-2))}</strong>
              </button>
            );
          })}
        </div>
        <div className="booking-slots">
          <h3>Horarios disponibles</h3>
          {times.length > 0 ? (
            <div
              className="booking-times"
              role="group"
              aria-label="Elegir horario"
            >
              {times.map(({ time }) => (
                <button
                  key={time}
                  type="button"
                  aria-pressed={chosen?.time === time}
                  onClick={() => setChoice({ day, time })}
                >
                  {time}
                </button>
              ))}
            </div>
          ) : (
            <p>
              {entries.get(day)?.closed
                ? "Día ocupado."
                : day < today
                  ? "Esta fecha ya pasó."
                  : !vehicles.length
                    ? "Registra un vehículo para agendar."
                    : "Las dos bahías están ocupadas."}
            </p>
          )}
          <button
            className="booking-primary"
            type="button"
            disabled={!chosen}
            onClick={() => chosen && onBook(chosen.time, chosen.bay)}
          >
            Agendar cita
          </button>
        </div>
      </section>
      <aside className="booking-sidebar" aria-label="Resumen de reservas">
        <section className="booking-card">
          <h2>
            <CalendarDays size={20} aria-hidden="true" /> Última reserva
          </h2>
          {latest ? (
            <button
              className="booking-latest"
              type="button"
              onClick={() => {
                setView(undefined);
                setBookingId(latest.id);
                onViewBooking(latest.date);
              }}
            >
              <strong>{newestCar?.name || latest.service}</strong>
              <span>
                {latest.date.split("-").reverse().join("/")} · {latest.time}
              </span>
            </button>
          ) : (
            <p>Todavía no hay reservas confirmadas.</p>
          )}
        </section>
        <section className="booking-card">
          <h2>
            <UserRound size={20} aria-hidden="true" /> Detalle de la cita
          </h2>
          {dayBookings.length > 1 && (
            <label className="booking-select">
              Cita del día
              <select
                value={booking?.id}
                onChange={(event) => setBookingId(event.target.value)}
              >
                {dayBookings.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.time} · {item.resource} · {item.service}
                  </option>
                ))}
              </select>
            </label>
          )}
          {booking ? (
            <>
              <dl>
                <dt>Cliente</dt>
                <dd>{car?.owner || "Sin registro"}</dd>
                <dt>Vehículo</dt>
                <dd>{car?.name || "Sin registro"}</dd>
                <dt>Servicio</dt>
                <dd>{booking.service}</dd>
                <dt>Horario</dt>
                <dd>
                  {booking.time} · {booking.resource}
                </dd>
              </dl>
              <p className="booking-confirmed">
                <CheckCircle2 size={19} aria-hidden="true" /> Cita confirmada
              </p>
            </>
          ) : (
            <p>Este día no tiene citas confirmadas.</p>
          )}
        </section>
        <section className="booking-card">
          <h2>
            <Users size={20} aria-hidden="true" /> Reservas esta semana
          </h2>
          <strong className="booking-total">{weekTotal}</strong>
          <ul className="booking-chart" aria-label="Citas confirmadas por día">
            {weekCounts.map((count, index) => (
              <li
                key={weekdays[index]}
                aria-label={`${weekdays[index]}: ${count} citas`}
              >
                <span
                  aria-hidden="true"
                  style={{
                    height: `${6 + (count / Math.max(1, ...weekCounts)) * 50}px`,
                  }}
                />
                <small aria-hidden="true">{weekdays[index].slice(0, 1)}</small>
              </li>
            ))}
          </ul>
        </section>
      </aside>
    </div>
  );
}
