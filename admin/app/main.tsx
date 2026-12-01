import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';

function App() {
  const [state, setState] = useState<{ email?: string; error?: string }>({});
  useEffect(() => {
    fetch('/api/admin/me')
      .then(async response => response.ok ? setState({ email: (await response.json()).email }) : setState({ error: `Error ${response.status}` }))
      .catch(() => setState({ error: 'Sin conexión' }));
  }, []);
  return (
    <main style={{ fontFamily: 'sans-serif', padding: '2rem' }}>
      <h1>Panel de Ordizia Rugby</h1>
      <p>{state.email ? <>Sesión: <strong data-testid="email">{state.email}</strong></> : state.error ?? 'Cargando…'}</p>
    </main>
  );
}

createRoot(document.getElementById('root')!).render(<App />);
