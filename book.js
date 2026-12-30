// 책으로 엮기: 로그인 → 기간 고르기 → 무료 미리 보기 → 페이앱 결제 → 펼치기 → PDF.
// - 이용자의 글과 서버가 준 글자는 textContent로만 넣는다 (innerHTML을 쓰지 않는다)
// - AI 해석과 신호는 읽지 않는다
// - 결제와 펼침의 판단은 서버(book-order, book-open, payapp-notify)가 한다. 여기서 숨기는 것은 안내일 뿐이다
import { config } from './site_config.js';
import { $, el, svg } from './dom.js';
import { canSell, renderSeller } from './seller.js';
import { forgetUser, identify, setupStats, startStats, track, trackPurchase } from './stats.js';
import {
  bookTitle, buildBook, countBucket, dateLabel, defaultTitle, isDate, isOrderId, kstDate, phoneDigits, previewOf,
  rangeLabel, safePayUrl, toPieces,
} from './book_layout.js';

const SUPABASE_JS = 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2.121.0/+esm';
const PAGE_ROWS = 500;
const POLL_MS = 2000;
const POLL_LIMIT_MS = 60_000;
const ORDER_KEY = 'geulgyeol.returned_order';
const ORDER_COLUMNS = 'id, title, from_date, to_date, amount, status, opened_at, paid_at, created_at';
const LINKED_STARS = 16;
const TRY_LATER = '잠시 뒤에 다시 시도해 주세요.';

const price = `${config.priceKrw.toLocaleString('ko-KR')}원`;

let supabase;
/** 로그인한 사람의 것. 로그아웃하면 비운다 */
let user = null;
let penName = '';
let pieces = [];
let orders = [];
let polling = 0;

// ── 화면 바꾸기 ──

let shownView = '';

function show(view) {
  for (const name of ['out', 'loading', 'in', 'reader']) $(`view-${name}`).hidden = name !== view;
  document.body.classList.toggle('reading', view === 'reader');
  $('account').hidden = !user || view === 'loading';
  // 매출 대시보드는 이름이 page_viewed인 것만 방문자로 센다. 바꾸지 않는다
  if (view !== 'loading' && view !== shownView) {
    shownView = view;
    track('page_viewed', { page: `book/${view}` });
  }
}

function showLoading(text, retry = null) {
  $('loading-text').textContent = text;
  $('loading-retry').hidden = !retry;
  $('loading-retry').onclick = retry;
  show('loading');
}

// ── 책 그리기 ──

function coverSheet({ title, penName: by, range, stars }) {
  const sky = svg('svg', { viewBox: '0 0 100 60', 'aria-hidden': 'true' });
  // 별이 많으면 선이 별자리가 아니라 톱니처럼 보인다
  if (stars.length <= LINKED_STARS) sky.append(svg('polyline', { points: stars.map((s) => `${s.x},${s.y}`).join(' ') }));
  for (const s of stars) sky.append(svg('circle', { cx: s.x, cy: s.y, r: s.r }));
  return el('section.sheet.cover', el('h2.cover-title', title), sky, el('p', by), el('p.cover-range', range));
}

function contentsSheet(groups, linked) {
  const sheet = el('section.sheet.contents', el('h2', '차례'));
  for (const group of groups) {
    const list = el('ol');
    for (const item of group.items) {
      const title = el(linked ? 'a' : 'span', item.title);
      if (linked) title.href = `#piece-${item.index}`;
      list.append(el('li', title, el('span.toc-date', item.date)));
    }
    sheet.append(el('h3', group.label), list);
  }
  return sheet;
}

function pieceSheet(piece, index) {
  const sheet = el('section.sheet.piece',
    el('header', el('p.piece-date', `${piece.dateLabel} ${piece.weekday}`), el('h2', piece.title)),
    el('div.piece-body', piece.body));
  sheet.id = `piece-${index}`;
  return sheet;
}

function colophonSheet(book) {
  return el('section.sheet.colophon',
    el('p.colophon-title', book.cover.title),
    el('p', `지은이 ${book.cover.penName}`),
    el('p', `${book.cover.range} 쓴 글 ${book.count}편`),
    el('p', `${dateLabel(kstDate(new Date().toISOString()))}에 글자취에서 엮음`));
}

