// 소개 페이지를 이어지는 장면으로 보여 줄지 먼저 정한다 (그리기 전에 돌아야 화면이 바뀌며 번쩍이지 않는다).
// 움직임 줄이기를 켰거나, WebGL2가 없거나, 주소에 ?still이 있으면 그림이 놓인 보통 페이지로 보인다.
(() => {
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches || new URLSearchParams(location.search).has('still');
  const gl = !still && document.createElement('canvas').getContext('webgl2');
  if (gl) {
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    document.documentElement.classList.add('film');
    // 장면 코드를 끝내 받지 못하면 빈 화면 대신 보통 페이지를 보인다
    setTimeout(() => document.documentElement.dataset.film || document.documentElement.classList.remove('film'), 8000);
  }
})();
