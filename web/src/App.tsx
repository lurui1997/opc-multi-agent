import { BrowserRouter, Route, Routes } from "react-router";
import { AgentPage } from "./pages/AgentPage";
import { Approvals } from "./pages/Approvals";
import { Floor } from "./pages/Floor";
import { Org } from "./pages/Org";
import { RunPage } from "./pages/RunPage";
import { Runs } from "./pages/Runs";
import { Settings } from "./pages/Settings";
import { Skills } from "./pages/Skills";
import { TaskPage } from "./pages/TaskPage";
import { Usage } from "./pages/Usage";
import { Work } from "./pages/Work";
import { Shell } from "./shell";
import { StoreProvider } from "./state";

const basename = import.meta.env.BASE_URL.replace(/\/$/, "");

export function App() {
  return (
    <StoreProvider>
      <BrowserRouter basename={basename}>
        <Routes>
          <Route element={<Shell />}>
            <Route index element={<Floor />} />
            <Route path="org" element={<Org />} />
            <Route path="work" element={<Work />} />
            <Route path="work/:taskId" element={<TaskPage />} />
            <Route path="runs" element={<Runs />} />
            <Route path="runs/:runId" element={<RunPage />} />
            <Route path="approvals" element={<Approvals />} />
            <Route path="skills" element={<Skills />} />
            <Route path="usage" element={<Usage />} />
            <Route path="settings" element={<Settings />} />
            <Route path="agents/:agentId" element={<AgentPage />} />
            <Route path="*" element={<p>没有这一页。</p>} />
          </Route>
        </Routes>
      </BrowserRouter>
    </StoreProvider>
  );
}
