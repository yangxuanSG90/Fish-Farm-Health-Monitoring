import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router-dom";
import { STAGES, STAGE_LABEL } from "../../lib/types";
import { OverviewIcon, StageIcon } from "./StageIcons";

export function AppShell({ children }: { children: React.ReactNode }) {
  const [now, setNow] = useState(new Date());
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 1000);
    return () => clearInterval(t);
  }, []);

  return (
    <div className="app-shell">
      <header className="chrome-band">
        <div className="chrome-left">
          <Link to="/" className="wordmark">
            <span className="wordmark-dot" />
            FISH OPS
          </Link>
          <span className="site-subtitle">Pulau Ubin — Multi-Site Aquaculture</span>
        </div>
        <div className="chrome-center">
          <StageNav />
        </div>
        <div className="chrome-right">
          <Link to="/analyze" className="theme-toggle" title="Data Analysis">Analyze</Link>
          <Link to="/viz" className="theme-toggle" title="3D Pod Visualization">3D Viz</Link>
          <Link to="/productivity" className="theme-toggle" title="Batch Productivity &amp; ROI">Productivity</Link>
          <Link to="/admin" className="theme-toggle" title="Admin · Demo controls">Admin</Link>
          <ThemeToggle />
          <div className="clock">
            <div>{now.toLocaleTimeString("en-SG", { hour12: false })}</div>
            <div className="clock-date">
              {now.toLocaleDateString("en-SG", { weekday: "short", day: "numeric", month: "short" })}
            </div>
          </div>
        </div>
      </header>
      <main className="app-shell-main">{children}</main>
      <footer className="app-shell-footer">
        <div className="app-shell-footer-left">
          <span><span className="live-dot" /> <span className="live-label">Live</span></span>
          <span>v0.1.0 demo</span>
        </div>
      </footer>
    </div>
  );
}

function StageNav() {
  const loc = useLocation();
  const path = loc.pathname;
  const isOverview = path === "/";
  return (
    <nav className="stage-nav" aria-label="Stage navigation">
      <Link to="/" className={`stage-nav-btn ${isOverview ? "active" : ""}`}>
        <OverviewIcon />
        <span>Overview</span>
      </Link>
      {STAGES.map(s => (
        <Link
          key={s}
          to={`/stage/${s}`}
          className={`stage-nav-btn ${path.startsWith(`/stage/${s}`) ? "active" : ""}`}
        >
          <StageIcon stage={s} />
          <span>{STAGE_LABEL[s]}</span>
        </Link>
      ))}
    </nav>
  );
}

function ThemeToggle() {
  const [dark, setDark] = useState(() => document.documentElement.dataset.theme !== "light");
  useEffect(() => {
    document.documentElement.dataset.theme = dark ? "dark" : "light";
  }, [dark]);
  return (
    <button className="theme-toggle" onClick={() => setDark(d => !d)} aria-label="Toggle theme">
      {dark ? "Dark" : "Light"}
    </button>
  );
}
