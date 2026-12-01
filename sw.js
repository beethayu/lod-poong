// ===== ลดพุง: Service Worker สำหรับแจ้งเตือนให้จด =====
// ตั้งใจไม่มี fetch handler: ไม่แคชหน้าเว็บ ตัวเช็กเวอร์ชันใหม่ (checkUpdate) ทำงานเหมือนเดิม
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', e => e.waitUntil(self.clients.claim()));

// iOS บังคับ: ได้ push แล้วต้องโชว์แจ้งเตือนทุกครั้ง
self.addEventListener('push', e => {
  let d = {};
  try { d = e.data ? e.data.json() : {}; } catch (err) { d = { body: e.data ? e.data.text() : '' }; }
  e.waitUntil(self.registration.showNotification(d.title || 'ลดพุง', {
    body: d.body || 'อย่าลืมจดนะ',
    icon: 'icon.png',
    badge: 'icon.png',
    tag: d.tag || 'lp',
    data: { url: d.url || './' }
  }));
});

// แตะแจ้งเตือน → เปิดแอปตรงหน้าจด (ใช้หน้าต่างเดิมถ้าเปิดอยู่)
self.addEventListener('notificationclick', e => {
  e.notification.close();
  const url = new URL((e.notification.data && e.notification.data.url) || './', self.registration.scope).href;
  e.waitUntil((async () => {
    const list = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const c = list.find(w => w.url.startsWith(self.registration.scope));
    if (c) {
      try { await c.focus(); } catch (err) {}
      // แอปเปิดอยู่: บอกหน้าเว็บให้เปิดฟอร์มเอง (ไม่โหลดหน้าใหม่ทั้งหน้า = ไม่ค้าง) · หน้าเว็บรุ่นเก่าไม่ตอบใน 1.5 วิ → โหลดหน้าแบบเดิม
      const ok = await new Promise(res => {
        const ch = new MessageChannel(), t = setTimeout(() => res(false), 1500);
        ch.port1.onmessage = () => { clearTimeout(t); res(true); };
        try { c.postMessage({ type: 'open', url }, [ch.port2]); } catch (err) { clearTimeout(t); res(false); }
      });
      if (ok) return;
      try { await c.navigate(url); return; } catch (err) { /* ใช้หน้าต่างใหม่แทน */ }
    }
    await self.clients.openWindow(url);
  })());
});
