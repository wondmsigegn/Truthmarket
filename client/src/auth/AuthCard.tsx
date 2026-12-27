import { useEffect, useState, type ReactNode } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';

// tm-auth-slide: two-panel sliding login / register card.
// The form (children) sits on one side, a blue panel with the switch button on the other.
// Switching pages slides the panel across (on phones the panel is stacked above/below the form).
export default function AuthCard({ isLogin, children }: { isLogin: boolean; children: ReactNode }) {
  const navigate = useNavigate();
  const location = useLocation();
  const slide = Boolean((location.state as { slide?: boolean } | null)?.slide);
  const [ready, setReady] = useState(!slide);

  useEffect(() => {
    if (!slide) return;
    const id = requestAnimationFrame(() => requestAnimationFrame(() => setReady(true)));
    return () => cancelAnimationFrame(id);
  }, [slide]);

  // Where the panel is drawn right now. While a slide is starting it is on the previous side.
  const panelLeft = ready ? isLogin : !isLogin;

  function switchMode() {
    const prev = (location.state as Record<string, unknown> | null) ?? {};
    navigate(isLogin ? '/register' : '/login', { state: { ...prev, slide: true } });
  }

  return (
    <main className="mx-auto w-full max-w-md px-4 py-10 md:max-w-4xl">
      <div className="relative flex flex-col overflow-hidden rounded-[30px] border border-slate-200 bg-white shadow-xl md:block md:min-h-[600px]">
        <div
          className={`${isLogin ? 'order-first' : 'order-last'} p-4 md:absolute md:inset-y-0 md:left-0 md:order-none md:w-1/2 md:transition-transform md:duration-500 md:ease-in-out motion-reduce:transition-none ${
            panelLeft ? 'md:translate-x-0' : 'md:translate-x-full'
          }`}
        >
          <div className="flex h-full flex-col items-center justify-center gap-3 rounded-3xl bg-gradient-to-br from-blue-500 to-blue-800 px-6 py-8 text-center text-white md:rounded-[80px] md:px-10">
            <h2 className="text-2xl font-extrabold tracking-tight">{isLogin ? 'Hello, Welcome!' : 'Welcome Back!'}</h2>
            <p className="text-sm text-white/85">{isLogin ? "Don't have an account?" : 'Already have an account?'}</p>
            <button
              type="button"
              onClick={switchMode}
              className="mt-1 rounded-xl border-2 border-white px-8 py-2 text-sm font-bold text-white transition hover:bg-white/15"
            >
              {isLogin ? 'Register' : 'Login'}
            </button>
          </div>
        </div>

        <div
          className={`relative z-10 p-6 transition-opacity duration-500 motion-reduce:transition-none md:flex md:w-1/2 md:flex-col md:justify-center md:p-10 ${
            isLogin ? 'md:ml-[50%]' : ''
          } ${ready ? 'opacity-100' : 'opacity-0'}`}
        >
          {children}
        </div>
      </div>
    </main>
  );
}
