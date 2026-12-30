// 이용 통계 (Amplitude). index.html과 book.html이 같이 쓰고, 고른 것도 두 페이지가 같이 기억한다.
// 페이지에는 #consent(물음 띠), #consent-yes, #consent-no, #stats(발치 단추), #main이 있어야 한다.
// 동의한 사람 것만 보낸다. 고르기 전과 거절한 뒤에는 Amplitude를 불러오지도, 식별자를 만들지도 않는다.
// 글, 책 제목, 이메일, 전화번호는 보내지 않는다. 키가 없거나, 방침 시행일 전이거나, 추적 거부가 켜져 있으면 묻지도 않는다.
import { config } from './site_config.js';
import { DETOUR_HOSTS, campaignQuery, kstDate, outsideReferrer, scrubUrls } from './book_layout.js';
import { $ } from './dom.js';

const AMPLITUDE_JS = 'https://cdn.amplitude.com/libs/analytics-browser-2.55.3-min.js.gz';
const AMPLITUDE_SRI = 'sha384-NsxcwctAMHV35UrmZv7z+8LMDviKOORmS8mW3WjN8SkKgiDUt7qHqzx05ELBgzDM';
/** 'yes' | 'no'. 없으면 아직 고르지 않았다 */
const CONSENT_KEY = 'geulgyeol.stats';
const LANDING_KEY = 'geulgyeol.landing';
const PURCHASED_KEY = 'geulgyeol.purchased';
const statsPossible = config.amplitudeKey !== '' && kstDate(new Date()) >= config.amplitudeFrom && !navigator.globalPrivacyControl && navigator.doNotTrack !== '1';
const consent = () => localStorage.getItem(CONSENT_KEY);
/** 책을 저장하는 동안 제목이 책 제목으로 바뀐다. 통계에는 처음 제목만 보낸다 */
const pageTitle = document.title;
const sentOnce = new Set();
/** 고르거나 불러오기 전에 일어난 일. 보내기를 고르면 차례로 보내고, 거절하면 버린다 */
let statsQueue = [];
let amplitude = null;
let statsLoading = false;
/** 로그인한 계정 식별자 */
let userId = null;

function whenStats(run) {
  if (!statsPossible || consent() === 'no') return;
  if (amplitude) run(amplitude);
  else statsQueue.push(run);
}

export function track(name, properties = {}, onceKey = null) {
  if (onceKey) {
    if (sentOnce.has(onceKey)) return;
    sentOnce.add(onceKey);
  }
  whenStats((a) => a.track(name, properties));
}

export function trackPurchase(order) {
  const done = JSON.parse(localStorage.getItem(PURCHASED_KEY) ?? '[]');
  if (done.includes(order.id)) return;
  localStorage.setItem(PURCHASED_KEY, JSON.stringify([...done, order.id]));
  track('Book Purchased', { amount: order.amount, order_id: order.id });
}

export function identify(id) {
  userId = id;
  whenStats((a) => a.setUserId(id));
}

export function forgetUser() {
  userId = null;
  whenStats((a) => a.reset());
}

/** 처음 들어온 경로를 이 탭에 붙들어 둔다. 로그인하러 다녀오면 주소의 utm과 referrer가 사라진다 */
function rememberLanding() {
  if (!statsPossible || consent() === 'no') return;
  const query = campaignQuery(location.search);
  const referrer = outsideReferrer(document.referrer, location.hostname);
  if (query || referrer) sessionStorage.setItem(LANDING_KEY, JSON.stringify({ query, referrer }));
}

/**
 * Amplitude는 init 때 주소와 document.referrer에서 유입을 읽는다. 그동안만 처음 들어온 때의 값으로 되돌려 놓는다.
 * 한 번 읽히면 지운다. 결제에서 돌아온 뒤에 또 읽히면 새 유입으로 센다.
 */
async function withLanding(run) {
  const landing = JSON.parse(sessionStorage.getItem(LANDING_KEY) ?? 'null');
  if (!landing) return run();
  const search = (add) => {
    const params = new URLSearchParams(location.search);
    for (const [key, value] of new URLSearchParams(landing.query)) add ? params.set(key, value) : params.delete(key);
    history.replaceState(null, '', location.pathname + (params.size ? `?${params}` : '') + location.hash);
  };
  search(true);
  Object.defineProperty(document, 'referrer', { value: landing.referrer, configurable: true });
  try {
    await run();
    sessionStorage.removeItem(LANDING_KEY);
  } finally {
    delete document.referrer;
    search(false);
  }
}

