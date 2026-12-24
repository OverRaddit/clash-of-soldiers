import { useLayoutEffect, useRef, useState } from 'react';
import type { Desert } from '../TableGame';
import { contract, pack, scope } from './Cards';

// The displayed board stays one action behind until its cards have landed.
export function usePlayback(latest: Desert) {
  const root = useRef<HTMLDivElement>(null);
  const [queue, setQueue] = useState([latest]);
  const [shown, next] = queue;
  const move = next?.move;
  const actor = move && shown.seats[move.actor];
  const duplicate =
    actor && move?.drawn && actor.relics.includes(move.drawn)
      ? { name: move.drawn, player: actor.name, count: actor.relics.length, blocked: actor.contract }
      : undefined;
  const [caption, say] = useState('');
  const speed = useRef(1);
  useLayoutEffect(() => {
    setQueue((q) => {
      const tail = q[q.length - 1];
      if (latest.step <= tail.step) return q;
      const incoming = latest.move;
      const match = incoming?.drawn && tail.seats[incoming.actor].relics.includes(incoming.drawn);
      if (
        latest.step !== tail.step + 1 ||
        document.hidden ||
        (matchMedia('(prefers-reduced-motion: reduce)').matches && !match)
      )
        return [latest];
      return [...q, latest];
    });
  }, [latest]);
  useLayoutEffect(() => {
    speed.current = queue.length > 2 || shown.seats.every((s) => s.bot || s.out) ? 0.58 : 1;
  }, [queue, shown]);
  useLayoutEffect(() => {
    if (!next) {
      say('');
      return;
    }
    const board = root.current!;
    const layer = board.querySelector<HTMLElement>('.motion')!;
    const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
    const q = (sel: string) => board.querySelector<HTMLElement>(sel)!;
    const stage = q('#stage'),
      deck = q('#deck'),
      discard = q('#discard');
    const hidden: HTMLElement[] = [];
    const highlighted: HTMLElement[] = [];
    let stopped = false;
    const pause = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms * speed.current));
    function hide(el: HTMLElement) {
      hidden.push(el);
      el.style.visibility = 'hidden';
    }
    function face(name: string) {
      const el = document.createElement('div');
      el.className = 'fly';
      el.append(q('#templates [data-card="' + name + '"]').cloneNode(true));
      layer.append(el);
      return el;
    }
    function position(el: HTMLElement) {
      const r = el.getBoundingClientRect();
      const w =
        el === stage
          ? Math.min(window.innerWidth * 0.245, 125)
          : el.matches('#cargo,.mini,[data-seat]')
            ? Math.min(r.height / 1.41, r.width * 0.55)
            : r.width;
      return [r.left + (r.width - w) / 2, r.top + (r.height - 1.41 * w) / 2, w / 120];
    }
    function frame([x, y, s]: number[], rot = 0) {
      return {
        transform:
          'translate(' + x + 'px,' + y + 'px) scale(' + s + ') perspective(600px) rotateY(' + rot + 'deg)',
      };
    }
    async function fly(name: string, from: HTMLElement, to: HTMLElement, flip = false) {
      const el = face(name),
        start = position(from),
        end = position(to);
      const mid = [(start[0] + end[0]) / 2, (start[1] + end[1]) / 2 - 22, Math.max(start[2], end[2]) * 1.04];
      const animate = async (frames: Keyframe[], ms: number) => {
        const a = el.animate(frames, {
          duration: reduced ? 0 : ms * speed.current,
          fill: 'forwards',
          easing: 'ease-in-out',
        });
        await a.finished.catch(() => {});
      };
      if (flip) {
        const front = el.firstChild!;
        el.replaceChildren(q('#deck .back').cloneNode(true));
        await animate([frame(start), frame(mid, 89)], 170);
        if (stopped) return el;
        el.replaceChildren(front);
        await animate([frame(mid, -89), frame(end)], 180);
      } else await animate([frame(start), frame(mid), frame(end)], 235);
      return el;
    }
    async function toss(name: string, from: HTMLElement) {
      const el = await fly(name, from, discard);
      if (stopped) return;
      layer.querySelector('.landed')?.remove();
      el.classList.add('landed');
    }
    async function resolveDuplicate(
      seat: HTMLElement,
      player: Desert['seats'][number],
      name: string,
      revealed: HTMLElement,
      discarded: string[],
    ) {
      const scene = q('.duplicate-scene');
      const existing = seat.querySelector<HTMLElement>('[data-card="' + name + '"]')!;
      const original = q('.duplicate-scene .original .card');
      const incoming = q('.duplicate-scene .incoming .card');
      const shield = q('.duplicate-scene .encounter .card:last-child');
      const label = player.name + ' · ' + name + ' 중복';
      say(label);
      highlighted.push(existing, revealed.firstElementChild as HTMLElement);
      highlighted.forEach((el) => el.classList.add('duplicate-hit'));
      if (!reduced) await pause(720);
      if (stopped) return;
      hide(existing);
      revealed.remove();
      scene.dataset.phase = 'gather';
      const twins = await Promise.all([fly(name, existing, original), fly(name, stage, incoming)]);
      if (stopped) return;
      twins.forEach((el) => el.remove());
      scene.dataset.phase = 'match';
      if (!reduced) await pause(550);
      if (stopped) return;
      scene.dataset.phase = 'curse';
      say(label + ' · 미이라의 저주' + (player.contract ? '' : ' · 유물 전부 상실'));
      if (player.contract) {
        if (!reduced) await pause(560);
        if (stopped) return;
        const source = seat.querySelector<HTMLElement>('[data-card="' + contract + '"]')!;
        hide(source);
        (await fly(contract, source, shield)).remove();
        if (stopped) return;
        scene.dataset.phase = 'block';
        say(label + ' · 계약으로 막아 기존 유물 ' + player.relics.length + '장 보존');
      }
      await pause(1550);
      if (stopped) return;
      scene.dataset.phase = 'resolve';
      if (player.contract) {
        hide(original);
        (await fly(name, original, existing)).remove();
        if (stopped) return;
        existing.style.visibility = '';
        existing.classList.remove('duplicate-hit');
        existing.classList.add('duplicate-saved');
      }
      // The last discard is the new copy. Move the originals in server order.
      for (const [i, n] of Array.from(discarded.entries())) {
        if (stopped) return;
        const src =
          i === discarded.length - 1
            ? incoming
            : n === contract
              ? shield
              : n === name
                ? original
                : seat.querySelector<HTMLElement>('[data-card="' + n + '"]')!;
        hide(src);
        say(player.name + ' · ' + n + (src === incoming ? ' (새 카드)' : '') + ' 버림');
        await toss(n, src);
        if (stopped) return;
        if (!reduced) await pause(135);
      }
    }
    async function play() {
      const move = next.move;
      if (!move) return;
      const { actor, drawn, type, discarded } = move;
      const seat = q('[data-seat="' + actor + '"]'),
        p = shown.seats[actor];
      const hand = seat.querySelector<HTMLElement>('#cargo,.mini') || seat;
      const intent: Record<string, string> = {
        exit: '조기 철수',
        top: '맨 위에 두기',
        bottom: '맨 아래로 보내기',
        stay: '원정 유지',
        flare: '신호탄 확보',
        supply: '식수 보급',
        discard: '배낭 버림',
        reveal: '즉시 공개',
      };
      say(p.name + ' · ' + (intent[type] || '카드 공개'));
      const pending = q('#stage .card');
      if (pending) {
        if (type === 'top' || type === 'bottom' || type === 'flare') await pause(300);
        if (stopped) return;
        hide(pending);
        if (type === 'supply') {
          const water = q('#water .card:nth-child(' + shown.dry + ')');
          if (water) {
            hide(water);
            (await fly('식수고갈', water, deck)).remove();
          }
        }
        if (stopped) return;
        if (type === 'flare') (await fly(pack, stage, hand)).remove();
        else await toss(shown.phase === 'scope' ? scope : pack, stage);
      }
      if (stopped) return;
      if (!drawn && !pending) await pause(420);
      if (stopped) return;
      if (drawn) {
        const revealed = await fly(drawn, deck, stage, true);
        if (stopped) return;
        say(p.name + ' · ' + drawn);
        if (p.relics.includes(drawn)) {
          // An immediate reveal has already moved the telescope to the discard pile.
          await resolveDuplicate(
            seat,
            p,
            drawn,
            revealed,
            type === 'reveal' ? discarded.slice(1) : discarded,
          );
          return;
        }
        await pause(405);
        if (stopped) return;
        revealed.remove();
        if (drawn === '연료' || drawn === '식수고갈') {
          const target = q((drawn === '연료' ? '#fuel' : '#water') + ' .slot');
          if (target) await fly(drawn, stage, target);
        } else if (discarded.includes(drawn) && (drawn === '화재' || drawn === contract || drawn === pack))
          await toss(drawn, stage);
        else if (!['scope', 'pack'].includes(next.phase)) (await fly(drawn, stage, hand)).remove();
      }
      if (stopped) return;
      if (next.end) {
        say(next.end);
        await pause(550);
      }
      // A settlement can discard several players' cards in one server action.
      for (const [i, old] of Array.from(shown.seats.entries())) {
        const result = next.seats[i].history[shown.round - 1];
        if (old.out || !result) continue;
        const origin = q('[data-seat="' + i + '"]');
        const losses = [
          ...old.relics.slice(result.count),
          ...(old.contract ? [contract] : []),
          ...(old.flare ? ['신호탄'] : []),
        ];
        for (const name of losses) {
          if (stopped) return;
          const src = origin.querySelector<HTMLElement>('[data-card="' + name + '"]') || origin;
          if (src !== origin) hide(src);
          say(old.name + ' · ' + name + ' 버림');
          await toss(name === '신호탄' ? pack : name, src);
        }
      }
    }
    play()
      .catch((e) => console.warn('카드 이동 생략', e))
      .finally(() => {
        if (!stopped) {
          say('');
          setQueue((q) => (q[0] === shown ? q.slice(1) : q));
        }
      });
    return () => {
      stopped = true;
      layer.replaceChildren();
      highlighted.forEach((el) => el.classList.remove('duplicate-hit', 'duplicate-saved'));
      hidden.forEach((el) => (el.style.visibility = ''));
    };
  }, [shown, next]);
  return { root, s: shown, busy: shown.step !== latest.step, caption, duplicate };
}
