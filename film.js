// 소개 페이지의 이어지는 장면. 내리는 만큼 카메라 하나가 책상 → 공책 → 창 → 밤하늘 → 책상으로 움직인다.
// 방과 하늘은 room.js(WebGL)가, 공책과 편지는 여기서 같은 카메라의 CSS 3D로 그린다. 글자는 모두 DOM이라 또렷하고 읽을 수 있다.
// 시간 t: 정수 부분이 몇 번째 .beat인지, 소수 부분이 그 안에서 내려온 정도.
import { $, el, svg } from './dom.js';
import { createRoom } from './room.js';
import { play, setSound, soundOn, stroke } from './sound.js';

// 앱의 첫 만남에서 글벗을 고를 때 보여 주는 예시와 같다 (app/lib/data/persona_samples.dart)
const SAMPLE = ['우산을 같이 쓰자던 사람은', '늘 왼쪽 어깨가 젖어 있었다.', '나는 그게 비 때문인 줄 알았다.', '오늘은 혼자 우산을 쓰는데,', '이상하게 오른쪽이 넓다.'];
const REPLIES = {
  friend: { mark: '오른쪽이 넓다', path: 'M1 95 q5 -9 10 0 t10 0 t10 0 t10 0 t10 0 t10 0 t10 0 t10 0 t10 0 t9 0', lines: ['‘오른쪽이 넓다’에서', '한참 머물렀어요.', '빈자리가 그렇게 느껴지는 거죠.', '젖은 어깨가 얼마나 다정했는지,', '많이 그리우시겠어요.'] },
  editor: { mark: '이상하게', path: 'M0 56 C30 50 65 60 100 52', lines: ['젖은 왼쪽과 넓은 오른쪽이', '말없이 마음을 보여 줘요.', '다만 ‘이상하게’는 빼 보세요.', '그 몫은 독자에게 맡기면', '끝이 더 단단해져요.'] },
  companion: { mark: '비 때문인 줄', path: 'M52 4 C15 2 -2 28 1 55 C4 88 35 98 58 95 C90 91 103 68 98 42 C94 16 72 3 40 8', lines: ['저는 ‘비 때문인 줄’에서 멈췄어요.', '화자는 정말 몰랐을까요?', '알면서 모른 척했다고도', '읽히던데, 작가님은', '어떤 마음으로 쓰셨어요?'] },
};
// 보여 드리려고 쓴 예시. 빛깔은 앱의 분위기 팔레트(star_tint.dart)와 같은 색조다
const DAYS = [
  ['10월 3일', '창가', '고요', 200, 50, '화분이 해를 따라\n조금 돌아앉아 있었다.\n나는 모르는 척 물을 주었다.'],
  ['10월 9일', '스탠드', '다정', 32, 70, '불을 끄려다 말았다.\n아직 안 들어온 사람이\n있어서.'],
  ['10월 18일', '버스', '쓸쓸', 255, 48, '내릴 곳을 지나쳤다.\n급할 게 없다는 걸\n그제야 알았다.'],
  ['11월 2일', '단추', '답답', 57, 40, '하나를 잘못 끼웠는데\n끝까지 와서야 보였다.'],
  ['11월 14일', '귤', '설렘', 3, 70, '귤을 반으로 나눠\n큰 쪽을 내밀었다.\n들켰을까.'],
  ['12월 1일', '계단', '단단', 98, 45, '숨이 차서 멈춘 자리에\n창이 하나 있었다.\n다시 올라갔다.'],
  ['12월 12일', '전화', '아련', 320, 52, '여보세요, 하고\n한참 뒤에 이름이 들렸다.\n그 사이가 더 반가웠다.'],
  ['12월 24일', '눈', '들뜸', 47, 70, '아무도 밟지 않은 길을\n괜히 한 번 돌아서 갔다.'],
];
const PATH = {
  wide: [[0.03, 0.66], [0.15, 0.42], [0.27, 0.58], [0.38, 0.30], [0.50, 0.47], [0.61, 0.20], [0.73, 0.38], [0.85, 0.16], [0.95, 0.50]],
  narrow: [[0.10, 0.02], [0.44, 0.12], [0.80, 0.03], [0.90, 0.32], [0.55, 0.38], [0.18, 0.44], [0.12, 0.74], [0.46, 0.70], [0.74, 0.92]],
};
const LETTERS = [
  ['늦은 버스', '#efe4cb', '정류장 의자에\n우산이 하나 걸려 있었다.\n비는 그쳤고\n아무도 찾으러 오지 않았다.'],
  ['아침 식탁', '#e9e0cf', '엄마는 맑은 날에도\n우산을 챙겨 준다.\n걱정은 늘\n날씨보다 먼저 온다.'],
  ['모퉁이', '#e6dfd6', '둘이 쓰기엔\n작은 우산이라서,\n좋았다.'],
  ['둥근달', '#f0e3cd', '우산을 접을 때마다\n비가 조금 따라 들어온다.\n오늘도 문 앞에서\n그만큼은 울었다.'],
];
const DEG = Math.PI / 180;
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const span = (t, a, b) => clamp((t - a) / (b - a));
const soft = (x) => x * x * (3 - 2 * x);

