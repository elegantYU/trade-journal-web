import { Route, Routes } from 'react-router-dom';
import { Layout } from '@/components/Layout';
import { DailyReviewPage } from '@/pages/DailyReviewPage';
import { HomePage } from '@/pages/HomePage';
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
        <Route path="review" element={<DailyReviewPage />} />
      </Route>
    </Routes>
  );
}
