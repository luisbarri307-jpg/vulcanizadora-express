import { validDate } from "./domain.mjs";
import { shiftWorkshopDay } from "./workshop-calendar.mjs";

/** @typedef {{today:string, selected:string, appointments:{date:string,time:string,status:string,service:string,resource:string}[],events:{date:string,time:string,kind:string,title:string,notes:string}[]}} Agenda */
const agendaTerms =
  /\b(agenda|citas?|reserv\w*|ocupad\w*|entregas?|juntas?|calendario|eventos?|fecha de corte|horarios?|bahias?)\b/u;
const relativeDate =
  /\b(hoy|manana|ayer|esta semana|proxima semana|este mes|ese dia|dia seleccionado|siguiente|proxim[oa]s?)\b/u;

/** @param {string} text @param {Agenda} agenda */
function agendaReply(text, agenda) {
  const explicit = text.match(
    /\b\d{4}-\d{2}-\d{2}\b|\b\d{1,2}\/\d{1,2}(?:\/\d{4})?\b/,
  )?.[0];
  let start = agenda.selected;
  let end = start;
  let label = "el día seleccionado";
  if (explicit) {
    if (explicit.includes("/")) {
      const [d, m, y = agenda.today.slice(0, 4)] = explicit.split("/");
      start = `${y}-${m.padStart(2, "0")}-${d.padStart(2, "0")}`;
    } else start = explicit;
    if (!validDate(start))
      return "Esa fecha no existe. Escríbela como DD/MM/AAAA.";
    end = start;
    label = start.split("-").reverse().join("/");
  } else if (/semana/.test(text)) {
    const weekday = (new Date(agenda.today + "T12:00:00Z").getUTCDay() + 6) % 7;
    start = shiftWorkshopDay(
      agenda.today,
      -weekday + (/proxima/.test(text) ? 7 : 0),
    );
    end = shiftWorkshopDay(start, 6);
    label = /proxima/.test(text) ? "la próxima semana" : "esta semana";
  } else if (/este mes/.test(text)) {
    start = agenda.today.slice(0, 7) + "-01";
    const next = new Date(start + "T12:00:00Z");
    next.setUTCMonth(next.getUTCMonth() + 1);
    end = shiftWorkshopDay(next.toISOString().slice(0, 10), -1);
    label = "este mes";
  } else if (/siguiente|proxim[oa]/.test(text)) {
    start = agenda.today;
    end = "9999-12-31";
    label = "los próximos días";
  } else if (/\b(hoy|manana|ayer)\b/.test(text)) {
    label = /\bmanana\b/.test(text)
      ? "mañana"
      : /\bayer\b/.test(text)
        ? "ayer"
        : "hoy";
    start = end = shiftWorkshopDay(
      agenda.today,
      label === "mañana" ? 1 : label === "ayer" ? -1 : 0,
    );
  }
  const inRange = (entry) => entry.date >= start && entry.date <= end;
  const slots = agenda.appointments.filter(
    (item) => item.status === "Confirmada" && inRange(item),
  );
  const events = agenda.events.filter(inRange);
  const onlyBusy = /ocupad|cerrad/.test(text);
  const relevantEvents = onlyBusy
    ? events.filter((item) => item.kind === "Día ocupado")
    : events;
  const items = [
    ...slots
      .filter(() => !onlyBusy)
      .map((slot) => ({
        ...slot,
        label: slot.service + " (" + slot.resource + ")",
      })),
    ...relevantEvents.map((event) => ({
      ...event,
      label:
        event.kind +
        " · " +
        event.title +
        (event.notes ? " — " + event.notes.slice(0, 180) : ""),
    })),
  ].sort((a, b) => (a.date + a.time).localeCompare(b.date + b.time));
  const header = onlyBusy
    ? `Días ocupados para ${label} · ${relevantEvents.length}`
    : `Citas confirmadas ${label} · ${slots.length}\nEventos · ${events.length}`;
  if (!items.length) return header + "\nNo hay registros para ese periodo.";
  const list = items.slice(
    0,
    /\b(siguiente|proxima|proximo)\b/.test(text) && !/semana/.test(text)
      ? 1
      : 6,
  );
  return [
    header,
    ...list.map(
      (item) =>
        `• ${start !== end ? item.date.slice(5).split("-").reverse().join("/") + " · " : ""}${item.time || "Todo el día"} · ${item.label}`,
    ),
    ...(list.length < items.length
      ? ["Puedes ver los demás registros en Agenda."]
      : []),
  ].join("\n");
}