function renderPreview(node, book) {
  const preview = previewOf(book);
  const contents = contentsSheet(preview.contents, false);
  // 차례가 길면 그 안에서 굴린다. 자판으로도 굴릴 수 있게
  contents.tabIndex = 0;
  contents.setAttribute('role', 'region');
  contents.setAttribute('aria-label', '차례');
  const sheets = [coverSheet(preview.cover), contents];
  const first = pieceSheet(preview.pieces[0], 0);
  first.removeAttribute('id');
  node.replaceChildren(...sheets, first);
  return preview.hidden;
}

function renderSample() {
  // 지어낸 글이다. 이용자의 글이 아니다
  const rows = [
    ['a', '2026-10-06', '우산', '현관에 젖은 우산이 하나 서 있다.\n물방울이 타일 줄눈을 따라\n신발장 밑으로 들어간다.\n\n오늘은 둘이서 썼는데\n젖은 쪽 어깨는 나만 안다.'],
    ['b', '2026-10-09', '첫차', '빈자리가 많은데 다들 창가에 앉았다.'],
    ['c', '2026-10-17', '귤', '손톱 밑이 노래질 때까지 이야기했다.'],
    ['d', '2026-10-28', '목도리', '서랍 맨 아래에서 작년 겨울 냄새가 났다.'],
    ['e', '2026-11-03', '골목', '가로등이 하나 나갔고 별이 하나 늘었다.'],
    ['f', '2026-11-14', '편지', '잘 지내냐고 쓰고 한참을 앉아 있었다.'],
  ].map(([id, entry_date, word, body]) => ({
    id, entry_date, completed_at: entry_date, daily_prompts: { kind: 'random', word }, revisions: [{ version: 1, body }],
  }));
  const book = buildBook({ title: '느린연필의 공책', penName: '느린연필', from: '2026-10-06', to: '2026-11-14', pieces: toPieces(rows) });
  const page = pieceSheet(book.pieces[0], 0);
  page.removeAttribute('id');
  $('sample').replaceChildren(coverSheet(book.cover), page);
}

// ── 서버 ──

async function loadPieces() {
  const rows = [];
  for (;;) {
    const { data, error } = await supabase
      .from('entries')
      .select('id, entry_date, title, completed_at, prompt_id, daily_prompts(word, kind), revisions(version, body)')
      .not('completed_at', 'is', null)
      .order('entry_date').order('created_at').order('id')
      .order('version', { referencedTable: 'revisions', ascending: false })
      .limit(1, { referencedTable: 'revisions' })
      .range(rows.length, rows.length + PAGE_ROWS - 1);
    if (error) throw error;
    rows.push(...data);
    if (data.length < PAGE_ROWS) return toPieces(rows);
  }
}

async function loadPenName() {
  const { data, error } = await supabase.from('profiles').select('pen_name').eq('id', user.id).maybeSingle();
  if (error) throw error;
  return data?.pen_name ?? '';
}

async function loadOrders() {
  const { data, error } = await supabase
    .from('book_orders').select(ORDER_COLUMNS).neq('status', 'pending').order('created_at', { ascending: false });
  if (error) throw error;
  return data;
}

/** Edge Function을 부른다. 실패하면 화면에 보여도 되는 문장으로 던진다 */
async function callFunction(name, body) {
  const { data: { session } } = await supabase.auth.getSession();
  if (!session) throw new Error('로그인이 풀렸어요. 다시 로그인해 주세요.');
  let response;
  try {
    response = await fetch(`${config.supabaseUrl}/functions/v1/${name}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}`, apikey: config.supabaseAnonKey },
      body: JSON.stringify(body),
    });
  } catch {
    throw new Error('인터넷 연결을 확인하고 다시 시도해 주세요.');
  }
  const result = await response.json().catch(() => null);
  if (!response.ok) throw new Error(typeof result?.message === 'string' ? result.message : TRY_LATER);
  return result;
}

// ── 엮기 ──

