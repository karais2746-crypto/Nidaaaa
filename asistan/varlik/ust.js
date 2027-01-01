// Üstteki hesap bağlantısı: bu tarayıcıda oturum açıksa "Giriş yap" yerine "Hesabım" yazar.
(() => {
  'use strict';
  let acik = false;
  try {
    acik = Boolean(JSON.parse(localStorage.getItem('asistan.oturum') || 'null')?.yenileme);
  } catch { /* depo kapalı ya da bozuk: yazı olduğu gibi kalır */ }
  if (!acik) return;
  for (const y of document.querySelectorAll('[data-hesap-yazi]')) y.textContent = 'Hesabım';
})();
