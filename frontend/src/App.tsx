import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import CampaignsPage from './pages/CampaignsPage';
import CreateCampaignPage from './pages/CreateCampaignPage';
import CampaignDetailsPage from './pages/CampaignDetailsPage';

function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<Navigate to="/campaigns" replace />} />
        <Route path="/campaigns" element={<CampaignsPage />} />
        <Route path="/create-campaign" element={<CreateCampaignPage />} />
        <Route path="/campaign/:id" element={<CampaignDetailsPage />} />
      </Routes>
    </BrowserRouter>
  );
}

export default App;

