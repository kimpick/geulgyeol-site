// 발치의 판매자 정보 (#seller). 값은 site_config.js에서 온다. 전자상거래법이 정한 표시라 파는 페이지마다 둔다.
import { config } from './site_config.js';
import { sellerReady } from './book_layout.js';
import { $, el } from './dom.js';

/** 판매자 정보가 다 차야 판다 */
export const canSell = sellerReady(config.seller);

export function renderSeller() {
  const { name, owner, bizNo, mailOrderNo, address, phone, email } = config.seller;
  const link = (text, href) => Object.assign(el('a', text), { href });
  const rows = [
    ['상호', name],
    ['대표자', owner],
    ['사업자등록번호', bizNo && el('span', `${bizNo} `, Object.assign(
      link('사업자정보 확인', `https://www.ftc.go.kr/bizCommPop.do?wrkr_no=${bizNo.replace(/\D/g, '')}`), { target: '_blank', rel: 'noopener' }))],
    ['판매자 구분', canSell && !bizNo && '개인 (사업자등록 없음)'],
    ['통신판매업신고', mailOrderNo],
    ['주소', address],
    ['전화', phone && link(phone, `tel:${phone.replace(/[^\d+]/g, '')}`)],
    ['이메일', email && link(email, `mailto:${email}`)],
    ['호스팅 제공자', 'GitHub, Inc.'],
  ].filter(([, value]) => value);
  const list = el('dl');
  for (const [term, value] of rows) list.append(el('dt', term), el('dd', value));
  if (!canSell) $('seller').append(el('p', '아직 판매를 준비하고 있어요. 판매를 시작할 때 판매자 정보를 모두 적을게요.'));
  $('seller').append(list);
}
