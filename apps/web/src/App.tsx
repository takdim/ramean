import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { LandingPage } from './pages/LandingPage';
import { HostPage } from './pages/HostPage';
import { JoinPage } from './pages/JoinPage';
import { GamesPage } from './pages/GamesPage';
import { CaraMainPage } from './pages/CaraMainPage';
import { FaqPage } from './pages/FaqPage';
import { PrivasiPage } from './pages/PrivasiPage';
import { NotFoundPage } from './pages/NotFoundPage';
import { MabarPage } from './pages/MabarPage';

export function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/games" element={<GamesPage />} />
        <Route path="/cara-main" element={<CaraMainPage />} />
        <Route path="/faq" element={<FaqPage />} />
        <Route path="/privasi" element={<PrivasiPage />} />
        <Route path="/host/:code" element={<HostPage />} />
        <Route path="/join" element={<JoinPage />} />
        <Route path="/join/:code" element={<JoinPage />} />
        <Route path="/mabar" element={<MabarPage />} />
        <Route path="/mabar/:code" element={<MabarPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </BrowserRouter>
  );
}
