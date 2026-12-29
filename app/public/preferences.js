// Shared by the boot screen, the application and the standalone privacy page.
(function (w, root) {
  var languageKey = 'room.portfolio.lang', themeKey = 'room.portfolio.theme';
  function read(key, unavailable) {
    try { return w.localStorage.getItem(key); } catch (_) { return unavailable || null; }
  }
  function write(key, value) {
    try {
      if (value === null) w.localStorage.removeItem(key);
      else w.localStorage.setItem(key, value);
      return true;
    } catch (_) { return false; }
  }
  var dark = w.matchMedia && w.matchMedia('(prefers-color-scheme: dark)');
  var language = read(languageKey), theme = read(themeKey);
  var listeners = [];
  function refresh() {
    var lang = language === 'ko' || language === 'en' ? language : (/^ko\b/i.test(navigator.language) ? 'ko' : 'en');
    var mode = theme === 'dark' || theme === 'light' ? theme : (dark && dark.matches ? 'dark' : 'light');
    root.lang = lang;
    root.setAttribute('data-theme', mode);
    listeners.slice().forEach(function (fn) { fn(); });
  }
  w.roomPreferences = {
    read: read, write: write,
    setLanguage: function (v) { language = v; write(languageKey, v); refresh(); },
    setTheme: function (v) { theme = v; write(themeKey, v); refresh(); },
    subscribe: function (fn) {
      listeners.push(fn);
      return function () { listeners = listeners.filter(function (f) { return f !== fn; }); };
    }
  };
  if (dark && dark.addEventListener) dark.addEventListener('change', refresh);
  w.addEventListener('languagechange', refresh);
  w.addEventListener('storage', function (e) {
    if (e.key !== null && e.key !== languageKey && e.key !== themeKey) return;
    language = read(languageKey);
    theme = read(themeKey);
    refresh();
  });
  refresh();
})(window, document.documentElement);
