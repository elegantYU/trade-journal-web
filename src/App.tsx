import { Route, Routes } from 'react-router-dom';
import { Layout } from '@/components/Layout';
import { HomePage } from '@/pages/HomePage';
import { ReviewEditPage } from '@/pages/ReviewEditPage';
import { ReviewListPage } from '@/pages/ReviewListPage';
import { LeaderboardPage } from '@/pages/LeaderboardPage';
import { StatsPage } from '@/pages/StatsPage';
import { TradeDetailPage } from '@/pages/TradeDetailPage';
import { TradeFormPage } from '@/pages/TradeFormPage';
import { TradesPage } from '@/pages/TradesPage';

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<HomePage />} />
        <Route path="trades" element={<TradesPage />} />
        <Route path="trades/new" element={<TradeFormPage />} />
        <Route path="trades/:id" element={<TradeDetailPage />} />
        <Route path="trades/:id/edit" element={<TradeFormPage />} />
        <Route path="review" element={<ReviewListPage />} />
        <Route path="review/:date" element={<ReviewEditPage />} />
        <Route path="stats" element={<StatsPage />} />
        <Route path="leaderboard" element={<LeaderboardPage />} />
      </Route>
    </Routes>
  );
}