/** 열쇠값 사이를 매끄럽게 잇는다. 같은 값이 이어지면 가만히 서고, 지나치는 열쇠값에서는 멈칫하지 않는다 */
function track(keys) {
  const n = keys.length;
  const slope = keys.slice(1).map(([t, v], i) => (v - keys[i][1]) / (t - keys[i][0]));
  const tangent = keys.map((_, i) => (i === 0 || i === n - 1 || slope[i - 1] * slope[i] <= 0 ? 0 : (2 * slope[i - 1] * slope[i]) / (slope[i - 1] + slope[i])));
  return (t) => {
    if (t <= keys[0][0]) return keys[0][1];
    for (let i = 1; i < n; i++) {
      if (t > keys[i][0]) continue;
      const [t0, v0] = keys[i - 1];
      const [t1, v1] = keys[i];
      const h = t1 - t0;
      const x = (t - t0) / h;
      return v0 * (1 + 2 * x) * (1 - x) ** 2 + tangent[i - 1] * h * x * (1 - x) ** 2 + v1 * x * x * (3 - 2 * x) + tangent[i] * h * x * x * (x - 1);
    }
    return keys[n - 1][1];
  };
}

export function startFilm({ onMate }) {
  const stage = $('stage');
  const room = createRoom($('room'), 'img/wood_dark.webp');
  const beats = [...document.querySelectorAll('.beat')];
  const words = beats.map((beat) => beat.querySelector('.words'));

  // ── 공책에 적힐 것들 ──
  const letters = (line) => [...line].map((c) => (c === ' ' ? ' ' : el('b', c)));
  const page = $('writing');
  const marks = {};
  page.append(el('p.hand.title', ...letters('우산')));
  for (const line of SAMPLE) {
    const p = el('p.hand');
    let rest = line;
    for (const [mate, { mark, path }] of Object.entries(REPLIES)) {
      if (!rest.includes(mark)) continue;
      const [before, after] = rest.split(mark);
      const box = el('span.mark', ...letters(mark), svg('svg', { viewBox: '0 0 100 100', preserveAspectRatio: 'none' }, svg('path', { d: path })));
      box.dataset.mate = mate;
      marks[mate] = box;
      p.append(...letters(before), box);
      rest = after;
    }
    p.append(...letters(rest));
    page.append(p);
  }
  const written = [...page.querySelectorAll('b')];
  $('date').textContent = new Intl.DateTimeFormat('ko-KR', { month: 'long', day: 'numeric', weekday: 'long' }).format(new Date());

  // 휘는 장은 조각 여섯을 이어 만든다
  const blanks = [...document.querySelectorAll('.blank')].map((blank) => {
    const strips = [blank];
    for (let i = 0; i < 5; i++) strips.push(strips.at(-1).appendChild(document.createElement('i')));
    return strips;
  });

  // ── 글벗 ──
  let mate = null;
  let writingReply = 0;
  function read(next, byHand) {
    mate = next;
    const { lines } = REPLIES[next];
    const reply = $('reply');
    reply.dataset.mate = next;
    reply.replaceChildren(...lines.flatMap((line, i) => [...(i ? ['\n'] : []), ...letters(line)]));
    for (const button of $('ribbons').children) button.setAttribute('aria-pressed', String(button.dataset.mate === next));
    for (const [name, mark] of Object.entries(marks)) mark.classList.toggle('on', name === next);
    const mine = ++writingReply;
    const all = [...reply.querySelectorAll('b')];
    let i = 0;
    setTimeout(function next1() {
      if (mine !== writingReply || i >= all.length) return;
      all[i].classList.add('on');
      if (i % 2 === 0) stroke(all[i].textContent, 0.25);
      i++;
      setTimeout(next1, 42);
    }, 450);
    if (byHand) {
      $('reply-live').textContent = lines.join(' ');
      onMate(next);
    }
  }
  for (const button of $('ribbons').children) {
    let from = null;
    let pulled = 0;
    button.addEventListener('pointerdown', (e) => {
      from = e.clientY;
      pulled = 0;
      button.setPointerCapture(e.pointerId);
    });
    button.addEventListener('pointermove', (e) => {
      if (from === null) return;
      pulled = clamp(e.clientY - from, 0, 90);
      if (pulled < 4) return;
      button.classList.add('pulled');
      button.style.transform = `translateY(${pulled * 0.7}px)`;
    });
    const release = () => {
      from = null;
      button.classList.remove('pulled');
      button.style.transform = '';
    };
    button.addEventListener('pointerup', release);
    button.addEventListener('pointercancel', release);
    button.addEventListener('click', () => {
      play('turn', 0.35);
      read(button.dataset.mate, true);
    });
  }

  // ── 내 한 줄: 이 화면에만 있고 어디에도 보내거나 저장하지 않는다 ──
  const mine = $('mine');
  const mirror = el('div.hand');
  Object.assign(mirror.style, { position: 'absolute', visibility: 'hidden', whiteSpace: 'pre-wrap', overflowWrap: 'break-word', pointerEvents: 'none' });
  mirror.setAttribute('aria-hidden', 'true');
  mine.after(mirror);
  let caret = null;
  let jot = 0;
  function findCaret() {
    Object.assign(mirror.style, { left: `${mine.offsetLeft}px`, top: `${mine.offsetTop}px`, width: `${mine.offsetWidth}px` });
    const end = el('span', '.');
    mirror.replaceChildren(mine.value, end);
    caret = { x: mine.offsetLeft + end.offsetLeft - size.w, z: mine.offsetTop + end.offsetTop + size.line * 0.72 - size.h / 2 };
  }
  mine.addEventListener('input', (e) => {
    if (e.data) stroke(e.data.at(-1));
    jot = 1;
    findCaret();
    tellMine();
  });
  function tellMine() {
    const text = mine.value.trim().replace(/\s+/g, ' ');
    const short = [...text].length > 14 ? `${[...text].slice(0, 14).join('')}…` : text;
    me.querySelector('span').textContent = short || '오늘';
    $('printed').textContent = mine.value.trim() || SAMPLE.join('\n');
    $('last-title').textContent = text ? '방금 첫 줄을 쓰셨어요' : '오늘은 한 줄이면 돼요';
    $('last-text').textContent = text ? '내일은 새 글감이 와 있을 거예요. 공책을 펼쳐 둘게요.' : '공책을 펼쳐 둘게요.';
  }

  // ── 별 ──
  const stars = DAYS.map(([day, word, mood, hue, rich, text]) => ({ day, word, mood, text, tint: `hsl(${hue} ${rich}% 82%)`, rgb: hsl(hue, rich / 100, 0.82) }));
  stars.push({ day: '오늘', word: '우산', mood: '', me: true, tint: '#ffd9a0', rgb: [1, 0.85, 0.63] });
  let opened = null;
  let skyTint = [0.95, 0.91, 1];
  const buttons = stars.map((star, i) => {
    const button = el(star.me ? 'button.star.me' : 'button.star', el('span', star.day));
    button.type = 'button';
    button.style.setProperty('--tint', star.tint);
    button.style.setProperty('--late', `${-i * 0.9}s`);
    button.setAttribute('aria-expanded', 'false');
    button.setAttribute('aria-controls', 'sheet');
    button.addEventListener('click', () => (opened === i ? fold() : unfold(i)));
    $('stars').append(button);
    return button;
  });
  const me = buttons.at(-1);
  const thread = svg('polyline', { pathLength: 1 });
  $('lines').append(thread);
  function unfold(i) {
    opened = i;
    const star = stars[i];
    const sheet = $('sheet');
    buttons.forEach((b, k) => b.setAttribute('aria-expanded', String(k === i)));
    $('sheet-day').textContent = [star.day, star.word, star.mood].filter(Boolean).join(' · ');
    $('sheet-text').textContent = star.me ? mine.value.trim() || SAMPLE.join('\n') : star.text;
    sheet.hidden = true;
    sheet.style.setProperty('--tint', star.tint);
    sheet.hidden = false;
    const [x, y] = star.at;
    const left = clamp(x - sheet.offsetWidth / 2, 16, size.vw - sheet.offsetWidth - 16);
    const below = y + 60 + sheet.offsetHeight < size.vh - 20;
    const top = below ? y + 44 : Math.max(70, y - 44 - sheet.offsetHeight);
    sheet.style.setProperty('--sx', `${left}px`);
    sheet.style.setProperty('--sy', `${top}px`);
    sheet.style.setProperty('--ox', `${x - left}px`);
    sheet.style.setProperty('--oy', below ? '0' : '100%');
    play('turn', 0.5);
  }
  function fold() {
    if (opened === null) return;
    const from = buttons[opened];
    from.setAttribute('aria-expanded', 'false');
    if ($('sheet').contains(document.activeElement)) from.focus({ preventScroll: true });
    opened = null;
    $('sheet').hidden = true;
  }
  $('sheet-close').onclick = fold;
  stage.addEventListener('click', (e) => e.target.closest('.sheet, .star') || fold());
  addEventListener('keydown', (e) => e.key === 'Escape' && fold());

  // ── 편지지 더미 ──
  const pile = LETTERS.map(([name, color, text], i) => {
    const sheet = el('div.letter', el('p.serif.topic', '우산'), el('p.hand', text), el('p.serif.from', name));
    sheet.style.setProperty('--sheet', color);
    sheet.style.setProperty('--cut', `${[20, 90, 60, 0][i]}% ${[95, 70, 100, 80][i]}%`);
    sheet.querySelector('.hand').style.whiteSpace = 'pre-line';
    $('pile').append(sheet);
    return { sheet, lean: [-2.2, 1.6, -0.8, 2.8][i], dx: [4, -5, 3, -2][i] };
  });
  function settle(ms = 420) {
    pile.forEach(({ sheet, lean, dx }, depth) => {
      sheet.style.transition = ms ? `transform ${ms}ms cubic-bezier(.2,.8,.2,1)` : 'none';
      sheet.style.transform = `translate3d(${dx}px, ${dx * 0.6}px, ${(pile.length - depth) * 2.5}px) rotate(${lean}deg)`;
      sheet.setAttribute('aria-hidden', String(depth > 0));
    });
  }
  let flying = false;
  function fling(way) {
    if (flying) return;
    flying = true;
    const top = pile[0];
    play('turn');
    top.sheet.style.transition = 'transform 330ms ease-in';
    top.sheet.style.transform = `translate3d(${way * size.w * 1.25}px, 30px, 60px) rotate(${way * 16}deg)`;
    setTimeout(() => {
      pile.push(pile.shift());
      settle();
      flying = false;
    }, 330);
  }
  $('next-letter').onclick = () => fling(-1);
  for (const item of pile) {
    let grab = null;
    item.sheet.addEventListener('pointerdown', (e) => {
      if (item !== pile[0] || flying) return;
      grab = e.clientX;
      item.sheet.setPointerCapture(e.pointerId);
      item.sheet.style.transition = 'none';
    });
    item.sheet.addEventListener('pointermove', (e) => {
      if (grab === null) return;
      const d = e.clientX - grab;
      item.sheet.style.transform = `translate3d(${d}px, 0, ${14 + Math.min(40, Math.abs(d) * 0.2)}px) rotate(${item.lean + d * 0.03}deg)`;
    });
    const drop = (e) => {
      if (grab === null) return;
      const d = e.clientX - grab;
      grab = null;
      if (Math.abs(d) > 60) fling(Math.sign(d));
      else settle();
    };
    item.sheet.addEventListener('pointerup', drop);
    item.sheet.addEventListener('pointercancel', drop);
  }

  // ── 책 표지의 금박: 하늘의 별자리 그대로 ──
  const foil = PATH.wide.map(([x, y]) => [4 + x * 92, 6 + y * 74]);
  const foilLine = svg('polyline', { points: foil.map((p) => p.join(',')).join(' '), pathLength: 1 });
  const foilDots = foil.map(([cx, cy], i) => svg('circle', { cx, cy, r: i === foil.length - 1 ? 2.3 : 1.3 }));
  $('foil').append(foilLine, ...foilDots);

  // ── 화면 크기에 맞춘 자리와 카메라 길 ──
  const size = {};
  let path = null;
  function layout() {
    const vw = stage.clientWidth;
    const vh = stage.clientHeight;
    const wide = vw >= 700 && vw > vh;
    const short = !wide && vh < 740;
    const gutter = Math.max(vw * 0.05, 16);
    let w = wide ? Math.min(470, (vw - gutter - Math.min(420, vw * 0.4)) / 2, (vh * 0.74) / 1.38) : Math.min(430, vw - 54, (vh * 0.52) / 1.38);
    w = Math.round(w);
    const h = Math.round(w * 1.38);
    const t = Math.round(w * 0.085);
    const line = h / 12;
    const focal = 0.95 * Math.hypot(vw, vh);
    // 넓은 화면에서는 글이 왼쪽에 서고 공책은 오른쪽으로 물러난다
    const aside = wide ? vw / 2 - w - 84 : 0;
    const cap = wide ? vw / 2 + aside - w - gutter - 40 : vw - gutter * 2;
    Object.assign(size, { vw, vh, wide, w, h, t, line, focal, aside, gutter });
    document.documentElement.classList.toggle('narrow', !wide);
    const css = document.documentElement.style;
    for (const [k, v] of Object.entries({ '--w': w, '--h': h, '--t': t, '--line-h': line, '--cap': cap })) css.setProperty(k, `${v}px`);
    stage.style.perspective = `${focal}px`;

    const wallZ = -h / 2 - 0.95 * focal;
    const far = 2.6;
    const eye = 0.45 * vh * far;
    const half = Math.min(vw * 0.36, vh * 0.27) * far;
    const seat = w / 2;
    const win = { x: seat + (wide ? vw * 0.15 : 0) * far, half, sill: eye - (wide ? 0.31 : 0.33) * vh * far, head: eye + (wide ? 0.36 : 0.18) * vh * far };
    size.pileX = 2.3 * w;
    size.tomeX = size.pileX + Math.max(2.1 * w, vw * (wide ? 1.05 : 0));
    size.star = PATH[wide ? 'wide' : 'narrow'].map(([x, y]) => (wide
      ? [gutter + cap + 70 + x * (vw - gutter * 2 - cap - 90), vh * (0.12 + y * 0.8)]
      : [28 + x * (vw - 56), vh * (0.37 + y * 0.5)]));
    stars.forEach((star, i) => {
      star.at = size.star[i];
      buttons[i].style.left = `${star.at[0]}px`;
      buttons[i].style.top = `${star.at[1]}px`;
    });
    thread.setAttribute('points', size.star.map((p) => p.join(',')).join(' '));

    // 바로 위에서 내려다보기. on: 책상의 어디를, 화면 가운데에서 얼마나 비켜(px) 놓을지
    const above = (x, off = aside, lift = 1, pitch = 90, low = 0.115) => {
      const d = focal * lift;
      const down = (wide ? 0.01 : low) * vh;
      const p = pitch * DEG;
      return { x: x - off * lift, y: t + d * Math.sin(p), z: -(down * lift) / Math.sin(p) + d * Math.cos(p), p };
    };
    const single = wide ? vw * 0.17 : 0;
    const left = above(wide ? 0 : -w / 2);
    const right = above(wide ? 0 : w / 2);
    const hero = above(w / 2, wide ? vw * 0.2 : 0, wide ? 1.12 : short ? 1.8 : 1.5, 50);
    if (!wide) hero.z -= (short ? 0.16 : 0.07) * vh * 1.5;
    const hero2 = above(w / 2, wide ? vw * 0.19 : 0, wide ? 1.02 : 1.34, 60);
    const shut = above(w / 2, single, wide ? 1.35 : 1.4, 74);
    const seated = { x: seat, y: eye, z: wallZ + far * focal, p: 0 };
    const beyond = { x: win.x, y: (win.sill + win.head) / 2, z: wallZ - 0.32 * focal, p: -0.52 };
    const pileAt = above(size.pileX, single);
    const tomeOpen = above(size.tomeX + (wide ? 0 : w / 2), aside, wide ? 1 : short ? 1.5 : 1.3, 90, 0.2);
    const tomeShut = above(size.tomeX + w / 2, single, wide ? 1.02 : short ? 1.6 : 1.3, 64, short ? 0.24 : 0.2);
    const end = above(wide ? 0 : 0, aside, wide ? 1.1 : (2.4 * w) / vw, 58);
    const poses = [
      [0, hero], [0.45, hero2], [0.98, right], [1.72, right], [2.08, left], [2.9, left], [3.14, right], [3.84, right], [4.14, left], [4.9, left],
      [5.2, shut], [5.3, shut], [5.62, seated], [5.72, seated], [6.06, beyond], [6.86, { ...beyond, p: -0.56 }],
      [7.12, { ...seated, x: (seat + size.pileX) / 2, p: 0.12 }], [7.4, pileAt], [7.88, pileAt], [8.12, tomeOpen], [8.28, tomeOpen], [8.55, tomeShut], [8.95, tomeShut], [9.5, end], [10, end],
    ];
    const follow = (key) => track(poses.map(([at, pose]) => [at, pose[key]]));
    path = { x: follow('x'), y: follow('y'), z: follow('z'), p: follow('p') };
    // 불빛은 보고 있는 물건을 따라온다
    size.lampX = track([[0, w * 0.3], [0.9, w * 0.1], [4.9, w * 0.05], [5.2, w * 0.35], [6.9, w * 0.35], [7.0, size.pileX - w * 0.2], [7.9, size.pileX - w * 0.2], [8.2, size.tomeX + w * 0.2], [8.95, size.tomeX + w * 0.3], [9.5, 0]]);
    const reach = Math.max(w * 1.75, Math.min(vw * 0.62, w * 2.2));
    size.reach = reach;
    size.wallZ = wallZ;
    size.win = win;
    size.ratio = size.ratio ?? Math.min(devicePixelRatio || 1, 1.6);
    room.resize({ width: vw, height: vh, focal, win, wallZ, reach, grain: Math.max(2300, w * 6.4), ratio: size.ratio });

    // 글자마다 연필 끝이 갈 자리 (왼쪽 장, 책상 좌표)
    size.tips = written.map((b) => {
      let x = b.offsetWidth * 0.7;
      let z = b.offsetHeight * 0.72;
      for (let node = b; node && !node.classList.contains('leaf-face'); node = node.offsetParent) {
        x += node.offsetLeft;
        z += node.offsetTop;
      }
      return { x: x - w, z: z - h / 2 };
    });
    findCaret();
    settle(0);
    if (opened !== null) unfold(opened);
  }

  const project = (cam, x, y, z) => {
    const s = Math.sin(cam.p);
    const c = Math.cos(cam.p);
    const dx = x - cam.x;
    const dy = y - cam.y;
    const dz = z - cam.z;
    const depth = -dy * s - dz * c;
    return [size.vw / 2 + (dx * size.focal) / depth, size.vh / 2 - ((dy * c - dz * s) * size.focal) / depth, size.focal / depth];
  };

  // ── 그날그날의 움직임 ──
  const shutAt = 5.2;
  const turns = {
    cover: track([[0.6, 0], [1.02, 180], [5.0, 180], [shutAt, 0], [9.2, 0], [9.5, 180]]),
    a: track([[1.78, 0], [2.1, 180], [4.92, 180], [5.13, 0], [9.32, 0], [9.62, 180]]),
    b: track([[3.86, 0], [4.18, 180], [4.92, 180], [5.1, 0], [9.38, 0], [9.68, 180]]),
    blank: [0, 1, 2].map((i) => track([[0.74 + i * 0.07, 0], [1.1 + i * 0.07, 180], [4.94, 180], [5.16 - i * 0.015, 0], [9.24 + i * 0.03, 0], [9.55 + i * 0.03, 180]])),
    tome: track([[8.24, 180], [8.55, 0]]),
  };
  const lampAt = track([[0, 1], [5.3, 1], [5.6, 0.55], [6.9, 0.5], [7.25, 0.8], [8.95, 0.8], [9.4, 1], [10, 1]]);
  const ribbonsOut = track([[3.08, 0], [3.3, 1], [3.82, 1], [3.95, 0]]);
  const setCache = new Map();
  /** 바뀌었을 때만 style을 건드린다 */
  function put(node, name, value) {
    if (!setCache.has(node)) setCache.set(node, {});
    const known = setCache.get(node);
    if (known[name] === value) return;
    known[name] = value;
    if (name.startsWith('--')) node.style.setProperty(name, value);
    else node.style[name] = value;
  }
  const lightAt = (x, z, lamp) => {
    const d = ((x - lamp.x) ** 2 + (z - lamp.z) ** 2) / size.reach ** 2;
    return clamp(1.02 - (0.16 + 1.5 * Math.exp(-d * 1.15) * lamp.on), 0, 0.82);
  };
  const faces = [...document.querySelectorAll('#book3d .leaf-face, #book3d .side')];
  const tomeFaces = [...document.querySelectorAll('#tome .leaf-face, #tome .side')];

  let shown = -1;
  let t = 0;
  let blink = 9;
  let gust = 0;
  const pointer = { x: 0, y: 0, dx: 0, dy: 0 };
  const pen = { x: 0, z: 0, y: 0, turn: 14, tilt: 0 };
  let tint = [...skyTint];

  function cross(from, to) {
    const forward = to > from;
    const at = (mark, run) => (from < mark && to >= mark) || (from > mark && to <= mark) ? run() : null;
    at(0.72, () => play('open'));
    for (const mark of [1.86, 3.95, 9.45]) at(mark, () => play('turn'));
    at(5.18, () => play('close'));
    at(8.53, () => play('close'));
    if (forward) at(5.24, () => {
      blink = 0;
      setTimeout(() => play('lamp'), 180);
    });
  }

  function frame(now, dt) {
    const target = where();
    const before = t;
    t = Math.abs(target - t) < 0.0004 ? target : t + (target - t) * (1 - Math.exp(-dt * 7.5));
    if (before !== t && Math.abs(target - t) < 0.8) cross(before, t);
    if (t > 3.16 && mate === null) read('friend', false);
    blink += dt;
    gust += (clamp((t - before) / Math.max(dt, 0.001), -2, 2) * 0.5 + pointer.dx * 0.6 - gust) * (1 - Math.exp(-dt * 2));
    pointer.dx += (pointer.x - pointer.dx) * (1 - Math.exp(-dt * 3));
    pointer.dy += (pointer.y - pointer.dy) * (1 - Math.exp(-dt * 3));
    // 글을 읽고 쓰는 동안에는 카메라가 흔들리지 않는다
    const free = clamp(1 - span(t, 0.7, 1)) + span(t, 5, 5.2) * (1 - span(t, 7.1, 7.4)) + span(t, 8.3, 8.6);
    const cam = {
      x: path.x(t) + pointer.dx * 26 * free,
      y: path.y(t),
      z: path.z(t),
      p: path.p(t) + pointer.dy * 0.02 * free,
    };
    const dip = blink < 0.75 ? Math.max(0, Math.sin(blink * 13)) ** 2 * (1 - blink) : 0;
    const lamp = { x: size.lampX(t) + pointer.dx * 40, z: -size.h * 0.22 + pointer.dy * 26, on: lampAt(t) * (1 - 0.85 * dip) };

    // 방
    const cover = turns.cover(t);
    const openness = (1 - Math.cos(cover * DEG)) / 2;
    const { w, h } = size;
    const none = { box: [0, 0, 0, 0], lift: 0 };
    const nearBook = t < 5.95 || t > 8.9;
    const tomeAngle = turns.tome(t);
    const tomeOpen = (1 - Math.cos(tomeAngle * DEG)) / 2;
    const shadows = [
      nearBook ? { box: [-6 - openness * w, -h / 2 - 6, w + 6, h / 2 + 6], lift: 0.6 } : none,
      t > 6.9 && t < 9.7 ? { box: [size.pileX - w * 0.46, -h * 0.42, size.pileX + w * 0.46, h * 0.42], lift: 0.1 } : none,
      t > 6.9 && t < 9.7 ? { box: [size.tomeX - 6 - tomeOpen * w, -h / 2 - 6, size.tomeX + w + 6, h / 2 + 6], lift: 0.6 } : none,
    ];
    const want = opened === null ? skyTint : stars[opened].rgb;
    tint = tint.map((v, i) => v + (want[i] - v) * (1 - Math.exp(-dt * 2)));
    room.render({
      cam: { x: cam.x, y: cam.y, z: cam.z, pitch: cam.p }, time: now / 1000, pan: (t > 6 && t < 7 ? (t - 6.45) * 0.10 : t >= 7 ? 0.055 : -0.045), fly: span(t, 5.86, 6.2),
      tint, gust, light: lamp, shadows,
    });

    // 책상 위의 물건
    const inside = cam.z > size.wallZ + 60;
    put($('world'), 'visibility', inside ? 'visible' : 'hidden');
    if (inside) {
      $('world').style.transform = `translateZ(${size.focal}px) rotateX(${-cam.p / DEG}deg) translate3d(${-cam.x}px, ${cam.y}px, ${-cam.z}px)`;
      put($('book3d'), 'display', nearBook ? '' : 'none');
      if (nearBook) {
        const book = $('book3d');
        put(book, 'transform', `translate3d(0, ${-size.t}px, 0) rotateX(90deg)`);
        const dark = lightAt(0, 0, lamp);
        for (const face of faces) put(face, '--shade', dark.toFixed(2));
        for (const [node, angle, lift] of [[$('cover'), cover, 8], [$('leaf-a'), turns.a(t), 3], [$('leaf-b'), turns.b(t), 1.5]]) {
          put(node, 'transform', `rotateY(${-angle.toFixed(2)}deg) translateZ(${lift}px)`);
          const turning = Math.sin(angle * DEG);
          if (turning > 0.02) for (const face of node.children) put(face, '--shade', clamp(dark + turning * 0.42).toFixed(2));
        }
        blanks.forEach((strips, i) => {
          const angle = turns.blank[i](t);
          const bend = Math.sin(angle * DEG);
          const moving = bend > 0.01;
          put(strips[0], 'display', moving ? '' : 'none');
          if (!moving) return;
          strips[0].style.transform = `rotateY(${-(angle - bend * 34)}deg) translateZ(${6 - i}px)`;
          strips[0].style.setProperty('--bend', bend.toFixed(2));
          for (const strip of strips.slice(1)) strip.style.transform = `rotateY(${-bend * 15}deg)`;
        });
        const out = ribbonsOut(t);
        put($('ribbons'), 'transform', `translate3d(0, ${((out - 1) * size.line * 3.2).toFixed(1)}px, ${2 - size.t * 0.5}px)`);
        put($('ribbons'), 'visibility', out > 0.02 ? 'visible' : 'hidden');
      }
      const away = t > 6.9 && t < 9.75;
      put($('pile'), 'display', away ? '' : 'none');
      put($('tome'), 'display', away ? '' : 'none');
      if (away) {
        put($('pile'), 'transform', `translate3d(${size.pileX}px, 0, 0) rotateX(90deg)`);
        const tome = $('tome');
        put(tome, 'transform', `translate3d(${size.tomeX}px, ${-size.t}px, 0) rotateX(90deg)`);
        const dark = lightAt(size.tomeX + w * 0.3, 0, lamp);
        const turning = Math.sin(tomeAngle * DEG);
        for (const face of tomeFaces) put(face, '--shade', clamp(dark + (face.parentNode.id === 'tome-cover' ? turning * 0.4 : 0)).toFixed(2));
        put($('tome-cover'), 'transform', `rotateY(${-tomeAngle.toFixed(2)}deg) translateZ(4px)`);
        const gild = span(t, 8.62, 8.84);
        put(foilLine, 'strokeDashoffset', (1 - gild).toFixed(3));
        foilDots.forEach((dot, i) => put(dot, 'opacity', gild > i / foilDots.length ? '1' : '0'));
        put($('tome-cover'), '--gleam', span(t, 8.55, 8.95).toFixed(2));
      }
      movePencil(dt);
    }

    // 하늘
    const night = soft(span(t, 6.0, 6.16)) * (1 - soft(span(t, 6.88, 7.0)));
    put($('heavens'), 'opacity', night.toFixed(3));
    put($('heavens'), 'visibility', night > 0.01 ? 'visible' : 'hidden');
    if (night > 0.01) {
      put($('heavens'), 'transform', `translate(${(-pointer.dx * 10).toFixed(1)}px, ${((1 - soft(span(t, 6.0, 6.3))) * -60).toFixed(1)}px)`);
      buttons.forEach((button, i) => put(button, '--lit', soft(span(t, 6.12 + i * 0.03, 6.2 + i * 0.03)).toFixed(2)));
      put(me, '--lit', soft(span(t, 6.08, 6.14)).toFixed(2));
      put(thread, 'strokeDashoffset', (1 - span(t, 6.2, 6.5)).toFixed(3));
    } else if (opened !== null) fold();
    moveSpark(cam);

    // 글
    words.forEach((word, i) => {
      const p = t - i;
      const inn = i === 0 ? 1 : span(p, 0.06, 0.2);
      const outAt = i === words.length - 1 ? 9 : i === 0 ? 0.42 : 0.84;
      const seen = Math.min(inn, 1 - span(p, outAt, outAt + 0.12));
      put(word, 'opacity', soft(seen).toFixed(3));
      put(word, 'transform', `translateY(${((1 - inn) * 26 - span(p, outAt, outAt + 0.12) * 26).toFixed(1)}px)`);
      word.classList.toggle('off', seen < 0.5);
    });
    page.classList.toggle('marked', t > 3.02);
    put($('bookmark'), 'transform', `translateY(${(-100 + (t / 10) * 100).toFixed(2)}%)`);
    put(stage, '--side', (t > 6 && t < 7 ? 0.25 : 0.62).toString());
    // 지금 장면에 없는 것은 초점과 화면낭독기에서도 뺀다
    mine.inert = !(t > 4.05 && t < 4.95);
    $('ribbons').inert = !(t > 3.15 && t < 3.85);
  }

  function movePencil(dt) {
    const { w, h } = size;
    const pencil = $('pencil');
    const rest = { x: w * 1.3, z: -h * 0.16, y: 8, turn: 16, tilt: 0 };
    let goal = rest;
    const writing = span(t, 2.16, 2.86);
    if (t > 2.04 && t < 2.98) {
      const n = Math.floor(writing * written.length);
      if (n !== shown) {
        const step = n > shown ? 1 : -1;
        for (let i = 0; i < written.length; i++) written[i].classList.toggle('on', i < n);
        if (step > 0 && n > 0 && shown >= 0) stroke(written[n - 1].textContent);
        shown = n;
      }
      const tip = size.tips[clamp(n, 0, written.length - 1)];
      const down = writing > 0 && writing < 1;
      const wiggle = down ? Math.sin(t * 900) * 2.2 : 0;
      goal = { x: tip.x + wiggle, z: tip.z - wiggle, y: size.t + (down ? 9 : 60), turn: -42, tilt: 32 };
    } else {
      const all = t >= 2.98;
      if ((all ? written.length : 0) !== shown) {
        shown = all ? written.length : 0;
        for (const b of written) b.classList.toggle('on', all);
      }
      if (t > 4.1 && t < 4.95 && caret) {
        jot *= Math.exp(-dt * 9);
        goal = { x: caret.x + 6 + Math.sin(performance.now() / 26) * 3 * jot, z: caret.z + Math.cos(performance.now() / 31) * 3 * jot, y: size.t + 10 + (mine.value ? 4 : 26), turn: -42, tilt: 32 };
      }
    }
    const k = 1 - Math.exp(-dt * (goal === rest ? 5 : 16));
    for (const key in pen) pen[key] += (goal[key] - pen[key]) * k;
    const near = t < 5.9 || t > 9;
    put(pencil, 'display', near ? '' : 'none');
    if (near) {
      pencil.style.transform = `translate3d(${pen.x}px, ${-pen.y}px, ${pen.z}px) rotateX(90deg) rotateZ(${pen.turn}deg) rotateX(${pen.tilt}deg)`;
      const height = pen.y - (pen.tilt > 4 ? size.t : 0);
      put(pencil, 'filter', `drop-shadow(${(2 + height * 0.12).toFixed(0)}px ${(3 + height * 0.16).toFixed(0)}px ${(2 + height * 0.1).toFixed(0)}px rgb(0 0 0 / .5))`);
    }
  }

  // 덮은 공책에서 새어 나온 빛이 창밖으로 나가 내 별이 되고, 끝에는 책 표지의 금박이 된다
  function moveSpark(cam) {
    const spark = $('spark');
    const { w, vw, vh, win, wallZ } = size;
    let at = null;
    let alpha = 0;
    let scale = 1;
    if (t > 5.12 && t < 6.2) {
      const p = span(t, 5.2, 6.02);
      const x = w / 2 + (win.x - w / 2) * soft(p);
      const y = size.t + 20 + ((win.sill + win.head) / 2 + 60) * soft(clamp(p * 1.35));
      const z = (wallZ - size.focal * 1.4) * p ** 1.4;
      at = project(cam, x + Math.sin(p * 9) * 60 * (1 - p), y, z);
      const star = stars.at(-1).at;
      const land = soft(span(t, 5.9, 6.1));
      const seen = at[2] > 0 && Number.isFinite(at[0]);
      at = seen ? [at[0] + (star[0] - at[0]) * land, at[1] + (star[1] - at[1]) * land] : star;
      alpha = span(t, 5.14, 5.24) * (1 - span(t, 6.1, 6.18));
      scale = 0.7 + 0.5 * Math.sin(p * Math.PI);
    } else if (t > 6.9 && t < 7.2) {
      const star = stars.at(-1).at;
      const p = span(t, 6.9, 7.16);
      at = [star[0] + (vw * 0.6 - star[0]) * p, star[1] + (vh * 1.1 - star[1]) * p * p];
      alpha = span(t, 6.9, 6.94);
    } else if (t > 8.46 && t < 8.9) {
      const [fx, fy] = foil[0];
      const p = soft(span(t, 8.46, 8.62));
      const g = span(t, 8.62, 8.84);
      const k = Math.min(foil.length - 1.001, g * (foil.length - 1));
      const [ax, ay] = g > 0 ? [0, 1].map((i) => foil[Math.floor(k)][i] + (foil[Math.floor(k) + 1][i] - foil[Math.floor(k)][i]) * (k % 1)) : [fx, fy];
      const cw = w + 7;
      const ch = size.h + 14;
      const spot = project(cam, size.tomeX + cw * (0.19 + 0.67 * (ax / 100)), size.t + 6, -ch / 2 + ch * 0.47 + cw * 0.67 * 0.7 * (ay / 70));
      at = [vw * 1.05 + (spot[0] - vw * 1.05) * p, -80 + (spot[1] + 80) * p];
      alpha = (1 - span(t, 8.84, 8.9));
      scale = 0.75;
    }
    put(spark, 'opacity', alpha.toFixed(2));
    if (at && alpha > 0) spark.style.transform = `translate(${at[0].toFixed(1)}px, ${at[1].toFixed(1)}px) scale(${scale.toFixed(2)})`;
  }

  // ── 내려온 자리를 시간으로 ──
  let edges = [];
  function measure() {
    const top = stage.parentNode.getBoundingClientRect().top + scrollY;
    edges = beats.map((beat) => beat.offsetTop + top);
    const end = top + stage.parentNode.offsetHeight - stage.clientHeight;
    edges.push(end);
  }
  function where() {
    const y = scrollY;
    for (let i = beats.length - 1; i >= 0; i--) if (y >= edges[i]) return i + clamp((y - edges[i]) / (edges[i + 1] - edges[i]));
    return 0;
  }
  const scrollOf = (time) => {
    const i = Math.min(beats.length - 1, Math.floor(time));
    return edges[i] + (edges[i + 1] - edges[i]) * (time - i);
  };
  // 글 안의 링크로 초점이 가면 그 장면으로 데려간다
  words.forEach((word, i) => word.addEventListener('focusin', () => {
    if (word.classList.contains('off')) scrollTo(0, scrollOf(i + (i === 0 ? 0 : 0.5)));
  }));

  $('sound').onclick = async () => {
    const next = !soundOn();
    $('sound').setAttribute('aria-pressed', String(next));
    $('sound').textContent = next ? '소리 끄기' : '소리 켜기';
    await setSound(next);
    if (next) play('turn');
  };
  if (matchMedia('(pointer: fine)').matches) {
    addEventListener('pointermove', (e) => {
      pointer.x = (e.clientX / innerWidth) * 2 - 1;
      pointer.y = (e.clientY / innerHeight) * 2 - 1;
    }, { passive: true });
  }

  tellMine();
  layout();
  measure();
  t = where();
  let width = stage.clientWidth;
  let height = stage.clientHeight;
  new ResizeObserver(() => {
    measure();
    if (stage.clientWidth === width && stage.clientHeight === height) return;
    width = stage.clientWidth;
    height = stage.clientHeight;
    layout();
  }).observe(document.body);
  document.fonts.ready.then(layout);

  let last = 0;
  let slow = 0;
  function tick(now) {
    requestAnimationFrame(tick);
    const dt = Math.min(0.05, (now - last) / 1000);
    const gap = now - last;
    last = now;
    if (document.hidden || stage.getBoundingClientRect().bottom < 0) return;
    frame(now, dt);
    // 느린 기기에서는 방의 해상도부터 낮춘다. 글자는 그대로다
    slow = gap > 24 && gap < 200 ? slow + 1 : Math.max(0, slow - 0.5);
    if (slow > 45 && size.ratio > 0.7) {
      size.ratio = Math.max(0.7, size.ratio * 0.75);
      slow = 0;
      layout();
    }
  }
  requestAnimationFrame(tick);
}

function hsl(h, s, l) {
  const f = (n) => {
    const k = (n + h / 30) % 12;
    return l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1));
  };
  return [f(0), f(8), f(4)];
}
