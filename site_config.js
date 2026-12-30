// 소개 페이지(index.html)와 책으로 엮기 페이지(book.html)의 설정. 이 파일은 누구나 볼 수 있다. 비밀값을 넣지 않는다.
// - supabaseAnonKey: 앱에도 들어가는 공개 키. 자료는 RLS가 지킨다
// - amplitudeKey: 앱과 페이지에 넣는 공개 키(보내기 전용). 비어 있으면 방문 통계를 아예 불러오지 않는다
// - amplitudeFrom: 고친 개인정보처리방침의 시행일. 이날(한국 시각)이 되기 전에는 묻지도 보내지도 않는다
// - seller: name, owner, address, phone, email이 모두 차야 결제 단추가 열린다. mailOrderNo는 나중에 채워도 된다.
//   bizNo는 사업자등록을 했으면 반드시 적는다. 비워 두면 "개인 (사업자등록 없음)"이라고 보인다
export const config = {
  supabaseUrl: 'https://ecohldxffohrlvcbffns.supabase.co',
  supabaseAnonKey: 'sb_publishable_6V4wDzLBA5eU1iRQDDkrZg_X3UWS524',
  amplitudeKey: 'd60d0b201a2c78296f5ac866d0fb6fa3',
  amplitudeFrom: '2027-01-08',
  priceKrw: 4900,
  seller: { name: '', owner: '', bizNo: '', mailOrderNo: '', address: '', phone: '', email: '' },
};
