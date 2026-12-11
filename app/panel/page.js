"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import QRCode from "qrcode";
import { supabase } from "../../lib/supabaseClient";

const DIAS = ["Domingo", "Lunes", "Martes", "Miércoles", "Jueves", "Viernes", "Sábado"];

function fechaISO(d) {
  const p = (n) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
function horaLocal(iso) {
  return new Date(iso).toLocaleTimeString("es-MX", { hour: "numeric", minute: "2-digit" });
}

export default function Panel() {
  const router = useRouter();
  const [shop, setShop] = useState(null);
  const [tab, setTab] = useState("agenda");
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");

  const [appointments, setAppointments] = useState([]);
  const [services, setServices] = useState([]);
  const [barbers, setBarbers] = useState([]);
  const [hours, setHours] = useState([]);
  const [blocks, setBlocks] = useState([]);
  const [fechaAgenda, setFechaAgenda] = useState(fechaISO(new Date()));
  const [qr, setQr] = useState("");

  const [nuevoServicio, setNuevoServicio] = useState({ name: "", price: "", duration_min: 30 });
  const [nuevoBarbero, setNuevoBarbero] = useState("");
  const [nuevoBloqueo, setNuevoBloqueo] = useState({ block_date: "", reason: "" });

  async function cargarTodo(shopId) {
    const [sv, bb, hh, bl] = await Promise.all([
      supabase.from("services").select("*").eq("shop_id", shopId).order("name"),
      supabase.from("barbers").select("*").eq("shop_id", shopId).order("name"),
      supabase.from("hours").select("*").eq("shop_id", shopId).order("weekday"),
      supabase.from("blocks").select("*").eq("shop_id", shopId).order("block_date"),
    ]);
    setServices(sv.data || []);
    setBarbers(bb.data || []);
    // Asegura los 7 días en pantalla aunque no existan en la base
    const base = DIAS.map((_, i) => ({
      weekday: i,
      open_time: "10:00",
      close_time: "20:00",
      closed: i === 0,
    }));
    (hh.data || []).forEach((h) => {
      base[h.weekday] = {
        weekday: h.weekday,
        open_time: h.open_time.slice(0, 5),
        close_time: h.close_time.slice(0, 5),
        closed: h.closed,
      };
    });
    setHours(base);
    setBlocks(bl.data || []);
  }

  async function cargarAgenda(shopId, fecha) {
    const ini = new Date(fecha + "T00:00:00");
    const fin = new Date(fecha + "T23:59:59");
    const { data } = await supabase
      .from("appointments")
      .select("*, services(name), barbers(name)")
      .eq("shop_id", shopId)
      .gte("starts_at", ini.toISOString())
      .lte("starts_at", fin.toISOString())
      .order("starts_at");
    setAppointments(data || []);
  }

  useEffect(() => {
    (async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return router.push("/login");
      const { data: profile } = await supabase
        .from("profiles")
        .select("role, shop_id")
        .eq("id", user.id)
        .single();
      if (!profile) return router.push("/login");
      if (profile.role === "admin") return router.push("/admin");
      if (!profile.shop_id) {
        setError("Tu usuario aún no está ligado a una barbería. Pide al administrador que te dé de alta.");
        return;
      }
      const { data: s } = await supabase.from("shops").select("*").eq("id", profile.shop_id).single();
      setShop(s);
      if (s) {
        cargarTodo(s.id);
        cargarAgenda(s.id, fechaISO(new Date()));
        const enlace = `${window.location.origin}/b/${s.slug}`;
        QRCode.toDataURL(enlace, { width: 480, margin: 2 }).then(setQr).catch(() => {});
      }
    })();
  }, [router]);

  useEffect(() => {
    if (shop) cargarAgenda(shop.id, fechaAgenda);
  }, [fechaAgenda]); // eslint-disable-line

  async function salir() {
    await supabase.auth.signOut();
    router.push("/login");
  }

  function aviso(texto) {
    setMsg(texto);
    setTimeout(() => setMsg(""), 3500);
  }

  async function cambiarEstadoCita(id, status) {
    await supabase.from("appointments").update({ status }).eq("id", id);
    cargarAgenda(shop.id, fechaAgenda);
  }

  async function agregarServicio(e) {
    e.preventDefault();
    const { error: err } = await supabase.from("services").insert({
      shop_id: shop.id,
      name: nuevoServicio.name.trim(),
      price: Number(nuevoServicio.price) || 0,
      duration_min: Number(nuevoServicio.duration_min) || 30,
    });
    if (err) return setError(err.message);
    setNuevoServicio({ name: "", price: "", duration_min: 30 });
    cargarTodo(shop.id);
    aviso("Servicio agregado.");
  }

  async function editarServicio(s, campo, valor) {
    const cambios = { ...s, [campo]: campo === "name" ? valor : Number(valor) };
    setServices(services.map((x) => (x.id === s.id ? cambios : x)));
  }
  async function guardarServicio(s) {
    await supabase
      .from("services")
      .update({ name: s.name, price: s.price, duration_min: s.duration_min, active: s.active })
      .eq("id", s.id);
    aviso("Servicio guardado.");
  }
  async function borrarServicio(id) {
    if (!confirm("¿Borrar este servicio?")) return;
    await supabase.from("services").delete().eq("id", id);
    cargarTodo(shop.id);
  }

  async function agregarBarbero(e) {
    e.preventDefault();
    if (!nuevoBarbero.trim()) return;
    await supabase.from("barbers").insert({ shop_id: shop.id, name: nuevoBarbero.trim() });
    setNuevoBarbero("");
    cargarTodo(shop.id);
    aviso("Barbero agregado.");
  }
  async function borrarBarbero(id) {
    if (!confirm("¿Borrar este barbero?")) return;
    await supabase.from("barbers").delete().eq("id", id);
    cargarTodo(shop.id);
  }

  async function guardarHorario() {
    const filas = hours.map((h) => ({
      shop_id: shop.id,
      weekday: h.weekday,
      open_time: h.open_time,
      close_time: h.close_time,
      closed: h.closed,
    }));
    const { error: err } = await supabase
      .from("hours")
      .upsert(filas, { onConflict: "shop_id,weekday" });
    if (err) return setError(err.message);
    aviso("Horario guardado.");
  }

  async function agregarBloqueo(e) {
    e.preventDefault();
    if (!nuevoBloqueo.block_date) return;
    await supabase.from("blocks").insert({
      shop_id: shop.id,
      block_date: nuevoBloqueo.block_date,
      reason: nuevoBloqueo.reason || null,
    });
    setNuevoBloqueo({ block_date: "", reason: "" });
    cargarTodo(shop.id);
    aviso("Día bloqueado.");
  }
  async function borrarBloqueo(id) {
    await supabase.from("blocks").delete().eq("id", id);
    cargarTodo(shop.id);
  }

  async function guardarBarberia(e) {
    e.preventDefault();
    const { error: err } = await supabase
      .from("shops")
      .update({ name: shop.name, logo_url: shop.logo_url || null, color: shop.color })
      .eq("id", shop.id);
    if (err) return setError(err.message);
    aviso("Datos de tu barbería guardados.");
  }

  if (error && !shop)
    return (
      <div className="wrap">
        <div className="error">{error}</div>
        <button onClick={salir}>Salir</button>
      </div>
    );
  if (!shop) return <div className="wrap">Cargando tu panel...</div>;

  const enlace = typeof window !== "undefined" ? `${window.location.origin}/b/${shop.slug}` : "";

  return (
    <div className="wrap">
      <div className="topbar">
        <div>
          <h1>{shop.name}</h1>
          <span className="muted">Panel de tu barbería</span>
        </div>
        <button className="secondary shrink" onClick={salir}>
          Salir
        </button>
      </div>

      {!shop.active && (
        <div className="error">
          Tu barbería está suspendida y no recibe reservas. Contacta al administrador.
        </div>
      )}
      {msg && <div className="okmsg">{msg}</div>}
      {error && <div className="error">{error}</div>}

      <div className="tabs">
        {[
          ["agenda", "📅 Agenda"],
          ["servicios", "✂️ Servicios"],
          ["barberos", "💈 Barberos"],
          ["horario", "🕐 Horario"],
          ["bloqueos", "🚫 Días bloqueados"],
          ["barberia", "🏪 Mi barbería y QR"],
        ].map(([id, texto]) => (
          <button key={id} className={tab === id ? "on" : ""} onClick={() => setTab(id)}>
            {texto}
          </button>
        ))}
      </div>

      {tab === "agenda" && (
        <div className="card">
          <div className="row">
            <div>
              <label>Día</label>
              <input
                type="date"
                value={fechaAgenda}
                onChange={(e) => setFechaAgenda(e.target.value)}
              />
            </div>
          </div>
          {appointments.length === 0 ? (
            <p className="muted" style={{ marginTop: 16 }}>
              No hay citas este día.
            </p>
          ) : (
            <table style={{ marginTop: 12 }}>
              <tbody>
                {appointments.map((a) => {
                  const tel = a.client_phone.replace(/\D/g, "");
                  const telWa = tel.length === 10 ? "52" + tel : tel;
                  const texto = encodeURIComponent(
                    `Hola ${a.client_name.split(" ")[0]}, te recordamos tu cita en ${shop.name} hoy a las ${horaLocal(a.starts_at)}${a.services ? ` (${a.services.name})` : ""}. ¡Te esperamos!`
                  );
                  return (
                    <tr key={a.id} style={{ opacity: a.status === "cancelada" ? 0.45 : 1 }}>
                      <td style={{ whiteSpace: "nowrap", fontWeight: 700 }}>
                        {horaLocal(a.starts_at)}
                      </td>
                      <td>
                        <b>{a.client_name}</b>
                        <br />
                        <span className="muted">
                          {a.services?.name || "Servicio"}
                          {a.barbers ? ` · ${a.barbers.name}` : ""} · {a.client_phone}
                        </span>
                        <br />
                        <span
                          className={
                            "chip " +
                            (a.status === "confirmada"
                              ? "ok"
                              : a.status === "cancelada"
                              ? "bad"
                              : "gray")
                          }
                        >
                          {a.status.replace("_", " ")}
                        </span>
                      </td>
                      <td style={{ whiteSpace: "nowrap" }}>
                        <a
                          className="btn secondary"
                          style={{ padding: "7px 10px", fontSize: 13, marginRight: 6 }}
                          href={`https://wa.me/${telWa}?text=${texto}`}
                          target="_blank"
                          rel="noreferrer"
                        >
                          WhatsApp
                        </a>
                        <a
                          className="btn secondary"
                          style={{ padding: "7px 10px", fontSize: 13 }}
                          href={`tel:+${telWa}`}
                        >
                          Llamar
                        </a>
                        <div style={{ marginTop: 6 }}>
                          <button
                            className="secondary"
                            style={{ padding: "5px 9px", fontSize: 12, marginRight: 4 }}
                            onClick={() => cambiarEstadoCita(a.id, "completada")}
                          >
                            Completada
                          </button>
                          <button
                            className="secondary"
                            style={{ padding: "5px 9px", fontSize: 12, marginRight: 4 }}
                            onClick={() => cambiarEstadoCita(a.id, "no_asistio")}
                          >
                            No asistió
                          </button>
                          <button
                            className="secondary"
                            style={{ padding: "5px 9px", fontSize: 12 }}
                            onClick={() => cambiarEstadoCita(a.id, "cancelada")}
                          >
                            Cancelar
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      )}

      {tab === "servicios" && (
        <div className="card">
          <h2>Tus servicios y precios</h2>
          {services.map((s) => (
            <div className="row" key={s.id} style={{ marginBottom: 10, alignItems: "end" }}>
              <div>
                <label>Servicio</label>
                <input value={s.name} onChange={(e) => editarServicio(s, "name", e.target.value)} />
              </div>
              <div style={{ maxWidth: 120 }}>
                <label>Precio $</label>
                <input
                  type="number"
                  value={s.price}
                  onChange={(e) => editarServicio(s, "price", e.target.value)}
                />
              </div>
              <div style={{ maxWidth: 120 }}>
                <label>Minutos</label>
                <input
                  type="number"
                  value={s.duration_min}
                  onChange={(e) => editarServicio(s, "duration_min", e.target.value)}
                />
              </div>
              <button className="shrink" onClick={() => guardarServicio(s)}>
                Guardar
              </button>
              <button className="danger shrink" onClick={() => borrarServicio(s.id)}>
                Borrar
              </button>
            </div>
          ))}
          <hr style={{ border: 0, borderTop: "1px solid #e4e4e7", margin: "18px 0" }} />
          <h3>Agregar servicio</h3>
          <form onSubmit={agregarServicio} className="row" style={{ alignItems: "end" }}>
            <div>
              <label>Servicio</label>
              <input
                required
                placeholder="Corte clásico"
                value={nuevoServicio.name}
                onChange={(e) => setNuevoServicio({ ...nuevoServicio, name: e.target.value })}
              />
            </div>
            <div style={{ maxWidth: 120 }}>
              <label>Precio $</label>
              <input
                type="number"
                placeholder="150"
                value={nuevoServicio.price}
                onChange={(e) => setNuevoServicio({ ...nuevoServicio, price: e.target.value })}
              />
            </div>
            <div style={{ maxWidth: 120 }}>
              <label>Minutos</label>
              <input
                type="number"
                value={nuevoServicio.duration_min}
                onChange={(e) =>
                  setNuevoServicio({ ...nuevoServicio, duration_min: e.target.value })
                }
              />
            </div>
            <button className="shrink" type="submit">
              Agregar
            </button>
          </form>
        </div>
      )}

      {tab === "barberos" && (
        <div className="card">
          <h2>Tus barberos</h2>
          {barbers.length === 0 && <p className="muted">Aún no agregas barberos.</p>}
          {barbers.map((b) => (
            <div className="row" key={b.id} style={{ marginBottom: 8 }}>
              <div style={{ fontWeight: 600 }}>{b.name}</div>
              <button className="danger shrink" onClick={() => borrarBarbero(b.id)}>
                Borrar
              </button>
            </div>
          ))}
          <form onSubmit={agregarBarbero} className="row" style={{ marginTop: 16, alignItems: "end" }}>
            <div>
              <label>Nombre del barbero</label>
              <input
                placeholder="Ej. Carlos"
                value={nuevoBarbero}
                onChange={(e) => setNuevoBarbero(e.target.value)}
              />
            </div>
            <button className="shrink" type="submit">
              Agregar
            </button>
          </form>
        </div>
      )}

      {tab === "horario" && (
        <div className="card">
          <h2>Horario semanal</h2>
          {hours.map((h) => (
            <div className="row" key={h.weekday} style={{ marginBottom: 8, alignItems: "end" }}>
              <div style={{ maxWidth: 130, fontWeight: 600, paddingBottom: 10 }}>
                {DIAS[h.weekday]}
              </div>
              <div style={{ maxWidth: 150 }}>
                <label>Abre</label>
                <input
                  type="time"
                  disabled={h.closed}
                  value={h.open_time}
                  onChange={(e) =>
                    setHours(hours.map((x) => (x.weekday === h.weekday ? { ...x, open_time: e.target.value } : x)))
                  }
                />
              </div>
              <div style={{ maxWidth: 150 }}>
                <label>Cierra</label>
                <input
                  type="time"
                  disabled={h.closed}
                  value={h.close_time}
                  onChange={(e) =>
                    setHours(hours.map((x) => (x.weekday === h.weekday ? { ...x, close_time: e.target.value } : x)))
                  }
                />
              </div>
              <label className="shrink" style={{ display: "flex", gap: 6, alignItems: "center", margin: 0, paddingBottom: 10 }}>
                <input
                  type="checkbox"
                  style={{ width: "auto" }}
                  checked={h.closed}
                  onChange={(e) =>
                    setHours(hours.map((x) => (x.weekday === h.weekday ? { ...x, closed: e.target.checked } : x)))
                  }
                />
                Cerrado
              </label>
            </div>
          ))}
          <button onClick={guardarHorario} style={{ marginTop: 12 }}>
            Guardar horario
          </button>
        </div>
      )}

      {tab === "bloqueos" && (
        <div className="card">
          <h2>Días bloqueados</h2>
          <p className="muted">Días en que no se aceptan reservas: vacaciones, festivos, etc.</p>
          {blocks.map((b) => (
            <div className="row" key={b.id} style={{ marginBottom: 8 }}>
              <div>
                <b>{b.block_date}</b>
                {b.reason ? <span className="muted"> · {b.reason}</span> : null}
              </div>
              <button className="danger shrink" onClick={() => borrarBloqueo(b.id)}>
                Quitar
              </button>
            </div>
          ))}
          <form onSubmit={agregarBloqueo} className="row" style={{ marginTop: 16, alignItems: "end" }}>
            <div style={{ maxWidth: 200 }}>
              <label>Fecha</label>
              <input
                type="date"
                required
                value={nuevoBloqueo.block_date}
                onChange={(e) => setNuevoBloqueo({ ...nuevoBloqueo, block_date: e.target.value })}
              />
            </div>
            <div>
              <label>Motivo (opcional)</label>
              <input
                placeholder="Vacaciones"
                value={nuevoBloqueo.reason}
                onChange={(e) => setNuevoBloqueo({ ...nuevoBloqueo, reason: e.target.value })}
              />
            </div>
            <button className="shrink" type="submit">
              Bloquear día
            </button>
          </form>
        </div>
      )}

      {tab === "barberia" && (
        <>
          <div className="card">
            <h2>Datos de tu barbería</h2>
            <form onSubmit={guardarBarberia}>
              <label>Nombre</label>
              <input value={shop.name} onChange={(e) => setShop({ ...shop, name: e.target.value })} />
              <label>Logotipo (enlace de la imagen)</label>
              <input
                placeholder="https://..."
                value={shop.logo_url || ""}
                onChange={(e) => setShop({ ...shop, logo_url: e.target.value })}
              />
              <label>Color de tu marca</label>
              <input
                type="color"
                value={shop.color || "#111111"}
                onChange={(e) => setShop({ ...shop, color: e.target.value })}
              />
              <button type="submit" style={{ marginTop: 16 }}>
                Guardar
              </button>
            </form>
          </div>
          <div className="card" style={{ textAlign: "center" }}>
            <h2>Tu enlace de reservas</h2>
            <p>
              <a href={enlace} target="_blank" rel="noreferrer" style={{ fontWeight: 700 }}>
                {enlace}
              </a>
            </p>
            <p className="muted">
              Ponlo en tu Instagram, Facebook y WhatsApp. Imprime el QR y pégalo en tu
              barbería para que tus clientes agenden su siguiente cita.
            </p>
            {qr && <img src={qr} alt="Código QR de reservas" style={{ width: 240, height: 240 }} />}
            {qr && (
              <p>
                <a className="btn" href={qr} download={`qr-${shop.slug}.png`}>
                  Descargar QR
                </a>
              </p>
            )}
          </div>
        </>
      )}
    </div>
  );
}
