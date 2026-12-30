// 책 짜기 규칙. 화면(DOM)을 모르는 순수 함수만 둔다. 시험: node --test tools/test/book_layout.test.mjs
// 날짜는 모두 'YYYY-MM-DD' 글자로 다룬다. Date로 바꾸면 보는 사람의 시간대에 따라 하루씩 밀린다.

export const UNTITLED = '제목 없는 글';
export const TITLE_MAX = 40;
const STAR_MAX = 40;
const INVISIBLE = /[\u200b-\u200d\u2060\ufeff]/g;

const visible = (s) => String(s ?? '').replace(INVISIBLE, '').trim();
const pad = (n) => String(n).padStart(2, '0');

// ── 글자 ──

/** HTML 글자열을 만들 때 쓴다. 화면은 textContent로만 그리므로 책 모델에는 원문을 그대로 둔다. */
export function escapeHtml(s) {
  const map = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  return String(s ?? '').replace(/[&<>"']/g, (c) => map[c]);
}

/** 서버의 char_length와 같은 단위(코드 포인트) */
export const charCount = (s) => [...String(s)].length;

export const defaultTitle = (penName) => (visible(penName) ? `${visible(penName)}의 공책` : '나의 공책');

/** 다듬은 책 제목. 1~40자가 아니면 null */
export function bookTitle(raw) {
  const title = visible(raw);
  return title && charCount(title) <= TITLE_MAX ? title : null;
}

/** 휴대폰 번호의 숫자만. 모양이 아니면 null (서버 order_input.ts와 같은 규칙) */
export function phoneDigits(raw) {
  const digits = String(raw ?? '').replace(/[\s-]/g, '');
  return /^01[016789]\d{7,8}$/.test(digits) ? digits : null;
}

// ── 날짜 ──

export function isDate(s) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s ?? '')) return false;
  const [y, m, d] = s.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1, d));
  return t.getUTCFullYear() === y && t.getUTCMonth() === m - 1 && t.getUTCDate() === d;
}

export function dateLabel(date) {
  const [y, m, d] = date.split('-').map(Number);
  return `${y}년 ${m}월 ${d}일`;
}

export function weekdayLabel(date) {
  const [y, m, d] = date.split('-').map(Number);
  return `${'일월화수목금토'[new Date(Date.UTC(y, m - 1, d)).getUTCDay()]}요일`;
}

export const monthLabel = (date) => dateLabel(date).split(' ').slice(0, 2).join(' ');

/** 차례에 놓을 짧은 날짜 */
export function shortDateLabel(date) {
  const [, m, d] = date.split('-').map(Number);
  return `${m}. ${d}.`;
}

export function rangeLabel(from, to) {
  return from === to ? dateLabel(from) : `${dateLabel(from)}부터 ${dateLabel(to)}까지`;
}

/** 시각(ISO)을 한국 날짜로 */
export function kstDate(iso) {
  const t = new Date(new Date(iso).getTime() + 9 * 3600_000);
  return `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}`;
}

// ── 글 ──

/** 자유 주제면 쓴 사람이 정한 제목(없으면 낱말), 그날의 주제면 낱말 (public_entries 뷰와 같은 규칙) */
export function pieceTitle(entry) {
  const prompt = one(entry.daily_prompts);
  const word = prompt?.word ?? '';
  const title = prompt?.kind === 'free' ? (entry.title ?? word) : word;
  return visible(title) || UNTITLED;
}

/** 가장 나중 버전의 본문. 줄바꿈은 그대로 두고 앞뒤 빈 줄만 걷는다 */
export function latestBody(revisions) {
  const latest = (revisions ?? []).reduce((a, b) => (!a || b.version > a.version ? b : a), null);
  return String(latest?.body ?? '')
    .replace(/\r\n?/g, '\n')
    .replace(/^(?:[^\S\n]*\n)+/, '')
    .trimEnd();
}

/** 서버 행을 책에 실을 글로. 완성하지 않은 글과 빈 글은 빠지고, 날짜순이며 같은 날은 받은 차례를 지킨다 */
export function toPieces(rows) {
  return (rows ?? [])
    .filter((r) => r.completed_at != null)
    .map((r) => ({ id: r.id, date: r.entry_date, title: pieceTitle(r), body: latestBody(r.revisions) }))
    .filter((p) => visible(p.body) !== '')
    .sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
}

/** 양 끝 날을 넣어 거른다 */
export const inRange = (pieces, from, to) => pieces.filter((p) => p.date >= from && p.date <= to);

export function groupByMonth(pieces) {
  const groups = [];
  pieces.forEach((piece, index) => {
    const label = monthLabel(piece.date);
    if (groups.at(-1)?.label !== label) groups.push({ label, items: [] });
    groups.at(-1).items.push({ index, title: piece.title, date: shortDateLabel(piece.date) });
  });
  return groups;
}

// ── 책 ──

