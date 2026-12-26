import type { ReactNode } from "react";
import logoClient from "../../assets/LogoClient.png";

interface AuthLayoutProps {
  children: ReactNode;
}

/**
 * Shared split-pane shell matching the reference `login.fxml` / `login.css`.
 * Pure presentational layout — no auth or business logic.
 */
export function AuthLayout({ children }: AuthLayoutProps) {
  return (
    <main className="min-h-screen w-full bg-white grid grid-cols-1 lg:grid-cols-2 overflow-hidden">
      {/* Left pane: branding, soft radial bubbles, and form slot */}
      <section className="relative flex flex-col justify-between px-8 py-6 sm:px-12 lg:px-14 min-h-screen lg:min-h-0 overflow-hidden bg-white">
        {/* Decorative radial pink bubbles from login.fxml */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-10 -left-8 h-[100px] w-[100px] rounded-full bg-[radial-gradient(circle,#fdd3dd_0%,#f3a0ad00_100%)]"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-[52%] left-[12%] h-[186px] w-[186px] rounded-full bg-[radial-gradient(circle,#fdd3dd_0%,#f3a0ad00_100%)]"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-[12%] right-[8%] h-[100px] w-[100px] rounded-full bg-[radial-gradient(circle,#fdd3dd_0%,#f3a0ad00_100%)]"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute bottom-[14%] right-[6%] h-[100px] w-[100px] rounded-full bg-[radial-gradient(circle,#fdd3dd_0%,#f3a0ad00_100%)]"
        />

        {/* Brand header */}
        <div className="relative z-10 flex items-center gap-3">
          <img
            src={logoClient}
            alt="Dainty Suds logo"
            className="h-[76px] w-[70px] object-contain"
          />
          <span className="text-[19px] font-bold tracking-tight text-[#16243b]">
            DaintySuds
          </span>
        </div>

        {/* Form slot */}
        <div className="relative z-10 w-full max-w-[380px] mx-auto my-8">
          {children}
        </div>

        {/* Footer */}
        <footer className="relative z-10 text-center text-[10px] text-black/60">
          © 2026 Dainty Suds. All rights reserved.
        </footer>
      </section>

      {/* Right pane: rounded rose-pink gradient hero card from login.fxml / login.css */}
      <aside className="group relative hidden lg:flex items-center justify-center rounded-l-[28px] border-y border-l border-[#e5e7eb] shadow-[0_2px_15px_rgba(0,0,0,0.10)] overflow-hidden transition-shadow duration-300 hover:shadow-[0_4px_20px_rgba(0,0,0,0.12)]">
        {/* Base gradient */}
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-[linear-gradient(to_left,#e499a5,#ffcece)]"
        />
        {/* Hover gradient cross-fade */}
        <div
          aria-hidden="true"
          className="absolute inset-0 bg-[linear-gradient(to_right,#e499a5,#ffcece)] opacity-0 transition-opacity duration-500 group-hover:opacity-100"
        />

        {/* Decorative circles */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-[6%] right-[5%] h-[246px] w-[246px] rounded-full bg-white/[0.06]"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute bottom-[6%] right-[4%] h-[224px] w-[224px] rounded-full bg-[radial-gradient(circle,#fdd3dd_0%,#f3a0ad00_100%)] transition-transform duration-300 group-hover:scale-[1.02]"
        />

        {/* Hero copy */}
        <div className="relative z-10 max-w-[476px] px-8 text-center">
          <h2 className="m-0 text-[64px] xl:text-[70px] font-bold leading-[1.02] tracking-tight text-[#16243b]">
            Let&apos;s Get
            <br />
            Started!
          </h2>

          <div className="mt-6">
            <p className="m-0 text-[21px] font-bold text-[#16243b]">
              Dainty Suds
            </p>
            <p className="m-0 mt-0.5 text-[16px] font-bold text-black/[0.38]">
              Laundry Management System
            </p>
          </div>

          <div className="mt-10">
            <p className="m-0 text-[17px] font-bold text-[#16243b]">Welcome,</p>
            <p className="m-0 mt-2 text-[16px] leading-relaxed text-[#16243b]/90">
              Handle laundry sales, inventory, and customer orders with ease. By
              empowering your business to run smoother and grow faster.
            </p>
          </div>
        </div>
      </aside>
    </main>
  );
}