/** 지금 고른 책. 아직 엮을 수 없으면 { problem } */
function draft() {
  const from = $('from').value;
  const to = $('to').value;
  if (!isDate(from) || !isDate(to)) return { problem: '기간을 골라 주세요.', field: isDate(from) ? 'to' : 'from' };
  if (from > to) return { problem: '마지막 날이 첫날보다 빨라요.', field: 'to' };
  const title = bookTitle($('title').value);
  const book = buildBook({ title: title ?? defaultTitle(penName), penName, from, to, pieces });
  if (!book) return { problem: '이 기간에는 간직한 글이 없어요.', field: 'from' };
  if (!title) return { problem: '책 제목을 1~40자로 적어 주세요.', field: 'title', book };
  return { book, title, from, to };
}

function refreshDraft() {
  const { book, problem, field, title, from, to } = draft();
  for (const id of ['from', 'to', 'title']) $(id).setAttribute('aria-invalid', String(field === id));
  $('form-status').textContent = problem ?? `${book.count}편이 담겨요.`;
  if (book) {
    const hidden = renderPreview($('preview'), book);
    $('rest').textContent = hidden > 0 ? `나머지 ${hidden}편은 책을 엮으면 볼 수 있어요.` : '이 책에는 이 글 한 편이 담겨요.';
    track('Book Preview Viewed', { entry_count_bucket: countBucket(book.count) }, 'preview');
  } else {
    $('preview').replaceChildren(el('p.none', problem));
    $('rest').textContent = '';
  }
  $('sum-title').textContent = title ?? '';
  $('sum-range').textContent = from ? rangeLabel(from, to) : '';
  $('sum-count').textContent = book ? `${book.count}편` : '';
}

function setPayBusy(busy) {
  $('pay').disabled = busy || !canSell;
  $('pay').textContent = !canSell ? '판매 준비 중이에요' : busy ? '결제 창을 여는 중이에요' : `${price} 결제하기`;
}

async function buy(event) {
  event.preventDefault();
  if (!canSell || $('pay').disabled) return;
  const { problem, field, title, from, to } = draft();
  const phone = phoneDigits($('phone').value);
  const fail = (text, id) => {
    $('buy-error').textContent = text;
    if (id) $(id).focus();
  };
  $('buy-error').textContent = '';
  if (problem) return fail(problem, field);
  if (!phone) return fail('휴대폰 번호를 다시 확인해 주세요.', 'phone');
  if (!$('agree').checked) return fail('환불 안내와 약관에 동의해 주세요.', 'agree');

  setPayBusy(true);
  try {
    const { payUrl } = await callFunction('book-order', { title, fromDate: from, toDate: to, phone });
    const target = safePayUrl(payUrl);
    if (!target) throw new Error('결제 창 주소를 확인하지 못했어요. 잠시 뒤에 다시 시도해 주세요.');
    $('phone').value = '';
    track('Checkout Started', { amount: config.priceKrw });
    location.href = target;
  } catch (error) {
    fail(error.message);
    setPayBusy(false);
  }
}

// ── 결제하고 돌아옴 ──

function showPayment(text, retry = null) {
  $('payment').hidden = false;
  $('payment-text').textContent = text;
  $('payment-retry').hidden = !retry;
  $('payment-retry').onclick = retry;
}

function forgetReturnedOrder() {
  sessionStorage.removeItem(ORDER_KEY);
  history.replaceState(null, '', location.pathname);
}

async function checkPayment(orderId) {
  const turn = ++polling;
  const current = () => turn === polling && user;
  showPayment('결제를 확인하고 있어요. 잠시만 기다려 주세요.');
  const deadline = Date.now() + POLL_LIMIT_MS;
  while (current()) {
    const { data: order } = await supabase.from('book_orders').select(ORDER_COLUMNS).eq('id', orderId).maybeSingle();
    if (!current()) return;
    if (order && order.status !== 'pending') {
      forgetReturnedOrder();
      if (order.status === 'paid') {
        showPayment('결제가 끝났어요. ‘내 책’에서 펼쳐 보세요.');
        trackPurchase(order);
      } else {
        showPayment(order.status === 'refunded' ? '환불된 주문이에요.' : '취소된 주문이에요. 아래에서 다시 주문할 수 있어요.');
      }
      await refreshShelf().catch(() => {});
      if (order.status === 'paid' && !$('view-in').hidden) $('shelf-title').focus();
      return;
    }
    if (Date.now() + POLL_MS > deadline) break;
    await new Promise((resolve) => setTimeout(resolve, POLL_MS));
  }
  if (current()) {
    showPayment('확인이 늦어지고 있어요. 결제를 마쳤다면 잠시 뒤에 다시 확인해 주세요. 마치지 않았다면 아래에서 다시 주문할 수 있어요.',
      () => checkPayment(orderId));
  }
}

