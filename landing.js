// 소개 페이지(index.html). 장면은 film.js, 방과 하늘은 room.js가 그린다.
// 스크립트가 없거나 움직임을 줄인 사람에게는 같은 글이 그림과 함께 보통 페이지로 보인다 (film_gate.js).
import { config } from './site_config.js';
import { $ } from './dom.js';
import { startFilm } from './film.js';
import { canSell, renderSeller } from './seller.js';
import { setupStats, startStats, track } from './stats.js';

for (const node of document.querySelectorAll('[data-price]')) node.textContent = `${config.priceKrw.toLocaleString('ko-KR')}원`;
$('not-yet').hidden = canSell;
renderSeller();

if (document.documentElement.classList.contains('film')) {
  try {
    startFilm({ onMate: (persona) => track('Mate Tried', { persona }) });
    document.documentElement.dataset.film = 'on';
  } catch (error) {
    // 장면을 열지 못하면 보통 페이지로 돌아간다
    console.error(error);
    document.documentElement.classList.remove('film', 'narrow');
  }
}

setupStats();
// 매출 대시보드는 이름이 page_viewed인 것만 방문자로 센다. 바꾸지 않는다
track('page_viewed', { page: 'landing' });
for (const link of document.querySelectorAll('[data-cta]')) {
  link.addEventListener('click', () => track('Landing CTA Clicked', { place: link.dataset.cta, target: link.pathname.split('/').pop() }));
}
startStats();
