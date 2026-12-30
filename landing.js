// 소개 페이지(index.html). 공책에 글이 적히고, 끈을 바꾸면 그 글벗의 말로 다시 적힌다.
// 스크립트가 없어도 글은 모두 읽힌다: HTML에 다 적혀 있고 여기서는 적히는 모습만 더한다.
import { config } from './site_config.js';
import { $, svg } from './dom.js';
import { canSell, renderSeller } from './seller.js';
import { setupStats, startStats, track } from './stats.js';

/** 보여 드리려고 쓴 예시. 말투는 supabase/prompts의 글벗과 같은 존댓말 */
const REPLIES = {
  friend: $('reply').textContent,
  editor: '숨 쉬는 일을 맨 끝에 두셨네요. 답답했다고 쓰지 않아도 그 앞의 시간이 다 읽혀요. 이 순서는 그대로 두세요.',
  companion: '저는 바람이 먼저 들어왔다는 데서 멈췄어요. 왜 나보다 바람이 먼저였을까요? 누구를 기다리고 계셨나요?',
};
const LETTER_MS = 45;
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
const wait = (ms) => new Promise((done) => setTimeout(done, ms));

/** 노드의 글자를 하나씩 감싸 숨긴다. 자리는 처음부터 잡혀 있어 줄이 흔들리지 않는다 */
function hideLetters(node) {
  const letters = [];
  const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
  const texts = [];
  while (walker.nextNode()) texts.push(walker.currentNode);
  for (const text of texts) {
    // 낱말이 줄 끝에서 갈라지지 않게 낱말째로 묶는다
    const parts = text.data.split(/(\s+)/).filter(Boolean).map((word) => {
      if (/^\s+$/.test(word)) return word;
      const box = Object.assign(document.createElement('span'), { className: 'word' });
      for (const c of word) {
        const letter = Object.assign(document.createElement('span'), { className: 'pen-stroke', textContent: c });
        letters.push(letter);
        box.append(letter);
      }
      return box;
    });
    text.replaceWith(...parts);
  }
  return letters;
}

let turn = 0;

async function write(letters, mine) {
  for (const letter of letters) {
    if (mine !== turn) return false;
    letter.classList.add('on');
    await wait(LETTER_MS);
  }
  return true;
}

function circle(mate) {
  for (const mark of document.querySelectorAll('.writing mark')) {
    const on = mark.dataset.mark === mate;
    mark.classList.toggle('on', on);
    if (on) mark.dataset.mate = mate;
  }
}

async function read(mate, mine) {
  const reply = $('reply');
  reply.dataset.mate = mate;
  reply.textContent = REPLIES[mate];
  if (still) return circle(mate);
  const letters = hideLetters(reply);
  circle(mate);
  await wait(500);
  await write(letters, mine);
}

for (const button of document.querySelectorAll('.mates button')) {
  button.onclick = () => {
    for (const b of document.querySelectorAll('.mates button')) b.setAttribute('aria-pressed', String(b === button));
    for (const letter of document.querySelectorAll('#writing .pen-stroke')) letter.classList.add('on');
    read(button.dataset.mate, ++turn);
    track('Mate Tried', { persona: button.dataset.mate });
  };
}

async function open() {
  if (still) return circle('friend');
  const mine = ++turn;
  const writing = hideLetters($('writing'));
  hideLetters($('reply'));
  await document.fonts.ready;
  await wait(400);
  if (await write(writing, mine)) await read('friend', mine);
}

// ── 밤하늘: 볼 때마다 같은 자리에 뜨게 정해진 씨앗으로 뿌린다 ──

function drawStars() {
  let seed = 7;
  const next = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const sky = $('stars');
  for (let i = 0; i < 130; i++) {
    sky.append(svg('circle', { cx: (next() * 1200).toFixed(1), cy: (40 + next() * 620).toFixed(1), r: (0.4 + next() * 1.1).toFixed(2), fill: '#dfe4ff', opacity: (0.25 + next() * 0.6).toFixed(2) }));
  }
  const days = [[40, 190, '#cfd8ff'], [160, 120, '#ffd9a0'], [290, 165, '#cfd8ff'], [410, 85, '#ffb8a8'], [540, 130, '#bfe8d8'], [680, 70, '#ffd9a0']];
  sky.append(svg('polyline', { points: days.map(([x, y]) => `${x},${y}`).join(' ') }));
  for (const [x, y, light] of days) {
    sky.append(svg('circle', { cx: x, cy: y, r: 13, fill: light, opacity: 0.12 }), svg('circle', { cx: x, cy: y, r: 3.2, fill: light }));
  }
}

for (const node of document.querySelectorAll('[data-price]')) node.textContent = `${config.priceKrw.toLocaleString('ko-KR')}원`;
$('not-yet').hidden = canSell;
renderSeller();
drawStars();
open();

setupStats();
// 매출 대시보드는 이름이 page_viewed인 것만 방문자로 센다. 바꾸지 않는다
track('page_viewed', { page: 'landing' });
for (const link of document.querySelectorAll('[data-cta]')) {
  link.addEventListener('click', () => track('Landing CTA Clicked', { place: link.dataset.cta, target: link.pathname.split('/').pop() }));
}
startStats();