// ── 내 책 ──

async function refreshShelf() {
  orders = await loadOrders();
  renderShelf();
}

function renderShelf() {
  $('shelf').hidden = orders.length === 0;
  $('shelf-list').replaceChildren(...orders.map((order) => {
    const about = el('div',
      el('p.shelf-title', order.title),
      el('p.fine', rangeLabel(order.from_date, order.to_date)),
      el('p.fine', `${dateLabel(kstDate(order.paid_at ?? order.created_at))} 주문, ${order.amount.toLocaleString('ko-KR')}원`));
    if (order.status !== 'paid') return el('li', about, el('p.fine', order.status === 'refunded' ? '환불됨' : '취소됨'));
    const open = el('button.button', order.opened_at ? '다시 펼치기' : '책 펼치기');
    open.type = 'button';
    open.setAttribute('aria-label', `${order.title} ${open.textContent}`);
    open.onclick = () => openBook(order, open);
    return el('li', about, open);
  }));
}

function askToOpen(book) {
  const dialog = $('open-dialog');
  $('open-book').textContent = `‘${book.cover.title}’에 글 ${book.count}편이 담겨요.`;
  dialog.returnValue = '';
  dialog.showModal();
  return new Promise((resolve) => {
    dialog.addEventListener('close', () => resolve(dialog.returnValue === 'open'), { once: true });
  });
}

async function openBook(order, button) {
  $('shelf-error').textContent = '';
  button.disabled = true;
  try {
    // 글을 먼저 받는다. 받지 못했거나 빈 책이면 펼친 것으로 남기지 않아야 환불할 수 있다
    pieces = await loadPieces().catch(() => {
      throw new Error('글을 불러오지 못했어요. 잠시 뒤에 다시 시도해 주세요.');
    });
    const book = buildBook({ title: order.title, penName, from: order.from_date, to: order.to_date, pieces });
    if (!book) throw new Error('이 기간에 남아 있는 글이 없어 책을 펼치지 않았어요. 앱에서 글을 지웠는지 확인해 주세요.');
    if (!order.opened_at && !(await askToOpen(book))) return;
    await callFunction('book-open', { orderId: order.id });
    order.opened_at ??= new Date().toISOString();
    track('Book Opened');
    openReader(book);
  } catch (error) {
    $('shelf-error').textContent = error.message;
  } finally {
    button.disabled = false;
  }
}

function openReader(book) {
  $('reader').replaceChildren(
    coverSheet(book.cover), contentsSheet(book.contents, true), ...book.pieces.map(pieceSheet), colophonSheet(book));
  $('reader-title').textContent = book.cover.title;
  show('reader');
  scrollTo({ top: 0, behavior: 'instant' });
  $('reader-title').focus({ preventScroll: true });
}

function closeReader() {
  history.replaceState(null, '', location.pathname);
  $('reader').replaceChildren();
  renderShelf();
  refreshDraft();
  show('in');
  $('shelf-title').focus();
}

async function printBook() {
  // 글자 조각을 다 받기 전에 인쇄하면 빠진 글자가 다른 서체로 찍힌다
  await document.fonts.ready;
  print();
}

// PDF 파일 이름이 책 제목이 되게 한다. 통계에 제목이 실리지 않게 인쇄하는 동안만 바꾼다
const pageTitle = document.title;
addEventListener('beforeprint', () => {
  if (!$('view-reader').hidden) document.title = $('reader-title').textContent;
});
addEventListener('afterprint', () => {
  document.title = pageTitle;
});

// ── 로그인 ──