/** @param {string} question
 * @param {{quotes:number, appointments:number, lowStock:string[], requests:number, orders:number, agenda?:Agenda}} counts
 * @param {string} previous
 */
export function answerWorkshop(question, counts, previous = "") {
  const text = question.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");
  const prior = previous.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");
  const followUp = relativeDate.test(text) && agendaTerms.test(prior);
  if (
    /sin frenos|no (le )?frena\b|sale humo|huele a gasolina|pierde combustible|humo del motor/.test(
      text,
    )
  )
    return {
      text: "Si el vehículo está en marcha, detente en un lugar seguro en cuanto puedas. Apaga el motor, aléjate si hay humo o combustible y pide ayuda. Para la ficha, anota cuándo ocurrió y qué avisos viste en el tablero.",
    };

  if (
    /que (puedes|sabes) hacer|para que sirves|en que.*ayuda|como (funcionas|me ayudas)/.test(
      text,
    )
  )
    return {
      text: "Puedo leer el calendario del taller y ayudarte a decidir qué revisar primero. Pregúntame por hoy, mañana, esta semana o una fecha concreta. También puedo resumir órdenes y cotizaciones, revisar qué falta reponer y preparar una ficha a partir de los síntomas de un auto.",
    };

  if (
    agendaTerms.test(text) ||
    followUp ||
    (counts.agenda &&
      relativeDate.test(text) &&
      /tengo|tenemos|hay|plan|toca|pendiente/.test(text))
  ) {
    const guide = /como (agend|reserv|agreg|program|edit|cre|marc)/.test(text);
    return {
      text: guide
        ? "Selecciona un día en el calendario. Usa «Agendar cita» para elegir vehículo, hora y bahía, o «Escribir plan del día» para agregar una tarea, entrega, junta o bloqueo."
        : counts.agenda
          ? agendaReply(
              followUp && /ocupad|cerrad/.test(prior)
                ? "días ocupados " + text
                : text,
              counts.agenda,
            )
          : `Citas confirmadas hoy · ${counts.appointments}`,
      route: "agenda",
      label: "Abrir Agenda",
      agendaContext: agendaTerms.test(text) ? question : previous || "agenda",
    };
  }
  const checks = [];
  if (/fren|vibr|volante/.test(text))
    checks.push(
      "¿Ocurre al frenar, al girar o a cierta velocidad? ¿Se siente en el volante, el pedal o todo el auto?",
    );
  if (/calient|temperatur|refrig/.test(text))
    checks.push(
      "¿Qué temperatura o aviso marcó el tablero? ¿Ocurrió en tráfico, carretera o con el auto detenido?",
    );
  if (/arranc|enciend|bateri/.test(text))
    checks.push(
      "¿El motor gira al intentar arrancar? ¿Se escucha un clic o cambian las luces del tablero?",
    );
  if (/ruid|golp|chirr/.test(text))
    checks.push(
      "¿De qué parte viene el sonido? ¿Se repite al acelerar, al pasar un bache o con el vehículo detenido?",
    );
  if (checks.length || /sintoma|falla|diagnost|lista de revision/.test(text)) {
    return {
      text: [
        "Para preparar la revisión, confirma estos datos con el cliente:",
        ...[
          ...checks,
          "¿Cuándo empezó y con qué frecuencia ocurre?",
          "¿Hay avisos en el tablero o se hizo algún trabajo reciente?",
        ].map((line) => "• " + line),
        "El técnico confirma el diagnóstico.",
      ].join("\n"),
      review: true,
    };
  }
  if (/cotiz|presupuest|autoriz/.test(text))
    return {
      text: `Cotizaciones pendientes · ${counts.quotes}\nEn Cotizaciones, elige una orden, escribe el desglose y el total, y guarda. Cuando el cliente autorice el presupuesto, registra su decisión antes de avanzar a reparación.`,
      route: "cotizaciones",
      label: "Abrir Cotizaciones",
    };
  if (/inventario|stock|insumo|refaccion|reponer|existencia/.test(text))
    return {
      text: counts.lowStock.length
        ? `Insumos por debajo del mínimo · ${counts.lowStock.length}\nRevisa ${counts.lowStock.slice(0, 5).join(", ")}${counts.lowStock.length > 5 ? " y el resto en Inventario" : ""}. Desde Inventario puedes registrar las entradas.`
        : "En los registros del taller, ningún insumo está por debajo de su mínimo. En Inventario puedes consultar existencias y registrar entradas o consumos.",
      route: "inventario",
      label: "Abrir Inventario",
    };
  if (/solicitud|solicitudes|pedido/.test(text))
    return {
      text: `Solicitudes sin orden · ${counts.requests}\nEn Solicitudes abre la ficha para revisar los detalles y crear una orden con su vehículo y servicio.`,
      route: "solicitudes",
      label: "Abrir Solicitudes",
    };
  if (/orden|trabajo/.test(text))
    return {
      text: `Órdenes activas · ${counts.orders}\nEn Órdenes de trabajo revisa su etapa o crea una orden eligiendo el vehículo y anotando el servicio y las observaciones.`,
      route: "ordenes",
      label: "Abrir Órdenes de trabajo",
    };
  if (/vehiculo|placa|registr(ar|o).*auto/.test(text))
    return {
      text: "En Vehículos puedes buscar por placa o modelo, abrir la ficha y ver su historial. Para dar de alta otro auto, elige Registrar vehículo.",
      route: "vehiculos",
      label: "Abrir Vehículos",
    };
  if (/ingreso|gasto|caja|cobro|balance|reporte/.test(text))
    return {
      text: "En Reportes y caja puedes elegir el mes y revisar ingresos, gastos y saldo. Usa «Registrar movimiento» para anotar un cobro o un gasto con su fecha, concepto e importe.",
      route: "reportes",
      label: "Abrir Reportes y caja",
    };
  if (/equipo|trabajador|tecnico|asignar|permisos|cliente/.test(text))
    return {
      text: "Desde Clientes y equipo puedes revisar perfiles. Para asignar un trabajo, abre la ficha del servicio y selecciona un trabajador. Si quieres agregarlo al equipo, usa el correo con el que se registró.",
      route: "personas",
      label: "Abrir Panel de perfiles",
    };
  if (/mensaje|chat|contactar|escribir/.test(text))
    return {
      text: "Abre la ficha de un servicio y entra en Mensajes para escribir al cliente. Ahí puedes elegir la conversación y adjuntar una foto del auto.",
      route: "mensajes",
      label: "Abrir Mensajes",
    };
  if (/empez|princip|primer paso/.test(text))
    return {
      text: "Empieza por revisar las solicitudes de los clientes. La guía del panel te lleva paso a paso por las órdenes, la agenda y el inventario.",
      route: "empezar",
      label: "Abrir Cómo empezar",
    };
  if (/resumen|pendiente|tablero/.test(text))
    return {
      text: `Solicitudes sin orden · ${counts.requests}\nÓrdenes activas · ${counts.orders}\nCotizaciones pendientes · ${counts.quotes}\nCitas confirmadas hoy · ${counts.appointments}`,
      route: "inicio",
      label: "Abrir Centro de control",
    };
  if (/ayuda|hola|gracias/.test(text))
    return {
      text: "Puedes preguntarme por solicitudes, órdenes, cotizaciones, citas o inventario. Si me describes un síntoma del auto, te ayudo a preparar preguntas para la revisión.",
    };
  return {
    text: "¿Qué quieres resolver? Si es una tarea del taller, dime la fecha o el registro que quieres consultar. Si es un problema del auto, dime qué observaste y cuándo sucede para preparar la revisión.",
  };
}

