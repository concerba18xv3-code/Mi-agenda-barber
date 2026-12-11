export const metadata = {
  title: "MiAgenda Barber",
  description: "Reservas en línea para barberías",
};

const css = `
  * { box-sizing: border-box; }
  body { margin:0; font-family: system-ui, -apple-system, Segoe UI, Roboto, sans-serif; background:#f4f4f5; color:#18181b; }
  a { color: inherit; }
  .wrap { max-width: 960px; margin: 0 auto; padding: 20px 16px 60px; }
  .card { background:#fff; border:1px solid #e4e4e7; border-radius:14px; padding:18px; margin-bottom:16px; }
  h1 { font-size: 26px; margin: 0 0 6px; }
  h2 { font-size: 19px; margin: 0 0 12px; }
  h3 { font-size: 16px; margin: 0 0 8px; }
  .muted { color:#71717a; font-size:14px; }
  label { display:block; font-size:13px; font-weight:600; margin:12px 0 4px; }
  input, select, textarea { width:100%; padding:11px 12px; border:1px solid #d4d4d8; border-radius:10px; font-size:15px; background:#fff; }
  input[type=color] { padding:2px; height:44px; }
  button, .btn { display:inline-block; border:0; border-radius:10px; padding:11px 18px; font-size:15px; font-weight:600; cursor:pointer; background:#18181b; color:#fff; text-decoration:none; text-align:center; }
  button.secondary, .btn.secondary { background:#e4e4e7; color:#18181b; }
  button.danger { background:#dc2626; }
  button:disabled { opacity:.45; cursor:not-allowed; }
  .row { display:flex; gap:10px; flex-wrap:wrap; align-items:center; }
  .row > * { flex:1; min-width:140px; }
  .row .shrink { flex:0 0 auto; min-width:0; }
  .tabs { display:flex; gap:8px; flex-wrap:wrap; margin-bottom:16px; }
  .tabs button { background:#e4e4e7; color:#18181b; padding:9px 14px; font-size:14px; }
  .tabs button.on { background:#18181b; color:#fff; }
  .chip { display:inline-block; padding:3px 10px; border-radius:999px; font-size:12px; font-weight:700; }
  .chip.ok { background:#dcfce7; color:#166534; }
  .chip.bad { background:#fee2e2; color:#991b1b; }
  .chip.gray { background:#e4e4e7; color:#3f3f46; }
  .slots { display:grid; grid-template-columns:repeat(auto-fill,minmax(92px,1fr)); gap:8px; margin-top:10px; }
  .slots button { background:#fff; color:#18181b; border:1.5px solid #d4d4d8; padding:10px 4px; font-size:14px; }
  .slots button.on { background:#18181b; color:#fff; border-color:#18181b; }
  .pick { display:grid; gap:8px; margin-top:10px; }
  .pick button { background:#fff; color:#18181b; border:1.5px solid #d4d4d8; text-align:left; font-weight:500; }
  .pick button.on { border-color:#18181b; background:#fafafa; font-weight:700; }
  .error { background:#fee2e2; color:#991b1b; border-radius:10px; padding:12px; margin:12px 0; font-size:14px; }
  .okmsg { background:#dcfce7; color:#166534; border-radius:10px; padding:12px; margin:12px 0; font-size:14px; }
  table { width:100%; border-collapse:collapse; font-size:14px; }
  td, th { padding:9px 6px; border-bottom:1px solid #f0f0f2; text-align:left; vertical-align:top; }
  .topbar { display:flex; justify-content:space-between; align-items:center; gap:10px; margin-bottom:16px; flex-wrap:wrap; }
`;

export default function RootLayout({ children }) {
  return (
    <html lang="es">
      <body>
        <style>{css}</style>
        {children}
      </body>
    </html>
  );
}
