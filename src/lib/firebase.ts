import { initializeApp, type FirebaseApp } from 'firebase/app';
import { getAnalytics, isSupported, type Analytics } from 'firebase/analytics';
import { getAuth } from 'firebase/auth';
import { initializeFirestore } from 'firebase/firestore';
import { getStorage } from 'firebase/storage';

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
  measurementId: import.meta.env.VITE_FIREBASE_MEASUREMENT_ID,
};

function assertConfig(): void {
  const required = [
    'VITE_FIREBASE_API_KEY',
    'VITE_FIREBASE_AUTH_DOMAIN',
    'VITE_FIREBASE_PROJECT_ID',
    'VITE_FIREBASE_STORAGE_BUCKET',
    'VITE_FIREBASE_APP_ID',
  ] as const;

  const missing = required.filter((key) => !import.meta.env[key]);
  if (missing.length > 0) {
    throw new Error(`缺少 Firebase 环境变量: ${missing.join(', ')}。请复制 .env.example 为 .env 并填入控制台配置。`);
  }
}

assertConfig();

export const app: FirebaseApp = initializeApp(firebaseConfig);
export const auth = getAuth(app);
// ignoreUndefinedProperties：递归忽略 undefined 字段，避免嵌套在 operations 等数组/对象里的
// undefined 值触发 Firestore "Unsupported field value: undefined" 报错导致整队列阻塞。
export const dbCloud = initializeFirestore(app, { ignoreUndefinedProperties: true });
export const storage = getStorage(app);

/**
 * 截图云同步开关。Firebase Storage 需 Blaze（付费）方案，免费版（Spark）不可用。
 * 默认关闭：截图仅存本机 IndexedDB，文字数据（交易/复盘/赛季）仍走 Firestore 正常同步。
 * 升级 Blaze 并配好 Storage 规则/CORS 后，设 VITE_CLOUD_IMAGE_SYNC=on 即可开启。
 */
export const CLOUD_IMAGE_SYNC_ENABLED = import.meta.env.VITE_CLOUD_IMAGE_SYNC === 'on';

let analyticsPromise: Promise<Analytics | null> | null = null;

/** Analytics 仅在浏览器且支持时初始化；本地开发可忽略 */
export function initAnalytics(): Promise<Analytics | null> {
  if (!analyticsPromise) {
    analyticsPromise = (async () => {
      if (!firebaseConfig.measurementId) return null;
      if (!(await isSupported())) return null;
      return getAnalytics(app);
    })();
  }
  return analyticsPromise;
}
