import {
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut as firebaseSignOut,
  type User,
} from 'firebase/auth';
import { auth } from '@/lib/firebase';

const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export type AuthUser = {
  uid: string;
  email: string | null;
  displayName: string | null;
  photoURL: string | null;
};

export function toAuthUser(user: User): AuthUser {
  return {
    uid: user.uid,
    email: user.email,
    displayName: user.displayName,
    photoURL: user.photoURL,
  };
}

export function subscribeAuth(callback: (user: AuthUser | null) => void): () => void {
  return onAuthStateChanged(auth, (user) => {
    callback(user ? toAuthUser(user) : null);
  });
}

export async function signInWithGoogle(): Promise<AuthUser> {
  const result = await signInWithPopup(auth, googleProvider);
  return toAuthUser(result.user);
}

export async function signOut(): Promise<void> {
  await firebaseSignOut(auth);
}

export function formatAuthError(err: unknown): string {
  const code =
    err && typeof err === 'object' && 'code' in err ? String((err as { code: unknown }).code) : '';

  switch (code) {
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return '已取消登录';
    case 'auth/popup-blocked':
      return '浏览器拦截了登录弹窗，请允许弹窗后重试';
    case 'auth/unauthorized-domain':
      return '当前域名未加入 Firebase 授权域名（本地需含 localhost）';
    case 'auth/operation-not-allowed':
      return 'Firebase 未启用 Google 登录，请在控制台 Sign-in method 中开启';
    case 'auth/network-request-failed':
      return '网络异常，请检查能否访问 Google / Firebase';
    default:
      return code ? `登录失败（${code}）` : '登录失败，请稍后重试';
  }
}
