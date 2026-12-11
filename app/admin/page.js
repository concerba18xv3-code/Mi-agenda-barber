"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "../../lib/supabaseClient";

function periodoActual() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}
function slugify(texto) {
  return texto
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export default function Admin() {
  const router = useRouter();
  const [shops, setShops] = useState([]);
  const [payments, setPayments] = useState([]);
  const [msg, setMsg] = useState("");
  const [error, setError] = useState("");
  const [periodo, setPeriodo] = useState(periodoActual());
  const [nueva, setNueva] = useState({
    name: "",
    slug: "",
    logo_url: "",
    color: "#111111",
    monthly_fee: 249,
  });
  const [ownerUuid, setOwnerUuid] = useState({});

  async function cargar() {
    const [sh, pa] = await Promise.all([
      supabase.from("shops").select("*").order("created_at"),
      supabase.from("payments").select("*").order("paid_at", { ascending: false }),
    ]);
    setShops(sh.data || []);
    setPayments(pa.data || []);
  }

  useEffect(() => {
    (async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) return router.push("/login");
      const { data: profile } = await supabase
        .from("profiles")
        .select("role")
        .eq("id", user.id)
        .single();
      if (!profile || profile.role !== "admin") return router.push("/panel");
      cargar();
    })();
  }, [router]);

  function aviso(texto) {
    setMsg(texto);
    setTimeout(() => setMsg(""), 4000);
  }

  async function salir() {
    await supabase.auth.signOut();
    router.push("/login");
  }

  async function crearBarberia(e) {
    e.preventDefault();
    setError("");
    const slug = slugify(nueva.slug || nueva.name);
    if (!slug) return setError("Escribe el nombre de la barbería.");
    const { data: shop, error: err } = await supabase
      .from("shops")
      .insert({
        name: nueva.name.trim(),
        slug,
        logo_url: nueva.logo_url.trim() || null,
        color: nueva.color,
        monthly_fee: Number(nueva.monthly_fee) || 249,
      })
      .select()
      .single();
    if (err) {
      return setError(
        err.message.includes("duplicate")
          ? "Ya existe una barbería con ese enlace (slug). Cambia el slug."
          : err.message
      );
    }
    // Horario por defecto: lunes a sábado 10:00-20:00, domingo cerrado
    const filas = [0, 1, 2, 3, 4, 5, 6].map((weekday) => ({
      shop_id: shop.id,
      weekday,
      open_time: "10:00",
      close_time: "20:00",
      closed: weekday === 0,
    }));
    await supabase.from("hours").insert(filas);
    setNueva({ name: "", slug: "", logo_url: "", color: "#111111", monthly_fee: 249 });
    cargar();
    aviso(`Barbería "${shop.name}" afiliada. Su enlace: /b/${shop.slug}`);
  }

  async function alternarActiva(shop) {
    await supabase.from("shops").update({ active: !shop.active }).eq("id", shop.id);
    cargar();
    aviso(shop.active ? `${shop.name} suspendida.` : `${shop.name} reactivada.`);
  }

  async function registrarPago(shop) {
    const { error: err } = await supabase.from("payments").insert({
      shop_id: shop.id,
      amount: shop.monthly_fee,
      period: periodo,
    });
    if (err) return setError(err.message);
    cargar();
    aviso(`Pago de ${shop.name} registrado (${periodo}).`);
  }

  async function ligarDueno(shop) {
    const uuid = (ownerUuid[shop.id] || "").trim();
    if (!uuid) return setError("Pega el UUID del usuario dueño (de Supabase > Authentication > Users).");
    const { error: err1 } = await supabase
      .from("profiles")
      .upsert({ id: uuid, role: "shop", shop_id: shop.id });
    if (err1) return setError(err1.message);
    await supabase.from("shops").update({ owner_id: uuid }).eq("id", shop.id);
    cargar();
    aviso(`Dueño ligado a ${shop.name}. Ya puede entrar a su panel con su correo y contraseña.`);
  }

  const resumen = useMemo(() => {
    const activas = shops.filter((s) => s.active);
    const pagaron = activas.filter((s) =>
      payments.some((p) => p.shop_id === s.id && p.period === periodo)
    );
    const deben = activas.filter((s) => !pagaron.includes(s));
    return {
      total: shops.length,
      activas: activas.length,
      pagaron: pagaron.length,
      deben: deben.length,
      cobrado: payments
        .filter((p) => p.period === periodo)
        .reduce((sum, p) => sum + Number(p.amount), 0),
      porCobrar: deben.reduce((sum, s) => sum + Number(s.monthly_fee), 0),
    };
  }, [shops, payments, periodo]);

  return (
    <div className="wrap">
      <div className="topbar">
        <div>
          <h1>💈 MiAgenda Barber</h1>
          <span className="muted">Panel de administrador</span>
        </div>
        <button className="secondary shrink" onClick={salir}>
          Salir
        </button>
      </div>

      {msg && <div className="okmsg">{msg}</div>}
      {error && <div className="error">{error}</div>}

      <div className="card">
        <h2>Resumen de cobro</h2>
        <div className="row" style={{ alignItems: "end" }}>
          <div style={{ maxWidth: 200 }}>
            <label>Mes (año-mes)</label>
            <input value={periodo} onChange={(e) => setPeriodo(e.target.value)} placeholder="2026-12" />
          </div>
        </div>
        <div className="row" style={{ marginTop: 14, textAlign: "center" }}>
          <div>
            <div style={{ fontSize: 26, fontWeight: 800 }}>{resumen.activas}</div>
            <div className="muted">barberías activas</div>
          </div>
          <div>
            <div style={{ fontSize: 26, fontWeight: 800, color: "#166534" }}>{resumen.pagaron}</div>
            <div className="muted">ya pagaron</div>
          </div>
          <div>
            <div style={{ fontSize: 26, fontWeight: 800, color: "#991b1b" }}>{resumen.deben}</div>
            <div className="muted">deben</div>
          </div>
          <div>
            <div style={{ fontSize: 26, fontWeight: 800 }}>${resumen.cobrado.toFixed(0)}</div>
            <div className="muted">cobrado en el mes</div>
          </div>
          <div>
            <div style={{ fontSize: 26, fontWeight: 800 }}>${resumen.porCobrar.toFixed(0)}</div>
            <div className="muted">por cobrar</div>
          </div>
        </div>
      </div>

      <div className="card">
        <h2>Afiliar barbería nueva</h2>
        <form onSubmit={crearBarberia}>
          <div className="row">
            <div>
              <label>Nombre de la barbería</label>
              <input
                required
                placeholder="Barbería El Corte Fino"
                value={nueva.name}
                onChange={(e) => setNueva({ ...nueva, name: e.target.value })}
              />
            </div>
            <div>
              <label>Enlace (slug) — se crea solo si lo dejas vacío</label>
              <input
                placeholder="corte-fino"
                value={nueva.slug}
                onChange={(e) => setNueva({ ...nueva, slug: e.target.value })}
              />
            </div>
          </div>
          <div className="row">
            <div>
              <label>Logotipo (enlace de la imagen, opcional)</label>
              <input
                placeholder="https://..."
                value={nueva.logo_url}
                onChange={(e) => setNueva({ ...nueva, logo_url: e.target.value })}
              />
            </div>
            <div style={{ maxWidth: 140 }}>
              <label>Color</label>
              <input
                type="color"
                value={nueva.color}
                onChange={(e) => setNueva({ ...nueva, color: e.target.value })}
              />
            </div>
            <div style={{ maxWidth: 170 }}>
              <label>Mensualidad $</label>
              <input
                type="number"
                value={nueva.monthly_fee}
                onChange={(e) => setNueva({ ...nueva, monthly_fee: e.target.value })}
              />
            </div>
          </div>
          <button type="submit" style={{ marginTop: 16 }}>
            Afiliar barbería
          </button>
        </form>
      </div>

      <div className="card">
        <h2>Barberías afiliadas ({shops.length})</h2>
        {shops.length === 0 && <p className="muted">Aún no hay barberías. Afilia la primera arriba.</p>}
        {shops.map((s) => {
          const pagoMes = payments.find((p) => p.shop_id === s.id && p.period === periodo);
          const enlace =
            typeof window !== "undefined" ? `${window.location.origin}/b/${s.slug}` : `/b/${s.slug}`;
          return (
            <div
              key={s.id}
              style={{ borderTop: "1px solid #f0f0f2", padding: "14px 0", opacity: s.active ? 1 : 0.55 }}
            >
              <div className="row" style={{ alignItems: "center" }}>
                <div>
                  <b style={{ fontSize: 17 }}>{s.name}</b>{" "}
                  {s.active ? (
                    <span className="chip ok">activa</span>
                  ) : (
                    <span className="chip bad">suspendida</span>
                  )}{" "}
                  {pagoMes ? (
                    <span className="chip ok">pagó {periodo}</span>
                  ) : (
                    <span className="chip bad">debe {periodo}</span>
                  )}
                  <br />
                  <span className="muted">
                    Mensualidad ${Number(s.monthly_fee).toFixed(0)} · Enlace:{" "}
                    <a href={enlace} target="_blank" rel="noreferrer">
                      /b/{s.slug}
                    </a>
                    {s.owner_id ? " · Dueño ligado" : " · Sin dueño ligado"}
                  </span>
                </div>
              </div>
              <div className="row" style={{ marginTop: 10 }}>
                <button className="shrink" onClick={() => registrarPago(s)}>
                  Registrar pago {periodo}
                </button>
                <button className="secondary shrink" onClick={() => alternarActiva(s)}>
                  {s.active ? "Suspender" : "Reactivar"}
                </button>
                <div>
                  <input
                    placeholder="UUID del usuario dueño"
                    value={ownerUuid[s.id] || ""}
                    onChange={(e) => setOwnerUuid({ ...ownerUuid, [s.id]: e.target.value })}
                  />
                </div>
                <button className="secondary shrink" onClick={() => ligarDueno(s)}>
                  Ligar dueño
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
