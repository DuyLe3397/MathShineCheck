import { ApplicationConfig, provideZoneChangeDetection } from '@angular/core';
import { provideRouter } from '@angular/router';
import { provideHttpClient } from '@angular/common/http';
import { provideAnimations } from '@angular/platform-browser/animations';
import { initializeApp, provideFirebaseApp } from '@angular/fire/app';
import { getApp } from '@angular/fire/app';
import {
  browserLocalPersistence,
  browserSessionPersistence,
  indexedDBLocalPersistence,
  initializeAuth,
  provideAuth,
} from '@angular/fire/auth';
import { initializeFirestore, memoryLocalCache, provideFirestore } from '@angular/fire/firestore';

import { routes } from './app.routes';
import { environment } from '../environments/environment';

export const appConfig: ApplicationConfig = {
  providers: [
    provideZoneChangeDetection({ eventCoalescing: true }),
    provideRouter(routes),
    provideHttpClient(),
    provideAnimations(),
    provideFirebaseApp(() => initializeApp(environment.firebase)),
    // Như getAuth() nhưng không kèm bộ đăng nhập popup/redirect: app chỉ đăng nhập email/mật khẩu, và bộ đó
    // tải thêm khung iframe ~93KB ở mọi trang (kể cả học sinh, vốn không dùng Firebase Auth).
    provideAuth(() =>
      initializeAuth(getApp(), {
        persistence: [indexedDBLocalPersistence, browserLocalPersistence, browserSessionPersistence],
      }),
    ),
    // Mỗi tab tự tải, không dùng chung kho IndexedDB giữa các tab (ADR 0011)
    provideFirestore(() => initializeFirestore(getApp(), { localCache: memoryLocalCache() })),
  ]
};
