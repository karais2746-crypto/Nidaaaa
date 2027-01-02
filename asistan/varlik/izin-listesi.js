// İzin ve Yetkiler: depodan kurulan uygulamalara verilebilecek izin ve yetkilerin listesi.
// İki kaynaktan derlendi: yöneticinin verdiği liste (l) ve Uptodown'daki microG Services (GmsCore) sayfasında yazan 53 izin (m).
// k: kimlik (seçimde saklanan) · ad: Android'deki adı · tr: düz adı · ne: ne işe yarar · yol: nasıl verilir
//   pm        ADB ile "pm grant"              appops  ADB ile "appops set … allow"      doze  ADB ile pil tasarrufu dışına alma
//   servis    ADB ile hizmeti açma            kendi   uygulama istiyorsa Android kurulumda kendiliğinden verir
//   yok       hiçbir araçla verilmez (Android yalnız sistem uygulamalarına verir)       tanimsiz  standart Android'de böyle bir izin yok
//   uygulama  uygulamanın kendi tanımladığı izin; kurulunca kendiliğinden gelir         bekliyor  ne yaptığı doğrulanmadı, uygulanmaz
// dikkat: uygulamaya geniş yetki verir · surum: bu Android sürümünden önce böyle bir izin yoktur
// Koruma düzeyleri Android'in kendi bildiriminden (android.jar) denetlendi; arabanın hız izni arabanın kendi dökümünden.
export const GRUPLAR = [
  { k: 'ozel', ad: 'Özel erişimler', ne: 'Android’in ayrı ayrı sorduğu büyük yetkiler.' },
  { k: 'calisma', ad: 'Uygulamanın soracağı izinler', ne: 'Uygulama açılınca “İzin ver” diye sorulanlar. Burada açık olanlar sorulmadan verilir.' },
  { k: 'sistem', ad: 'Sistem düzeyi izinler', ne: 'Normalde ekrandan verilemeyen, yalnız ADB ile verilen izinler.' },
  { k: 'servis', ad: 'Hizmetler ve sistem ayarları', ne: 'Uygulamanın arka planda çalışan hizmetleri ve arabanın genel ayarları.' },
  { k: 'kendi', ad: 'Kendiliğinden verilenler', ne: 'Uygulama istiyorsa Android kurulurken verir. Ayrıca bir şey yapmak gerekmez.', bilgi: true },
  { k: 'uygulama', ad: 'Uygulamanın kendi izinleri', ne: 'Uygulamanın kendi tanımladığı izinler. Uygulama kurulunca kendiliğinden gelir; verilecek bir şey yoktur.', bilgi: true },
  { k: 'verilemez', ad: 'Verilemeyenler', ne: 'Android bunları yalnız sistem uygulamalarına verir ya da arabada karşılığı yoktur. ADB ile de verilmez.', bilgi: true },
  { k: 'tanimsiz', ad: 'Android’de olmayanlar', ne: 'Standart Android’de bu adla verilecek bir izin yok.', bilgi: true },
];
const AP = 'android.permission.';
const i = (grup, k, ad, tr, ne, yol, ek = {}) => ({ grup, k, ad, tr, ne, yol, dikkat: !!ek.dikkat, surum: ek.surum || 0, liste: !!ek.l, microg: !!ek.m });
const L = { l: 1 };
const M = { m: 1 };
const LM = { l: 1, m: 1 };
const SISTEM = 'Yalnız sistem uygulamalarına verilir.';
const ESKI = 'Eski bir izin: Android 6’dan beri bir işlevi yok.';
export const IZINLER = [
  i('ozel', 'doze', 'Doze whitelist', 'Pil tasarrufu dışında tut', 'Uygulama arka planda uyutulmaz, kapatılmaz.', 'doze', L),
  i('ozel', 'SYSTEM_ALERT_WINDOW', AP + 'SYSTEM_ALERT_WINDOW', 'Diğer uygulamaların üstünde gösterme', 'Başka uygulamaların üstüne pencere açar.', 'appops', LM),
  i('ozel', 'GET_USAGE_STATS', 'GET_USAGE_STATS', 'Kullanım erişimi', 'Hangi uygulamanın açık olduğunu ve ne kadar kullanıldığını görür.', 'appops', L),
  i('ozel', 'REQUEST_INSTALL_PACKAGES', AP + 'REQUEST_INSTALL_PACKAGES', 'Uygulama kurma', 'Başka uygulamaların kurulumunu başlatabilir.', 'appops', { l: 1, dikkat: 1 }),
  i('ozel', 'MANAGE_EXTERNAL_STORAGE', AP + 'MANAGE_EXTERNAL_STORAGE', 'Tüm dosyalara erişim', 'Ortak depolamadaki bütün dosyaları okur ve değiştirir.', 'appops', { l: 1, dikkat: 1 }),
  i('ozel', 'WRITE_SETTINGS', AP + 'WRITE_SETTINGS', 'Sistem ayarlarını değiştirme', 'Parlaklık, ses gibi ayarları değiştirir. Yalnız appops ile verilir; pm ile verilemez.', 'appops', L),
  i('ozel', 'MOCK_LOCATION', 'android:mock_location', 'Sahte konum', 'Arabaya gerçek olmayan bir konum bildirebilir.', 'appops', { l: 1, dikkat: 1 }),

  i('calisma', 'ACCESS_FINE_LOCATION', AP + 'ACCESS_FINE_LOCATION', 'Tam konum', 'GPS ile tam yerini görür.', 'pm', LM),
  i('calisma', 'ACCESS_COARSE_LOCATION', AP + 'ACCESS_COARSE_LOCATION', 'Yaklaşık konum', 'Yaklaşık yerini görür.', 'pm', LM),
  i('calisma', 'ACCESS_BACKGROUND_LOCATION', AP + 'ACCESS_BACKGROUND_LOCATION', 'Arka planda konum', 'Uygulama ekranda değilken de konumu görür.', 'pm', LM),
  i('calisma', 'RECORD_AUDIO', AP + 'RECORD_AUDIO', 'Mikrofon', 'Mikrofondan ses alır.', 'pm', L),
  i('calisma', 'CAMERA', AP + 'CAMERA', 'Kamera', 'Fotoğraf ve video çeker.', 'pm', LM),
  i('calisma', 'READ_PHONE_STATE', AP + 'READ_PHONE_STATE', 'Telefon durumu', 'Arama olup olmadığını ve hat bilgisini görür.', 'pm', LM),
  i('calisma', 'READ_CONTACTS', AP + 'READ_CONTACTS', 'Rehber', 'Kayıtlı kişileri okur.', 'pm', LM),
  i('calisma', 'GET_ACCOUNTS', AP + 'GET_ACCOUNTS', 'Cihazdaki hesaplar', 'Cihaza eklenmiş hesapların listesini görür.', 'pm', M),
  i('calisma', 'READ_CALL_LOG', AP + 'READ_CALL_LOG', 'Arama kayıtları', 'Gelen ve giden aramaların listesini okur.', 'pm', L),
  i('calisma', 'CALL_PHONE', AP + 'CALL_PHONE', 'Arama yapma', 'Sormadan arama başlatabilir.', 'pm', L),
  i('calisma', 'ANSWER_PHONE_CALLS', AP + 'ANSWER_PHONE_CALLS', 'Aramayı yanıtlama', 'Gelen aramayı açar ya da kapatır.', 'pm', L),
  i('calisma', 'RECEIVE_SMS', AP + 'RECEIVE_SMS', 'SMS alma', 'Gelen SMS’leri alır ve okur; doğrulama kodları da buna dahildir.', 'pm', { m: 1, dikkat: 1 }),
  i('calisma', 'WRITE_EXTERNAL_STORAGE', AP + 'WRITE_EXTERNAL_STORAGE', 'Dosyalara yazma', 'Ortak depolamaya dosya yazar.', 'pm', LM),
  i('calisma', 'READ_EXTERNAL_STORAGE', AP + 'READ_EXTERNAL_STORAGE', 'Dosyaları okuma', 'Ortak depolamadaki dosyaları okur.', 'pm', LM),
  i('calisma', 'BODY_SENSORS', AP + 'BODY_SENSORS', 'Vücut sensörleri', 'Nabız gibi sensör verilerini okur. Arabada genelde böyle bir sensör yoktur.', 'pm', M),
  i('calisma', 'CAR_SPEED', 'android.car.permission.CAR_SPEED', 'Arabanın hızı', 'Arabanın hız bilgisini okur.', 'pm', L),
  i('calisma', 'BLUETOOTH_CONNECT', AP + 'BLUETOOTH_CONNECT', 'Bluetooth cihazlarına bağlanma', 'Eşleşmiş Bluetooth cihazlarına bağlanır. Android 12’den eski arabada bu izne gerek yoktur.', 'pm', { l: 1, m: 1, surum: 12 }),
  i('calisma', 'BLUETOOTH_SCAN', AP + 'BLUETOOTH_SCAN', 'Bluetooth cihazlarını arama', 'Yakındaki Bluetooth cihazlarını bulur ve eşleşir. Android 12’den eski arabada bu izne gerek yoktur.', 'pm', { m: 1, surum: 12 }),
  i('calisma', 'BLUETOOTH_ADVERTISE', AP + 'BLUETOOTH_ADVERTISE', 'Bluetooth yayını', 'Yakındaki cihazlara Bluetooth ile kendini duyurur. Android 12’den eski arabada bu izne gerek yoktur.', 'pm', { m: 1, surum: 12 }),
  i('calisma', 'POST_NOTIFICATIONS', AP + 'POST_NOTIFICATIONS', 'Bildirim gösterme', 'Bildirim gösterir. Android 13’ten eski arabada bildirimler izinsiz çalışır.', 'pm', { m: 1, surum: 13 }),

  i('sistem', 'WRITE_SECURE_SETTINGS', AP + 'WRITE_SECURE_SETTINGS', 'Güvenli ayarları yazma', 'Android’in korunan ayarlarını değiştirir.', 'pm', { l: 1, dikkat: 1 }),
  i('sistem', 'READ_LOGS', AP + 'READ_LOGS', 'Sistem günlükleri', 'Bütün uygulamaların yazdığı günlükleri okur.', 'pm', { l: 1, dikkat: 1 }),
  i('sistem', 'PACKAGE_USAGE_STATS', AP + 'PACKAGE_USAGE_STATS', 'Kullanım istatistikleri', 'Uygulamaların kullanım kayıtlarını okur.', 'pm', L),
  i('sistem', 'INTERACT_ACROSS_USERS', AP + 'INTERACT_ACROSS_USERS', 'Kullanıcılar arası işlem', 'Cihazdaki başka kullanıcı hesapları adına işlem yapar.', 'pm', { m: 1, dikkat: 1 }),

  i('servis', 'BILDIRIM', 'NotificationListenerService', 'Bildirim erişimi', 'Gelen bütün bildirimleri okur (mesajlar, çalan şarkı).', 'servis', { l: 1, dikkat: 1 }),
  i('servis', 'ERISILEBILIRLIK', 'Accessibility Service', 'Erişilebilirlik hizmeti', 'Ekrandakileri okur, senin yerine düğmelere basar.', 'servis', { l: 1, dikkat: 1 }),
  i('servis', 'OVERLAY_SISTEM', 'Global overlay_show_system_window', 'Sistem pencerelerinin üstünde gösterme', 'Arabanın genel bir ayarı. Ne yaptığı arabada doğrulanmadı; doğrulanana kadar uygulanmaz.', 'bekliyor', L),

  i('kendi', 'INTERNET', AP + 'INTERNET', 'İnternet', 'İnternete bağlanır.', 'kendi', LM),
  i('kendi', 'ACCESS_WIFI_STATE', AP + 'ACCESS_WIFI_STATE', 'Wi-Fi durumu', 'Wi-Fi açık mı, hangi ağa bağlı, görür.', 'kendi', LM),
  i('kendi', 'CHANGE_WIFI_STATE', AP + 'CHANGE_WIFI_STATE', 'Wi-Fi’yi değiştirme', 'Wi-Fi’yi açıp kapatır, ağa bağlanır.', 'kendi', L),
  i('kendi', 'ACCESS_NETWORK_STATE', AP + 'ACCESS_NETWORK_STATE', 'Ağ durumu', 'İnternet var mı, görür.', 'kendi', LM),
  i('kendi', 'CHANGE_NETWORK_STATE', AP + 'CHANGE_NETWORK_STATE', 'Ağı değiştirme', 'Bağlantı ayarını değiştirir.', 'kendi', L),
  i('kendi', 'QUERY_ALL_PACKAGES', AP + 'QUERY_ALL_PACKAGES', 'Kurulu uygulamaları görme', 'Arabada hangi uygulamaların kurulu olduğunu görür.', 'kendi', L),
  i('kendi', 'FOREGROUND_SERVICE', AP + 'FOREGROUND_SERVICE', 'Ön planda hizmet', 'Bildirim göstererek arka planda çalışır.', 'kendi', LM),
  i('kendi', 'RECEIVE_BOOT_COMPLETED', AP + 'RECEIVE_BOOT_COMPLETED', 'Açılışta başlama', 'Araba açılınca kendiliğinden başlar.', 'kendi', LM),
  i('kendi', 'BLUETOOTH', AP + 'BLUETOOTH', 'Bluetooth', 'Eşleşmiş Bluetooth cihazlarına bağlanır.', 'kendi', M),
  i('kendi', 'BLUETOOTH_ADMIN', AP + 'BLUETOOTH_ADMIN', 'Bluetooth ayarları', 'Bluetooth cihazlarını arar ve eşleşir.', 'kendi', M),
  i('kendi', 'NFC', AP + 'NFC', 'NFC', 'NFC kartları ve etiketleriyle haberleşir.', 'kendi', M),
  i('kendi', 'READ_SYNC_SETTINGS', AP + 'READ_SYNC_SETTINGS', 'Eşitleme ayarlarını okuma', 'Hesap eşitlemesi açık mı, görür.', 'kendi', M),
  i('kendi', 'READ_SYNC_STATS', AP + 'READ_SYNC_STATS', 'Eşitleme kayıtlarını okuma', 'Eşitlemenin ne zaman ve ne kadar yapıldığını görür.', 'kendi', M),
  i('kendi', 'WRITE_SYNC_SETTINGS', AP + 'WRITE_SYNC_SETTINGS', 'Eşitlemeyi açıp kapatma', 'Hesap eşitlemesini açar ya da kapatır.', 'kendi', M),
  i('kendi', 'REQUEST_IGNORE_BATTERY_OPTIMIZATIONS', AP + 'REQUEST_IGNORE_BATTERY_OPTIMIZATIONS', 'Pil tasarrufu dışına alınmayı isteme', 'Uygulamanın bunu sormasına izin verir. Asıl muafiyeti “Pil tasarrufu dışında tut” verir.', 'kendi', M),
  i('kendi', 'USE_BIOMETRIC', AP + 'USE_BIOMETRIC', 'Biyometrik doğrulama', 'Parmak izi ya da yüzle doğrulama ister.', 'kendi', M),
  i('kendi', 'USE_FINGERPRINT', AP + 'USE_FINGERPRINT', 'Parmak izi', 'Parmak izi okuyucuyu kullanır.', 'kendi', M),
  i('kendi', 'WAKE_LOCK', AP + 'WAKE_LOCK', 'Uyanık tutma', 'İş yaparken cihazın uyumasını engeller.', 'kendi', M),
  i('kendi', 'AUTHENTICATE_ACCOUNTS', AP + 'AUTHENTICATE_ACCOUNTS', 'Hesap doğrulama', ESKI, 'kendi', M),
  i('kendi', 'MANAGE_ACCOUNTS', AP + 'MANAGE_ACCOUNTS', 'Hesap ekleme ve silme', ESKI, 'kendi', M),
  i('kendi', 'USE_CREDENTIALS', AP + 'USE_CREDENTIALS', 'Hesap bilgilerini kullanma', ESKI, 'kendi', M),

  i('uygulama', 'c2dm.RECEIVE', 'app.revanced.android.c2dm.permission.receive', 'Anlık bildirim alma', 'Sunucudan gelen anlık bildirimleri alır.', 'uygulama', M),
  i('uygulama', 'c2dm.SEND', 'app.revanced.android.c2dm.permission.send', 'Anlık bildirim gönderme', 'Anlık bildirim hizmetine ileti gönderir.', 'uygulama', M),
  i('uygulama', 'auth.phone.SEND', 'app.revanced.android.gms.auth.api.phone.permission.send', 'SMS doğrulama yayını', 'SMS ile gelen doğrulama kodunun bu hizmetten geldiğini gösterir.', 'uygulama', M),
  i('uygulama', 'GOOGLE_ACCOUNT_CHANGE', 'app.revanced.android.gms.auth.permission.google_account_change', 'Hesap değişikliği yayını', 'Google hesabı değişince haber verir.', 'uygulama', M),
  i('uygulama', 'DYNAMIC_RECEIVER', 'app.revanced.android.gms.dynamic_receiver_not_exported_permission', 'İç yayın koruması', 'Uygulamanın kendi iç haberleşmesini başka uygulamalardan korur.', 'uygulama', M),
  i('uygulama', 'locationsharing.STATUS_UPDATE', 'app.revanced.android.gms.locationsharingreporter.periodic.status_update', 'Konum paylaşımı durumu', 'Konum paylaşımının durum yayınlarını alır.', 'uygulama', M),
  i('uygulama', 'EXPOSURE_CALLBACK', 'app.revanced.android.gms.nearby.exposurenotification.exposure_callback', 'Temas bildirimi', 'Temas bildirimi hizmetinden geri bildirim alır.', 'uygulama', M),
  i('uygulama', 'AD_ID', 'app.revanced.android.gms.permission.ad_id', 'Reklam kimliği', 'Reklam kimliğini okur.', 'uygulama', M),
  i('uygulama', 'GTALK_SERVICE', 'app.revanced.android.gtalkservice.permission.gtalk_service', 'Mesajlaşma hizmeti', 'Google’ın eski mesajlaşma hizmetine bağlanır.', 'uygulama', M),
  i('uygulama', 'microg.STATUS_BROADCAST', 'app.revanced.org.microg.gms.status_broadcast', 'microG durum yayını', 'microG’nin durum bilgisini alır.', 'uygulama', M),

  i('verilemez', 'INTERACT_ACROSS_USERS_FULL', AP + 'INTERACT_ACROSS_USERS_FULL', 'Kullanıcılar arası tam yetki', SISTEM, 'yok', L),
  i('verilemez', 'DELETE_PACKAGES', AP + 'DELETE_PACKAGES', 'Uygulama silme', SISTEM, 'yok', L),
  i('verilemez', 'MEDIA_CONTENT_CONTROL', AP + 'MEDIA_CONTENT_CONTROL', 'Çalan medyayı denetleme', SISTEM, 'yok', L),
  i('verilemez', 'BIND_ACCESSIBILITY_SERVICE', AP + 'BIND_ACCESSIBILITY_SERVICE', 'Erişilebilirlik bağlama izni', 'Uygulamaya verilen bir izin değildir. “Erişilebilirlik hizmeti” açılınca Android kendisi kullanır.', 'yok', L),
  i('verilemez', 'CHANGE_DEVICE_IDLE_TEMP_WHITELIST', AP + 'CHANGE_DEVICE_IDLE_TEMP_WHITELIST', 'Geçici pil muafiyeti verme', 'Başka bir uygulamayı kısa süreliğine pil tasarrufu dışına alır. ' + SISTEM, 'yok', M),
  i('verilemez', 'MANAGE_USB', AP + 'MANAGE_USB', 'USB cihazlarını yönetme', 'USB izinlerini ve tercihlerini yönetir. ' + SISTEM, 'yok', M),
  i('verilemez', 'START_ACTIVITIES_FROM_BACKGROUND', AP + 'START_ACTIVITIES_FROM_BACKGROUND', 'Arka plandan ekran açma', 'Uygulama ekranda değilken pencere açar. ' + SISTEM, 'yok', M),
  i('verilemez', 'UPDATE_APP_OPS_STATS', AP + 'UPDATE_APP_OPS_STATS', 'İzin kullanım kayıtlarını değiştirme', SISTEM, 'yok', M),
  i('verilemez', 'UPDATE_DEVICE_STATS', AP + 'UPDATE_DEVICE_STATS', 'Pil istatistiklerini değiştirme', SISTEM, 'yok', M),
  i('verilemez', 'WATCH_APPOPS', AP + 'WATCH_APPOPS', 'İzin kullanımını izleme', 'Hangi uygulamanın hangi izni kullandığını izler. ' + SISTEM, 'yok', M),
  i('verilemez', 'INTERACT_ACROSS_PROFILES', AP + 'INTERACT_ACROSS_PROFILES', 'İş ve kişisel profil arası işlem', 'İş profili olan telefonlar içindir. Arabada iş profili olmadığından verilecek bir şey yok.', 'yok', M),

  i('tanimsiz', 'READ_SECURE_SETTINGS', 'READ_SECURE_SETTINGS', 'Güvenli ayarları okuma', 'Android’de bu adla bir izin yok; ayarları okumak için izin gerekmez.', 'tanimsiz', L),
  i('tanimsiz', 'READ_SETTINGS', 'READ_SETTINGS', 'Ayarları okuma', 'Android’de bu adla bir izin yok; ayarları okumak için izin gerekmez.', 'tanimsiz', L),
  i('tanimsiz', 'FAKE_PACKAGE_SIGNATURE', AP + 'FAKE_PACKAGE_SIGNATURE', 'İmza taklidi', 'Standart Android’de yoktur; yalnız imza taklidini destekleyen özel Android sürümlerinde bulunur.', 'tanimsiz', M),
];
export const YOL_ADI = { pm: 'pm', appops: 'appops', doze: 'pil listesi', servis: 'hizmet', bekliyor: 'doğrulanmadı', kendi: 'kendiliğinden', uygulama: 'uygulamanın kendisi', yok: 'verilemez', tanimsiz: 'Android’de yok' };
/** Seçilebilenler: ADB ile gerçekten verilebilenler. */
export const secilebilir = (x) => ['pm', 'appops', 'doze', 'servis'].includes(x.yol);
export const VARSAYILAN = IZINLER.filter(secilebilir).map((x) => x.k);
