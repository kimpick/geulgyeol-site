// 이 사이트의 페이지들이 같이 쓰는 DOM 도우미. 글자는 늘 글자로 넣는다 (innerHTML을 쓰지 않는다)

export const $ = (id) => document.getElementById(id);

/** el('p.fine', '글자', 자식…) */
export function el(spec, ...children) {
  const [tag, ...classes] = spec.split('.');
  const node = document.createElement(tag);
  if (classes.length) node.className = classes.join(' ');
  node.append(...children);
  return node;
}

export function svg(tag, attrs, ...children) {
  const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  node.append(...children);
  return node;
}