async function enter(session, orderId) {
  user = session.user;
  identify(user.id);
  showLoading('글을 불러오고 있어요.');
  try {
    [penName, pieces, orders] = await Promise.all([loadPenName(), loadPieces(), loadOrders()]);
  } catch (error) {
    console.error(error.code ?? '', error.message);
    showLoading('글을 불러오지 못했어요. 인터넷 연결을 확인하고 다시 불러와 주세요.', () => enter(session, orderId));
    $('account').hidden = false;
    return;
  }
  $('account-name').textContent = penName;
  $('empty').hidden = pieces.length > 0;
  $('maker').hidden = pieces.length === 0;
  renderShelf();
  if (pieces.length > 0) {
    const [first, last] = [pieces[0].date, pieces.at(-1).date];
    for (const id of ['from', 'to']) Object.assign($(id), { min: first, max: last });
    $('from').value = first;
    $('to').value = last;
    $('title').value = defaultTitle(penName);
    refreshDraft();
  }
  show('in');
  if (orderId) checkPayment(orderId);
}

function leave() {
  polling++;
  user = null;
  penName = '';
  pieces = [];
  orders = [];
  for (const id of ['preview', 'reader', 'shelf-list']) $(id).replaceChildren();
  for (const id of ['sum-title', 'reader-title', 'account-name', 'open-book']) $(id).textContent = '';
  for (const id of ['title', 'phone']) $(id).value = '';
  $('agree').checked = false;
  $('payment').hidden = true;
  forgetUser();
  show('out');
}

async function signIn(provider) {
  $('login-error').textContent = '';
  const { error } = await supabase.auth.signInWithOAuth({ provider, options: { redirectTo: location.origin + location.pathname } });
  if (error) $('login-error').textContent = '로그인 창을 열지 못했어요. 잠시 뒤에 다시 시도해 주세요.';
}

// ── 시작 ──

async function start() {
  for (const node of document.querySelectorAll('[data-price]')) node.textContent = price;
  renderSample();
  renderSeller();
  setupStats();
  setPayBusy(false);
  $('buy-fields').disabled = !canSell;

  $('book-form').addEventListener('input', refreshDraft);
  $('book-form').addEventListener('submit', (event) => event.preventDefault());
  $('buy').addEventListener('submit', buy);
  $('reader-close').onclick = closeReader;
  $('reader-print').onclick = printBook;
  // 결제 창에서 뒤로 오면 브라우저가 멈춘 화면을 되살린다
  addEventListener('pageshow', (event) => event.persisted && setPayBusy(false));

  const params = new URLSearchParams(location.search);
  const returned = params.get('order') ?? sessionStorage.getItem(ORDER_KEY);
  const orderId = isOrderId(returned) ? returned : null;
  // 로그인해 둔 사람에게 로그인 전 화면이 잠깐 비치지 않게 한다
  const remembered = Object.keys(localStorage).some((key) => /^sb-.+-auth-token$/.test(key));
  if (params.has('code')) showLoading('로그인하고 있어요.');
  else if (remembered) showLoading('글을 불러오고 있어요.');

  let session;
  try {
    const { createClient } = await import(SUPABASE_JS);
    supabase = createClient(config.supabaseUrl, config.supabaseAnonKey, { auth: { flowType: 'pkce' } });
    ({ data: { session } } = await supabase.auth.getSession());
  } catch (error) {
    console.error(error);
    showLoading('페이지를 다 불러오지 못했어요. 인터넷 연결을 확인하고 다시 열어 주세요.', () => location.reload());
    return;
  }
  for (const button of document.querySelectorAll('[data-provider]')) button.onclick = () => signIn(button.dataset.provider);
  // 앱의 로그인까지 풀지 않게 이 브라우저에서만 나간다
  $('sign-out').onclick = () => supabase.auth.signOut({ scope: 'local' });
  supabase.auth.onAuthStateChange((event) => {
    if (event === 'SIGNED_OUT' && user) leave();
  });

  // 로그인 코드와 오류를 주소에서 지운다. 주문번호는 결제를 확인할 때까지 새로 고쳐도 이어지게 남긴다
  const loginFailed = !session && (params.has('code') || params.has('error') || location.hash.includes('error='));
  history.replaceState(null, '', location.pathname + (orderId ? `?order=${orderId}` : ''));
  startStats();

  if (session) return enter(session, orderId);
  if (orderId) sessionStorage.setItem(ORDER_KEY, orderId);
  show('out');
  if (loginFailed) $('login-error').textContent = '로그인을 마치지 못했어요. 다시 시도해 주세요.';
  else if (orderId) $('login-error').textContent = '결제를 확인하려면 다시 로그인해 주세요.';
}

start();
