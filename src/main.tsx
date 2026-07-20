import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { registerSW } from 'virtual:pwa-register';
import App from './App';
import { initAnalytics } from './lib/firebase';
import { devWipeAll, initSyncEngine } from '@/services/sync/engine';
import './index.css';

registerSW({ immediate: true });
void initAnalytics();
initSyncEngine();

// 开发者后门：控制台执行 __wipeAll() 可清空当前用户「本地 + 云端」全部数据
(window as unknown as { __wipeAll: () => Promise<void> }).__wipeAll = devWipeAll;

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </StrictMode>,
);