/** 표지의 별자리: 글 한 편이 별 하나. 왼쪽에서 오른쪽으로 날짜 차례. 자리는 100×60 */
export function coverStars(pieces) {
  const step = Math.max(1, pieces.length / STAR_MAX);
  const count = Math.min(pieces.length, STAR_MAX);
  return Array.from({ length: count }, (_, i) => {
    const seed = hash(pieces[Math.floor(i * step)].id);
    return {
      x: round(8 + (84 * (i + 0.5)) / count),
      y: round(8 + (seed % 1000) * 0.044),
      r: round(0.7 + ((seed >>> 10) % 100) * 0.009),
    };
  });
}

/** 책 한 권의 모델. 한 편도 없으면 null */
export function buildBook({ title, penName, from, to, pieces }) {
  const chosen = inRange(pieces, from, to);
  if (chosen.length === 0) return null;
  return {
    cover: { title, penName: visible(penName), range: rangeLabel(from, to), stars: coverStars(chosen) },
    contents: groupByMonth(chosen),
    pieces: chosen.map((p) => ({ ...p, dateLabel: dateLabel(p.date), weekday: weekdayLabel(p.date) })),
    count: chosen.length,
    hidden: 0,
  };
}

/** 무료 미리 보기: 표지와 차례, 첫 글만. 나머지 본문은 모델에서도 뺀다 */
export function previewOf(book) {
  return { ...book, pieces: book.pieces.slice(0, 1), hidden: book.count - 1 };
}

// ── 결제와 방문 통계 ──

export const isOrderId = (s) => /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(s ?? '');

/** 페이앱 결제 창의 주소일 때만 돌려준다 */
export function safePayUrl(raw) {
  let url;
  try {
    url = new URL(raw);
  } catch {
    return null;
  }
  const ours = url.hostname === 'payapp.kr' || url.hostname.endsWith('.payapp.kr');
  return url.protocol === 'https:' && ours ? url.href : null;
}

export function countBucket(n) {
  if (n <= 0) return '0';
  if (n === 1) return '1';
  if (n <= 9) return '2-9';
  if (n <= 29) return '10-29';
  if (n <= 99) return '30-99';
  return '100+';
}

/** 파는 사람 정보가 다 찼는지 (사업자등록 없는 개인도 판다. 사업자등록번호와 통신판매업 신고번호는 없어도 된다) */
export const sellerReady = (seller) =>
  ['name', 'owner', 'address', 'phone', 'email'].every((k) => visible(seller?.[k]) !== '');

const CAMPAIGN_KEYS = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term', 'gclid', 'fbclid'];

/** 다녀오면 새 유입처럼 보이는 결제·로그인 화면. 검색(search.naver.com)과 블로그는 유입이라 넣지 않는다 */
export const DETOUR_HOSTS = [
  /(^|\.)payapp\.kr$/, /(^|\.)supabase\.co$/, 'accounts.google.com', /(^|\.)kakao\.com$/, 'nid.naver.com',
];

/** 주소의 검색 부분에서 유입 표시만 남긴 것 ('utm_source=…'). 없으면 '' */
export function campaignQuery(search) {
  const params = new URLSearchParams(search);
  return new URLSearchParams(CAMPAIGN_KEYS.filter((k) => params.get(k)).map((k) => [k, params.get(k)])).toString();
}

/** 바깥에서 들어온 곳(출처만). 우리 사이트 안에서 왔거나 결제·로그인에서 돌아왔으면 '' */
export function outsideReferrer(referrer, ownHost) {
  let url;
  try {
    url = new URL(referrer);
  } catch {
    return '';
  }
  const detour = DETOUR_HOSTS.some((h) => (h instanceof RegExp ? h.test(url.hostname) : h === url.hostname));
  return detour || url.hostname === ownHost ? '' : `${url.origin}/`;
}

/** 주소에서 주문번호와 로그인 코드를 뺀다. 유입 표시(utm_*)만 남긴다 */
export function trackedUrl(raw) {
  let url;
  try {
    url = new URL(raw);
  } catch {
    return '';
  }
  const kept = [...url.searchParams].filter(([k]) => k.startsWith('utm_'));
  const query = new URLSearchParams(kept).toString();
  return url.origin + url.pathname + (query ? `?${query}` : '');
}

/** 통계로 나가는 값 전부에서 주소를 다듬는다 (중첩된 user_properties까지) */
export function scrubUrls(value) {
  if (typeof value === 'string') return /^https?:\/\//i.test(value) ? trackedUrl(value) : value;
  if (Array.isArray(value)) return value.map(scrubUrls);
  if (value && typeof value === 'object') {
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, scrubUrls(v)]));
  }
  return value;
}

// ── 안에서만 ──

/** PostgREST는 N:1 관계를 객체로 준다. 목록으로 와도 읽는다 */
const one = (v) => (Array.isArray(v) ? v[0] : v);

const round = (n) => Math.round(n * 100) / 100;

function hash(s) {
  let h = 2166136261;
  for (const c of String(s)) h = Math.imul(h ^ c.codePointAt(0), 16777619);
  // 끝자리만 다른 id도 멀리 흩어지게 한 번 더 섞는다
  h = Math.imul(h ^ (h >>> 15), 2246822507);
  return (h ^ (h >>> 13)) >>> 0;
}
