const CACHE_NAME = 'bankcard-v3'; // نسخه رو بالا بردم که کش قبلی پاک بشه

const urlsToCache = [
  './',
  './index.html',
  './manifest.json',
  './app.js',
  './assets/icons/icon-192x192.png',
  './assets/icons/icon-512x512.png',
  './images/bg-main.png',
  './images/frame.png',
  './images/nfc-bg.png',
  './images/pin-bg.png',
  './images/card nfc-bg.png'
];

// نصب سرویس‌ورکر و کش کردن فایل‌ها
self.addEventListener('install', event => {
  console.log('[SW] Installing...');
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => {
        // از Promise.allSettled استفاده میکنیم که اگه یه عکس لود نشد، کل کش خراب نشه
        return Promise.allSettled(
          urlsToCache.map(url => cache.add(url).catch(err => console.warn('⚠️ Cache failed:', url, err)))
        );
      })
      .then(() => self.skipWaiting())
  );
});

// فعال‌سازی و پاک کردن کش‌های قدیمی
self.addEventListener('activate', event => {
  console.log('[SW] Activating...');
  event.waitUntil(
    caches.keys().then(keys => {
      return Promise.all(
        keys.filter(key => key !== CACHE_NAME).map(key => {
          console.log('[SW] Removing old cache:', key);
          return caches.delete(key);
        })
      );
    }).then(() => self.clients.claim())
  );
});

// مدیریت درخواست‌ها (Fetch)
self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  
  // فایل‌های فایربیس و گوگل رو کش نکن
  if (event.request.method !== 'GET') return;
  if (url.hostname.includes('firebase') || url.hostname.includes('googleapis') || url.hostname.includes('gstatic')) return;

  // استراتژی Network First برای فایل‌های اصلی (همیشه جدیدترین نسخه آنلاین رو بگیر)
  if (url.pathname.endsWith('/') || url.pathname.endsWith('.html') || url.pathname.endsWith('.js') || url.pathname.endsWith('.json')) {
    event.respondWith(
      fetch(event.request)
        .then(networkResponse => {
          // اگه آنلاین بودی، نسخه جدید رو کش کن
          if (networkResponse && networkResponse.status === 200) {
            const responseToCache = networkResponse.clone();
            caches.open(CACHE_NAME).then(cache => cache.put(event.request, responseToCache));
          }
          return networkResponse;
        })
        .catch(() => {
          // اگه آفلاین بودی، از کش بخون
          return caches.match(event.request).then(cached => cached || caches.match('./index.html'));
        })
    );
    return;
  }

  // استراتژی Cache First برای عکس‌ها و فایل‌های ثابت (سرعت بالا)
  event.respondWith(
    caches.match(event.request).then(cachedResponse => {
      if (cachedResponse) return cachedResponse;
      
      return fetch(event.request).then(networkResponse => {
        if (!networkResponse || networkResponse.status !== 200) return networkResponse;
        const responseToCache = networkResponse.clone();
        caches.open(CACHE_NAME).then(cache => {
          try { cache.put(event.request, responseToCache); } catch (err) {}
        });
        return networkResponse;
      }).catch(() => caches.match('./index.html'));
    })
  );
});
