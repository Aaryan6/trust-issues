// Trust Issues - every room, as data.
//
// A room is { title, ents, trig } plus optional room / spawn / env.
//   Coordinates are in a 640x360 frame. The usual corridor has its floor at y=250.
//   Entities: pit, block, spike, saw, spring, beam, door, text.
//   Triggers: when(condition, ...actions). x uses the player's centre, y their feet.
//   Run `node tools/solve.js` after editing: it proves each room can still be finished.
(function (root) {
  const F = 250, C = 110;                                   // floor and ceiling of the usual corridor
  const ROOM = { x: 20, y: C, w: 600, h: F - C };
  const T = 310;                                            // floor of a tall room
  const TALL = { x: 20, y: 50, w: 600, h: T - 50 };

  // --- entities
  const pit = (id, x, w, o) => ({ t: 'pit', id, x, w, ...o });
  const block = (id, x, y, w, h, o) => ({ t: 'block', id, x, y, w, h, ...o });
  const door = (x = 572, floor = F, o) => ({ t: 'door', id: 'door', x, y: floor - 32, w: 22, h: 32, ...o });
  const up = (id, x, w, floor = F) => ({ t: 'spike', id, x, y: floor - 14, w, h: 14, dir: 'u' });
  const upHid = (id, x, w, floor = F) => ({ t: 'spike', id, x, y: floor, w, h: 14, dir: 'u', rest: floor });
  const down = (id, x, w, ceil = C) => ({ t: 'spike', id, x, y: ceil, w, h: 14, dir: 'd' });
  const downHid = (id, x, w, ceil = C) => ({ t: 'spike', id, x, y: ceil - 14, w, h: 14, dir: 'd', rest: ceil - 14 });
  const saw = (id, x, y, r, o) => ({ t: 'saw', id, x, y, r, ...o });
  const orbit = (id, ox, oy, or, os, ph, r) => ({ t: 'saw', id, x: ox, y: oy, ox, oy, or, os, ph, r });
  const spring = (id, x, floor, pow) => ({ t: 'spring', id, x, y: floor - 8, w: 26, h: 8, pow });
  const beam = (id, x) => ({ t: 'beam', id, x, y: C, w: 10, h: F - C });
  const text = (s, x, y, o) => ({ t: 'text', s, x, y, ...o });

  // --- triggers and actions
  const when = (c, ...a) => ({ c, a });
  const past = (x, o) => ({ x: [x, 999], ...o });
  const at = (a, b, o) => ({ x: [a, b], ...o });
  const to = (id, goal, d, o) => ({ id, to: goal, d, ...o });
  const pop = (id, o, floor = F) => ({ id, to: { y: floor - 14 }, d: 0.07, sfx: 'spike', ...o });
  const drop = (id, o, ceil = C) => ({ id, to: { y: ceil }, d: 0.07, sfx: 'spike', ...o });
  const env = (e, o) => ({ env: e, ...o });
  const slam = (id, y, d, at0 = 0) => [to(id, { y }, d, { at: at0, ease: 'in', sfx: 'whoosh' }), { sfx: 'thud', at: at0 + d }];

  // The door jumps over your head. It cannot be used until it lands.
  const leap = x => [
    to('door', { x }, 0.5, { sfx: 'whoosh' }), { id: 'door', set: { fake: 1 } }, { id: 'door', set: { fake: 0 }, at: 0.5, sfx: 'thud' },
    to('door', { y: F - 104 }, 0.25, { ease: 'out' }), to('door', { y: F - 32 }, 0.25, { at: 0.25, ease: 'in' }),
  ];

  const WORLDS = [
    {
      name: 'The Floor', wall: '#7a3b12', air: '#f2a541', ink: '#23100a', lite: '#fff1d0',
      levels: [
        {
          title: 'Just walk to the door',
          ents: [pit('a', 430, 0), door(), text('Arrow keys or WASD to move and jump', 225, 292, { touch: 'Use the buttons to move and jump' })],
          trig: [when(past(425), to('a', { w: 60 }, 0.08, { sfx: 'rumble' }))],
        },
        {
          title: 'A perfectly ordinary gap',
          ents: [pit('a', 250, 60), pit('b', 500, 0), door()],
          trig: [
            when(at(170, 262, { jump: 1 }), to('a', { x: 312 }, 0.22, { sfx: 'rumble' })),
            when(past(474), to('b', { w: 50 }, 0.08, { sfx: 'rumble' })),
          ],
        },
        {
          title: 'It likes you',
          ents: [pit('a', 330, 48, { lo: 24, hi: 520 }), door()],
          trig: [
            when(past(110), { id: 'a', set: { chase: 80 }, sfx: 'rumble' }),
            when(past(440), { id: 'a', set: { chase: 135 }, sfx: 'rumble' }),
          ],
        },
        {
          title: 'Do not stop',
          ents: [pit('a', 60, 0), block('s', 270, F - 24, 40, 60), block('w', 500, F, 24, 60), pit('b', 385, 0), door()],
          trig: [
            when(past(95), to('a', { w: 455 }, 3.45, { sfx: 'rumble' })),
            when(past(345), to('b', { w: 34 }, 0.06, { sfx: 'rumble' })),
            when(past(455), to('w', { y: F - 36 }, 0.1, { sfx: 'thud' })),
          ],
        },
        {
          title: 'Stepping stones',
          ents: [
            pit('p', 140, 360), block('p1', 172, F, 50, 14), block('p2', 262, F, 50, 14), block('p3', 352, F, 50, 14),
            block('p4', 440, F, 44, 14), pit('e', 526, 0), door(584),
          ],
          trig: [
            when({ on: 'p2' }, to('p2', { y: 460 }, 0.6, { at: 0.28, ease: 'in', sfx: 'rumble' })),
            when(at(250, 330, { jump: 1 }), to('p3', { x: 386 }, 0.2)),
            when({ on: 'p4' }, to('p4', { y: 460 }, 0.6, { at: 0.12, ease: 'in', sfx: 'rumble' })),
            when(past(516), to('e', { w: 44 }, 0.09, { sfx: 'rumble' })),
          ],
        },
      ],
    },
    {
      name: 'Spikes', wall: '#7b1e2b', air: '#f08a6b', ink: '#22060c', lite: '#ffe9dc',
      levels: [
        {
          title: 'One small spike',
          ents: [up('a', 296, 20), upHid('b', 352, 40), upHid('c', 520, 30), door()],
          trig: [when(at(215, 330, { jump: 1 }), pop('b', { at: 0.18 })), when(past(486), pop('c'))],
        },
        {
          title: 'Mind your head',
          ents: [
            down('a', 170, 30), down('b', 260, 30), down('c', 350, 30), down('d', 440, 30), upHid('e', 440, 30), upHid('f', 505, 26), door(),
          ],
          trig: [
            when(past(124), to('a', { y: F }, 0.34, { ease: 'in', sfx: 'whoosh' })),
            when(past(262), to('b', { y: F }, 0.3, { ease: 'in', sfx: 'whoosh' })),
            when(past(303), to('c', { y: F }, 0.34, { ease: 'in', sfx: 'whoosh' })),
            when(past(415), pop('e')),
            when(past(482), pop('f')),
          ],
        },
        {
          title: 'Commuter traffic',
          ents: [up('a', 560, 26), upHid('b', 24, 30), up('c', 530, 20), door()],
          trig: [
            when(past(80), to('a', { x: 28 }, 2.3, { mode: 'yoyo', sfx: 'whoosh' })),
            when(past(300), pop('b'), to('b', { x: 480 }, 1.75, { at: 0.1, mode: 'yoyo', sfx: 'whoosh' })),
            when(past(478), to('c', { x: 470 }, 0.35, { sfx: 'whoosh' })),
          ],
        },
        {
          title: 'Small hops only',
          ents: [
            block('lid', 170, C - 20, 310, 100), up('a', 250, 14), up('b', 350, 14), downHid('x', 262, 44, 190), downHid('y', 340, 70, 190),
            upHid('z', 436, 16), door(),
          ],
          trig: [
            when(at(195, 260, { jump: 1 }), drop('x', { at: 0.08 }, 190)),
            when(at(290, 360, { jump: 1 }), drop('y', {}, 190)),
            when(past(408), pop('z')),
          ],
        },
        {
          title: 'Keep up',
          ents: [
            ...Array.from({ length: 13 }, (_, i) => upHid('w' + i, 26 + i * 36, 34)),
            upHid('m', 300, 22), upHid('n', 425, 22),
            { t: 'spike', id: 'r', x: 620, y: F - 60, w: 14, h: 44, dir: 'l' }, door(),
          ],
          trig: [
            when(past(90), ...Array.from({ length: 13 }, (_, i) => pop('w' + i, { at: 0.22 + i * 0.255 }))),
            when(past(258), pop('m')),
            when(past(384), pop('n')),
            when(past(480), to('r', { x: 520 }, 0.16, { sfx: 'whoosh' }), to('r', { x: 640 }, 0.5, { at: 0.55 })),
          ],
        },
      ],
    },
    {
      name: 'Walls', wall: '#3f4a12', air: '#c9cc5a', ink: '#14180a', lite: '#fbfbdc',
      levels: [
        {
          title: 'The ceiling is tired',
          ents: [
            block('a', 170, C - 160, 70, 160), block('b', 300, C - 160, 70, 160), block('c', 430, C - 160, 90, 160), door(),
          ],
          trig: [
            when(past(150), ...slam('a', F - 160, 0.16), to('a', { y: C - 160 }, 0.7, { at: 0.55 })),
            when(past(262), ...slam('b', F - 160, 0.16, 0.5), to('b', { y: C - 160 }, 0.7, { at: 1.1 })),
            when(past(418), ...slam('c', F - 160, 0.2), to('c', { y: C - 160 }, 0.8, { at: 0.6 })),
          ],
        },
        {
          title: 'Pushy',
          ents: [
            block('push', -580, C, 600, F - C), block('s1', 210, F - 26, 30, 60), pit('p', 330, 44), block('s2', 520, F, 22, 80), door(),
          ],
          trig: [
            when(past(85), to('push', { x: -70 }, 4.1, { sfx: 'rumble' })),
            when(at(285, 345, { jump: 1 }), to('p', { x: 368 }, 0.2, { sfx: 'rumble' })),
            when(past(478), to('s2', { y: F - 40 }, 0.1, { sfx: 'thud' })),
          ],
        },
        {
          title: 'Stairs, allegedly',
          ents: [
            block('s1', 220, F - 24, 60, 40), block('s2', 280, F - 48, 60, 64), block('s3', 340, F - 72, 80, 88), pit('p', 340, 0),
            block('ledge', 420, F - 72, 200, 72), block('st', 470, C - 90, 50, 90), door(580, F - 72),
          ],
          trig: [
            when({ on: 's2' }, to('s3', { y: 460 }, 0.35, { at: 0.12, ease: 'in', sfx: 'rumble' }), to('p', { w: 80 }, 0.01, { at: 0.12 })),
            when(past(446, { y: [0, F - 60] }), ...slam('st', F - 72 - 90, 0.14), to('st', { y: C - 100 }, 0.6, { at: 0.5 })),
          ],
        },
        {
          title: 'Going up', room: TALL, spawn: [50, T],
          ents: [
            block('lift', 200, T - 6, 64, 14), down('sp', 190, 90, 50), block('a', 330, 170, 74, 14), block('b', 404, 170, 216, 140),
            upHid('z', 490, 26, 170), door(580, 170),
          ],
          trig: [
            when({ on: 'lift' }, to('lift', { y: 66 }, 1.7, { at: 0.1, ease: 'in', sfx: 'rumble' }), to('lift', { y: T - 6 }, 1.2, { at: 2.6 })),
            when({ on: 'a' }, to('a', { y: 460 }, 0.6, { at: 0.2, ease: 'in', sfx: 'rumble' })),
            when(past(458, { y: [0, 172] }), pop('z', {}, 170)),
          ],
        },
        {
          title: 'Do not jump now',
          ents: [
            block('lid', 20, C - 200, 600, 200), block('s', 190, F - 22, 30, 60), pit('p', 300, 46), upHid('u', 392, 20), door(),
          ],
          trig: [
            when(past(90), to('lid', { y: -14 }, 2.4, { sfx: 'rumble' })),
            when(past(356), pop('u')),
            when(past(450), to('lid', { y: F - 200 - 24 }, 0.1, { sfx: 'thud' })),
          ],
        },
      ],
    },
    {
      name: 'Springs', wall: '#0e4f4a', air: '#63c9a8', ink: '#04201e', lite: '#e6fff4',
      levels: [
        {
          title: 'Boing',
          ents: [
            spring('a', 205, F, 470), block('w', 270, F - 84, 34, 84), downHid('h', 180, 70), spring('b', 420, F + 8, 520), down('k', 395, 90), door(),
          ],
          trig: [
            when(at(190, 245, { y: [0, F - 60] }), drop('h', { at: 0.12 })),
            when(past(404, { y: [F - 40, F + 9] }), to('b', { y: F - 8 }, 0.05, { sfx: 'spring' })),
          ],
        },
        {
          title: 'Come back here', room: TALL, spawn: [60, T],
          ents: [spring('a', 226, T, 560), pit('p', 262, 150), upHid('u', 470, 24, T), door(572, T)],
          trig: [
            when(at(172, 262, { name: 'fled' }), to('a', { x: 90 }, 0.28, { ease: 'out', sfx: 'whoosh' })),
            when(at(20, 128, { need: 'fled' }), to('a', { x: 226 }, 0.28, { ease: 'out', sfx: 'whoosh' })),
            when(past(436), pop('u', {}, T)),
          ],
        },
        {
          title: 'Nothing here at all',
          ents: [
            spring('a', 160, F + 8, 500), spring('b', 300, F + 8, 500), spring('c', 440, F + 8, 500),
            down('s1', 150, 110), down('s2', 300, 60), down('s3', 400, 60), door(),
          ],
          trig: [
            when(past(166), to('a', { y: F - 8 }, 0.05)),
            when(past(306), to('b', { y: F - 8 }, 0.05)),
            when(past(420), to('c', { y: F - 8 }, 0.05), to('c', { x: 480 }, 0.25, { at: 0.05 })),
          ],
        },
        {
          title: 'Pogo', room: TALL, spawn: [50, T],
          ents: [
            pit('p', 120, 380), block('b1', 170, T, 34, 90), spring('s1', 174, T, 420), block('b2', 290, T, 34, 90), spring('s2', 294, T, 420),
            block('b3', 400, T, 34, 90), spring('s3', 404, T, 420), upHid('u', 512, 24, T), door(580, T),
          ],
          trig: [
            when(at(280, 345, { y: [0, T - 30] }), to('b3', { x: 430 }, 0.3, { sfx: 'rumble' }), to('s3', { x: 434 }, 0.3)),
            when(past(440), pop('u', {}, T)),
          ],
        },
        {
          title: 'The door is upstairs', room: TALL, spawn: [50, T],
          ents: [
            spring('a', 120, T, 520), block('p1', 180, 220, 110, 14), spring('b', 256, 220, 460), block('p2', 340, 150, 280, 14),
            upHid('u', 520, 30, T), upHid('v', 430, 20, 150), door(580, 150),
          ],
          trig: [
            when(past(400, { y: [0, 152] }), pop('v', {}, 150)),
            when(past(520, { y: [0, 152] }), to('door', { y: T - 32 }, 0.5, { ease: 'in', sfx: 'whoosh' }), { sfx: 'thud', at: 0.5 }),
            when(past(470, { y: [200, 320] }), pop('u', {}, T)),
          ],
        },
      ],
    },
    {
      name: 'Saws', wall: '#1f3a5f', air: '#86b6db', ink: '#07121f', lite: '#eef7ff',
      levels: [
        {
          title: 'It copies you',
          ents: [saw('a', 320, F - 8, 18), saw('b', 480, C - 24, 18), door()],
          trig: [
            when(at(190, 330, { jump: 1, rep: 1.25 }), to('a', { y: F - 76 }, 0.2, { ease: 'out', sfx: 'whoosh' }), to('a', { y: F - 8 }, 0.25, { at: 0.95, ease: 'in' })),
            when(past(440), to('b', { y: F - 10 }, 0.26, { ease: 'in', sfx: 'whoosh' }), to('b', { y: C - 24 }, 0.6, { at: 0.7 })),
          ],
        },
        {
          title: 'Two lanes',
          ents: [saw('a', 0, F - 6, 13), saw('b', 640, F - 50, 13), saw('c', 640, F - 6, 13), door()],
          trig: [
            when(past(90), to('a', { x: 660 }, 2.7, { mode: 'loop', sfx: 'whoosh' })),
            when(past(180), to('b', { x: -20 }, 3.1, { mode: 'loop', sfx: 'whoosh' })),
            when(past(400), to('c', { x: -20 }, 2.6, { mode: 'loop', sfx: 'whoosh' })),
          ],
        },
        {
          title: 'Round and round',
          ents: [
            block('m1', 186, 172, 22, 22), orbit('a', 197, 183, 52, 2.6, 0, 13), block('m2', 326, 172, 22, 22), orbit('b', 337, 183, 52, -2.6, 1, 13),
            block('m3', 466, 172, 22, 22), orbit('c', 477, 183, 52, 2.6, 2, 13), orbit('d', 477, 183, 52, 2.6, 5.14, 13), door(),
          ],
          trig: [
            when(past(275), { id: 'b', set: { os: 3.4 }, sfx: 'whoosh' }),
            when(past(420), { id: 'c', set: { os: -2.2 } }, { id: 'd', set: { os: -2.2 }, sfx: 'whoosh' }),
          ],
        },
        {
          title: 'Scenic ferry',
          ents: [
            pit('p', 140, 350), block('f', 150, F, 64, 12), saw('a', 270, C, 15), saw('b', 360, F + 30, 15), saw('c', 530, F + 20, 12), door(584),
          ],
          trig: [
            when({}, to('a', { y: F + 40 }, 1.1, { mode: 'yoyo', ease: 'io' }), to('b', { y: C }, 1.1, { mode: 'yoyo', ease: 'io' })),
            when({ on: 'f' }, to('f', { x: 366 }, 2.6, { at: 0.2, sfx: 'rumble' }), to('f', { y: 460 }, 0.7, { at: 2.95, ease: 'in', sfx: 'rumble' })),
            when(past(480), to('c', { y: F - 6 }, 0.12, { sfx: 'whoosh' })),
          ],
        },
        {
          title: 'Bigger one',
          ents: [saw('big', -70, F - 58, 62), block('s', 210, F - 24, 30, 60), pit('p', 330, 0), up('u', 440, 18), block('w', 520, F, 20, 80), door()],
          trig: [
            when(past(95), to('big', { x: 470 }, 3.65, { sfx: 'rumble' }), to('big', { x: -90 }, 1.2, { at: 4.2 })),
            when(past(300), to('p', { w: 52 }, 0.08, { sfx: 'rumble' })),
            when(past(480), to('w', { y: F - 38 }, 0.1, { sfx: 'thud' })),
          ],
        },
      ],
    },
    {
      name: 'Gravity', wall: '#3c2466', air: '#b39ae0', ink: '#140a26', lite: '#f6f0ff',
      levels: [
        {
          title: 'This way up',
          ents: [beam('a', 200), pit('p', 260, 210), pit('q', 372, 0, { side: 'c' }), beam('b', 500), upHid('u', 530, 24), door(580)],
          trig: [
            when(past(362, { g: -1 }), to('q', { w: 50 }, 0.08, { sfx: 'rumble' })),
            when(past(505), pop('u', { at: 0.1 })),
          ],
        },
        {
          title: 'Jumping is cancelled', env: { jflip: 1 },
          ents: [up('a', 160, 70), down('b', 290, 70), up('c', 420, 60), pit('q', 446, 0, { side: 'c' }), door()],
          trig: [when(past(438, { g: -1 }), to('q', { w: 40 }, 0.1, { at: 0.12, sfx: 'rumble' }))],
        },
        {
          title: 'Sweeper',
          ents: [beam('a', 420), up('u1', 200, 20), down('d1', 280, 24), up('u2', 390, 20), down('d2', 470, 24), door()],
          trig: [when(past(100), to('a', { x: 60 }, 1.5, { mode: 'yoyo', sfx: 'whoosh' }))],
        },
        {
          title: 'Door on the ceiling',
          ents: [
            beam('a', 250), pit('p', 320, 150), { t: 'door', id: 'door', x: 572, y: C, w: 22, h: 32, flip: 1 }, downHid('d', 390, 24),
            beam('b', 700), upHid('u', 536, 24),
          ],
          trig: [
            when(past(352, { g: -1 }), drop('d')),
            when(past(500, { g: -1 }), to('door', { y: F - 32 }, 0.12, { sfx: 'whoosh' }), { id: 'door', set: { flip: 0 } }, to('b', { x: 480 }, 0.001, { at: 0.35 }), pop('u', { at: 0.4 })),
          ],
        },
        {
          title: 'Every second or so',
          ents: [up('a', 170, 60), down('b', 270, 60), up('c', 370, 60), down('d', 460, 50), upHid('e', 530, 20), door()],
          trig: [
            when({ at: 0.9, rep: 1.05 }, env({ g: 'flip' })),
            when(past(500, { g: 1, gnd: 1 }), pop('e', { at: 0.2 })),
          ],
        },
      ],
    },
    {
      name: 'Controls', wall: '#6e1650', air: '#ee8fbe', ink: '#22061a', lite: '#fff0f7',
      levels: [
        {
          title: 'Right is wrong', env: { inv: -1 }, spawn: [100, F],
          ents: [pit('a', 34, 46), pit('b', 390, 56), door()],
          trig: [when(past(345), env({ inv: 1 }, { sfx: 'flip' }))],
        },
        {
          title: 'No brakes', env: { run: 1 },
          ents: [up('a', 190, 20), pit('b', 300, 46), pit('c', 440, 0), upHid('d', 520, 22), door()],
          trig: [
            when(past(425), to('c', { w: 44 }, 0.08, { sfx: 'rumble' })),
            when(past(484), pop('d', { at: 0.1 })),
          ],
        },
        {
          title: 'Too much coffee', env: { hop: 1 },
          ents: [down('x', 190, 60, 170), block('lid', 180, C - 20, 80, 80), up('a', 300, 40), pit('b', 390, 50), upHid('c', 500, 30), door()],
          trig: [when(past(430), pop('c'))],
        },
        {
          title: 'Freshly mopped', env: { ice: 1 },
          ents: [pit('a', 210, 40), up('b', 340, 20), pit('c', 470, 0), upHid('d', 604, 14), door(560)],
          trig: [
            when(past(430), to('c', { w: 40 }, 0.1, { sfx: 'rumble' })),
            when(past(520), pop('d')),
          ],
        },
        {
          title: 'Every jump, it swaps', env: { jinv: 1 },
          ents: [pit('a', 170, 44), up('b', 290, 20), pit('c', 390, 44), block('w', 520, F, 20, 80), door()],
          trig: [when(past(470), to('w', { y: F - 36 }, 0.1, { sfx: 'thud' }))],
        },
      ],
    },
    {
      name: 'The Door', wall: '#2a2620', air: '#cfa84f', ink: '#0b0a08', lite: '#fff6da',
      levels: [
        {
          title: 'Shy', spawn: [320, F],
          ents: [pit('a', 420, 0), pit('b', 200, 0), door()],
          trig: [
            when(past(490, { name: 'ran' }), ...leap(44), to('a', { w: 50 }, 0.1, { at: 0.3, sfx: 'rumble' })),
            when(at(0, 130, { need: 'ran' }), ...leap(572), to('b', { w: 50 }, 0.1, { at: 0.3, sfx: 'rumble' })),
          ],
        },
        {
          title: 'Pick one',
          ents: [
            door(220, F, { id: 'd1', fake: 1 }), door(380), door(572, F, { id: 'd3', fake: 1 }),
            pit('p1', 206, 0), block('st', 352, C - 160, 78, 160), pit('p3', 556, 0),
          ],
          trig: [
            when(at(222, 240), to('p1', { w: 50 }, 0.06, { sfx: 'rumble' }), to('d1', { y: 460 }, 0.5, { ease: 'in' })),
            when(at(300, 500), ...slam('st', F - 160, 0.2), to('st', { y: C - 170 }, 0.9, { at: 0.8 })),
            when(at(574, 600), to('p3', { w: 60 }, 0.06, { sfx: 'rumble' }), to('d3', { y: 460 }, 0.5, { ease: 'in' })),
          ],
        },
        {
          title: 'It comes to you',
          ents: [door(), saw('s', 552, F - 10, 15)],
          trig: [
            when(past(100), to('door', { x: 70 }, 2.8, { mode: 'yoyo', sfx: 'rumble' }), to('s', { x: 50 }, 2.8, { mode: 'yoyo' })),
          ],
        },
        {
          title: 'Use what you are given', room: TALL, spawn: [50, T],
          ents: [block('st', 260, 6, 74, 44), block('ledge', 400, 160, 220, 150), upHid('u', 480, 24, 160), door(580, 160)],
          trig: [
            when(past(242), ...slam('st', T - 44, 0.24)),
            when({ on: 'st' }, to('st', { y: 52 }, 2.4, { at: 0.35, sfx: 'rumble' }), to('st', { y: T - 44 }, 1.2, { at: 3.4 })),
            when(past(446, { y: [0, 162] }), pop('u', {}, 160)),
          ],
        },
        {
          title: 'Last one, honest',
          ents: [
            pit('a', 170, 0), upHid('b', 262, 26), block('st', 350, C - 160, 60, 160), upHid('c', 455, 20),
            door(572, F, { id: 'liar', fake: 1 }), { t: 'door', id: 'door', x: 36, y: C - 40, w: 22, h: 32, flip: 1 },
            pit('q', 430, 0, { side: 'c' }), downHid('d', 270, 24), pit('r', 120, 0, { side: 'c' }),
          ],
          trig: [
            when(past(162), to('a', { w: 50 }, 0.08, { sfx: 'rumble' })),
            when(past(232), pop('b', { at: 0.05 })),
            when(past(326), ...slam('st', F - 160, 0.18), to('st', { y: C - 170 }, 0.6, { at: 0.6 })),
            when(past(424), pop('c')),
            when(past(566, { name: 'liar' }), to('liar', { y: 460 }, 0.5, { ease: 'in', sfx: 'rumble' }), env({ g: -1 }, { at: 0.15 }), to('door', { y: C }, 0.2)),
            when(at(0, 492, { need: 'liar', g: -1 }), to('q', { w: 48 }, 0.08, { sfx: 'rumble' })),
            when(at(0, 325, { need: 'liar', g: -1 }), drop('d')),
            when(at(0, 178, { need: 'liar', g: -1 }), to('r', { w: 44 }, 0.08, { sfx: 'rumble' })),
          ],
        },
      ],
    },
  ];

  WORLDS.forEach(w => w.levels.forEach(l => {
    l.room = l.room || ROOM;
    l.spawn = l.spawn || [50, F];
  }));

  root.Levels = { WORLDS, ROOM, F, C };
})(typeof window !== 'undefined' ? window : globalThis);
