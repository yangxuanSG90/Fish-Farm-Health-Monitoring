import { Routes, Route, Navigate } from "react-router-dom";
import { AppShell } from "./components/layout/AppShell";
import Overview from "./pages/Overview";
import StagePage from "./pages/StagePage";
import PodDrilldown from "./pages/PodDrilldown";
import Admin from "./pages/Admin";
import DataAnalysis from "./pages/DataAnalysis";
import PodView3D from "./pages/PodView3D";
import Productivity from "./pages/Productivity";

export default function App() {
  return (
    <AppShell>
      <Routes>
        <Route path="/" element={<Overview />} />
        <Route path="/stage/:stage" element={<StagePage />} />
        <Route path="/pod/:pod_id" element={<PodDrilldown />} />
        <Route path="/admin" element={<Admin />} />
        <Route path="/analyze" element={<DataAnalysis />} />
        <Route path="/analyze/:pod_id" element={<DataAnalysis />} />
        <Route path="/viz" element={<PodView3D />} />
        <Route path="/viz/:pod_id" element={<PodView3D />} />
        <Route path="/productivity" element={<Productivity />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </AppShell>
  );
}
