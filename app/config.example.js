/* Both guestbook values are public; the Turnstile secret key never goes here.
   With them empty, drawings stay in this browser only and no portfolio cards are read (unless the build has WORKS_JSON). */
window.SITE_CONFIG = {
  guestbookApi: '',      // e.g. https://room-guestbook.<account>.workers.dev (no trailing /)
  turnstileSiteKey: '',  // Turnstile site key
  statsApi: '',          // '/stats' turns visit counts on (empty: the page counts and sends nothing)
  birthday: '',     // 'MM-DD': a birthday cake stands on the desk that day (empty: never)
  siteUrl: ''            // public site address used by "Copy link", e.g. https://<account>.github.io/room/ (empty: the address the page is open at)
};