/** 보내기를 고른 사람이면 Amplitude를 불러온다. 주소에서 비밀을 지운 뒤에 부른다 */
export function startStats() {
  if (!statsPossible || consent() !== 'yes') return;
  if (amplitude) {
    amplitude.setOptOut(false);
    return;
  }
  if (statsLoading) return;
  statsLoading = true;
  const script = Object.assign(document.createElement('script'), {
    src: AMPLITUDE_JS, integrity: AMPLITUDE_SRI, crossOrigin: 'anonymous', async: true,
  });
  script.onerror = () => {
    statsLoading = false;
  };
  script.onload = async () => {
    statsLoading = false;
    if (consent() !== 'yes') return;
    const sdk = window.amplitude;
    sdk.add({
      name: 'scrub-urls',
      type: 'enrichment',
      setup: async () => {},
      execute: async (event) => {
        event.event_properties = scrubUrls(event.event_properties);
        event.user_properties = scrubUrls(event.user_properties);
        const props = event.event_properties ?? {};
        if (props['[Amplitude] Page Title']) props['[Amplitude] Page Title'] = pageTitle;
        // 결제 창 주소에는 그 결제만의 번호가 들어 있다
        if (props.referrer && !outsideReferrer(props.referrer, location.hostname)) {
          delete props.referrer;
          delete props.referring_domain;
        }
        return event;
      },
    });
    await withLanding(() => sdk.init(config.amplitudeKey, {
      autocapture: {
        attribution: { excludeReferrers: [location.hostname, ...DETOUR_HOSTS], trackingMethod: 'userProperty' },
        pageViews: { trackHistoryChanges: 'pathOnly' }, sessions: true,
        elementInteractions: false, formInteractions: false, fileDownloads: false, frustrationInteractions: false,
        networkTracking: false, webVitals: false, performanceTracking: false, pageUrlEnrichment: false,
      },
      trackingOptions: { ipAddress: false },
      // 대시보드의 원격 설정이 위 값을 덮어쓰지 못하게
      remoteConfig: { fetchRemoteConfig: false },
      enableDiagnostics: false,
      identityStorage: 'localStorage',
    }).promise);
    amplitude = sdk;
    // init을 기다리는 사이에 거절했으면 보내지 않는다
    if (consent() !== 'yes') return stopStats();
    for (const run of statsQueue.splice(0)) run(amplitude);
  };
  document.head.append(script);
}

/** 보내기를 멈추고 이 브라우저에 남긴 통계 식별자를 지운다 */
function stopStats() {
  statsQueue = [];
  sessionStorage.removeItem(LANDING_KEY);
  amplitude?.setOptOut(true);
  for (const key of Object.keys(localStorage)) if (key.startsWith('AMP_')) localStorage.removeItem(key);
}

function chooseStats(choice) {
  localStorage.setItem(CONSENT_KEY, choice);
  if (choice === 'yes') {
    // 거절했다가 바꿨으면 로그인한 사람을 다시 알려야 한다. 고르기 전이었다면 대기열에 이미 있다
    if (userId && statsQueue.length === 0) identify(userId);
    startStats();
  } else {
    stopStats();
  }
  const asked = !$('consent').hidden;
  renderConsent();
  if (asked) $('main').focus({ preventScroll: true });
}

function renderConsent() {
  $('consent').hidden = !statsPossible || consent() !== null;
  $('stats').hidden = !statsPossible || consent() === null;
  $('stats').textContent = consent() === 'yes' ? '이용 통계 보내지 않기' : '이용 통계 보내기';
}

// 결제 창으로 넘어갈 때 남은 통계를 보낸다
addEventListener('pagehide', () => {
  if (!amplitude || consent() !== 'yes') return;
  amplitude.setTransport('beacon');
  amplitude.flush();
});

/** 페이지를 열 때 한 번. 물음 띠와 발치 단추를 켠다 */
export function setupStats() {
  if (consent() === 'no') stopStats();
  rememberLanding();
  renderConsent();
  $('consent-yes').onclick = () => chooseStats('yes');
  $('consent-no').onclick = () => chooseStats('no');
  $('stats').onclick = () => chooseStats(consent() === 'yes' ? 'no' : 'yes');
}