export const portalAssistant = {
  cliente: {
    intro:
      "Hola. Puedo ayudarte a registrar tu auto, solicitar un servicio, revisar su avance o escribir al taller.",
    subtitle: "Tus vehículos y servicios",
    questions: [
      "¿Cómo solicito un servicio?",
      "¿Cómo van mis servicios?",
      "¿Cómo contacto al taller?",
    ],
  },
  trabajador: {
    intro:
      "Hola. Puedo mostrarte tus servicios asignados y ayudarte a encontrar dónde publicar un avance o escribir al cliente.",
    subtitle: "Tus servicios asignados",
    questions: [
      "¿Qué servicios tengo asignados?",
      "¿Cómo publico un avance?",
      "¿Cuáles están listos?",
    ],
  },
};

/**
 * @param {string} question
 * @param {{id:string,role:keyof typeof portalAssistant}} profile
 * @param {{requests: {id:string,service:string,status:string,customer_id:string,assigned_worker:string|null,vehicle_id:string}[], vehicles:{id:string,make:string,model:string,plate:string,customer_id?:string}[]}} records
 * @param {Readonly<Record<string, string>>} states
 * @param {boolean} loading
 */
export function answerPortal(question, profile, records, states, loading) {
  const text = question.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");
  const customer = profile.role === "cliente";
  const serviceLink = {
    route: "solicitudes",
    label: customer ? "Abrir Mis servicios" : "Abrir Servicios asignados",
  };
  if (
    /sin frenos|no (le )?frena\b|sale humo|huele a gasolina|pierde combustible/.test(
      text,
    )
  )
    return {
      text: "Si estás conduciendo, detente en un lugar seguro en cuanto puedas. Apaga el motor y pide ayuda. Si hay humo o combustible, aléjate del vehículo.",
    };
  if (/mensaje|chat|escrib|contact|hablar|mandar.*foto/.test(text))
    return {
      text: customer
        ? "En Mensajes, elige tu servicio y selecciona la conversación con Administración o con el trabajador asignado. Puedes adjuntar una foto del auto."
        : "En Mensajes, selecciona uno de tus servicios asignados para escribir al cliente o adjuntar una foto del auto.",
      route: "mensajes",
      label: "Abrir Mensajes",
    };
  if (/perfil|avatar|foto.*cuenta|mi cuenta/.test(text))
    return {
      text: "En Mi perfil puedes ver tu nombre y el tipo de cuenta, agregar una foto de perfil o quitarla.",
      route: "perfil",
      label: "Abrir Mi perfil",
    };
  if (/\b3d\b|visor|modelo tridimensional/.test(text))
    return {
      text: "En el Visor 3D puedes seleccionar un vehículo o abrir un servicio. Los detalles registrados con una zona se muestran sobre el modelo.",
      route: "visor",
      label: "Abrir Visor 3D",
    };
  if (
    customer &&
    /(?:registr|agreg|anad|dar de alta|mis)\w*.*(?:auto|vehiculo|coche|carro)/.test(
      text,
    )
  )
    return {
      text: "En Mis vehículos, usa Agregar vehículo y completa marca, modelo y placa. Ahí también puedes revisar los autos que ya registraste.",
      route: "vehiculos",
      label: "Abrir Mis vehículos",
    };
  if (
    customer &&
    /(?:solicit(ar|o)|pedir|nuevo|crear|agregar).*servicio/.test(text)
  )
    return {
      text: "Primero registra el auto. En Mis servicios, elige el vehículo y el tipo de servicio, describe lo que necesita y, si quieres, agrega una foto del auto.",
      ...serviceLink,
    };
  if (
    !customer &&
    /(?:cambi|public|actualiz|registr|agreg|marc|anot|subir)\w*.*(?:estado|etapa|avance|observacion|listo)|como.*avance/.test(
      text,
    )
  )
    return {
      text: "Abre la ficha de un servicio asignado. En Seguimiento puedes cambiar el estado. En Proceso del servicio puedes publicar una observación con su etapa, zona y notas.",
      ...serviceLink,
    };
  if (
    /estado|avance|como va|servicio|asignad|list[oa]s?|terminad|pendient|reparaci|diagnostic|trabajos?/.test(
      text,
    )
  ) {
    if (loading)
      return { text: "Estoy cargando los servicios de tu cuenta.", live: true };
    const status = /list[oa]s?|terminad/.test(text)
      ? "listo"
      : /pendient|en proceso/.test(text)
        ? "activo"
        : /diagnostico/.test(text)
          ? "diagnostico"
          : /en reparacion/.test(text)
            ? "reparacion"
            : "";
    const requests = records.requests.filter(
      (request) =>
        (customer ? request.customer_id : request.assigned_worker) ===
          profile.id &&
        (!status ||
          (status === "activo"
            ? request.status !== "listo"
            : request.status === status)),
    );
    const vehicleById = new Map(
      records.vehicles.map((vehicle) => [vehicle.id, vehicle]),
    );
    const entries = requests.slice(0, 5).map((request) => {
      const vehicle = vehicleById.get(request.vehicle_id);
      const car =
        vehicle && (!customer || vehicle.customer_id === profile.id)
          ? ` · ${vehicle.make} ${vehicle.model} (${vehicle.plate})`
          : "";
      return `• ${request.service}${car} · ${states[request.status] ?? request.status}`;
    });
    return {
      text: entries.length
        ? [
            `${customer ? "Tus servicios" : "Servicios asignados"} · ${requests.length}`,
            ...entries,
            ...(requests.length > entries.length
              ? ["Abre la lista para ver todos."]
              : []),
          ].join("\n")
        : "No hay servicios que coincidan en tu cuenta.",
      ...serviceLink,
      ...(requests.length === 1 && {
        route: "solicitudes/" + requests[0].id,
        label: "Abrir ficha del servicio",
      }),
      live: true,
    };
  }
  return { text: portalAssistant[profile.role].intro };
}
