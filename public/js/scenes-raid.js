// 城市与骑士：海岸洗劫。单座城市陷落由 siege.js 绘制。
import { THREE, seg, easeInOut, lerp } from './three-figures.js';
import { SCENES, V3 } from './scene-registry.js';
import * as K from './scene-kit.js';
import { longship, fillSail, stronghold } from './raid-models.js';

SCENES.barbarian = {
  light: 'night',
  camera: { target: [0, 0.42, 0], dist: 5.6, elev: 0.42, width: 5 },
  build({ world }) {
    const water = K.sea(2.8);
    world.add(water);
    const coast = K.hexTile('hills', 1.15);
    coast.position.set(1.05, 0.01, -0.4);
    const port = stronghold('#be4d36');
    port.scale.setScalar(0.75);
    port.position.y = 0.12;
    coast.add(port);
    world.add(coast);
    const quay = new THREE.Group();
    quay.position.set(1.28, 0.15, 0.52);
    const wood = K.mat('#9e7954');
    for (let i = 0; i < 7; i++) {
      const plank = new THREE.Mesh(K.box(0.38, 0.048, 0.075), wood);
      plank.position.z = i * 0.08;
      quay.add(plank);
    }
    for (const x of [-0.16, 0.16]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.035, 0.25, 8), wood);
      post.position.set(x, -0.04, 0.46);
      quay.add(post);
    }
    world.add(quay);
    const ships = ['#a13d36', '#35556b'].map(longship);
    world.add(...ships);
    const loot = K.crate('#e8b552', 0.2);
    world.add(loot);
    return { water, ships, loot, dur: 3.9 };
  },
  frame({ water, ships, loot }, t, dt, ctx) {
    water.userData.tex.offset.set(t * 0.024, t * 0.035);
    ships.forEach((ship, i) => {
      const arrive = easeInOut(seg(t, i * 0.2, 1.65 + i * 0.2));
      const depart = easeInOut(seg(t, 2.75, 3.9));
      ship.position.set(lerp(-2.1, 0.65, arrive) - i * 0.88 - depart, 0.09 + 0.035 * Math.sin(4 * t + i), 0.82 - i * 0.8);
      ship.rotation.set(0.05 * Math.sin(3 * t), -0.55, 0.05 * Math.cos(4 * t + i));
      fillSail(ship, t + i);
    });
    const take = seg(t, 1.85, 2.65);
    const bow = ships[0].position;
    loot.position.set(lerp(1.1, bow.x, take), lerp(0.16, bow.y + 0.16, take) + Math.sin(Math.PI * take) * 0.55, lerp(-0.1, bow.z, take));
    if (t >= 1.6) ctx.once('landing', () => {
      ctx.shake(0.06);
      ctx.fx.smoke(V3(1.05, 0.32, -0.4), 16);
      ctx.say(`野蛮人洗劫海岸 · 兵力 ${ctx.ev.strength} 对 防御 ${ctx.ev.defense}`);
    });
  },
};
