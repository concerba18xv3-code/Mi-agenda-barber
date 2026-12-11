import Link from "next/link";

export default function Home() {
  return (
    <div className="wrap" style={{ textAlign: "center", paddingTop: 80 }}>
      <h1 style={{ fontSize: 38 }}>💈 MiAgenda Barber</h1>
      <p className="muted" style={{ fontSize: 17 }}>
        Tus clientes agendan solos. Tú solo cortas.
      </p>
      <p style={{ marginTop: 28 }}>
        <Link className="btn" href="/login">
          Entrar a mi panel
        </Link>
      </p>
      <p className="muted">
        ¿Eres cliente de una barbería? Pide a tu barbería su enlace de reservas
        o escanea su código QR.
      </p>
    </div>
  );
}
