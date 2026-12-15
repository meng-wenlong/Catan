// 城市陷落中的女船长。与强盗共用棋盘姿态控制，头部和披风独立转动。
import { THREE, batchRigidParts } from './three-figures.js';
import { mat } from './scene-kit.js';

export function buildCaptain() {
  const fig = new THREE.Group(), head = new THREE.Group(), cloak = new THREE.Group();
  fig.add(head, cloak);
  head.position.y = .64;
  cloak.position.set(0, .61, -.08);
  const coat = mat('#2d2027'), boots = mat('#48232a'), trim = mat('#ffbc50', { metal: .48 }),
    hair = mat('#72201a'), copper = mat('#ae3a22'), face = mat('#ffb387'),
    red = mat('#b2122a'), wine = mat('#740d25'), ink = mat('#23151c'), ivory = mat('#fff3d6');
  const add = (parent, geo, material, x = 0, y = 0, z = 0) => {
    const m = new THREE.Mesh(geo, material);
    m.position.set(x, y, z);
    parent.add(m);
    return m;
  };
  function oval(parent, material, x, y, z, w, h, d) {
    const m = add(parent, new THREE.SphereGeometry(1, 20, 14), material, x, y, z);
    m.scale.set(w, h, d);
    return m;
  }
  function strand(parent, material, radius, points) {
    const curve = new THREE.CatmullRomCurve3(points.map(p => new THREE.Vector3(...p)));
    return add(parent, new THREE.TubeGeometry(curve, 20, radius, 8), material);
  }
  function lathe(material, points) {
    return add(fig, new THREE.LatheGeometry(points.map(([r,y]) => new THREE.Vector2(r,y)), 32), material);
  }
  const base = lathe(coat, [[0,0],[.23,0],[.25,.018],[.24,.05],[0,.05]]);
  const band = add(fig, new THREE.TorusGeometry(.24,.008,6,32), trim, 0,.036);
  band.rotation.x = Math.PI / 2;
  // 收腰长外套、金扣、立领与双层肩甲。
  lathe(coat, [[0,.17],[.177,.17],[.1,.39],[.145,.54],[.115,.59],[.13,.655],[0,.655]]);
  lathe(boots, [[.12,.345],[.11,.405]]);
  lathe(trim, [[.132,.637],[.136,.652]]);
  add(fig, new THREE.BoxGeometry(.065,.05,.022), trim, 0,.38,.115);
  for (const s of [-1,1]) {
    oval(fig, boots, s*.074,.158,.015,.059,.139,.062);
    oval(fig, ink, s*.074,.087,.062,.061,.045,.099);
    oval(fig, coat, s*.16,.467,.014,.052,.123,.061).rotation.z = s*.27;
    oval(fig, coat, s*.154,.555,.006,.085,.068,.089);
    oval(fig, trim, s*.161,.565,.016,.085,.048,.09);
    oval(fig, boots, s*.152,.387,.082,.049,.086,.05).rotation.z = -s*.55;
    oval(fig, ink, s*.113,.356,.109,.045,.043,.045);
    for (const y of [.455,.515]) oval(fig, trim, s*.046,y,.126,.014,.014,.014);
    strand(fig, trim,.008,[[s*.121,.58,.069],[s*.064,.5,.12],[s*.029,.41,.107]]);
  }
  // 从肩部向后展开的绸缎褶裥，末端偏向一侧。
  const cape = new THREE.PlaneGeometry(1,1,24,14);
  const pos = cape.attributes.position;
  for (let i=0; i<pos.count; i++) {
    const u = pos.getX(i)*2, t = .5-pos.getY(i);
    pos.setXYZ(i, u*(.15+.17*t)+.14*t*t, -.54*t+.065*t*Math.cos(5*u)+.08*t*u,
      -.33*t*t+.07*u*u+.034*Math.sin(12*u+2*t));
  }
  cape.computeVertexNormals();
  add(cloak, cape, mat('#b41129',{side:2}));

  // 长卷发、侧分刘海与金环耳饰。
  oval(head,hair,0,.118,-.055,.211,.217,.175);
  oval(head,face,0,.135,.052,.172,.173,.153);
  for (const s of [-1,1]) {
    for (let i=0; i<4; i++) {
      const x = s*(.17-.042*i), z = .037-.066*i;
      strand(head,i===1 ? copper : hair,.047,[[x,.22,z],[x*1.15,.085,z],
        [x*1.28,-.02,z-.045],[x*1.12+.045,-.095,z-.1],[x*1.4+.08,-.18+.018*i,z-.15]]);
    }
    strand(head,hair,.023,[[s*.07,.285,.145],[s*.149,.195,.116],[s*.145,.13,.147],[s*.168,.071,.11]]);
    add(head,new THREE.TorusGeometry(.039,.01,8,20),trim,s*.181,.044,.107);
    const eye = oval(head,ivory,s*.073,.139,.188,.045,.026,.012);
    eye.rotation.z = s*.21;
    oval(head,ink,s*.071,.14,.199,.023,.026,.009);
    oval(head,trim,s*.071,.135,.208,.013,.016,.004);
    oval(head,ink,s*.071,.14,.212,.007,.013,.003);
    oval(head,ivory,s*.071-.006,.149,.215,.005,.005,.003);
    oval(head,ink,s*.076,.162,.195,.055,.009,.009).rotation.z = s*.22;
    oval(head,hair,s*.076,.187,.188,.049,.01,.009).rotation.z = s*.27;
  }
  oval(head,face,0,.106,.202,.015,.019,.014);
  strand(head,wine,.007,[[-.035,.068,.19],[0,.064,.193],[.034,.073,.19]]);
  strand(head,copper,.024,[[.061,.272,.135],[-.055,.232,.171],[-.123,.208,.142],[-.16,.151,.112]]);

  // 三角帽翻边与向后飘的红羽。
  oval(head,coat,0,.271,0,.203,.124,.202);
  const brim = new THREE.PlaneGeometry(1,1,60,1);
  const rim = [], vertices = brim.attributes.position;
  for (let i=0; i<=60; i++) {
    const a = i*Math.PI/30, x = Math.sin(a), z = Math.cos(a);
    const fold = (1+Math.cos(3*a))/2, r = .37-.14*fold, y = .257+.129*fold;
    vertices.setXYZ(i,.143*x,.257,.143*z);
    vertices.setXYZ(i+61,r*x,y,r*z);
    if (i<60) rim.push(new THREE.Vector3(r*x,y,r*z));
  }
  brim.computeVertexNormals();
  add(head,brim,mat('#251820',{side:2}));
  add(head,new THREE.TubeGeometry(new THREE.CatmullRomCurve3(rim,true),72,.012,6,true),trim);
  oval(head,trim,.196,.322,.105,.04,.039,.035);
  const plume = new THREE.CatmullRomCurve3([
    new THREE.Vector3(.19,.32,.105), new THREE.Vector3(.29,.445,.05),
    new THREE.Vector3(.435,.436,-.06), new THREE.Vector3(.565,.387,-.15),
  ]);
  const feather = new THREE.TubeGeometry(plume,32,1,10);
  const fp = feather.attributes.position;
  // 羽尖收窄，羽片沿弧形羽轴略微起伏。
  for (let i=0; i<=32; i++) {
    const t = i/32, center = plume.getPointAt(t);
    const radius = (.02+.04*Math.sin(Math.PI*t))*(1-t**3);
    for (let j=0; j<=10; j++) {
      const k = 11*i+j;
      fp.setXYZ(k, center.x+(fp.getX(k)-center.x)*radius,
        center.y+(fp.getY(k)-center.y)*radius, center.z+(fp.getZ(k)-center.z)*radius*.52);
    }
  }
  feather.computeVertexNormals();
  add(head,feather,red);
  strand(head,wine,.006,[[.19,.32,.125],[.29,.445,.085],[.43,.437,-.036],[.565,.387,-.15]]);
  batchRigidParts(head);
  // 底座单独保留，甲板上收起。
  const stand = new THREE.Group();
  stand.add(base,band);
  fig.add(stand);
  batchRigidParts(fig);
  return { fig, head, cloak, stand };
}
