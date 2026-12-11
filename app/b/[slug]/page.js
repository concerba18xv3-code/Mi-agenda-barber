"use client";

import { useEffect, useMemo, useState } from "react";
import { useParams } from "next/navigation";
import { supabase } from "../../../lib/supabaseClient";

const DIAS = ["domingo", "lunes", "martes", "miércoles", "jueves", "viernes", "sábado"];
const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

function fechaISO(d) {
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
function aMinutos(hhmm) {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
}
function aHora(min) {
  const h24 = Math.floor(min / 60);
  const m = min % 60;
  const sufijo = h24 >= 12 ? "p.m." : "a.m.";
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  return `${h12}:${String(m).padStart(2, "0")} ${sufijo}`;
}

export default function Reservar() {
  const { slug } = useParams();
  const [shop, setShop] = useState(null);
  const [services, setServices] = useState([]);
  const [barbers, setBarbers] = useState([]);
  const [hours, setHours] = useState([]);
  const [blocks, setBlocks] = useState([]);
  const [busy, setBusy] = useState([]);
  const [cargando, setCargando] = useState(true);
  const [noExiste, setNoExiste] = useState(false);

  const [serviceId, setServiceId] = useState("");
  const [barberId, setBarberId] = useState(""); // "" = cualquiera
  const [fecha, setFecha] = useState(fechaISO(new Date()));
  const [slot, setSlot] = useState(null); // minutos desde medianoche
  const [nombre, setNombre] = useState("");
  const [telefono, setTelefono] = useState("");
  const [error, setError] = useState("");
  const [guardando, setGuardando] = useState(false);
  const [confirmada, setConfirmada] = useState(null);

  useEffect(() => {
    (async () => {
      const { data: s } = await supabase
        .from("shops")
        .select("*")
        .eq("slug", slug)
        .eq("active", true)
        .single();
      if (!s) {
        setNoExiste(true);
        setCargando(false);
        return;
      }
      setShop(s);
      const [sv, bb, hh, bl] = await Promise.all([
        supabase.from("services").select("*").eq("shop_id", s.id).eq("active", true).order("name"),
        supabase.from("barbers").select("*").eq("shop_id", s.id).eq("active", true).order("name"),
        supabase.from("hours").select("*").eq("shop_id", s.id),
        supabase.from("blocks").select("*").eq("shop_id", s.id),
      ]);
      setServices(sv.data || []);
      setBarbers(bb.data || []);
      setHours(hh.data || []);
      setBlocks(bl.data || []);
      if (sv.data?.length) setServiceId(sv.data[0].id);
      setCargando(false);
    })();
  }, [slug]);

  useEffect(() => {
    if (!shop) return;
    setSlot(null);
    supabase
      .rpc("get_busy_slots", { p_shop_id: shop.id, p_date: fecha })
      .then(({ data }) => setBusy(data || []));
  }, [shop, fecha]);

  const dias = useMemo(() => {
    const arr = [];
    for (let i = 0; i < 14; i++) {
      const d = new Date();
      d.setDate(d.getDate() + i);
      arr.push(d);
    }
    return arr;
  }, []);

  const servicio = services.find((s) => s.id === serviceId);
  const bloqueado = blocks.some((b) => b.block_date === fecha);

  const slots = useMemo(() => {
    if (!shop || !servicio || bloqueado) return [];
    const d = new Date(fecha + "T12:00:00");
    const h = hours.find((x) => x.weekday === d.getDay());
    if (!h || h.closed) return [];
    const abre = aMinutos(h.open_time.slice(0, 5));
    const cierra = aMinutos(h.close_time.slice(0, 5));
    const dur = servicio.duration_min;
    const ahora = new Date();
    const esHoy = fecha === fechaISO(ahora);
    const minAhora = ahora.getHours() * 60 + ahora.getMinutes();
    const ocupados = busy.map((b) => {
      const ini = new Date(b.starts_at);
      const fin = new Date(b.ends_at);
      return {
        barber_id: b.barber_id,
        ini: ini.getHours() * 60 + ini.getMinutes(),
        fin: fin.getHours() * 60 + fin.getMinutes(),
      };
    });
    const librePara = (bid, ini, fin) =>
      !ocupados.some((o) => o.barber_id === bid && ini < o.fin && fin > o.ini);
    const out = [];
    for (let t = abre; t + dur <= cierra; t += 30) {
      if (esHoy && t <= minAhora) continue;
      const fin = t + dur;
      let libre;
      if (barberId) libre = librePara(barberId, t, fin);
      else if (barbers.length)
        libre = barbers.some((b) => librePara(b.id, t, fin));
      else libre = librePara(null, t, fin);
      if (libre) out.push(t);
    }
    return out;
  }, [shop, servicio, bloqueado, fecha, hours, busy, barberId, barbers]);

  async function confirmar(e) {
    e.preventDefault();
    setError("");
    if (slot === null) return setError("Elige un horario.");
    if (nombre.trim().length < 2) return setError("Escribe tu nombre.");
    if (telefono.replace(/\D/g, "").length < 10)
      return setError("Escribe tu teléfono a 10 dígitos.");
    setGuardando(true);
    const ini = new Date(`${fecha}T00:00:00`);
    ini.setMinutes(slot);
    const fin = new Date(ini.getTime() + servicio.duration_min * 60000);
    // Si eligió "cualquiera", asigna el primer barbero libre en ese horario
    let barberoFinal = barberId || null;
    if (!barberoFinal && barbers.length) {
      const ocupados = busy.map((b) => ({
        barber_id: b.barber_id,
        ini: new Date(b.starts_at).getTime(),
        fin: new Date(b.ends_at).getTime(),
      }));
      const libre = barbers.find(
        (b) =>
          !ocupados.some(
            (o) => o.barber_id === b.id && ini.getTime() < o.fin && fin.getTime() > o.ini
          )
      );
      barberoFinal = libre ? libre.id : barbers[0].id;
    }
    const { error: err } = await supabase.from("appointments").insert({
      shop_id: shop.id,
      service_id: servicio.id,
      barber_id: barberoFinal,
      client_name: nombre.trim(),
      client_phone: telefono.trim(),
      starts_at: ini.toISOString(),
      ends_at: fin.toISOString(),
    });
    setGuardando(false);
    if (err) {
      setError("No se pudo guardar tu cita. Intenta de nuevo o llama a la barbería.");
      return;
    }
    const barbero = barbers.find((b) => b.id === barberoFinal);
    setConfirmada({
      servicio: servicio.name,
      barbero: barbero ? barbero.name : null,
      fecha,
      hora: aHora(slot),
    });
  }

  if (cargando) return <div className="wrap">Cargando...</div>;
  if (noExiste)
    return (
      <div className="wrap" style={{ textAlign: "center", paddingTop: 60 }}>
        <h1>Barbería no encontrada</h1>
        <p className="muted">Revisa que el enlace esté bien escrito.</p>
      </div>
    );

  const color = shop.color || "#111111";

  if (confirmada) {
    const d = new Date(confirmada.fecha + "T12:00:00");
    return (
      <div className="wrap" style={{ maxWidth: 520 }}>
        <div className="card" style={{ textAlign: "center" }}>
          <div style={{ fontSize: 52 }}>✅</div>
          <h1>¡Cita confirmada!</h1>
          <p>
            {confirmada.servicio} en <b>{shop.name}</b>
            {confirmada.barbero ? ` con ${confirmada.barbero}` : ""}
          </p>
          <p style={{ fontSize: 18, fontWeight: 700 }}>
            {DIAS[d.getDay()]} {d.getDate()} de {MESES[d.getMonth()]} · {confirmada.hora}
          </p>
          <p className="muted">Te esperamos, {nombre.split(" ")[0]}. Llega 5 minutos antes.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="wrap" style={{ maxWidth: 560 }}>
      <div style={{ textAlign: "center", marginBottom: 18 }}>
        {shop.logo_url && (
          <img
            src={shop.logo_url}
            alt={shop.name}
            style={{ width: 92, height: 92, objectFit: "cover", borderRadius: "50%" }}
          />
        )}
        <h1 style={{ color }}>{shop.name}</h1>
        <p className="muted">Agenda tu cita en línea</p>
      </div>

      <form onSubmit={confirmar}>
        <div className="card">
          <h2>1. Elige tu servicio</h2>
          {services.length === 0 && (
            <p className="muted">Esta barbería aún no tiene servicios dados de alta.</p>
          )}
          <div className="pick">
            {services.map((s) => (
              <button
                type="button"
                key={s.id}
                className={serviceId === s.id ? "on" : ""}
                onClick={() => setServiceId(s.id)}
              >
                {s.name} · ${Number(s.price).toFixed(0)} · {s.duration_min} min
              </button>
            ))}
          </div>

          {barbers.length > 0 && (
            <>
              <h2 style={{ marginTop: 22 }}>2. Elige tu barbero</h2>
              <div className="pick">
                <button
                  type="button"
                  className={barberId === "" ? "on" : ""}
                  onClick={() => setBarberId("")}
                >
                  Cualquiera disponible
                </button>
                {barbers.map((b) => (
                  <button
                    type="button"
                    key={b.id}
                    className={barberId === b.id ? "on" : ""}
                    onClick={() => setBarberId(b.id)}
                  >
                    {b.name}
                  </button>
                ))}
              </div>
            </>
          )}

          <h2 style={{ marginTop: 22 }}>{barbers.length ? "3" : "2"}. Elige día y horario</h2>
          <div className="slots" style={{ gridTemplateColumns: "repeat(auto-fill,minmax(74px,1fr))" }}>
            {dias.map((d) => {
              const iso = fechaISO(d);
              const cerrado =
                blocks.some((b) => b.block_date === iso) ||
                (hours.find((x) => x.weekday === d.getDay())?.closed ?? false);
              return (
                <button
                  type="button"
                  key={iso}
                  disabled={cerrado}
                  className={fecha === iso ? "on" : ""}
                  onClick={() => setFecha(iso)}
                >
                  {DIAS[d.getDay()].slice(0, 3)}
                  <br />
                  <b>
                    {d.getDate()} {MESES[d.getMonth()]}
                  </b>
                </button>
              );
            })}
          </div>

          {bloqueado ? (
            <p className="muted" style={{ marginTop: 14 }}>
              Ese día la barbería está cerrada. Elige otro día.
            </p>
          ) : slots.length === 0 ? (
            <p className="muted" style={{ marginTop: 14 }}>
              No hay horarios libres ese día. Elige otro día.
            </p>
          ) : (
            <div className="slots">
              {slots.map((t) => (
                <button
                  type="button"
                  key={t}
                  className={slot === t ? "on" : ""}
                  onClick={() => setSlot(t)}
                >
                  {aHora(t)}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="card">
          <h2>{barbers.length ? "4" : "3"}. Tus datos</h2>
          <label>Nombre</label>
          <input value={nombre} onChange={(e) => setNombre(e.target.value)} placeholder="Tu nombre" />
          <label>Teléfono (WhatsApp)</label>
          <input
            value={telefono}
            onChange={(e) => setTelefono(e.target.value)}
            placeholder="656 123 4567"
            inputMode="tel"
          />
          {error && <div className="error">{error}</div>}
          <button
            type="submit"
            disabled={guardando || slot === null}
            style={{ width: "100%", marginTop: 18, background: color }}
          >
            {guardando ? "Confirmando..." : "Confirmar mi cita"}
          </button>
        </div>
      </form>
      <p className="muted" style={{ textAlign: "center" }}>
        Reservas con MiAgenda Barber
      </p>
    </div>
  );
}
