// 소개 페이지의 소리와 진동. 처음에는 꺼져 있고, 켜기를 누른 뒤에만 파일을 받는다.
// 소리는 앱의 것과 같다 (docs/SOUNDS.md). 연필은 획의 모양마다 다른 녹음이다.

const FILES = {
  vertical: ['stroke_vertical_1', 'stroke_vertical_3'],
  horizontal: ['stroke_horizontal_1', 'stroke_horizontal_2'],
  circle: ['stroke_circle_1', 'stroke_circle_3'],
  open: ['book_open_1'],
  turn: ['page_turn_1', 'page_turn_2'],
  close: ['book_close'],
  lamp: ['lamp_1'],
};
const VOLUME = { open: 0.9, close: 1, lamp: 0.9, turn: 0.8 };

let context = null;
let on = false;
const buffers = {};

export const soundOn = () => on;

export async function setSound(next) {
  on = next;
  if (!on) return;
  if (!context) {
    context = new AudioContext();
    await Promise.all(Object.entries(FILES).map(async ([name, files]) => {
      buffers[name] = await Promise.all(files.map(async (file) => {
        const response = await fetch(`sfx/${file}.mp3`);
        return context.decodeAudioData(await response.arrayBuffer());
      }));
    }));
  }
  await context.resume();
}

export function play(name, volume = VOLUME[name] ?? 0.55) {
  const takes = buffers[name];
  if (!on || !takes) return;
  const source = context.createBufferSource();
  const gain = context.createGain();
  source.buffer = takes[Math.floor(Math.random() * takes.length)];
  source.playbackRate.value = 0.94 + Math.random() * 0.12;
  gain.gain.value = volume;
  source.connect(gain).connect(context.destination);
  source.start();
}

const LEAD = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ';
const VOWEL = 'ㅏㅐㅑㅒㅓㅔㅕㅖㅗㅘㅙㅚㅛㅜㅝㅞㅟㅠㅡㅢㅣ';
const TAIL = ' ㄱㄲㄳㄴㄵㄶㄷㄹㄺㄻㄼㄽㄾㄿㅀㅁㅂㅄㅅㅆㅇㅈㅊㅋㅌㅍㅎ';

/** 글자에서 마지막에 그은 획의 모양 */
export function strokeOf(char) {
  let last = char;
  const code = char.charCodeAt(0) - 0xac00;
  if (code >= 0 && code < 11172) last = code % 28 ? TAIL[code % 28] : VOWEL[Math.floor(code / 28) % 21];
  if ('ㅇㅎ'.includes(last)) return 'circle';
  if ('ㅏㅐㅑㅒㅓㅔㅕㅖㅣㅘㅙㅚㅝㅞㅟㅢㅅㅈㅊㅆ'.includes(last)) return 'vertical';
  if (LEAD.includes(last) || VOWEL.includes(last)) return 'horizontal';
  return Math.random() < 0.5 ? 'vertical' : 'horizontal';
}

/** 한 글자 긋기: 소리와 아주 짧은 진동 */
export function stroke(char, volume) {
  if (!on || !char.trim()) return;
  play(strokeOf(char), volume);
  navigator.vibrate?.(8);
}
